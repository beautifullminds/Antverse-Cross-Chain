import {AppKit} from '@circle-fin/app-kit'
import {createEthersAdapterFromProvider} from '@circle-fin/adapter-ethers-v6'
import {parseUnits,getAddress,ZeroAddress} from 'ethers'
import {arc,assets,balances} from './arc.mjs'
let widget,instance
export function cleanup(){widget?.close();widget=undefined}
const json=value=>JSON.stringify(value,(_,v)=>typeof v==='bigint'?String(v):v,2)
export function services({cfg,connected,address,panel,click,action,input,say,review,bridge,goSwap,selectArc}){
 const $=id=>document.getElementById(id),value=id=>$(id).value.trim()
 const rpc=(method,params)=>window.ethereum.request({method,params})
 const kit=()=>instance??=new AppKit()
 async function verify(){
  if(!connected||Number(await rpc('eth_chainId',[]))!==5042||getAddress((await rpc('eth_accounts',[]))[0])!==address)throw Error('Reconnect the selected Arc wallet')
 }
 panel('<h2>Circle &amp; Arc</h2><p>Arc Mainnet · 5042 · <a target="_blank" rel="noreferrer" href="https://explorer.arc.io">Explorer ↗</a></p><section id=overview></section><section><b>Circle API access</b><p id=access></p><button id=check>Check services</button></section><section><b>Arc Mainnet markets</b><p>Read-only market data · Rates vary and may change.</p><button id=discover>Load vaults and loans</button><div id=markets></div></section><div id=tools></div><pre id=output></pre>')
 $('access').textContent=cfg.circle
 const result=$('output')
 if(cfg.staticSite)$('check').hidden=true
 click('check',async()=>{
  const r=await fetch('/services',{method:'POST',headers:{'X-ANTVERSE':'local'}})
  if(!r.ok)throw Error('Service check unavailable')
  const flags=await r.json()
  $('access').innerText=Object.entries(flags).map(([k,v])=>k+' · '+v).join('\n')
 })
 click('discover',async()=>{
  const box=$('markets')
  const response=cfg.staticSite?null:await fetch('/arc-markets',{method:'POST',headers:{'X-ANTVERSE':'local'}})
  if(response&&!response.ok)throw Error('Arc discovery unavailable')
  const {vaults,markets}=response?await response.json():await publicMarkets(kit())
  box.replaceChildren()
  for(const [title,items] of [['Earn vaults',vaults],['Borrow markets',markets]]){
   const heading=document.createElement('h3')
   heading.textContent=title+' · '+(items?.length??'Unavailable')
   box.append(heading)
   for(const row of items||[]){
    const entry=document.createElement('details'),summary=document.createElement('summary')
    const rate=row.currentApy??row.borrowApy
    summary.textContent=(row.name||row.collateral+' collateral → '+row.loan)+' · '+(Number.isFinite(rate)?(rate*100).toFixed(2)+'% APY':'Rate unavailable')
    entry.append(summary,(row.vaultAddress||row.marketId)+' · '+(row.asOf||row.refreshedAt||'Time unavailable'))
    box.append(entry)
   }
  }
 })
 if(!connected){
  $('overview').textContent=cfg.live?'Connect Arc to view balances, pay, exchange tokens and check Gateway.':'Local simulation · Arc mainnet wallet operations are disabled.'
  if(cfg.live){$('tools').innerHTML=action('connectArc','Connect Arc Mainnet');click('connectArc',selectArc)}
  return
 }
 $('overview').innerHTML='<b id=wallet></b><p id=assetInfo>Reading wallet…</p><button id=refresh>Refresh balances</button>'
 $('wallet').textContent=address
 $('tools').innerHTML='<section><b>Fund Arc</b><p>Fiat purchases deliver USDC. Check your wallet before swapping. Leave USDC for gas.</p>'+action('fund','Buy USDC on Arc')+'<div id=widget></div><p id=funding></p><div class=row><button id=bridgeArc>Bridge USDC</button><button id=go>Swap for ANTVERSE</button></div></section><section><b>Arc payment or exchange</b><p><select id=operation><option value=send>Send to wallet</option><option value=swap>Exchange USDC / EURC</option></select> <select id=asset><option>USDC</option><option>EURC</option></select></p>'+input('amountArc','Amount')+input('recipient','Recipient','0x…')+action('quoteArc','Review amount and fees')+'</section><section><b>Explore Circle services</b><p>Read-only queries. Results depend on provider access.</p><div class=row><button id=unified>Gateway balances</button><button id=earn>Earn vaults</button><button id=borrow>Borrow markets</button><button id=loans>My loans</button></div></section>'
 const info=$('assetInfo')
 async function refresh(){
  await verify()
  const b=await balances(rpc,address)
  info.innerText=Object.entries(b.tokens).map(([k,v])=>k+' · '+v).join('\n')+'\nGas price · '+b.gas+' gwei\nNative USDC and ERC-20 USDC share one balance.'
 }
 click('refresh',refresh)
 refresh().catch(e=>info.textContent=e.message)
 $('bridgeArc').onclick=bridge
 $('go').onclick=goSwap
 $('operation').onchange=()=>{$('recipient').parentElement.hidden=value('operation')==='swap'}
 if(!cfg.onramp){
  $('fund').disabled=true
  $('funding').innerHTML='Embedded session unavailable · <a target="_blank" rel="noreferrer" href="https://portal.arc.io/deposit/fiat">Open Arc Portal ↗</a>'
 }
 click('fund',async()=>{
  await verify()
  cleanup()
  const container=$('widget'),status=$('funding')
  const response=await fetch('/onramp',{method:'POST',headers:{'content-type':'application/json','X-ANTVERSE':'local'},body:JSON.stringify({address})})
  if(!response.ok)throw Error('Session unavailable. Check the allowed wallet, API access and referrer domain.')
  const session=await response.json()
  await verify()
  if(!container.isConnected)return
  widget=kit().onramp.mountIframe({session,container,
   onDepositSubmitted:()=>status.textContent='Submitted. Waiting for wallet balance.',
   onDepositSettled:()=>{status.textContent='Provider reported settlement. Verify your wallet.';refresh().catch(()=>{})},
   onDepositNotCompleted:()=>status.textContent='Deposit incomplete.'})
 })
 for(const [key,fn] of Object.entries({
  unified:()=>kit().unifiedBalance.getBalances({token:'USDC',sources:{address}}),
  earn:()=>kit().earn.exploreVaults({chain:'Arc'}),
  borrow:()=>kit().borrow.exploreMarkets({chain:'Arc'}),
  loans:()=>kit().borrow.getLoans({chain:'Arc',walletAddress:address})
 }))click(key,async()=>{await verify();result.textContent='';result.textContent=json(await fn());result.scrollIntoView({block:'nearest'})})
 click('quoteArc',async()=>{
  await verify()
  const token=value('asset'),amount=value('amountArc'),swap=value('operation')==='swap'
  if(!Object.hasOwn(assets,token)||parseUnits(amount,6)<=0n)throw Error('Enter a positive amount')
  const to=swap?(token==='USDC'?'EURC':'USDC'):getAddress(value('recipient'))
  if(to===ZeroAddress)throw Error('Invalid recipient')
  const b=await balances(rpc,address)
  if(parseUnits(amount,6)>parseUnits(b.tokens[token],6)||token==='USDC'&&parseUnits(amount,6)===parseUnits(b.tokens.USDC,6))throw Error('Insufficient funds or no gas reserve')
  const adapter=await createEthersAdapterFromProvider({provider:window.ethereum})
  const from={chain:'Arc',adapter}
  const params=swap?{from,tokenIn:token,tokenOut:to,amountIn:amount}:{from,to,token,amount}
  const k=kit()
  const quote=swap?await k.estimateSwap(params):await k.estimateSend(params)
  result.textContent=json(quote)
  review((swap?'Exchange ':'Send ')+amount+' '+token+' on Arc to '+to+'?\n'+json(quote)+'\nReview final fees and amounts in your wallet.')
  await verify()
  const receipt=swap?await k.swap(params):await k.send(params)
  result.textContent=json(receipt)
  say('Check transaction status in the result and Arc explorer.')
  await refresh()
 })
}

async function publicMarkets(k){
 const [earn,borrow]=await Promise.allSettled([k.earn.exploreVaults({chain:'Arc'}),k.borrow.exploreMarkets({chain:'Arc'})])
 const data={
  vaults:earn.value?.vaults?.map(({name,asset,currentApy,asOf,vaultAddress})=>({name,asset,currentApy,asOf,vaultAddress}))??null,
  markets:borrow.value?.markets?.map(({collateralAsset,loanAsset,borrowApy,marketId,refreshedAt})=>({collateral:collateralAsset?.symbol,loan:loanAsset?.symbol,borrowApy,marketId,refreshedAt}))??null
 }
 return data
}
