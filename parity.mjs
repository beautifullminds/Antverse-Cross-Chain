import assert from 'node:assert/strict'
import {Contract,JsonRpcProvider} from 'ethers'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {plan,targets,factory,runtime} from './deterministic.mjs'
import sample from './plan.example.json' with {type:'json'}
import contracts from './build.mjs'
await assert.rejects(plan({...sample,suffix:'ANTv'}))
const result=await plan(sample)
assert(result.token.toLowerCase().endsWith('a47f'))
for(const id of targets){
 const port=19200+targets.indexOf(id)
 const child=spawn(process.execPath,['node_modules/@foundry-rs/anvil/bin.mjs','--port',String(port),'--chain-id',String(id),'--silent','--no-cors'],{stdio:'inherit'})
 const rpc=new JsonRpcProvider('http://127.0.0.1:'+port,id,{cacheTimeout:-1,pollingInterval:60})
 try{
  await delay(950)
  assert.equal(child.exitCode,null)
  assert.equal(Number((await rpc.getNetwork()).chainId),id)
  assert.equal(await rpc.getCode(factory),runtime)
  const signer=await rpc.getSigner()
  await (await signer.sendTransaction({to:factory,data:result.calldata})).wait()
  const token=new Contract(result.token,contracts.WrappedANTVERSE.abi,rpc)
  assert.equal(await token.operator(),sample.operator)
  assert.equal(await token.vault(),sample.vault)
  assert.equal(await token.totalSupply(),0n)
  assert.equal(await token.symbol(),'ANTVERSE')
  console.log('Simulated',id,result.token)
 }finally{
  rpc.destroy()
  if(child.exitCode===null){const exit=once(child,'exit');child.kill();await exit}
 }
}
