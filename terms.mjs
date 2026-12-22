import catalog from './catalog.json' with {type:'json'}
import {parseUnits,getAddress} from 'ethers'
export {catalog}
export const networks=[1,42161,8453,10,137,43114,5042]
export const eth=item=>['Character','Galaxy'].includes(item.category)
export const label=item=>item.price.toLocaleString('en-US')+(eth(item)?' ETH':' USDC')
export function terms(item,d){
 if(!item.image)throw Error('Missing media')
 const currency=eth(item)?'WETH':'USDC',asset=getAddress(eth(item)?d.weth:d.usd)
 const uri='data:application/json;base64,'+Buffer.from(JSON.stringify({name:item.name,image:item.image,attributes:[{trait_type:'Collection',value:item.category},{trait_type:'Catalog ID',value:item.key}]})).toString('base64')
 return {asset,currency,uri,price:parseUnits(String(item.price),eth(item)?18:6),treasury:getAddress(d.treasury)}
}
export function verifyListing(s,t){
 if(s.asset!==t.asset||s.price!==t.price||s.uri!==t.uri||s.treasury!==t.treasury||!s.remaining)throw Error('Listing unavailable or changed')
}
