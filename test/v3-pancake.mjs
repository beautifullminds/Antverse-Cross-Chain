// Optional protocol check. See V3-REVIEW.md for the isolated compiler and pinned source.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {Contract,ContractFactory,ZeroAddress,keccak256,toBeHex} from 'ethers'
import {A,B,M,F,P,D,local,send} from './v3-local.mjs'

const dir = resolve(process.argv[2])
const load = createRequire(resolve(dir,'package.json'))
const read = path => readFileSync(resolve(dir,path),'utf8')
const solc = load('solc')
assert.match(solc.version(),/^0\.7\.6\+/)
const core = load('@pancakeswap/v3-core/artifacts/contracts/PancakeV3Pool.sol/PancakeV3Pool.json')
assert.equal(keccak256(core.bytecode),'0x6ce8eb472fa82df5469c6ab6d485f17c3ad13c8cd7af59b3d4a8026c5ce0f7e2')
const source = '@pancakeswap/v3-periphery/contracts/NonfungiblePositionManager.sol'
const content = read('Manager.sol')
assert.equal(createHash('sha256').update(content).digest('hex'),
  'f49775d339101d0ab836bc68fb283fc87f24ddcb73d9f70a777003b6e82f3e88')
const output = JSON.parse(solc.compile(JSON.stringify({
  language:'Solidity',sources:{[source]:{content}},
  settings:{optimizer:{enabled:true,runs:200},outputSelection:{'*':{'*':['abi','evm.bytecode.object','storageLayout']}}}
}),{import:p=>({contents:read('node_modules/'+p)})}))
assert.deepEqual(output.errors?.filter(e=>e.severity==='error')||[],[])
const nfpm = output.contracts[source].NonfungiblePositionManager

await local(async ({rpc,alice,bob,install,vaultFactory,factory,a,b})=>{
  const deployer = await install('TestPoolDeployer',D)
  await send(deployer.create(core.bytecode,F,A,B))
  const pool = new Contract(P,core.abi,alice)
  assert.equal(await pool.factory(),F)
  assert.equal(await pool.token0(),A)
  assert.equal(await pool.token1(),B)
  assert.equal(await pool.fee(),100n)
  await send(pool.initialize(1n<<96n))
  await send(factory.set(A,B,100,P))
  console.log('PASS published PancakeSwap pool bytecode, CREATE2 address and pool identity')

  // Relocate a freshly constructed manager to the configured address on isolated Anvil.
  // Copy initialized linear slots for the ID counters. Metadata and ERC165 queries are out of scope.
  const temp = await (await new ContractFactory(nfpm.abi,'0x'+nfpm.evm.bytecode.object,alice)
    .deploy(D,F,ZeroAddress,ZeroAddress)).waitForDeployment()
  await rpc.send('anvil_setCode',[M,await rpc.getCode(temp.target)])
  for(const slot of new Set(nfpm.storageLayout.storage.map(x=>x.slot))){
    const value = await rpc.getStorage(temp.target,BigInt(slot))
    if(BigInt(value)) await rpc.send('anvil_setStorageAt',[M,toBeHex(BigInt(slot),32),value])
  }
  const m = new Contract(M,nfpm.abi,alice)
  const v = await (await vaultFactory.deploy()).waitForDeployment()
  const size = 10n**18n
  for(const coin of [a,b]) {
    await send(coin.mint(alice.address,size*3n))
    await send(coin.approve(M,size*3n))
  }
  const deadline = (await rpc.getBlock('latest')).timestamp + 3600
  for(const tick of [887272,100]) {
    const args = [A,B,100,-tick,tick,size,size,1,1,alice.address,deadline]
    const [n,liquidity] = await m.mint.staticCall(args)
    await send(m.mint(args))
    assert.equal(await m.ownerOf(n),alice.address)
    assert.equal((await m.positions(n)).liquidity,liquidity)
    const reduction = [n,liquidity/4n,1,1,deadline]
    await send(m.decreaseLiquidity(reduction))
    const before = await m.positions(n)
    assert(before.tokensOwed0>0n && before.tokensOwed1>0n)
    await send(m.approve(v.target,n))
    await send(v.deposit(n))
    assert.equal(await m.ownerOf(n),v.target)
    assert.equal(await v.depositorOf(n),alice.address)
    assert.equal(await m.getApproved(n),ZeroAddress)
    await send(deployer.donate(P))
    const [x,y] = await v.collect.staticCall(n)
    assert(x>before.tokensOwed0 && y>before.tokensOwed1)
    const initial = [await a.balanceOf(alice.address),await b.balanceOf(alice.address)]
    await send(v.collect(n))
    assert.equal(await a.balanceOf(alice.address),initial[0]+x)
    assert.equal(await b.balanceOf(alice.address),initial[1]+y)
    assert.deepEqual([...(await v.collect.staticCall(n))],[0n,0n])
    await send(deployer.donate(P))
    await send(v.withdraw(n,bob.address))
    assert.equal(await m.ownerOf(n),bob.address)
    assert.equal((await m.positions(n)).liquidity,before.liquidity)
    const max = (1n<<128n)-1n
    const priorA = await a.balanceOf(bob.address), priorB = await b.balanceOf(bob.address)
    await send(m.connect(bob).collect([n,bob.address,max,max]))
    assert(await a.balanceOf(bob.address)>priorA && await b.balanceOf(bob.address)>priorB)
    console.log('PASS PancakeSwap manager mint, decrease, custody, principal + fees, intact return and next-owner collection, ticks +/-'+tick)
  }
},['test/PancakeFixture.sol'])
