import {getAddress,formatUnits} from 'ethers'
export const arc={chainId:5042,chainName:'Arc Mainnet',rpcUrls:['https://rpc.mainnet.arc.io'],blockExplorerUrls:['https://explorer.arc.io'],nativeCurrency:{name:'USD Coin',symbol:'USDC',decimals:18}}
export const assets={
 USDC:['0x3600000000000000000000000000000000000000',6],
 EURC:['0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1',6],
 cirBTC:['0x171A4217b86A807A64eB94757Db6849fb4bDbAA0',8]
}
export async function switchArc(provider){
 const chainId='0x'+arc.chainId.toString(16)
 const change=()=>provider.request({method:'wallet_switchEthereumChain',params:[{chainId}]})
 try{await change()}catch(e){
  if(e.code!==4902)throw e
  await provider.request({method:'wallet_addEthereumChain',params:[{...arc,chainId}]})
  await change()
 }
 if(Number(await provider.request({method:'eth_chainId'}))!==arc.chainId)throw Error('Switch to Arc Mainnet')
}
export async function balances(rpc,wallet){
 const who=getAddress(wallet)
 if(Number(await rpc('eth_chainId',[]))!==arc.chainId)throw Error('Unexpected chain')
 const [native,gas,...tokens]=await Promise.all([
  rpc('eth_getBalance',[who,'latest']),rpc('eth_gasPrice',[]),
  ...Object.entries(assets).map(async([name,[to,d]])=>{
   const call=data=>rpc('eth_call',[{to,data},'latest'])
   const [scale,balance]=await Promise.all([call('0x313ce567'),call('0x70a08231'+who.slice(2).padStart(64,'0'))])
   if(Number(scale)!==d)throw Error('Unexpected precision for '+name)
   return [name,formatUnits(balance,d)]
  })
 ])
 return {native:formatUnits(native,18),gas:formatUnits(gas,9),tokens:Object.fromEntries(tokens)}
}
