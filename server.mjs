import {validate} from './preflight.mjs'
import {plan} from './deterministic.mjs'
import http from 'node:http'
import fs from 'node:fs'
import {build} from 'esbuild'
import {status,diagnostics,onramp,discovery,cctp} from './circle.mjs'
import contracts from './build.mjs'
import {start} from './local.mjs'
const live=process.env.ENABLE_MAINNET==='yes'
const read=p=>fs.readFileSync(p,'utf8')
const demo=live?null:await start()
const mintSession=onramp(live)
let lastCheck=0,report
if(live&&fs.existsSync('plan.json'))validate(JSON.parse(read('plan.json')))
const config={live,onramp:!!mintSession,plan:live&&fs.existsSync('plan.json')?await plan(JSON.parse(read('plan.json'))):null,circle:await status(),contracts,networks:JSON.parse(read('networks.json')),
 deployments:live?JSON.parse(read('deployments.json')):{31337:Object.fromEntries(['ant','usd','pool','studio','market','rewards','lpVault'].map(k=>[k,demo[k].target]))}}
const bundle=await build({entryPoints:['app.js'],bundle:true,format:'esm',write:false,minify:true,define:{'process.env.NODE_ENV':'"production"'},inject:['./shim.js']})
const origin='http://127.0.0.1:8787'
http.createServer(async(req,res)=>{
 const reply=(code,body='',type='application/json')=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'});res.end(body)}
 if(req.headers.host!=='127.0.0.1:8787'||(req.headers.origin&&req.headers.origin!==origin))return reply(403)
 if(req.url==='/arc-markets'&&req.method==='POST'&&req.headers.origin===origin&&req.headers['x-antverse']==='local'){
  try{return reply(200,JSON.stringify(await discovery()))}catch{return reply(502,'{}')}
 }
 if(req.url==='/cctp'||req.url==='/onramp'||req.url==='/services'){
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-antverse']!=='local')return reply(403)
  if(req.url==='/services'){
   if(!report||Date.now()-lastCheck>60000){lastCheck=Date.now();report=diagnostics()}
   return reply(200,JSON.stringify(await report))
  }
  if(!mintSession&&req.url==='/onramp')return reply(403)
  try{
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>256)return reply(413)}
   if(req.url==='/cctp')return reply(200,JSON.stringify(await cctp(JSON.parse(body))))
   return reply(200,JSON.stringify(await mintSession(JSON.parse(body).address)))
  }catch{return reply(400,'{}')}
 }
 if(req.url==='/')return reply(200,read('index.html'),'text/html; charset=utf-8')
 if(req.url==='/app.js')return reply(200,bundle.outputFiles[0].contents,'text/javascript')
 if(req.url==='/config')return reply(200,JSON.stringify(config))
 if(demo&&req.url==='/rpc'&&req.method==='POST'&&req.headers.origin===origin){
 try{
 let body=''
 for await(const chunk of req){body+=chunk;if(body.length>150000)return reply(413)}
 const calls=[JSON.parse(body)].flat()
 if(!calls.every(c=>/^(eth_(chainId|accounts|blockNumber|call|get[A-Za-z]+|estimateGas|gasPrice|sendTransaction|maxPriorityFeePerGas|feeHistory)|net_version)$/.test(c.method)))return reply(400)
 return reply(200,await (await fetch(demo.rpc,{method:'POST',headers:{'Content-Type':'application/json'},body})).text())
 }catch{return reply(400)}
 }
 reply(404)
}).listen(8787,'127.0.0.1',()=>console.log(origin,live?'MAINNET':'LOCAL TEST'))
