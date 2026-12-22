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
assert(result.token.endsWith('DEC0DE'))
assert(result.collection.address.endsWith('A00001'))
await assert.rejects(plan({...sample,cap:'42'}))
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
  await (await signer.sendTransaction({to:factory,data:result.collection.calldata})).wait()
  const market=new Contract(result.collection.address,contracts.Marketplace.abi,signer)
  assert.equal(await market.owner(),sample.operator)
  await rpc.send('anvil_setBalance',[sample.operator,'0x100000000000000000'])
  await rpc.send('anvil_impersonateAccount',[sample.operator])
  const admin=new (await import('ethers')).JsonRpcSigner(rpc,sample.operator)
  const treasury=(await rpc.getSigner(2)).address
  const send=async tx=>(await tx).wait()
  const args=[token.target,treasury,100n,1n,'ipfs://art']
  await assert.rejects(market.list.staticCall(...args))
  await send(market.connect(admin).list(...args))
  await send(token.connect(admin).issue('0x'+'ab'.repeat(32),1,signer.address,200))
  const buy=[1,token.target,100,9999999999]
  await assert.rejects(market.buy.staticCall(...buy))
  await send(token.connect(signer).approve(market.target,200))
  await assert.rejects(market.buy.staticCall(1,token.target,1,9999999999))
  await assert.rejects(market.buy.staticCall(1,token.target,100,1))
  assert.equal(await market.count(),0n)
  await send(market.buy(...buy))
  assert.equal(await market.ownerOf(1),signer.address)
  assert.equal(await market.tokenURI(1),'ipfs://art')
  await assert.rejects(market.buy.staticCall(...buy))
  assert.equal(await token.balanceOf(treasury),100n)
  const {catalog,terms,verifyListing}=await import("./terms.mjs")
  for(const cat of ["Character","Galaxy","BMJewels"]){
   const art=catalog.find(a=>a.category===cat&&a.image)
   const t=terms(art,{weth:token.target,usd:token.target,treasury})
   assert.equal(t.price,BigInt(art.price)*10n**(cat==="BMJewels"?6n:18n))
   await send(market.connect(admin).list(t.asset,treasury,t.price,1,t.uri))
   const index=await market.items(), row=await market.listings(index)
   verifyListing(row,t)
   assert.throws(()=>verifyListing(row,{...t,price:0n}))
  }
  console.log('Local paid mint',id,result.token,result.collection.address)
 }finally{
  rpc.destroy()
  if(child.exitCode===null){const exit=once(child,'exit');child.kill();await exit}
 }
}
