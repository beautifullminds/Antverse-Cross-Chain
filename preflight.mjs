import {catalog,terms,verifyListing,eth} from './terms.mjs'
// Read-only checks. A contract at an address does not prove its signers or provenance.
import {JsonRpcProvider,Contract,getAddress,parseUnits,ZeroAddress} from 'ethers'
import {readFileSync} from 'node:fs'
import {plan,targets,factory,runtime} from './deterministic.mjs'
import contracts from './build.mjs'
const origin=getAddress('0xf9fa938a18d73246298ef99c7d6d75dca7eb2a48')
export function validate(input){
 const op=getAddress(input.operator),vault=getAddress(input.vault)
 if([op,vault].some(a=>a===ZeroAddress||a===origin||/^0x(.)\1{39}$/i.test(a))||op===vault)throw Error('Replace placeholder operator and vault with distinct verified production addresses')
 if(input.decimals!==9||parseUnits(input.cap,9)<=0n)throw Error('Expected BNB precision and a positive shared per-chain cap')
}
export async function check(input,registry={}){
 validate(input)
 const p=await plan(input),op=getAddress(p.operator)
 const providers=[]
 try{
  const rpc=async id=>{
   const url=process.env['RPC_'+id]
   if(!url)throw Error('Set RPC_'+id)
   const r=new JsonRpcProvider(url,undefined,{batchMaxCount:1})
   providers.push(r)
   if(Number((await r.getNetwork()).chainId)!==id)throw Error('RPC chain mismatch '+id)
   if(await r.getCode(op)==='0x')throw Error('Operator has no contract code on '+id)
   return r
  }
  const b=await rpc(56)
  const v=new Contract(p.vault,contracts.Vault.abi,b),t=new Contract(origin,contracts.DemoToken.abi,b)
  if(await v.token()!==origin||await v.operator()!==op||await t.decimals()!==9n||parseUnits(p.cap,9)>await t.totalSupply())throw Error('BNB vault, authority, decimals or supply mismatch')
  let sum=0n
  for(const id of targets){
   const r=await rpc(id)
   if(await r.getCode(factory)!==runtime)throw Error('Factory mismatch '+id)
   const locked=await v.locked(id)
   sum+=locked
   const d=registry[id]
   if(!d){
    for(const a of [p.token,p.collection.address])if(await r.getCode(a)!=='0x'||await r.getTransactionCount(a))throw Error('Address occupied on '+id)
    if(locked)throw Error('Unexpected locked balance on '+id)
    continue
   }
   if(getAddress(d.ant)!==p.token||getAddress(d.market)!==p.collection.address)throw Error('Wrong addresses on '+id)
   const w=new Contract(d.ant,contracts.WrappedANTVERSE.abi,r),m=new Contract(d.market,contracts.Marketplace.abi,r)
   if(await w.decimals()!==9n||await w.vault()!==getAddress(p.vault)||await w.cap()!==parseUnits(p.cap,9)||await w.operator()!==op||await m.owner()!==op||await w.totalSupply()>locked)throw Error('Backing or authority mismatch on '+id)
   if(d.lpVault){
    const vault=new Contract(d.lpVault,contracts.LPVault.abi,r)
    if(await vault.asset()!==getAddress(d.pool)||await vault.decimals()!==24n)throw Error('Invalid LP vault')
   }
   for(const [key,index] of Object.entries(d.items||{})){
    const item=catalog.find(i=>i.key===key)
    if(!item||!Number.isSafeInteger(index)||index<1)throw Error('Invalid catalog entry')
    const t=terms(item,d)
    if(await new Contract(t.asset,contracts.DemoToken.abi,r).decimals()!==(eth(item)?18n:6n))throw Error('Payment precision mismatch')
    verifyListing(await m.listings(index),t)
   }
   if(d.pool){
    const pair=new Contract(d.pool,contracts.ExchangeV2.abi,r)
    if(await pair.ant()!==p.token||await pair.usd()!==getAddress(d.usd)||!await pair.a()||!await pair.b())throw Error('Pool mismatched or empty on '+id)
   }
  }
  if(await t.balanceOf(p.vault)<sum)throw Error('Insufficient collateral in BNB vault')
  return p
 }finally{providers.forEach(r=>r.destroy())}
}
if(process.argv[1]?.endsWith('/preflight.mjs')){
 const p=await check(JSON.parse(readFileSync('plan.json')))
 console.log('Read-only preflight passed. Independently verify bytecode, multisig owners, threshold and origin backing before signing.',p.token,p.collection.address)
}
