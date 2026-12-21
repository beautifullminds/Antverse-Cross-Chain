// Server-only helpers. No HTTP endpoint accepts signing commands.
import {initiateDeveloperControlledWalletsClient} from '@circle-fin/developer-controlled-wallets'
import {initiateSmartContractPlatformClient} from '@circle-fin/smart-contract-platform'
import {getAddress} from 'ethers'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {plan} from './deterministic.mjs'

export function clients(env=process.env){
 const apiKey=env.CIRCLE_API_KEY,entitySecret=env.CIRCLE_ENTITY_SECRET
 if(!apiKey||!/^([0-9a-fA-F]{64})$/.test(entitySecret||''))throw Error('Missing operator credentials')
 const credentials={apiKey,entitySecret}
 return {
  wallets:initiateDeveloperControlledWalletsClient(credentials),
  contracts:initiateSmartContractPlatformClient(credentials)
 }
}
export async function deploymentEstimate(wallets,walletId,settings,kind){
 if(!['collection','token'].includes(kind))throw Error('Choose token or collection')
 const job=await plan(settings)
 const w=(await wallets.getWallet({id:walletId})).data?.wallet
 if(w?.blockchain!=='ARC'||w.state!=='LIVE')throw Error('A live Arc wallet is required')
 const callData=kind==='token'?job.calldata:job.collection.calldata
 const predicted=kind==='token'?job.token:job.collection.address
 const result=await wallets.estimateContractExecutionFee({source:{walletId},contractAddress:getAddress(job.factory),callData})
 return {predicted,estimate:result.data}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const {wallets}=clients()
  console.log(JSON.stringify(await deploymentEstimate(wallets,process.env.CIRCLE_ARC_WALLET_ID,JSON.parse(readFileSync('plan.json')),process.argv[2]),null,2))
 }catch{console.error('Estimate unavailable. Check plan.json, operator credentials, wallet network, contract state and permissions.');process.exitCode=1}
}
