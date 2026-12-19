import {BrowserProvider,JsonRpcProvider,Contract,ContractFactory,formatUnits as fmt,parseUnits as parse,getAddress} from 'ethers'
import {chains,prepare} from './bridge.js'
const $=id=>document.getElementById(id),val=id=>$(id).value.trim(),say=s=>$('feedback').textContent=s
const cfg=await (await fetch('/config')).json(),live=cfg.live,C=cfg.contracts
const ids={1:'Ethereum',5042:'Arc',137:'Polygon PoS',42161:'Arbitrum',43114:'Avalanche C-Chain',56:'BNB Smart Chain',8453:'Base',10:'OP Mainnet'}
for(const c of chains)if(c.chainId)ids[c.chainId]??=c.chain
ids[42220]='Celo';ids[324]='ZKsync Era'
const options=obj=>Object.entries(obj).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
$('network').innerHTML=options(live?ids:{31337:'Local EVM'})
$('circle').textContent=cfg.circle
$('mode').textContent=live?'MAINNET • Real funds':'LOCAL TEST • Simulated balances'
let signer,pool,studio,ant,usd,address,ad,ud,page='Swap',busy=false
const id=()=>Number(val('network')),dep=()=>cfg.deployments[id()]||{}
const contract=(name,a)=>new Contract(a,C[name].abi,signer)
const short=a=>a.slice(0,6)+'…'+a.slice(-4)
const deadline=()=>Math.floor(Date.now()/1000)+600
const minimum=n=>{if(n<2n)throw Error('Amount too small');return n*995n/1000n}
const send=async tx=>{const t=await tx;say('Pending '+t.hash);const receipt=await t.wait();say('Confirmed '+t.hash);return receipt}
async function run(fn){
 if(busy)return
 busy=true
 $('panel').inert=$('tabs').inert=$('network').disabled=true
 try{say('');await fn()}catch(e){say(e.shortMessage||e.message)}
 finally{busy=false;$('panel').inert=$('tabs').inert=$('network').disabled=false}
}
function click(key,fn){$(key).onclick=()=>run(fn)}
async function connect(){
 if(live&&!window.ethereum)throw Error('An EVM browser wallet is required')
 if(live)await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x'+id().toString(16)}]})
 const p=live?new BrowserProvider(window.ethereum):new JsonRpcProvider(location.origin+'/rpc',31337,{pollingInterval:100,cacheTimeout:-1})
 if(Number((await p.getNetwork()).chainId)!==id())throw Error('Network mismatch')
 signer=await p.getSigner();address=signer.address
 $('connect').textContent=short(address)
 const d=dep()
 if(d.studio)studio=contract('Studio',d.studio)
 if(d.pool){
 const pair=contract('Pool',d.pool)
 if(getAddress(d.ant)!==await pair.ant()||getAddress(d.usd)!==await pair.usd())throw Error('Pair mismatch')
 if(live&&id()!==56&&getAddress(d.usd)!==getAddress(cfg.networks[ids[id()]]))throw Error('USDC address mismatch')
 ant=contract('DemoToken',d.ant);usd=contract('DemoToken',d.usd)
 ad=Number(await ant.decimals());ud=Number(await usd.decimals());pool=pair
 }
 render(page)
}
click('connect',connect)
$('network').onchange=()=>{signer=pool=studio=address=null;$('connect').textContent='Connect wallet';render(page)}
if(live&&window.ethereum)for(const evt of ['accountsChanged','chainChanged'])window.ethereum.on(evt,()=>{if(!busy){signer=pool=studio=null;$('connect').textContent='Reconnect';render(page)}})
const tabs=['Swap','Buy','Liquidity','Bridge','NFT Studio','Chains',...(live?['Deploy']:[])]
$('tabs').innerHTML=tabs.map(t=>'<button>'+t+'</button>').join('')
for(const el of $('tabs').children)el.onclick=()=>{say('');render(el.textContent)}
const input=(key,label,placeholder='0.00')=>'<label>'+label+'<input id="'+key+'" placeholder="'+placeholder+'"></label>'
const action=(key,label)=>'<button class=primary id="'+key+'">'+label+'</button>'
const panel=html=>$('panel').innerHTML=html
const approve=async(t,n)=>{if(await t.allowance(address,pool.target)<n)await send(t.approve(pool.target,n))}
const confirmTx=msg=>{if(live&&!confirm(msg))throw Error('Canceled')}
function render(t){
 page=t
 for(const b of $('tabs').children)b.classList.toggle('selected',b.textContent===t)
 if(t==='Chains')return directory()
 if(t==='Bridge')return bridge()
 if(t==='NFT Studio')return nft()
 if(t==='Deploy')return deploy()
 if(!pool)return panel('<h2>'+t+'</h2><p>'+(signer?'No verified pair configured here.':'Connect your wallet to load a configured pool.')+'</p>')
 if(t==='Buy')return buy()
 if(t==='Liquidity')return liquidity()
 swap(false)
}
function swap(sell){
 const [x,y,dx,dy,token]=sell?['ANTVERSE','USDC',ad,ud,ant]:['USDC','ANTVERSE',ud,ad,usd]
 panel('<div class=row><h2>Swap</h2><small>0.5% slippage</small></div><p>ANTVERSE / USDC · 0.30% pool fee</p><section><small id=bal>You pay</small><div class=row><input aria-label="You pay" id=amount inputmode=decimal placeholder="0.00"><b>'+x+'</b></div></section><button id=flip aria-label="Reverse direction">⇅</button><section><small>You receive</small><div class=row><input aria-label="You receive" readonly id=out placeholder="0.00"><b>'+y+'</b></div></section><p id=min>Enter an amount to get a pool quote.</p>'+action('trade','Swap '+x))
 const bal=$('bal'),field=$('amount')
 token.balanceOf(address).then(n=>bal.textContent='You pay · Balance '+fmt(n,dx)).catch(e=>say(e.message))
 let quote,version=0
 $('trade').disabled=true
 $('flip').onclick=()=>swap(!sell)
 field.oninput=async()=>{
 const v=++version
 $('trade').disabled=true;$('out').value='';$('min').textContent='Checking…'
 try{
 const n=parse(val('amount'),dx),[q,r]=await Promise.all([pool.quote(sell,n),sell?pool.a():pool.b()]),m=minimum(q)
 if(v!==version||field!==$('amount'))return
 $('out').value=fmt(q,dy);$('min').textContent='Minimum received '+fmt(m,dy)+' '+y+' · Price impact excluding fee '+pct(n*997n,r*1000n+n*997n)
 quote={n,m,end:deadline()};$('trade').disabled=false
 }catch{if(v===version&&field===$('amount'))$('min').textContent='Check amount and available liquidity.'}
 }
 click('trade',async()=>{
 const {n,m,end}=quote
 confirmTx('Pay '+fmt(n,dx)+' '+x+' for at least '+fmt(m,dy)+' '+y+'?')
 await approve(token,n);await send(pool.swap(sell,n,m,end));swap(sell)
 })
}
function buy(){
 const chain=live?ids[id()]:'Local simulation'
 panel('<h2>Buy ANTVERSE</h2><p>1 · Get native USDC on '+chain+'</p><section id=destination></section><p id=path></p><p>2 · Check the amount received. Provider fees and exchange rates vary. Keep funds for network fees.</p>'+input('spend','USDC to swap')+action('review','Check balance and review swap'))
 $('destination').textContent=live?'Your wallet '+address+' · USDC contract '+usd.target:'Test funds only. Never send money to the demo.'
 const path=$('path')
 if(live&&id()===56){panel('<p>Native Circle USDC funding unavailable on BNB.</p>');return}
 click('review',async()=>{
 const n=parse(val('spend'),ud)
 if(n<=0n||n>await usd.balanceOf(address))throw Error('Check the USDC balance on '+chain)
 render('Swap');$('amount').value=fmt(n,ud);await $('amount').oninput()
 })
 $('review').disabled=true
 Promise.all([pool.a(),pool.b(),usd.balanceOf(address)]).then(([a,b,balance])=>{
 if(path!==$('path'))return
 if(!a||!b){path.textContent='No liquidity. Do not fund for this route.';return}
 if(live)path.innerHTML='<a href="https://www.usdc.com/providers" target="_blank" rel="noopener noreferrer">Find a USDC provider ↗</a> · <a href="https://www.circle.com/circle-mint" target="_blank" rel="noopener noreferrer">Institutional Circle Mint ↗</a><br>Complete the fiat purchase outside this app. Confirm network and destination support before paying. Return here to swap.'
 path.append(' Available at last check · '+fmt(balance,ud)+' USDC')
 $('review').disabled=false
 }).catch(e=>say(e.message))
}
const pct=(n,d)=>d?fmt(n*1000000n/d,4)+'%':'—'
function liquidity(){
 panel('<h2>Liquidity</h2><p id=res></p><section id=position>Reading pool…</section><p>Enter either asset to match the current pool ratio. The ratio can change before confirmation.</p>'+input('a','Maximum ANTVERSE')+input('b','Maximum USDC')+ '<p id=preview></p>'+action('add','Add liquidity')+'<hr>'+input('m','LP tokens to withdraw')+ '<div class=row><button id=quarter>25%</button><button id=half>50%</button><button id=all>100%</button></div><p id=exit></p>'+action('remove','Remove liquidity'))
 const el=$('res')
 async function reserves(){return Promise.all([pool.a(),pool.b(),pool.totalSupply(),pool.balanceOf(address)])}
 reserves().then(([a,b,s,m])=>{
 if(el!==$('res'))return
 el.textContent='Pool · '+fmt(a,ad)+' ANTVERSE / '+fmt(b,ud)+' USDC'
 $('position').textContent=s?'Your share · '+pct(m,s)+' · '+fmt(m,18)+' LP · Redeemable now '+fmt(m*a/s,ad)+' ANTVERSE + '+fmt(m*b/s,ud)+' USDC':'Empty pool · First deposit sets the price'
 if(!s)return
 for(const key of ['a','b'])$(key).oninput=()=>{
  const other=key==='a'?'b':'a'
  $(other).value='';$('preview').textContent=''
  try{
   const n=parse(val(key),key==='a'?ad:ud)
   if(n<=0n)return
   const [r,t]=key==='a'?[a,b]:[b,a]
   $(other).value=fmt((n*t+r-1n)/r,key==='a'?ud:ad)
   const minted=n*s/r
   $('preview').textContent='Estimated LP '+fmt(minted,18)+' · New share '+pct(m+minted,s+minted)
  }catch{}
 }
 $('m').oninput=()=>{
  try{
   const n=parse(val('m'),18)
   $('exit').textContent=n>m||n<=0n?'Check your LP balance':'Estimated withdrawal · '+fmt(n*a/s,ad)+' ANTVERSE + '+fmt(n*b/s,ud)+' USDC'
  }catch{$('exit').textContent=''}
 }
 for(const [k,w] of [['quarter',25n],['half',50n],['all',100n]])$(k).onclick=()=>{$('m').value=fmt(m*w/100n,18);$('m').oninput()}
 }).catch(e=>say(e.message))
 click('add',async()=>{
 const x=parse(val('a'),ad),y=parse(val('b'),ud),[a,b,s]=await reserves()
 if(x<=0n||y<=0n)throw Error('Both amounts required')
 let min
 if(s){const u=x*s/a,v=y*s/b;min=minimum(u<v?u:v)}
 else {let r=x*y,z=(r+1n)/2n;while(z<r){r=z;z=(z+x*y/z)/2n}min=minimum(r-1000n)}
 confirmTx('Deposit up to '+val('a')+' ANTVERSE and '+val('b')+' USDC. Minimum LP '+fmt(min,18)+(s?'':'. This sets the initial price.'))
 const end=deadline();await approve(ant,x);await approve(usd,y);await send(pool.add(x,y,min,end));liquidity()
 })
 click('remove',async()=>{
 const m=parse(val('m'),18),[a,b,s]=await reserves(),x=minimum(m*a/s),y=minimum(m*b/s)
 confirmTx('Withdraw at least '+fmt(x,ad)+' ANTVERSE and '+fmt(y,ud)+' USDC?')
 await send(pool.remove(m,x,y,deadline()));liquidity()
 })
}
function nft(){
 panel('<h2>Create NFT</h2><p>ERC-721 · Mint one item to your connected address. Metadata is public and permanent.</p>'+input('title','Name','Galaxy 01')+input('image','Artwork URI','ipfs://… or https://…')+'<label>Category <select id=kind>'+['Galaxy','Character','BMJewels','Potion'].map(k=>'<option>'+k+'</option>').join('')+'</select></label><p><textarea id=desc placeholder="Description"></textarea></p>'+action('save','Download metadata')+action('mint',studio?'Mint NFT':'Collection unavailable'))
 function metadata(){
 const name=val('title'),image=val('image')
 if(!name||!/^((ipfs|https):\/\/)\S+$/.test(image))throw Error('Enter name and artwork URL')
 return JSON.stringify({name,image,description:val('desc'),attributes:[{trait_type:'Category',value:val('kind')}]})
 }
 click('save',()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([metadata()],{type:'application/json'}));a.download='metadata.json';a.click()})
 $('mint').disabled=!studio
 click('mint',async()=>{
 const uri='data:application/json;base64,'+btoa(String.fromCharCode(...new TextEncoder().encode(metadata())))
 if(uri.length>4096)throw Error('Shorten the metadata')
 confirmTx('Mint '+val('title')+' to '+address+'?')
 const r=await send(studio.create(uri));say('Minted NFT #'+r.logs.find(l=>l.fragment?.name==='Transfer').args[2]+' · '+r.hash)
 })
}
function bridge(){
 const list=options(Object.fromEntries(chains.map(c=>[c.chain,c.chain.replaceAll('_',' ')])))
 panel('<h2>Bridge USDC</h2><p>Circle Bridge Kit · '+chains.length+' mainnets. Only USDC moves. Verify both wallet addresses and keep gas on both networks.</p><div class=row><select aria-label=Source id=from>'+list+'</select> → <select aria-label=Destination id=to>'+list+'</select></div><p>'+input('size','USDC')+'</p>'+action('estimate',live?'Review bridge fees':'Mainnet disabled in local test')+'<pre id=result></pre>')
 $('from').value='Ethereum';$('to').value='Base';$('estimate').disabled=!live
 const json=o=>JSON.stringify(o,(k,v)=>typeof v==='bigint'?String(v):v,2)
 click('estimate',async()=>{
 const from=val('from'),to=val('to'),n=val('size')
 if(parse(n,6)<=0n)throw Error('Invalid amount')
 const route=await prepare(from,to,n)
 $('result').textContent=json(route.estimate)
 confirmTx('Bridge '+n+' USDC from '+from+' to '+to+'?\n'+json(route.estimate))
 const result=await route.execute()
 $('result').textContent=json(result)
 say('Bridge state · '+result.state+' — save the transaction details before leaving.')
 })
}
function directory(){
 panel('<h2>USDC networks</h2><p>Circle native USDC directory · '+Object.keys(cfg.networks).length+' mainnets. Select a network to see its identifier. Bridge availability depends on the route.</p><div id=list></div><p>BNB Smart Chain · Separate ANTVERSE origin. No native Circle USDC listed.</p>')
 for(const [name,addr] of Object.entries(cfg.networks)){
 const key=Object.keys(ids).find(k=>ids[k]===name)
 const ok=chains.some(c=>c.chainId===Number(key)||c.chain===name)
 const item=document.createElement('details'),s=document.createElement('summary')
 s.textContent=name+' · '+(ok?'USDC bridge':'Directory')+(cfg.deployments[key]?.pool?' · Pool configured':'')
 item.append(s,addr);$('list').append(item)
 }
}
function deploy(){
 const origin='0xf9fa938a18d73246298ef99c7d6d75dca7eb2a48'
 const allowed=[1,137,5042,42161,43114].includes(id())
 panel('<h2>Deploy contracts</h2><p>Real gas costs. Use only after independent review. Save each address in deployments.json. No automatic minting or funding.</p>'+action('studio','Deploy NFT collection')+(allowed?action('token','Review CREATE2 deployment'):(id()===56?input('op','Operator multisig','0x…')+action('vaultBtn','Deploy BNB vault'):''))+(dep().ant&&id()!==56?action('pair','Deploy empty pool'):''))
 async function create(name,...args){
 if(!signer||Number((await signer.provider.getNetwork()).chainId)!==id())throw Error('Connect the selected chain first')
 confirmTx('Deploy '+name+' on '+ids[id()]+'?\n'+args.join('\n'))
 const c=await new ContractFactory(C[name].abi,C[name].bytecode,signer).deploy(...args)
 say('Pending '+c.deploymentTransaction().hash)
 await c.waitForDeployment();say(name+' deployed at '+c.target+' · Save this address before leaving.')
 }
 click('studio',()=>create('Studio'))
 if(allowed)click('token',async()=>{
 const p=cfg.plan
 if(!p||!signer)throw Error('Connect wallet and configure plan.json first')
 const rpc=signer.provider
 if(Number((await rpc.getNetwork()).chainId)!==id()||!p.targets.includes(id()))throw Error('Wrong network')
 if(await rpc.getCode(p.factory)!==p.runtime)throw Error('Missing or unexpected CREATE2 factory')
 if(await rpc.getCode(p.operator)==='0x')throw Error('Operator multisig missing')
 if(await rpc.getCode(p.token)!=='0x'||await rpc.getTransactionCount(p.token))throw Error('Address occupied')
 const tx={to:p.factory,data:p.calldata}
 const gas=await signer.estimateGas(tx)
 confirmTx(['Deploy ANTVERSE on '+ids[id()],p.token,'Operator '+p.operator,'BNB vault '+p.vault,'Cap '+p.cap,'Decimals '+p.decimals,'Estimated gas units '+gas].join('\n'))
 await send(signer.sendTransaction(tx))
 const w=contract('WrappedANTVERSE',p.token)
 if(await w.operator()!==getAddress(p.operator)||await w.vault()!==getAddress(p.vault)||await w.cap()!==parse(p.cap,p.decimals)||Number(await w.decimals())!==p.decimals)throw Error('Check deployment manually')
 say('Verified settings at '+p.token)
 })
 if(id()===56)click('vaultBtn',()=>create('Vault',origin,getAddress(val('op'))))
 if($('pair'))click('pair',()=>create('Pool',getAddress(dep().ant),getAddress(cfg.networks[ids[id()]])))
}
if(live)render(page);else await run(connect)
