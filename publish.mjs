import {build} from 'esbuild'
import fs from 'node:fs'
import contracts from './build.mjs'
const read=p=>fs.readFileSync(p,'utf8')
const dir=process.argv[2]||'dist/dex'
fs.mkdirSync(dir,{recursive:true})
const config={staticSite:true,live:true,onramp:false,circle:'Circle public services · Private APIs offline',networks:JSON.parse(read('networks.json')),contracts:{Studio:contracts.Studio},deployments:{}}
if(process.env.PUBLISH_REGISTRY==='yes'){
 const {check}=await import('./preflight.mjs')
 const raw=JSON.parse(read('deployments.json'))
 const entries=Object.fromEntries(Object.entries(raw).filter(([key,v])=>key!=='56'&&v.ant))
 if(!Object.keys(entries).length)throw Error('No live deployments')
 const p=await check(JSON.parse(read('plan.json')),entries)
 config.plan={token:p.token,collection:{address:p.collection.address}}
 for(const [id,v] of Object.entries(entries)){
  if(!p.targets.includes(Number(id)))throw Error('Unsupported deployment '+id)
  const {ant,usd,pool,market,rewards,lpVault,items,weth,treasury}=v
  config.deployments[id]={ant,usd,pool,market,rewards,lpVault,items,weth,treasury}
 }
 for(const k of ['DemoToken','Marketplace','ExchangeV2','Rewards','LPVault'])config.contracts[k]={abi:contracts[k].abi}
}
fs.writeFileSync(dir+'/config.json',JSON.stringify(config))
await build({entryPoints:['app.js'],bundle:true,format:'esm',outfile:dir+'/exchange.js',minify:true,charset:'ascii',legalComments:'eof',define:{'process.env.NODE_ENV':'"production"'},inject:['./shim.js']})
fs.writeFileSync(dir+'/index.html',read('terminal.html').replace('/*BASE*/',read('index.html').split('<style>')[1].split('</style>')[0]))
fs.mkdirSync(dir+'/market',{recursive:true})
fs.writeFileSync(dir+'/market/index.html',read(dir+'/index.html').replace('ANTVERSE Exchange · BMverse','ANTVERSE Market · BMverse').replace('bmverse.io/dex/','bmverse.io/dex/market/'))
