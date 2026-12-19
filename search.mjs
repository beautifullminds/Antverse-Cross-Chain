// Feed a compiled ./vanity executable into an independent EIP-55 check.
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import {keccak256} from 'ethers'
import {inputs,candidate} from './deterministic.mjs'
const data=await inputs(JSON.parse(readFileSync(process.argv[2]||'plan.example.json')))
for(const [name,suffix] of [['token','DEC0DE'],['collection','A00001']]){
 const worker=spawn('./vanity',[keccak256(data[name]).slice(2),suffix],{stdio:['ignore','pipe','inherit']})
 let found=false
 try{
  for await(const line of createInterface({input:worker.stdout})){
   const salt=Number(line),{address}=candidate(data[name],salt)
   if(address.endsWith(suffix)){console.log(name,address,salt);found=true;break}
  }
 }finally{worker.kill()}
 if(!found)throw Error('Salt range exhausted for '+name)
}
