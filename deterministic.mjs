import {ContractFactory,concat,getCreate2Address,getAddress,keccak256,toBeHex,ZeroAddress,parseUnits} from 'ethers'
import {readFileSync} from 'node:fs'
import contracts from './build.mjs'
export const factory='0x4e59b44847b379578588920cA78FbF26c0B4956C'
export const runtime='0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3'
export const targets=[1,137,5042,42161,43114]
export async function plan({operator,vault,decimals,cap,suffix}){
 if(!/^[0-9a-fA-F]{4}$/.test(suffix)||typeof suffix!=='string')throw Error('Use four hexadecimal digits')
 if(!Number.isInteger(decimals)||decimals<0||decimals>36)throw Error('Verify token precision')
 if([operator,vault].map(getAddress).includes(ZeroAddress)||parseUnits(cap,decimals)<=0n)throw Error('Invalid settings')
 const {abi,bytecode}=contracts.WrappedANTVERSE
 const {data}=await new ContractFactory(abi,bytecode).getDeployTransaction(operator,vault,decimals,parseUnits(cap,decimals))
 const initHash=keccak256(data)
 const prefix='0xff'+factory.slice(2)
 for(let i=0;i<2000000;i++){
  const salt=toBeHex(i,32)
  if(keccak256(prefix+salt.slice(2)+initHash.slice(2)).endsWith(suffix.toLowerCase())){
   const token=getCreate2Address(factory,salt,initHash)
   return {factory,runtime,targets,token,salt,initHash,calldata:concat([salt,data]),operator,vault,decimals,cap}
  }
 }
 throw Error('No match in search range')
}
if(process.argv[1]?.endsWith('deterministic.mjs')){
 const input=JSON.parse(readFileSync(process.argv[2]||'plan.example.json'))
 console.log(JSON.stringify(await plan(input),null,2))
}
