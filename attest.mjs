// Produce unsigned multisig calldata only. Recheck events via independent RPC before signing.
import {Contract,JsonRpcProvider,getAddress} from 'ethers'
import {readFileSync} from 'node:fs'
import contracts from './build.mjs'
const [chain,hash,index]=process.argv.slice(2)
const deployments=JSON.parse(readFileSync('deployments.json'))
const vault=getAddress(deployments[56].vault)
const source=Number(chain)
if(![56,1,137,5042,42161,43114,8453,10].includes(source)||!/^0x[0-9a-fA-F]{64}$/.test(hash)||!/^\d+$/.test(index))throw Error('Expected source chain ID, tx hash, event log index')
async function rpc(id){
 const url=process.env['RPC_'+id]
 if(!url)throw Error('Missing RPC_'+id)
 const p=new JsonRpcProvider(url)
 if(Number((await p.getNetwork()).chainId)!==id)throw Error('Wrong network')
 return p
}
const p=await rpc(source),issue=source===56
const r=await p.getTransactionReceipt(hash)
if(!r||r.status!==1)throw Error('Missing successful receipt')
const finalized=await p.getBlock('finalized')
if(!finalized||finalized.number<r.blockNumber||(await p.getBlock(r.blockNumber)).hash!==r.blockHash)throw Error('Finality unavailable or pending')
const log=r.logs.find(l=>l.index===Number(index))
const expected=issue?vault:getAddress(deployments[source].ant)
if(!log||getAddress(log.address)!==expected)throw Error('Wrong emitter')
const input=new Contract(expected,contracts[issue?'Vault':'WrappedANTVERSE'].abi,p)
const event=input.interface.parseLog(log)
if(event?.name!==(issue?'Locked':'Redeem'))throw Error('Wrong event')
const {recipient,amount}=event.args
const dest=issue?Number(event.args.destination):56
const target=issue?getAddress(deployments[dest].ant):vault
const out=new Contract(target,contracts[issue?'WrappedANTVERSE':'Vault'].abi,await rpc(dest))
const w=issue?out:input,v=issue?input:out
if(getAddress(await w.vault())!==vault||getAddress(await v.token())!==getAddress(deployments[56].ant))throw Error('Wrong vault or origin')
const op=await out.operator()
const method=issue?'issue':'release'
const params=[...(issue?[]:[source]),hash,log.index,recipient,amount]
await out[method].staticCall(...params,{from:op})
console.log(JSON.stringify({source,hash,index,dest,operator:op,target,method,recipient,rawAmount:String(amount),value:'0',data:out.interface.encodeFunctionData(method,params)},null,2))
