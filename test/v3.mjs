import assert from 'node:assert/strict'
import {ZeroAddress, id} from 'ethers'
import {A,B,M,F,P,D,local,send} from './v3-local.mjs'

const fails = (promise,signature) => assert.rejects(promise, err => {
  assert.equal(err.code,'CALL_EXCEPTION')
  assert.equal(err.data?.slice(0,10), id(signature).slice(0,10), err.shortMessage)
  return true
})

await local(async ({rpc,alice,bob,install,vaultFactory,factory,a,b})=>{
  const manager = await install('TestManager',M)
  const invalid = async () => fails(rpc.call(await vaultFactory.getDeployTransaction()),'WrongNetworkOrPool()')
  await invalid() // missing pool code
  await install('TestFactory',P)
  await send(manager.configure(F,D))
  await invalid() // missing mapping
  await send(factory.set(A,B,100,P))
  await send(manager.configure(P,D))
  await invalid()
  await send(manager.configure(F,F))
  await invalid()
  await send(manager.configure(F,D))
  await rpc.send('anvil_setChainId',[31337])
  try {
    await assert.rejects(rpc.send('eth_call',[await vaultFactory.getDeployTransaction(),'latest']),
      e => JSON.stringify(e).includes(id('WrongNetworkOrPool()').slice(0,10)))
  } finally { await rpc.send('anvil_setChainId',[56]) }
  const v = await (await vaultFactory.deploy()).waitForDeployment(), V = v.target
  for(const [name,value] of Object.entries({TOKEN0:A,TOKEN1:B,MANAGER:M,FACTORY:F,DEPLOYER:D,POOL:P,FEE:100n}))
    assert.equal(await v[name](),value)
  console.log('PASS network, manager, deployer, factory, pool and mainnet.mjs constants')

  const issue = (owner,n,x=A,y=B,fee=100,liq=1000) => send(manager.issue(owner.address,n,x,y,fee,liq))
  const event = (receipt,name) => receipt.logs.find(x=>x.fragment?.name===name).args
  const unexpected = 'UnexpectedTransfer()'
  const safe = 'safeTransferFrom(address,address,uint256)'
  await issue(alice,1)
  await fails(v.deposit.staticCall(1),'ERC721InsufficientApproval(address,uint256)')
  await fails(manager[safe].staticCall(alice.address,V,1),unexpected)
  await fails(v.onERC721Received.staticCall(V,alice.address,1,'0x'),unexpected)
  await send(manager.approve(V,1))
  await send(manager.setApprovalForAll(bob.address,true))
  await fails(v.connect(bob).deposit.staticCall(1),'NotOwner()')
  await send(manager.setApprovalForAll(bob.address,false))
  let n=10
  for(const params of [[B,A],[A,F],[F,B],[A,B,500],[A,B,100,0]]) {
    await issue(alice,n,...params)
    await send(manager.approve(V,n))
    await fails(v.deposit.staticCall(n),'IneligiblePosition()')
    assert.equal(await v.depositorOf(n++),ZeroAddress)
  }
  console.log('PASS approval, owner, pair order, either wrong token, fee and zero liquidity')

  for(const mode of [1,2,3,4,6,7]) {
    await send(manager.setMode(mode))
    await fails(v.deposit.staticCall(1),unexpected)
  }
  await send(manager.setMode(0))
  assert.equal(await manager.ownerOf(1),alice.address)
  const deposited = event(await send(v.deposit(1)),'Deposited')
  assert.deepEqual([...deposited],[1n,alice.address,1000n])
  assert.equal(await manager.ownerOf(1),V)
  assert.equal(await manager.getApproved(1),ZeroAddress)
  assert.equal(await v.depositorOf(1),alice.address)
  await fails(v.deposit.staticCall(1),'NotOwner()')
  console.log('PASS forged, unsolicited, missing, duplicate, malformed and no-custody callbacks')

  await issue(bob,2)
  await send(manager.connect(bob).approve(V,2))
  await send(v.connect(bob).deposit(2))
  await fails(v.connect(bob).withdraw.staticCall(1,bob.address),'NotDepositor()')
  await fails(v.collect.staticCall(2),'NotDepositor()')
  const collected = event(await send(v.collect(1)),'Collected')
  assert.deepEqual([...collected],[1n,alice.address,11n,17n])
  assert.deepEqual([...(await v.collect.staticCall(1))],[0n,0n])
  for(const [coin,amount] of [[a,11n],[b,17n]]) {
    assert.equal(await coin.balanceOf(alice.address),amount)
    assert.equal(await coin.balanceOf(V),0n)
    assert.equal(await coin.balanceOf(bob.address),0n)
  }
  assert.equal(await manager.ownerOf(2),V)
  assert.equal(await v.depositorOf(2),bob.address)
  console.log('PASS independent positions, authorization, event amounts, direct payouts and repeat collection')

  for(const to of [ZeroAddress,V,M]) await fails(v.withdraw.staticCall(1,to),'InvalidRecipient()')
  await fails(v.withdraw.staticCall(1,F),'ERC721InvalidReceiver(address)')
  await assert.rejects(send(v.withdraw(1,F,{gasLimit:400000})),{code:'CALL_EXCEPTION'})
  assert.equal(await v.depositorOf(1),alice.address)
  assert.equal(await manager.ownerOf(1),V)
  const receiver = await install('TestReceiver','0x0000000000000000000000000000000000001234')
  const withdrawn = event(await send(v.withdraw(1,receiver.target)),'Withdrawn')
  assert.deepEqual([...withdrawn],[1n,alice.address,receiver.target])
  assert.equal(await receiver.blocked(),true)
  assert.equal(await manager.ownerOf(1),receiver.target)
  assert.equal(await v.depositorOf(1),ZeroAddress)
  await fails(v.withdraw.staticCall(1,alice.address),'NotDepositor()')
  await fails(v.collect.staticCall(1),'NotDepositor()')
  console.log('PASS invalid destinations, failed receipt rollback, guarded re-entry and double exit')

  await send(manager.setMode(5))
  await assert.rejects(v.connect(bob).collect.staticCall(2),/collection failed/)
  await send(v.connect(bob).withdraw(2,bob.address))
  assert.equal(await manager.ownerOf(2),bob.address)
  assert.equal((await manager.positions(2)).tokensOwed0,11n)
  await send(manager.setMode(0))
  await send(manager.connect(bob).approve(V,2))
  await send(v.connect(bob).deposit(2))
  await send(v.connect(bob).withdraw(2,bob.address))
  await issue(alice,3)
  await send(manager.transferFrom(alice.address,V,3))
  assert.equal(await v.depositorOf(3),ZeroAddress)
  await fails(v.withdraw.staticCall(3,alice.address),'NotDepositor()')
  console.log('PASS exit during collection failure, owed balance, redeposit and uncredited raw transfer')
})
