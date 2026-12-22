import contracts from "./build.mjs";import {ContractFactory} from "ethers"
import assert from 'node:assert/strict'
import {start} from './local.mjs'
const {signer,provider,ant,usd,pool:p,studio,market,rewards,stop}=await start()
try {
 const end=9999999999, user=await provider.getSigner(1)
 const send=async t=>(await t).wait()
 {
 const vault=await new ContractFactory(contracts.LPVault.abi,contracts.LPVault.bytecode,signer).deploy(p.target)
 await vault.waitForDeployment()
 const stake=10n**12n, shares=await vault.previewDeposit(stake), initial=await p.balanceOf(signer.address)
 await send(p.approve(vault.target,stake))
 await assert.rejects(vault.enter.staticCall(stake,shares+1n))
 await send(vault.enter(stake,shares))
 assert.equal(await vault.balanceOf(signer.address),shares)
 await assert.rejects(vault.connect(user).exit.staticCall(shares,stake))
 await assert.rejects(vault.exit.staticCall(shares,stake+1n))
 await send(vault.exit(shares,stake))
 assert.equal(await p.balanceOf(signer.address),initial)
 console.log("Passed LP vault deposit, minimums, ownership and withdrawal")
 }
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
 assert.equal(await p.a()+await p.outstanding(),await ant.balanceOf(p.target))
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
 for(const dest of [1,5042,137,42161,43114,8453,10]){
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
 console.log('Passed local lock, issue, cap, redemption, release, operator and replay checks for seven destination IDs')
 const rebate=await p.credits(user.address)
 assert(rebate>0n)
 const initial=await ant.balanceOf(user.address)
 await send(p.connect(user).claim())
 assert.equal(await ant.balanceOf(user.address),initial+rebate)
 await assert.rejects(p.connect(user).claim.staticCall())
 const qty=10n**18n
 await send(ant.approve(p.target,qty*2n))
 await send(p.place(true,qty,10n**30n,end))
 await assert.rejects(p.fill.staticCall(1))
 await assert.rejects(p.connect(user).cancel.staticCall(1))
 await send(p.cancel(1))
 await send(p.place(true,qty,1,end))
 await send(p.connect(user).fill(2))
 await assert.rejects(p.fill.staticCall(2))
 assert.equal(await ant.balanceOf(p.target),await p.a()+await p.outstanding())
 await send(p.approve(rewards.target,lp))
 await provider.send('evm_increaseTime',[300])
 await send(rewards.stake(lp))
 await assert.rejects(rewards.settle.staticCall())
 await send(usd.approve(market.target,24000000))
 for(const id of [1,2]){
  await send(market.buy(1,usd.target,12000000,end))
  await send(market.approve(rewards.target,id))
 }
 await assert.rejects(rewards.nest.staticCall(1,1))
 await send(rewards.nest(1,2))
 assert.equal(await market.ownerOf(2),rewards.target)
 assert.equal(await rewards.parents(signer.address,0),1n)
 await assert.rejects(rewards.connect(user).unnest.staticCall(1))
 await provider.send('evm_increaseTime',[86400]);await provider.send('evm_mine',[])
 for(const mode of [true,false]){
  assert(await rewards.pending(mode,signer.address)>0n)
  await send(rewards.harvest(mode))
 }
 await provider.send('evm_increaseTime',[31*86400]);await provider.send('evm_mine',[])
 await assert.rejects(rewards.stake.staticCall(1))
 const prior=await ant.balanceOf(signer.address)
 await send(rewards.connect(user).settle())
 assert(await ant.balanceOf(signer.address)>prior)
 await assert.rejects(rewards.settle.staticCall())
 await send(rewards.unnest(1))
 await send(rewards.withdraw(lp))
 for(const i of [1,2])assert.equal(await market.ownerOf(i),signer.address)
 for(const mode of [true,false])await send(rewards.harvest(mode))
 assert(await ant.balanceOf(rewards.target)<10n**18n)
 console.log('Passed maker fee accounting, escrow, fills, cancellation, nesting, reward payouts, expiry and exits')
 const {catalog,terms,eth,verifyListing}=await import('./terms.mjs')
 assert.equal(catalog.length,new Set(catalog.map(x=>x.key)).size)
 for(const art of catalog){
  if(art.category==='Galaxy')assert.equal(art.price,10000)
  else if(art.category==='Character')assert(Number.isInteger(art.price)&&art.price>=100&&art.price<=1000)
  else assert(art.price>=100)
  if(!art.image)assert.throws(()=>terms(art,{}))
 }
 for(const category of ['Galaxy','Character','BMJewels']){
  const art=catalog.find(x=>x.category===category&&x.image)
  const coin=eth(art)?ant:usd
  const t=terms(art,{weth:ant.target,usd:usd.target,treasury:user.address})
  const before=await coin.balanceOf(user.address)
  await send(market.list(t.asset,t.treasury,t.price,1,t.uri))
  const item=await market.items()
  verifyListing(await market.listings(item),t)
  await send(coin.approve(market.target,t.price))
  await send(market.buy(item,t.asset,t.price,end))
  assert.equal(await coin.balanceOf(user.address),before+t.price)
  assert.equal(await market.tokenURI(await market.count()),t.uri)
  assert.equal(await market.ownerOf(await market.count()),signer.address)
  assert.throws(()=>verifyListing({ ...t,remaining:0n },t))
 }
 console.log('Passed catalog price rules and exact 18/6 decimal purchases using test assets')
} finally {stop();provider.destroy()}
