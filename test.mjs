import contracts from "./build.mjs";import {ContractFactory} from "ethers"
import assert from 'node:assert/strict'
import {start} from './local.mjs'
const {signer,provider,ant,usd,pool:p,studio,stop}=await start()
try {
 const end=9999999999, user=await provider.getSigner(1)
 const send=async t=>(await t).wait()
 const k=async()=>await p.a()*await p.b()
 for (const sell of [true,false]){
  const token=sell?ant:usd,other=sell?usd:ant,n=sell?10n**19n:1000000n
  const before=await other.balanceOf(user.address),product=await k(),q=await p.quote(sell,n)
  await send(token.transfer(user.address,n))
  await send(token.connect(user).approve(p.target,n))
  await assert.rejects(p.connect(user).swap.staticCall(sell,n,q+1n,end))
  await assert.rejects(p.connect(user).swap.staticCall(sell,n,q,1))
  await send(p.connect(user).swap(sell,n,q,end))
  assert.equal(await other.balanceOf(user.address),before+q)
  assert(await k()>=product)
 }
 const m=await p.balanceOf(signer.address)
 const x=10n**20n,y=10000000n
 await send(ant.approve(p.target,x)); await send(usd.approve(p.target,y))
 await send(p.add(x,y,1,end))
 const lp=await p.balanceOf(signer.address)-m
 assert(lp>0n)
 await send(p.remove(lp,1,1,end))
 assert.equal(await p.a(),await ant.balanceOf(p.target))
 assert.equal(await p.b(),await usd.balanceOf(p.target))
 await send(studio.connect(user).create('ipfs://sample'))
 assert.equal(await studio.ownerOf(1),user.address)
 assert.equal(await studio.tokenURI(1),'ipfs://sample')
 await assert.rejects(studio.create.staticCall(''))
 console.log('Passed both trades, minimums, expiry, invariant, liquidity, reserves, NFT owner, URI and empty URI rejection')
 async function deploy(name,...args){
  const c=contracts[name]
  return (await new ContractFactory(c.abi,c.bytecode,signer).deploy(...args)).waitForDeployment()
 }
 const vault=await deploy('Vault',ant.target,signer.address)
 for(const dest of [1,5042,137,42161,43114]){
  const w=await deploy('WrappedANTVERSE',signer.address,vault.target,18,100)
  assert.equal(await w.totalSupply(),0n)
  await send(ant.approve(vault.target,100))
  const lock=await send(vault.lock(dest,user.address,100))
  const idx=lock.logs.at(-1).index,args=[lock.hash,idx,user.address,100]
  await assert.rejects(w.connect(user).issue.staticCall(...args))
  await send(w.issue(...args))
  await assert.rejects(w.issue.staticCall(lock.hash,idx+1,user.address,1))
  const burn=await send(w.connect(user).redeem(signer.address,100))
  await assert.rejects(w.issue.staticCall(...args))
  const release=[dest,burn.hash,burn.logs.at(-1).index,signer.address,100]
  await assert.rejects(vault.connect(user).release.staticCall(...release))
  await send(vault.release(...release))
  await assert.rejects(vault.release.staticCall(...release))
  assert.equal(await w.totalSupply(),0n)
  assert.equal(await vault.locked(dest),0n)
 }
 console.log('Passed local lock, issue, cap, redemption, release, operator and replay checks for five destination IDs')
} finally {stop();provider.destroy()}
