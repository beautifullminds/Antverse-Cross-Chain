import {Contract,JsonRpcProvider,FetchRequest,formatUnits,parseUnits,getAddress} from 'ethers'
const token='0xf9fa938a18d73246298ef99c7d6d75dca7eb2a48', usdt='0x55d398326f99059ff775485246999027b3197955'
const pool='0x747b21a218382eae91d7479e51093a5a49ccc3dd',factory='0x0bfbcf9fa4f9c56b0f40a671ad40e0805a091865',quoter='0xb048bbc1ee6b733fffcfb9e9cef7375518e25997',router='0x1b81d678ffb9c0263b24a97847620c99d213eb14'
const $=k=>document.getElementById(k)
const asset=['function decimals() view returns(uint8)','function balanceOf(address) view returns(uint)','function allowance(address,address) view returns(uint)','function approve(address,uint) returns(bool)']
export async function verifyUser(signer,chain){
 const rpc=method=>window.ethereum.request({method})
 if(!signer||Number(await rpc('eth_chainId'))!==chain||getAddress((await rpc('eth_accounts'))[0])!==signer.address)throw Error('Reconnect your wallet to continue.')
}
export async function price(r,sell,raw){
 const [x,y]=sell?[token,usdt]:[usdt,token]
 const f=new Contract(factory,['function getPool(address,address,uint24) view returns(address)'],r)
 const [pair,dx,dy,blockTag]=await Promise.all([f.getPool(x,y,100),new Contract(x,asset,r).decimals(),new Contract(y,asset,r).decimals(),r.getBlockNumber()])
 if(pair.toLowerCase()!==pool||dx!==(sell?9n:18n)||dy!==(sell?18n:9n))throw Error('Pool or decimals mismatch')
 const amount=parseUnits(raw,dx)
 if(amount<=0n)throw Error('Use a positive amount')
 const q=new Contract(quoter,['function quoteExactInputSingle((address,address,uint256,uint24,uint160)) returns(uint256,uint160,uint32,uint256)'],r)
 const v3=new Contract(pool,['function slot0() view returns(uint160,int24,uint16,uint16,uint16,uint32,bool)'],r)
 const [before]=await v3.slot0({blockTag})
 const [out,after]=await q.quoteExactInputSingle.staticCall([x,y,amount,100,0],{blockTag})
 if(!before||after*1000n<before*985n||after*1000n>before*1015n)throw Error('Thin liquidity. Price movement exceeds the safety limit. Try a smaller amount.')
 const min=out*995n/1000n
 if(!min)throw Error('Insufficient liquidity')
 return {x,y,amount,dx,dy,blockTag,out,min,until:Math.floor(Date.now()/1000)+120}
}
export function bsc({signer,panel,click,send,say,confirmTx,connect},sell=false){
 const [a,b]=sell?['ANTv','USDT']:['USDT','ANTv']
 const chip=s=>'<b class="chip"><i>'+ (s==='USDT'?'₮':'A')+'</i>'+s+'</b>'
 panel('<div class=row><h2>Swap</h2><small>BNB Smart Chain</small></div><section><small>You pay</small><div class=row><input aria-label="You pay" inputmode=decimal placeholder="0.00" id=amount>'+chip(a)+'</div></section><button id=flip aria-label="Reverse direction">⇅</button><section><small>You receive</small><div class=row><input readonly aria-label="You receive" placeholder="0.00" id=out>'+chip(b)+'</div></section><p class=row><a href="https://bscscan.com/address/'+pool+'" target="_blank" rel="noreferrer">PancakeSwap V3 ↗</a><span>0.01% fee · 0.5% slippage</span></p><div id=min>Thin liquidity · Selling may be difficult. Gas is paid in BNB.</div><button class=primary id=trade>Get quote</button><button id=execute class=primary hidden>Review swap</button>')
 const field=$('amount'), info=$('min'),execute=$('execute')
 let quote
 $('flip').onclick=()=>bsc({signer,panel,click,send,say,confirmTx,connect},!sell)
 field.oninput=()=>{quote=null;execute.hidden=true;$('out').value='';info.textContent='Enter an amount and request a fresh quote.'}
 click('trade',async()=>{
  field.oninput()
  if(!/^\d+(\.\d+)?$/.test(field.value)||field.value.length>70)throw Error('Enter a positive decimal amount.')
  info.textContent='Reading pool…'
  let rpc
  try{
   if(signer)await verifyUser(signer,56)
   else{const req=new FetchRequest('https://bsc-rpc.publicnode.com');req.timeout=9000;rpc=new JsonRpcProvider(req,56,{staticNetwork:true,batchMaxCount:1})}
   quote=await price(signer?.provider||rpc,sell,field.value)
   $('out').value=formatUnits(quote.out,quote.dy)
   info.textContent='Minimum '+formatUnits(quote.min,quote.dy)+' '+b+' · Block '+quote.blockTag+' · Expires in 2 min · Reverse liquidity may be insufficient'
   execute.hidden=false
   execute.textContent=signer?'Review swap':'Connect wallet to trade'
  }catch(e){info.textContent='Quote unavailable. Check liquidity or connect a BNB wallet and retry.';throw e}
  finally{rpc?.destroy()}
 })
 click('execute',async()=>{
  if(!signer){const original=field.value;await connect();if(sell)$('flip').onclick();$('amount').value=original;return say('Wallet connected. Refresh the quote before reviewing.')}
  const {x,y,min,amount,dy,until}=quote
  const check=async()=>{await verifyUser(signer,56);if(Date.now()>=until*1000)throw Error('Quote expired. Refresh the quote.')}
  await check()
  const t=new Contract(x,asset,signer)
  if(await t.balanceOf(signer.address)<amount)throw Error('Insufficient '+a+' balance')
  const allowance=await t.allowance(signer.address,router)
  if(allowance<amount){
   confirmTx('Approve '+field.value+' '+a+' for PancakeSwap V3 on BNB Chain? '+router+'\nApproval can remain if the swap fails.')
   await check()
   await send(t.approve(router,amount))
  }
  const swap=new Contract(router,['function exactInputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160)) payable returns(uint256)'],signer)
  const params=[x,y,100,signer.address,until,amount,min,0]
  await check()
  await swap.exactInputSingle.staticCall(params)
  confirmTx('BNB Chain · Spend up to '+field.value+' '+a+' for at least '+formatUnits(min,dy)+' '+b+' to '+signer.address+'? Gas extra.')
  await check()
  await send(swap.exactInputSingle(params))
  field.oninput()
 })
}
