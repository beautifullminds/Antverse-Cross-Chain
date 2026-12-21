import {getAddress,ZeroAddress} from 'ethers'
import {arc,assets} from './arc.mjs'
import {createHash} from 'node:crypto'
import {createAppServerKit} from '@circle-fin/app-kit/server'
import {pathToFileURL} from 'node:url'

const routes={
 wallets:'wallets',walletSets:'walletSets',transactions:'transactions',contracts:'contracts',
 monitors:'contracts/monitors',events:'contracts/events',tokens:'config/entity/monitoredTokens',
 entity:'config/entity',scope:'config/entity/monitoredTokens/scope'
}
const mint={balances:'businessAccount/balances',subscriptions:'notifications/subscriptions'}
const individual={wallet:'wallets/@',balances:'wallets/@/balances',nfts:'wallets/@/nfts',transaction:'transactions/@',contract:'contracts/@',token:'tokens/@',monitor:'contracts/monitors/@'}
export async function circleRead(name,id,env=process.env,request=fetch){
 const business=name.startsWith('mint-'),set=business?mint:id?individual:routes
 const key=business?env.CIRCLE_MINT_API_KEY:env.CIRCLE_API_KEY
 const resource=business?name.slice(5):name
 if(!Object.hasOwn(set,resource)||business&&id||id&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw Error('Unsupported resource or ID')
 if(!key)return {state:'unconfigured'}
 const url='https://api.circle.com/v1/'+(business?'':'w3s/')+set[resource].replace('@',id)
 try{
  const r=await request(url,{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(9000)})
  if(!r.ok)return {state:'HTTP '+r.status}
  const {data}=await r.json()
  if(!data||typeof data!=='object'||name==='wallets'&&!Array.isArray(data.wallets))return {state:'unexpected response'}
  return {state:'accessible',data}
 }catch{return {state:'unreachable'}}
}
export async function status(){return 'Circle Wallets · '+(await circleRead('wallets')).state}
export async function diagnostics(env=process.env,request=fetch){
 const names=[...Object.keys(routes),'mint-balances','mint-subscriptions']
 return Object.fromEntries(await Promise.all(names.map(async n=>[n,(await circleRead(n,null,env,request)).state])))
}
export function onramp(live,env=process.env,create=options=>createAppServerKit({onramp:options}).onramp){
 const apiKey=env.CIRCLE_ONRAMP_KEY||env.CIRCLE_API_KEY
 if(!live||!apiKey||!env.ARC_ONRAMP_WALLET)return null
 const wallet=getAddress(env.ARC_ONRAMP_WALLET)
 if(wallet===ZeroAddress)throw Error('Invalid Onramp destination')
 const client=create({apiKey,baseUrl:'https://api.circle.com',...(env.CIRCLE_REFERRER_DOMAIN?{referrerDomain:env.CIRCLE_REFERRER_DOMAIN}:{})})
 let last=0
 return async address=>{
  if(getAddress(address)!==wallet)throw Error('Destination is not configured')
  if(Date.now()-last<15000)throw Error('Wait before starting another session')
  last=Date.now()
  return client.createSession({appUserId:createHash('sha256').update(wallet).digest('hex'),destinationAddress:wallet,destinationChain:'Arc',assets:{pairs:[{chain:'Arc',token:'USDC'}]}})
 }
}
export async function arcCheck(request=fetch){
 async function rpc(method,params=[]){
  const r=await request(arc.rpcUrls[0],{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:1,jsonrpc:'2.0',method,params}),signal:AbortSignal.timeout(15000),redirect:'error'})
  const j=await r.json()
  if(!r.ok||!j.result)throw Error('Arc RPC error: '+method)
  return j.result
 }
 const {runtime,factory}=await import('./deterministic.mjs')
 const [chain,block,gas,code,...tokens]=await Promise.all([rpc('eth_chainId'),rpc('eth_blockNumber'),rpc('eth_gasPrice'),rpc('eth_getCode',[factory,'latest']),...Object.entries(assets).map(async([name,[to,expected]])=>{
  const d=Number(await rpc('eth_call',[{to,data:'0x313ce567'},'latest']))
  if(d!==expected)throw Error('Asset precision mismatch: '+name)
  return [name,d]
 })])
 if(Number(chain)!==5042||code!==runtime)throw Error('Arc network or CREATE2 factory mismatch')
 return {chain:Number(chain),block:Number(block),gasPriceWei:BigInt(gas).toString(),factoryVerified:true,decimals:Object.fromEntries(tokens)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,name,id]=process.argv
 const result=name==='arc'?await arcCheck():name?await circleRead(name,id):await diagnostics()
 console.log(JSON.stringify(result,null,2))
}

let cache,expires=0
export async function discovery(){
 if(cache&&Date.now()<expires)return cache
 const {AppKit}=await import('@circle-fin/app-kit')
 const k=new AppKit()
 const [earn,borrow]=await Promise.allSettled([k.earn.exploreVaults({chain:'Arc'}),k.borrow.exploreMarkets({chain:'Arc'})])
 const data={
  vaults:earn.value?.vaults?.map(({name,asset,currentApy,asOf,vaultAddress})=>({name,asset,currentApy,asOf,vaultAddress}))??null,
  markets:borrow.value?.markets?.map(({collateralAsset,loanAsset,borrowApy,marketId,refreshedAt})=>({collateral:collateralAsset?.symbol,loan:loanAsset?.symbol,borrowApy,marketId,refreshedAt}))??null
 }
 if(data.vaults&&data.markets){cache=data;expires=Date.now()+60000}
 return data
}

export async function cctp({source,destination,hash},request=fetch){
 const domain=n=>Number.isSafeInteger(n)&&n>=0&&n<=65535
 if(!domain(source))throw Error('Invalid source')
 if(hash!==undefined){
  if(!/^0x[0-9a-fA-F]{64}$/.test(hash))throw Error('Invalid EVM transaction hash')
 }else if(!domain(destination)||source===destination)throw Error('Invalid route')
 const suffix=hash?'messages/'+source+'?transactionHash='+hash:'burn/USDC/fees/'+source+'/'+destination
 const r=await request('https://iris-api.circle.com/v2/'+suffix,{redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('CCTP HTTP '+r.status)
 const data=await r.json()
 return hash?data.messages.map(({status,eventNonce,delayReason})=>({status,eventNonce,delayReason})):data
}
