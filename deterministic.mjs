import {ContractFactory,concat,getCreate2Address,getAddress,keccak256,toBeHex,ZeroAddress,parseUnits} from 'ethers'
import {readFileSync} from 'node:fs'
import contracts from './build.mjs'
export const factory='0x4e59b44847b379578588920cA78FbF26c0B4956C'
export const runtime='0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3'
export const targets=[1,137,5042,42161,43114,8453,10]
async function initCode(name,args){
 const {abi,bytecode}=contracts[name]
 return (await new ContractFactory(abi,bytecode).getDeployTransaction(...args)).data
}
export async function inputs({operator,vault,decimals,cap}){
 if(!Number.isInteger(decimals)||decimals<0||decimals>36)throw Error('Verify token precision')
 if([operator,vault].map(getAddress).includes(ZeroAddress)||parseUnits(cap,decimals)<=0n)throw Error('Invalid settings')
 return {
  token:await initCode('WrappedANTVERSE',[operator,vault,decimals,parseUnits(cap,decimals)]),
  collection:await initCode('Marketplace',[operator])
 }
}
export function candidate(data,n){
 if(!Number.isSafeInteger(n)||n<0)throw Error('Expected nonnegative integer salt')
 const salt=toBeHex(n,32),initHash=keccak256(data)
 return {address:getCreate2Address(factory,salt,initHash),salt,initHash,calldata:concat([salt,data])}
}
export async function plan(settings){
 const {operator,vault,decimals,cap,suffix,salt,collectionSuffix,collectionSalt}=settings
 if(suffix!=='DEC0DE'||collectionSuffix!=='A00001')throw Error('Expected DEC0DE and A00001')
 const data=await inputs(settings)
 const t=candidate(data.token,salt),n=candidate(data.collection,collectionSalt)
 if(!t.address.endsWith(suffix)||!n.address.endsWith(collectionSuffix))throw Error('Recompute salts for the exact production inputs')
 return {factory,runtime,targets,token:t.address,salt:t.salt,initHash:t.initHash,calldata:t.calldata,collection:n,operator,vault,decimals,cap}
}
if(process.argv[1]?.endsWith('deterministic.mjs')){
 const input=JSON.parse(readFileSync(process.argv[2]||'plan.example.json'))
 console.log(JSON.stringify(await plan(input),null,2))
}
