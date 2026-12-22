// Offline multisig proposal only. No network or key access.
import {catalog,terms,networks} from './terms.mjs'
import {Interface,getAddress,ZeroAddress} from 'ethers'
import contracts from './build.mjs'
import config from './deployments.json' with {type:'json'}
const [chain,key,units]=process.argv.slice(2),d=config[chain]
if(!networks.includes(Number(chain))||!d||!/^([1-9][0-9]*)$/.test(units||''))throw Error('Usage: node listings.mjs CHAIN_ID AV001 UNITS')
const item=catalog.find(i=>i.key===key)
if(!item||d.items?.[key])throw Error('Unknown or already configured item')
const t=terms(item,d),to=getAddress(d.market)
if([to,t.asset,t.treasury].includes(ZeroAddress)||t.treasury===to)throw Error('Invalid parties')
const data=new Interface(contracts.Marketplace.abi).encodeFunctionData('list',[t.asset,t.treasury,t.price,BigInt(units),t.uri])
console.log(JSON.stringify({chain,key,units,name:item.name,currency:t.currency,amount:item.price,to,value:'0',data},null,2))
