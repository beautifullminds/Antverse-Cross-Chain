import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {Contract, ContractFactory, JsonRpcProvider, getAddress} from 'ethers'
import solc from 'solc'
import contracts from '../build.mjs'

const read = path => readFileSync(path, 'utf8')
const mainnet = read('mainnet.mjs')
const constant = name => getAddress(mainnet.match(new RegExp(name+"='(0x[0-9a-f]{40})'"))[1])
export const [A,B,M,F,P] = ['usdt','token','manager','factory','pool'].map(constant)
export const D = '0x41ff9AA7e16B8B1a8a8dc4f0eFacd93D02d071c9'
export const send = async tx => (await tx).wait()

// Compile fixtures separately. Never export test contracts in artifacts.json.
function fixtures(extra) {
  const files = ['test/V3Fixtures.sol', ...extra]
  const output = JSON.parse(solc.compile(JSON.stringify({
    language:'Solidity', sources:Object.fromEntries(files.map(p=>[p,{content:read(p)}])),
    settings:{optimizer:{enabled:true,runs:200},evmVersion:'paris',
      outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}
  }),{import:p=>({contents:read(p.startsWith('@')?'node_modules/'+p:p)})}))
  const errors = output.errors?.filter(x=>x.severity==='error') || []
  if(errors.length) throw Error(errors.map(x=>x.formattedMessage).join('\n'))
  return Object.assign({}, ...files.map(p=>output.contracts[p]))
}

// A fresh local chain with BSC's ID. No remote RPC, wallet or fork.
export async function local(run, extra=[]) {
  const mocks = fixtures(extra)
  const child = spawn(process.execPath,['node_modules/@foundry-rs/anvil/bin.mjs',
    '--host','127.0.0.1','--port','0','--no-cors','--chain-id','56'],{stdio:['ignore','pipe','inherit']})
  const lines = createInterface({input:child.stdout})
  const timer = setTimeout(()=>child.kill(),15000)
  let rpc
  try {
    for await (const line of lines) {
      const match = line.match(/Listening on 127\.0\.0\.1:(\d+)/)
      if(!match) continue
      clearTimeout(timer)
      rpc = new JsonRpcProvider('http://127.0.0.1:'+match[1],56,{cacheTimeout:-1,pollingInterval:40,batchMaxCount:1})
      const alice = await rpc.getSigner(0), bob = await rpc.getSigner(1)
      const install = async (name, addr) => {
        const c = mocks[name]
        await rpc.send('anvil_setCode',[addr,'0x'+c.evm.deployedBytecode.object])
        return new Contract(addr,c.abi,alice)
      }
      const vaultFactory = new ContractFactory(contracts.V3PositionVault.abi,contracts.V3PositionVault.bytecode,alice)
      const factory = await install('TestFactory',F)
      const a = await install('TestCoin',A), b = await install('TestCoin',B)
      return await run({rpc,alice,bob,install,vaultFactory,factory,a,b})
    }
    throw Error('Local Anvil did not start')
  } finally {
    clearTimeout(timer)
    rpc?.destroy()
    child.kill()
  }
}
