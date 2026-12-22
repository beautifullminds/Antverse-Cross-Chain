import {liquidityV3} from './mainnet.mjs'
import {catalog,networks,terms,verifyListing,eth,label} from './terms.mjs'
import {bsc,verifyUser} from './mainnet.mjs'
import {services,cleanup} from './circle-panel.js'
import {switchArc} from './arc.mjs'
import {BrowserProvider,JsonRpcProvider,Contract,ContractFactory,formatUnits as fmt,parseUnits as parse,getAddress} from 'ethers'
import {chains,prepare} from './bridge.js'
const $=id=>document.getElementById(id),val=id=>$(id).value.trim(),say=s=>$('feedback').textContent=s
const cfg=await (await fetch(document.body.dataset.config||'/config')).json(),live=cfg.live,C=cfg.contracts
const ids={1:'Ethereum',5042:'Arc',137:'Polygon PoS',42161:'Arbitrum',43114:'Avalanche C-Chain',56:'BNB Smart Chain',8453:'Base',10:'OP Mainnet'}
for(const c of chains)if(c.chainId)ids[c.chainId]??=c.chain
ids[42220]='Celo';ids[324]='ZKsync Era'
const options=obj=>Object.entries(obj).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
$('network').innerHTML=options(live?ids:{31337:'Local EVM'})
if(cfg.staticSite)$('network').value='56'
$('circle').textContent=cfg.circle
$('mode').textContent=live?'MAINNET • Real funds':'LOCAL TEST • Simulated balances'
let rewards,signer,pool,market,studio,ant,usd,address,ad,ud,page='Swap',busy=false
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
 if(live&&id()===5042)await switchArc(window.ethereum)
 else if(live)await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x'+id().toString(16)}]})
 const p=live?new BrowserProvider(window.ethereum):new JsonRpcProvider(location.origin+'/rpc',31337,{pollingInterval:100,cacheTimeout:-1})
 if(Number((await p.getNetwork()).chainId)!==id())throw Error('Network mismatch')
 signer=await p.getSigner();address=signer.address
 $('connect').textContent=short(address)
 const d=dep()
 rewards=market=studio=pool=null
 if(d.market){
  if(live&&(!cfg.plan||cfg.plan.collection.address!==getAddress(d.market)||cfg.plan.token!==getAddress(d.ant)||getAddress(d.usd)!==getAddress(cfg.networks[ids[id()]])))throw Error('Marketplace configuration mismatch')
  market=contract('Marketplace',d.market)
 }
 if(!live&&d.studio)studio=contract('Studio',d.studio)
 if(d.pool){
 const pair=contract('ExchangeV2',d.pool)
 if(getAddress(d.ant)!==await pair.ant()||getAddress(d.usd)!==await pair.usd())throw Error('Pair mismatch')
 if(live&&id()!==56&&getAddress(d.usd)!==getAddress(cfg.networks[ids[id()]]))throw Error('USDC address mismatch')
 ant=contract('DemoToken',d.ant);usd=contract('DemoToken',d.usd)
 ad=Number(await ant.decimals());ud=Number(await usd.decimals())
 await pair.outstanding()
 pool=pair
 if(d.rewards&&market){
  const vault=contract('Rewards',d.rewards)
  if(await vault.lp()!==pool.target||await vault.editions()!==market.target||await vault.reward()!==ant.target)throw Error('Rewards configuration mismatch')
  rewards=vault
 }
 }
 render(page)
}
click('connect',connect)
$('network').onchange=()=>{signer=rewards=pool=market=studio=address=null;$('connect').textContent='Connect wallet';render(page)}
if(live&&window.ethereum?.on)for(const evt of ['accountsChanged','chainChanged'])window.ethereum.on(evt,()=>{if(!busy){signer=rewards=pool=market=studio=null;$('connect').textContent='Reconnect';render(page)}})
const tabs=['Swap','Limit','Buy','Liquidity','Vault','Farm','Market','Activity','Bridge','NFT Studio','Nesting','Circle','Chains',...(live&&!cfg.staticSite?['Deploy']:[])]
$('tabs').innerHTML=tabs.map(t=>'<button>'+t+'</button>').join('')
for(const el of $('tabs').children)el.onclick=()=>{say('');render(el.textContent)}
const input=(key,label,placeholder='0.00')=>'<label>'+label+'<input id="'+key+'" placeholder="'+placeholder+'"></label>'
const action=(key,label)=>'<button class=primary id="'+key+'">'+label+'</button>'
const panel=html=>$('panel').innerHTML=html
const approve=async(t,n)=>{if(await t.allowance(address,pool.target)<n)await send(t.approve(pool.target,n))}
const confirmTx=msg=>{if(live&&!confirm(msg))throw Error('Canceled')}
function render(t){
 cleanup()
 page=t
 document.body.dataset.view=t
 if(cfg.staticSite)$('mode').textContent=t==='Market'&&!Object.keys(cfg.deployments).length?'CATALOG PREVIEW':'MAINNET • Real funds'
 if(cfg.staticSite)history.replaceState(null,'',t==='Market'?'/dex/market/':'/dex/#'+encodeURIComponent(t))
 for(const b of $('tabs').children)b.classList.toggle('selected',b.textContent===t)
 if(live&&id()===56&&!pool){
  if(t==='Buy')return panel('<h2>Fund your wallet</h2><p>Fiat providers determine availability and fees. On Arc you receive USDC. The BNB pair requires USDT on BNB Smart Chain and BNB for gas. Do not send Arc USDC directly to the pool.</p><p><a target="_blank" rel="noreferrer" href="https://portal.arc.io/deposit/fiat">Buy USDC via Arc Portal ↗</a></p><button id=tradeBNB>Swap BNB Chain USDT for ANTv</button>'),$('tradeBNB').onclick=()=>render('Swap')
  if(t==='Swap')return bsc({signer,panel,click,send,say,confirmTx,connect})
  if(t==='Liquidity')return liquidityV3({signer,panel,click,send,confirmTx,connect,say})
  if(t==='Activity')return panel('<h2>'+t+'</h2><p>ANTv / USDT · PancakeSwap V3 · 0.01%</p><p>Concentrated liquidity can move out of range. Review both token addresses, range and transaction in your wallet.</p><a target="_blank" rel="noreferrer" href="https://pancakeswap.finance/add/0x55d398326f99059ff775485246999027b3197955/0xf9fa938a18d73246298ef99c7d6d75dca7eb2a48/100?chain=bsc">Open PancakeSwap liquidity ↗</a><p><a href="https://dexscreener.com/bsc/0x747b21a218382eae91d7479e51093a5a49ccc3dd" target="_blank" rel="noreferrer">Pair chart and transactions ↗</a></p>')
 }
 if(t==='Circle')return services({cfg,connected:live&&id()===5042&&!!signer,address,panel,click,action,input,say,review:confirmTx,
  bridge:()=>{render('Bridge');$('to').value='Arc'},goSwap:()=>render('Swap'),
  selectArc:async()=>{$('network').value='5042';signer=pool=market=studio=rewards=address=null;await connect()}})
 if(t==='Chains')return directory()
 if(t==='Bridge')return bridge()
 if(t==='Market')return cfg.staticSite?gallery():shop()
 if(t==='Vault')return lpVault()
 if(t==='NFT Studio')return nft()
 if(t==='Deploy')return deploy()
 if(t==='Buy'&&live&&id()===5042&&!pool)return render('Circle')
 if(cfg.staticSite&&(!pool||(['Farm','Nesting'].includes(t)&&!rewards)))return panel('<h2>'+t+'</h2><p>No ANTVERSE '+(t==='Nesting'?'nesting vault':t==='Farm'?'reward vault':'native pool')+' deployed here. No deposits accepted.</p><button id=backBNB>Trade on BNB Chain</button>'),$('backBNB').onclick=()=>{$('network').value='56';$('network').onchange();render('Swap')}
 if(!pool)return panel('<h2>'+t+'</h2><p>'+(signer?'No verified pair configured here.':'Connect your wallet to load a configured pool.')+'</p>')
 if(t==='Limit')return orders()
 if(t==='Activity')return stats()
 if(t==='Farm'||t==='Nesting')return earn(t==='Nesting')
 if(t==='Buy')return buy()
 if(t==='Liquidity')return liquidity()
 swap(false)
}
function swap(sell){
 const [x,y,dx,dy,token]=sell?['ANTVERSE','USDC',ad,ud,ant]:['USDC','ANTVERSE',ud,ad,usd]
 panel('<div class=row><h2>Swap</h2><small>0.5% slippage</small></div><p>ANTVERSE / USDC · 0.30% pool fee + 0.05% ANTVERSE fee</p><section><small id=bal>You pay</small><div class=row><input aria-label="You pay" id=amount inputmode=decimal placeholder="0.00"><b>'+x+'</b></div></section><button id=flip aria-label="Reverse direction">⇅</button><section><small>You receive</small><div class=row><input aria-label="You receive" readonly id=out placeholder="0.00"><b>'+y+'</b></div></section><p id=min>Enter an amount to get a pool quote.</p>'+action('trade','Swap '+x)+'<p id=reb></p><button id=claim disabled>Claim rebate</button>')
 const reb=$('reb'),claim=$('claim')
 pool.credits(address).then(n=>{reb.textContent='Rebates · '+fmt(n,ad)+' ANTVERSE';claim.disabled=!n}).catch(e=>say(e.message))
 click('claim',async()=>{await send(pool.claim());swap(sell)})
 const bal=$('bal'),field=$('amount')
 token.balanceOf(address).then(n=>bal.textContent='You pay · Balance '+fmt(n,dx)).catch(e=>say(e.message))
 let quote,version=0
 $('trade').disabled=true
 $('flip').onclick=()=>swap(!sell)
 field.oninput=async()=>{
 const v=++version
 $('trade').disabled=true;$('out').value='';$('min').textContent='Checking…'
 try{
 const n=parse(val('amount'),dx),[[q,fee,rebate],r]=await Promise.all([pool.preview(sell,n),sell?pool.a():pool.b()]),m=minimum(q)
 if(v!==version||field!==$('amount'))return
 $('out').value=fmt(q,dy);$('min').textContent='Minimum received '+fmt(m,dy)+' '+y+' · Price impact excluding fee '+pct((sell?n-fee:n)*997n,r*1000n+(sell?n-fee:n)*997n)+' · Fee '+fmt(fee,ad)+' ANTVERSE · Claimable rebate '+fmt(rebate,ad)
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
 if(live&&id()===5042){
  $('destination').insertAdjacentHTML('afterend',action('fiat','Fund USDC on Arc'))
  $('fiat').onclick=()=>render('Circle')
 }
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
function shop(offset=0n){
 
 if(!market)return panel('<h2>NFT Marketplace</h2><p>Select a network above and connect your wallet. Only configured collections can accept payment.</p>')
 const chain=id(),collection=market,buyer=address
 panel('<h2>NFT Marketplace</h2><p>Pay and mint on '+(ids[chain]||'Local EVM')+'. Each purchase mints one edition to your connected wallet. Supply is local to this network.</p><div id=cards>Loading editions…</div>')
 const cards=$('cards')
 async function load(){
  const count=await collection.items()
  cards.textContent=count?'':'No listings yet.'
  const start=count-offset
  for(let i=start;i>0n&&i>start-12n;i--){
   const item=await collection.listings(i)
   const card=document.createElement('section'),title=document.createElement('b'),info=document.createElement('p'),btn=document.createElement('button')
   let name='Edition '+i
   if(item.uri.startsWith('data:application/json;base64,')){
    try{
     const bytes=Uint8Array.from(atob(item.uri.split(',')[1]),c=>c.charCodeAt(0))
     const data=JSON.parse(new TextDecoder().decode(bytes))
     name=String(data.name||name)
     if(/^data:image\/svg\+xml;base64,[a-zA-Z0-9+/=]+$/.test(data.image)||/^https:\/\//.test(data.image)||/^ipfs:\/\//.test(data.image)){
      const img=new Image()
      img.loading='lazy';img.referrerPolicy='no-referrer';img.style='width:100%;max-height:260px;object-fit:contain;display:block;margin-bottom:12px'
      img.src=data.image.replace(/^ipfs:\/\//,'https://ipfs.io/ipfs/')
      img.alt=name;card.append(img)
     }
    }catch{}
   }
   title.textContent='#'+i+' · '+name
   const stable=dep().usd&&getAddress(dep().usd)===item.asset
   const isAnt=dep().ant&&getAddress(dep().ant)===item.asset
   const enabled=stable||isAnt
   const payment=contract('DemoToken',item.asset)
   const price=enabled?fmt(item.price,Number(await payment.decimals()))+' '+(stable?'USDC':'ANTVERSE'):'Unknown currency'
   info.textContent=price+' · '+item.remaining+' available'
   btn.className='primary';btn.disabled=!enabled||!item.remaining
   btn.textContent=!item.remaining?'Sold out':enabled?'Pay and mint':'Unsupported asset'
   btn.onclick=()=>run(async()=>{
    async function check(){
     if(live&&(Number(await window.ethereum.request({method:'eth_chainId'}))!==chain||
       getAddress((await window.ethereum.request({method:'eth_accounts'}))[0])!==buyer))throw Error('Network or account changed. Reconnect.')
     if(!(await collection.listings(i)).remaining)throw Error('Sold out')
    }
    await check()
    if(await payment.balanceOf(buyer)<item.price)throw Error('Insufficient '+(stable?'USDC':'ANTVERSE')+' on the selected network')
    confirmTx(['Buy '+name+' (#'+i+') for '+price+' on '+ids[chain]+'?','Collection '+collection.target,'Receive at '+buyer,'Pay treasury '+item.treasury,'Approval may remain if mint fails. Gas is extra.'].join('\n'))
    if(await payment.allowance(buyer,collection.target)<item.price)await send(payment.approve(collection.target,item.price))
    await check()
    const r=await send(collection.buy(i,item.asset,item.price,deadline()))
    const e=r.logs.find(l=>getAddress(l.address)===getAddress(collection.target)&&l.fragment?.name==='Purchased')
    say('Purchased NFT #'+e.args.tokenId+' · '+r.hash)
    shop(offset)
   })
   card.append(title,info,btn);cards.append(card)
  }
  for(const [label,next] of [['Newer',offset-12n],['Older',offset+12n]]){
   if(next>=0n&&next<count){const button=document.createElement('button');button.textContent=label;button.onclick=()=>shop(next);cards.append(button)}
  }
 }
 load().catch(e=>cards.textContent=e.shortMessage||e.message)
}

function stats(){
 panel('<h2>Pool activity</h2><p>ANTVERSE / USDC · On-chain fills only · UTC</p><div id=history>Reading trades…</div>')
 const dest=$('history')
 async function read(){
  const latest=await signer.provider.getBlock('latest'),day=Math.floor(latest.timestamp/86400)
  const [x,y,records]=await Promise.all([pool.a(),pool.b(),Promise.all(Array.from({length:7},(_,i)=>pool.daysUTC(day-i)))])
  const max=records.reduce((best,d)=>d.volume>best?d.volume:best,1n)
  const total=records.reduce((sum,d)=>sum+d.volume,0n)
  dest.innerHTML='<section><small>Today · USDC volume</small><h2>'+fmt(records[0].volume,ud)+'</h2><p>'+records[0].trades+' trades · '+fmt(total,ud)+' USDC this week</p></section><section><small>Daily USDC volume</small>'+records.map((d,i)=>'<div class=bar><span>'+new Date((day-i)*86400000).toISOString().slice(5,10)+'</span><meter min=0 max=1000 value="'+Number(d.volume*1000n/max)+'"></meter><span>'+fmt(d.volume,ud)+'</span></div>').join('')+'</section><p>Today’s maker fees retained · '+fmt(records[0].makerFees,ad)+' ANTVERSE<br>Trader rebates · '+fmt(records[0].rebates,ad)+' ANTVERSE<br>Pool reserves · '+fmt(x,ad)+' ANTVERSE / '+fmt(y,ud)+' USDC</p>'
 }
 read().catch(e=>say(e.message))
}
function orders(){
 panel('<h2>Limit orders</h2><p>Escrow your input until the order fills or you cancel it. Anyone can trigger a full fill when the pool meets the minimum. Expired orders need cancellation to return funds.</p><select id=side><option value=sell>Sell ANTVERSE for USDC</option><option value=buy>Buy ANTVERSE with USDC</option></select>'+input('size','Pay')+input('floor','Receive at least')+'<select id=duration><option value=3600>1 hour</option><option value=86400>1 day</option><option value=604800>7 days</option></select>'+action('place','Review limit order')+'<h3>Recent orders</h3><div id=book></div>'+input('order','Look up order ID')+action('lookup','Show order'))
 const book=$('book')
 click('place',async()=>{
  const sell=val('side')==='sell',n=parse(val('size'),sell?ad:ud),m=parse(val('floor'),sell?ud:ad)
  if(n<=0n||m<=0n)throw Error('Enter two positive amounts')
  const expiry=(await signer.provider.getBlock('latest')).timestamp+Number(val('duration'))
  confirmTx('Lock '+val('size')+(sell?' ANTVERSE':' USDC')+' for a minimum of '+val('floor')+(sell?' USDC':' ANTVERSE')+'?')
  await approve(sell?ant:usd,n);const r=await send(pool.place(sell,n,m,expiry))
  say('Order #'+r.logs.find(l=>l.fragment?.name==='Placed').args.id+' placed · '+r.hash);orders()
 })
 async function show(i){
  const o=await pool.orders(i)
  if(!o.amount)return false
  const card=document.createElement('section'),own=o.trader===address
  card.innerHTML='<b>#'+i+(own?' · Yours':'')+'</b><p>'+fmt(o.amount,o.sell?ad:ud)+(o.sell?' ANTVERSE':' USDC')+' → minimum '+fmt(o.minimum,o.sell?ud:ad)+(o.sell?' USDC':' ANTVERSE')+'<br>Expires '+new Date(Number(o.expiry)*1000).toLocaleString()+'</p>'
  for(const method of own?['fill','cancel']:['fill']){
   const b=document.createElement('button')
   b.textContent=method==='fill'?'Trigger fill':'Cancel and refund'
   b.onclick=()=>run(async()=>{
    confirmTx(method+' order #'+i+'? The order owner receives the assets. You pay gas.')
    await send(pool[method](i));orders()
   })
   card.append(b)
  }
  book.append(card);return true
 }
 pool.orderCount().then(async n=>{
  if(!n)book.textContent='No orders yet.'
  for(let i=n;i>0n&&i>n-8n;i--)await show(i)
  if(!book.childElementCount)book.textContent='No recent open orders.'
 }).catch(e=>say(e.message))
 click('lookup',async()=>{book.replaceChildren();if(!await show(BigInt(val('order'))))book.textContent='No open order with that ID.'})
}
// Reward accrual may write additional storage if the next block advances time.
async function rewardCall(method,...args){
 const call=rewards[method],gas=await call.estimateGas(...args)
 return send(call(...args,{gasLimit:gas+100000n}))
}
function earn(nft){
 const title=nft?'NFT nesting':'LP farm'
 if(!rewards)return panel('<h2>'+title+'</h2><p>No reward vault configured for this network.</p>')
 panel('<h2>'+title+'</h2><section id=earned>Reading rewards…</section>'+action('harvest','Claim ANTVERSE')+(nft?'<p>Pair two paid editions in escrow. Both stay in the vault until you release them. Each pair earns one share. Select a pair to release it, or enter two owned token IDs to nest.</p><div id=pairs></div>'+input('parent','Parent token ID')+input('child','Child token ID')+action('nest','Approve both and nest')+action('release','Release pair by parent ID'):'<p>Staked LP tokens earn a proportional share of the LP stream. Withdraw at any time.</p>'+input('stakeN','LP amount')+action('stake','Stake LP')+action('withdraw','Withdraw LP'))+'<p id=period></p>')
 const earned=$('earned'),period=$('period')
 Promise.all([rewards.stakes(nft,address),rewards.pending(nft,address),rewards.streams(nft),rewards.finish(),pool.balanceOf(address)]).then(([p,n,s,end,available])=>{
  earned.innerHTML='<small>Claimable ANTVERSE</small><h2>'+fmt(n,ad)+'</h2><p>'+(nft?p.units+' nested pairs':fmt(p.units,18)+' LP staked · '+fmt(available,18)+' LP available')+' · '+pct(p.units,s.total)+' of stream</p>'
  period.textContent=end?'Scheduled rate for all participants · '+fmt(s.rate*86400n,ad)+' ANTVERSE/day through '+new Date(Number(end)*1000).toLocaleString():'Unfunded · deposits disabled'
 }).catch(e=>say(e.message))
 if(nft){
  const vault=rewards,wallet=address,box=$('pairs')
  async function pairs(start){
   const total=(await vault.stakes(true,wallet)).units
   box.replaceChildren()
   for(let i=start;i<total&&i<start+10n;i++){
    const a=await vault.parents(wallet,i),b=await vault.child(a)
    const button=document.createElement('button')
    button.textContent='Parent #'+a+' · Child #'+b
    button.onclick=()=>{$('parent').value=a;$('child').value=b}
    box.append(button)
   }
   for(const [label,next] of [['Previous',start-10n],['Next',start+10n]])if(next>=0n&&next<total){
    const btn=document.createElement('button');btn.textContent=label;btn.onclick=()=>pairs(next).catch(e=>say(e.message));box.append(btn)
   }
  }
  pairs(0n).catch(e=>say(e.message))
 }
 click('harvest',async()=>{await rewardCall('harvest',nft);earn(nft)})
 if(nft){
  click('nest',async()=>{
   const a=BigInt(val('parent')),b=BigInt(val('child'))
   if(a===b||await market.ownerOf(a)!==address||await market.ownerOf(b)!==address)throw Error('Choose two distinct editions you own')
   confirmTx('Escrow NFTs #'+a+' and #'+b+' in '+rewards.target+'? Individual approvals may remain if nesting fails.')
   for(const n of [a,b])if(await market.getApproved(n)!==rewards.target)await send(market.approve(rewards.target,n))
   await rewardCall('nest',a,b);earn(true)
  })
  click('release',async()=>{await rewardCall('unnest',BigInt(val('parent')));earn(true)})
 }else{
  for(const method of ['stake','withdraw'])click(method,async()=>{
   const n=parse(val('stakeN'),18)
   if(n<=0n)throw Error('Enter a positive amount')
   confirmTx(method+' '+val('stakeN')+' LP at '+rewards.target+'?')
   if(method==='stake'&&await pool.allowance(address,rewards.target)<n)await send(pool.approve(rewards.target,n))
   await rewardCall(method,n);earn(false)
  })
 }
}
function designer(){
 $('image').parentElement.insertAdjacentHTML('afterend','<section><div class=row><label>Artwork <select id=shape><option>Orbit</option><option>Crystal</option><option>Bloom</option></select></label><label>Accent <input type=color id=tint value="#55edcf"></label></div><img alt="Artwork preview" id=art><button id=useArt>Use generated artwork</button></section>')
 function preview(){
  const tint=val('tint')
  const motif=val('shape')==='Orbit'?'<circle r="60" fill="url(#g)"/><ellipse rx="121" ry="31" transform="rotate(-28)"/>':val('shape')==='Crystal'?'<path fill="url(#g)" d="M0 -115 80 -12 0 110 -80 -12Z"/><path d="M0 -115 30 -12 0 110 -30 -12Z M-80 -12H80"/>':Array.from({length:9},(_,i)=>'<ellipse rx="100" ry="29" transform="rotate('+i*20+')"/>').join('')
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -150 300 300"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="'+tint+'"/><stop offset="1" stop-color="#6241c9"/></linearGradient></defs><rect x="-150" y="-150" width="300" height="300" fill="#0c1021"/><g stroke="'+tint+'" stroke-width="2" fill="none"><circle r="132" opacity=".4" stroke-dasharray="2 6"/>'+motif+'</g></svg>'
  $('art').src='data:image/svg+xml;base64,'+btoa(svg)
 }
 $('shape').onchange=$('tint').oninput=preview;preview()
 $('useArt').onclick=()=>{$('image').value=$('art').src;say('Selected artwork will be embedded in the metadata.')}
}

function nft(){
 panel('<h2>Create NFT</h2><p>ERC-721 · Prepare metadata for an edition. The buyer receives one NFT per purchase.</p>'+input('title','Name','Galaxy 01')+input('image','Artwork URI','ipfs://… or https://…')+'<label>Category <select id=kind>'+['Galaxy','Character','BMJewels','Potion'].map(k=>'<option>'+k+'</option>').join('')+'</select></label><p><textarea id=desc placeholder="Description"></textarea></p>'+action('save','Download metadata')+action('mint',studio?'Mint NFT':'Collection unavailable'))
 designer()
 if(live)$('mint').remove()
 if(market){
  $('panel').insertAdjacentHTML('beforeend','<h3>List a paid edition</h3><p>Collection owner only. Prices and stock apply to the selected network.</p><select id=currency><option value=usd>USDC</option><option value=ant>ANTVERSE</option></select>'+input('price','Unit price')+input('stock','Editions')+input('treasury','Payment recipient','0x…')+action('list',live?'Prepare listing':'Publish listing'))
  click('list',async()=>{
   const admin=await market.owner()
   const asset=getAddress(dep()[val('currency')]),payee=getAddress(val('treasury'))
   const cost=parse(val('price'),Number(await contract('DemoToken',asset).decimals()))
   const uri='data:application/json;base64,'+btoa(String.fromCharCode(...new TextEncoder().encode(metadata())))
   if(cost<=0n||BigInt(val('stock'))<=0n||uri.length>4096)throw Error('Check price, quantity and metadata size')
   if(admin!==address){
    const data=market.interface.encodeFunctionData('list',[asset,payee,cost,BigInt(val('stock')),uri])
    const payload={chainId:id(),owner:admin,to:market.target,value:'0',currency:asset,treasury:payee,rawPrice:String(cost),quantity:val('stock'),data}
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}))
    link.download='unsigned-listing-'+id()+'.json';link.click()
    say('Unsigned call exported. Verify terms and submit from the owner multisig.');return
   }
   confirmTx('List '+val('stock')+' editions at '+val('price')+' '+$('currency').selectedOptions[0].text+' each on '+ids[id()]+' for '+payee+'?')
   await send(market.list(asset,payee,cost,BigInt(val('stock')),uri));render('Market')
  })
 }
 function metadata(){
 const name=val('title'),image=val('image')
 if(!name||image!==$('art').src&&!/^((ipfs|https):\/\/)\S+$/.test(image))throw Error('Enter name and artwork URL')
 return JSON.stringify({name,image,description:val('desc'),attributes:[{trait_type:'Category',value:val('kind')}]})
 }
 click('save',()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([metadata()],{type:'application/json'}));a.download='metadata.json';a.click()})
 if(live){
  if(cfg.staticSite&&[1,56,137,5042,42161,43114,8453,10].includes(id())){
   $('panel').insertAdjacentHTML('beforeend','<section><b>Independent ERC-721</b><p>Deploy a new public Studio contract and mint to your wallet. Two gas fees. This is separate from official paid editions. Anyone can mint to this collection. Metadata is public and permanent.</p>'+action('own',signer?'Review deployment and mint':'Connect wallet')+'<div id=receipt></div></section>')
   let personal
   click('own',async()=>{
    if(!signer)return connect()
    const uri='data:application/json;base64,'+btoa(String.fromCharCode(...new TextEncoder().encode(metadata())))
    if(uri.length>4096)throw Error('Shorten metadata to fit the collection.')
    const chain=id(),check=()=>verifyUser(signer,chain)
    await check()
    if(!personal){
     confirmTx('Deploy an independent public ERC-721 Studio on '+ids[chain]+'? You pay gas even if you later cancel minting.')
     await check()
     personal=await new ContractFactory(C.Studio.abi,C.Studio.bytecode,signer).deploy()
     $('receipt').textContent='Studio '+personal.target
     await personal.waitForDeployment()
     $('own').textContent='Mint in this Studio'
    }
    confirmTx('Mint '+val('title')+' on '+ids[chain]+' at '+personal.target+' to '+address+'?')
    await check()
    if(await signer.provider.getCode(personal.target)==='0x')throw Error('Studio deployment not confirmed')
    const receipt=await send(personal.create(uri))
    $('receipt').textContent='Studio '+personal.target+' · NFT #'+receipt.logs.find(l=>l.fragment?.name==='Transfer').args[2]
   })
  }
  return
 }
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
 $('panel').insertAdjacentHTML('beforeend','<hr><h3>CCTP mainnet lookup</h3><p>Source and destination follow the selectors above. Protocol fees exclude gas and additional service charges.</p><button id=fees>Check USDC fees</button>'+input('burnHash','Source EVM transaction hash','0x…')+'<button id=track>Track attestation</button><pre id=lookupResult></pre>')
 const domain=key=>chains.find(c=>c.chain===val(key))?.cctp?.domain
 for(const key of ['fees','track'])click(key,async()=>{
  const track=key==='track'
  if(track&&!/^0x[0-9a-fA-F]{64}$/.test(val('burnHash')))throw Error('Enter a source EVM transaction hash')
  const request={source:domain('from'),...(track?{hash:val('burnHash')}:{destination:domain('to')})}
  const response=cfg.staticSite?await fetch('https://iris-api.circle.com/v2/'+(track?'messages/'+request.source+'?transactionHash='+request.hash:'burn/USDC/fees/'+request.source+'/'+request.destination)):await fetch('/cctp',{method:'POST',headers:{'X-ANTVERSE':'local','Content-Type':'application/json'},body:JSON.stringify(request)})
  if(!response.ok)throw Error('Check the CCTP route or transaction hash')
  const data=await response.json(),rows=cfg.staticSite&&track?data.messages.map(({status,eventNonce,delayReason})=>({status,eventNonce,delayReason})):data
  $('lookupResult').textContent=rows.length?json(rows):'No results yet.'
 })
 $('from').value='Ethereum';$('to').value='Arc';$('estimate').disabled=!live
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
 const allowed=[1,137,5042,42161,43114,8453,10].includes(id())
 panel('<h2>Deploy contracts</h2><p>Real gas costs. Use only after independent review. Save each address in deployments.json. No automatic minting or funding.</p>'+(allowed?action('collection','Review paid NFT deployment'):'')+(allowed?action('token','Review CREATE2 deployment'):(id()===56?input('op','Operator multisig','0x…')+action('vaultBtn','Deploy BNB vault'):''))+(dep().ant&&id()!==56?action('pair','Deploy empty pool'):'')+(dep().market&&dep().pool?input('budget','30-day ANTVERSE budget')+action('vaultFarm','Deploy rewards vault'):'')+(dep().pool?action('createLPVault','Deploy LP vault'):'')+(rewards?action('sponsor','Fund or settle rewards'):''))
 async function create(name,...args){
 if(!signer||Number((await signer.provider.getNetwork()).chainId)!==id())throw Error('Connect the selected chain first')
 confirmTx('Deploy '+name+' on '+ids[id()]+'?\n'+args.join('\n'))
 const c=await new ContractFactory(C[name].abi,C[name].bytecode,signer).deploy(...args)
 say('Pending '+c.deploymentTransaction().hash)
 await c.waitForDeployment();say(name+' deployed at '+c.target+' · Save this address before leaving.')
 }
 if(allowed)click('collection',async()=>{
 const p=cfg.plan
 if(!p||!signer)throw Error('Connect and configure plan.json first')
 const rpc=signer.provider,n=p.collection
 if(Number((await rpc.getNetwork()).chainId)!==id()||!p.targets.includes(id())||await rpc.getCode(p.factory)!==p.runtime)throw Error('Network or factory mismatch')
 if(await rpc.getCode(p.operator)==='0x')throw Error('Missing admin multisig')
 if(await rpc.getCode(n.address)!=='0x'||await rpc.getTransactionCount(n.address))throw Error('Address occupied')
 const tx={to:p.factory,data:n.calldata}
 confirmTx(['Deploy paid NFT collection on '+ids[id()],n.address,'Owner '+p.operator,'Estimated gas units '+await signer.estimateGas(tx)].join('\n'))
 await send(signer.sendTransaction(tx))
 if(await contract('Marketplace',n.address).owner()!==getAddress(p.operator))throw Error('Verify owner manually')
 say('Verified collection owner at '+n.address)
 })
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
 if($('vaultFarm'))click('vaultFarm',()=>create('Rewards',dep().pool,dep().market,parse(val('budget'),ad)))
 if($('sponsor'))click('sponsor',async()=>{
  if(await rewards.funded()){
   if(BigInt((await signer.provider.getBlock('latest')).timestamp)<await rewards.finish())throw Error('Already funded. Settlement available after expiry.')
   confirmTx('Send idle rewards back to the original sponsor '+await rewards.sponsor()+'?')
   await rewardCall('settle');return
  }
  const n=await rewards.requiredFunding()
  confirmTx('Sponsor '+fmt(n,ad)+' ANTVERSE for 30 days at '+rewards.target+'? After expiry, idle allocations can be returned to this wallet.')
  await send(ant.approve(rewards.target,n));await send(rewards.fund())
 })
 if($('createLPVault'))click('createLPVault',()=>create('LPVault',dep().pool))
 if($('pair'))click('pair',()=>create('ExchangeV2',getAddress(dep().ant),getAddress(cfg.networks[ids[id()]])))
}
let category='All',query='',picked=null,destination=1
function gallery(){
 const item=catalog.find(x=>x.key===picked)
 if(item)return checkout(item)
 const cats=['All','Character','Galaxy','BMJewels','Potion','DOT-X','Music','Epic','Art']
 panel('<div class=tag>BMVERSE / DIGITAL EDITIONS</div><div class=row><h2>ANTVERSE Market</h2><input id=searchArt type=search placeholder="Find an asset" aria-label="Search assets"></div><div class=filters>'+cats.map(c=>'<button class="'+(category===c?'selected':'')+'">'+c+'</button>').join('')+'</div><p id=resultCount></p><div class=tiles></div>')
 const search=$('searchArt')
 search.value=query
 function paint(){
  const items=catalog.filter(i=>(category==='All'||category===i.category)&&(i.name+' '+i.key).toLowerCase().includes(query.toLowerCase())).sort((x,y)=>Number(!!y.image)-Number(!!x.image))
  $('resultCount').textContent=items.length+' assets · Preview catalog · Select an asset to review mint networks'
  document.querySelector('.tiles').innerHTML=items.map(i=>'<button data-art="'+i.key+'">'+(i.image?'<img loading=lazy src="'+i.image+'" alt="">':'<span class=placeholder>Artwork pending</span>')+'<small>'+i.category+' · '+i.key+'</small><b>'+i.name+'</b><strong>'+label(i)+'</strong></button>').join('')||'<p>No matching assets</p>'
  for(const b of document.querySelectorAll('[data-art]'))b.onclick=()=>{picked=b.dataset.art;gallery();$('panel').scrollIntoView()}
 }
 for(const b of document.querySelectorAll('.filters button'))b.onclick=()=>{category=b.textContent;gallery()}
 search.oninput=()=>{query=search.value;paint()}
 paint()
}
function checkout(i){
 const chain=destination,d=cfg.deployments[chain],index=d?.items?.[i.key]
 const ready=!!(i.image&&d?.market&&d.treasury&&index&&(eth(i)?d.weth:d.usd))
 panel('<button id=backArt>← Collection</button><div class=checkout><div>'+(i.image?'<img src="'+i.image+'" alt="">':'<span class=placeholder>Artwork pending</span>')+'</div><div><small>'+i.category+' · '+i.key+'</small><h2>'+i.name+'</h2><strong>'+label(i)+'</strong><p>'+(eth(i)?'Pay the displayed amount in WETH (wrapped ETH).':'Payment in USDC.')+' Network gas is extra.</p><label>Mint network<select id=mintChain>'+networks.map(k=>'<option value="'+k+'">'+ids[k]+'</option>').join('')+'</select></label><p>Pay and receive one edition on '+ids[chain]+'. Editions on other networks have separate supplies.</p>'+(ready?action('checkout',signer&&id()===chain?'Review purchase':'Connect on '+ids[chain]):'<p class=notice>'+(i.image?'Minting unavailable on '+ids[chain]+'. No verified listing.':'Artwork pending. Minting disabled.')+'</p>')+'</div></div>')
 $('backArt').onclick=()=>{picked=null;gallery()}
 $('mintChain').value=chain
 $('mintChain').onchange=()=>{destination=Number(val('mintChain'));gallery()}
 if(!ready)return
 click('checkout',async()=>{
  if(!signer||id()!==chain){
   $('network').value=chain
   $('network').onchange()
   await connect()
   return
  }
  const t=terms(i,d),payment=contract('DemoToken',t.asset)
  const check=async()=>{
   await verifyUser(signer,chain)
   if(!market||market.target!==getAddress(d.market)||Number(await payment.decimals())!==(eth(i)?18:6))throw Error('Wrong market or currency')
   verifyListing(await market.listings(index),t)
   if(await payment.balanceOf(address)<t.price)throw Error('Insufficient '+t.currency)
  }
  await check()
  const details=i.name+' · '+ids[chain]+' · '+i.price+' '+t.currency+' ('+t.asset+')\nCollection '+market.target+'\nTreasury '+t.treasury+'\nRecipient '+address
  if(await payment.allowance(address,market.target)<t.price){
   confirmTx('Approve this amount? Approval may remain if minting fails.\n'+details)
   await check()
   await send(payment.approve(market.target,t.price))
  }
  const args=[index,t.asset,t.price,deadline()]
  await check()
  await market.buy.staticCall(...args)
  confirmTx('Pay and mint one edition? Gas extra.\n'+details)
  await check()
  await send(market.buy(...args))
 })
}
function lpVault(){
 panel('<h2>LP Vault</h2><p>Deposit ANTVERSE / USDC pool tokens for vault shares. Redeem shares for LP tokens, then remove liquidity in Liquidity. Trading fees stay in the pool. No additional yield or lock period.</p><div id=balances></div>'+(dep().lpVault&&pool?input('units','Amount')+action('enter','Deposit LP')+action('exit','Redeem shares'):'<p class=notice>'+(dep().lpVault?'Connect to load balances.':'No LP vault deployed on '+ids[id()]+'. PancakeSwap V3 positions are NFTs and cannot be deposited here.')+'</p>'))
 if(!pool||!dep().lpVault)return
 const v=contract('LPVault',dep().lpVault),el=$('balances')
 async function refresh(){
  if(live)await verifyUser(signer,id())
  if(await v.asset()!==pool.target)throw Error('Wrong vault asset')
  el.textContent=fmt(await pool.balanceOf(address),18)+' LP · '+fmt(await v.balanceOf(address),24)+' avLP'
 }
 refresh().catch(e=>el.textContent=e.message)
 for(const op of ['enter','exit'])click(op,async()=>{
  await refresh()
  const add=op==='enter',n=parse(val('units'),add?18:24)
  if(n<=0n)throw Error('Enter a positive amount')
  const min=minimum(add?await v.previewDeposit(n):await v.previewRedeem(n))
  if(add&&await pool.allowance(address,v.target)<n){
   confirmTx('Approve '+val('units')+' LP for '+v.target+'?')
   await send(pool.approve(v.target,n))
  }
  confirmTx(op+' '+val('units')+(add?' LP':' shares')+' for at least '+fmt(min,add?24:18)+(add?' shares':' LP')+' at '+v.target+'?')
  await refresh()
  await v[op].staticCall(n,min)
  await send(v[op](n,min))
  await refresh()
 })
}
const pieces=[['queen_berenice','Queen Berenice'],['origin_ring','Origin Ring'],['anton-portrait','Anton'],['magical_potion','Magical Potion'],['dotx_universe_hand','Universe Hand']]
if(cfg.staticSite){
 document.querySelector('.artrow').innerHTML=pieces.map(([key,name],i)=>'<button data-go="Market" data-idx="'+i+'"><img alt="" src="/platform/assets/nfts/'+key+'.webp">'+name+'</button>').join('')
 const initial=location.pathname.includes('/market/')?'Market':tabs.find(t=>encodeURIComponent(t)===location.hash.slice(1))
 if(initial)page=initial
 document.querySelectorAll('[data-go]').forEach(el=>el.onclick=()=>{if(!busy){say('');picked=el.dataset.idx?catalog.find(i=>i.image.endsWith('/'+pieces[el.dataset.idx][0]+'.webp'))?.key:null;render(el.dataset.go);$('tabs').scrollIntoView()}})
}
if(live)render(page);else await run(connect)
