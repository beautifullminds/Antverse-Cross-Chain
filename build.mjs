import solc from 'solc'
import fs from 'node:fs'
const read=p=>fs.readFileSync(p,'utf8')
const result=JSON.parse(solc.compile(JSON.stringify({
 language:'Solidity',sources:{'Marketplace.sol':{content:read('Marketplace.sol')},'Exchange.sol':{content:read('Exchange.sol')}},
 settings:{optimizer:{enabled:true,runs:200},evmVersion:'paris',outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}
}),{import:p=>({contents:read('node_modules/'+p)})}))
if(result.errors?.some(e=>e.severity==='error'))throw Error(result.errors.map(e=>e.formattedMessage).join('\n'))
export default Object.fromEntries(Object.entries({...result.contracts['Exchange.sol'],...result.contracts['Marketplace.sol']}).map(([name,c])=>[name,{abi:c.abi,bytecode:'0x'+c.evm.bytecode.object}]))
