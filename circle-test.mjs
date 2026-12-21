import assert from 'node:assert/strict'
import {createAppServerKit} from '@circle-fin/app-kit/server'
import {balances,switchArc,assets} from './arc.mjs'
import {circleRead,onramp,diagnostics,cctp} from './circle.mjs'
import {clients,deploymentEstimate} from './operator.mjs'
import example from './plan.example.json' with {type:'json'}
const wallet=example.operator
const env={ARC_ONRAMP_WALLET:wallet,CIRCLE_API_KEY:'TEST_API_KEY:example:dummy',CIRCLE_MINT_API_KEY:'separate-mint-key'}
assert.equal(onramp(false,env),null)
assert.equal(onramp(true,{}),null)
let payload
const mint=onramp(true,env,options=>createAppServerKit({onramp:{...options,fetch:async(url,config)=>{
 payload=JSON.parse(config.body)
 return Response.json({data:{sessionToken:'mock',sessionId:'local',privateValue:'never-forward'}})
}}}).onramp)
await assert.rejects(mint(example.vault))
const session=await mint(wallet)
assert.equal(payload.destinationChain,'Arc')
assert.equal(payload.walletAddress,wallet)
assert.equal(session.sessionToken,'mock')
assert.equal(session.privateValue,undefined)
await assert.rejects(mint(wallet))
const flags=await diagnostics(env,async(url,opts)=>{
 assert(url.startsWith('https://api.circle.com/v1/'))
 assert.equal(opts.redirect,'error')
 assert.equal(opts.headers.Authorization,'Bearer '+(url.includes('/w3s/')?env.CIRCLE_API_KEY:env.CIRCLE_MINT_API_KEY))
 return Response.json({data:{wallets:[{secret:'privateValue'}]}})
})
assert.equal(flags.wallets,'accessible')
assert(!JSON.stringify(flags).includes('privateValue'))
assert(!JSON.stringify(flags).includes(env.CIRCLE_API_KEY))
await assert.rejects(circleRead('wallet','../invalid',env))
assert.equal((await circleRead('wallets',null,env,async()=>new Response(null,{status:401}))).state,'HTTP 401')
await assert.rejects(cctp({source:26,destination:26}))
await assert.rejects(cctp({source:0,hash:'bad'}))
assert.deepEqual(await cctp({source:0,destination:26},async url=>{
 assert.equal(url,'https://iris-api.circle.com/v2/burn/USDC/fees/0/26')
 return Response.json([])
}),[])
const methods=[]
await switchArc({request:async({method})=>{
 methods.push(method)
 if(methods.length===1)throw {code:4902}
 return '0x13b2'
}})
assert.deepEqual(methods,['wallet_switchEthereumChain','wallet_addEthereumChain','wallet_switchEthereumChain','eth_chainId'])
await assert.rejects(balances(async()=>1,wallet))
const b=await balances(async(method,params)=>{
 if(method==='eth_chainId')return '0x13b2'
 if(method==='eth_getBalance')return 10n**18n
 if(method==='eth_gasPrice')return 25000000000n
 const decimals=Object.values(assets).find(([addr])=>addr===params[0].to)[1]
 return params[0].data==='0x313ce567'?decimals:10n**BigInt(decimals)
},wallet)
assert.deepEqual(b,{native:'1.0',tokens:{USDC:'1.0',EURC:'1.0',cirBTC:'1.0'},gas:'25.0'})
assert.throws(()=>clients({}))
const api={getWallet:async()=>({data:{wallet:{blockchain:'ARC',state:'LIVE'}}}),estimateContractExecutionFee:async args=>{
 assert.equal(args.source.walletId,'local')
 assert(args.callData.startsWith('0x'))
 return {data:{gas:'1000'}}
}}
assert((await deploymentEstimate(api,'local',example,'token')).predicted.endsWith('DEC0DE'))
console.log('Circle adapter tests passed with mock credentials, sessions, fees and balances')
