import {BridgeKit} from '@circle-fin/bridge-kit'
import {createEthersAdapterFromProvider} from '@circle-fin/adapter-ethers-v6'
import {createSolanaAdapterFromProvider} from '@circle-fin/adapter-solana'
const kit=new BridgeKit()
export const chains=kit.getSupportedChains().filter(c=>!c.isTestnet)
export async function prepare(from,to,amount){
 if(from===to)throw Error('Select two different networks')
 const evm=await createEthersAdapterFromProvider({provider:window.ethereum})
 const sol=[from,to].includes('Solana')?await createSolanaAdapterFromProvider({provider:window.solana}):null
 const endpoint=chain=>({chain,adapter:chain==='Solana'?sol:evm})
 const params={from:endpoint(from),to:endpoint(to),amount}
 const estimate=await kit.estimate(params)
 return {estimate,execute:()=>kit.bridge(params)}
}
