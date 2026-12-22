import {spawn} from 'node:child_process'
import {ContractFactory,JsonRpcProvider} from 'ethers'
import contracts from './build.mjs'
export async function start(){
 const port=18545
 const child=spawn(process.execPath,['node_modules/@foundry-rs/anvil/bin.mjs','--port',String(port),'--silent','--no-cors','--chain-id','31337'],{stdio:'inherit'})
 const stop=()=>child.kill()
 process.on('exit',stop)
 process.on('SIGINT',()=>process.exit())
 process.on('SIGTERM',()=>process.exit())
 await new Promise(r=>setTimeout(r,850))
 if(child.exitCode!==null)throw Error('Failed to start isolated chain')
 const rpc='http://127.0.0.1:'+port
 const provider=new JsonRpcProvider(rpc,31337,{cacheTimeout:-1,pollingInterval:80,batchMaxCount:1})
 const signer=await provider.getSigner()
 const deploy=async(name,...args)=>{
  const c=contracts[name]
  return (await new ContractFactory(c.abi,c.bytecode,signer).deploy(...args)).waitForDeployment()
 }
 const ant=await deploy('DemoToken','ANTVERSE',18),usd=await deploy('DemoToken','USDC',6)
 const pool=await deploy('ExchangeV2',ant.target,usd.target),studio=await deploy('Studio'),market=await deploy('Marketplace',signer.address)
 const lpVault=await deploy('LPVault',pool.target)
 const rewards=await deploy('Rewards',pool.target,market.target,30000n*10n**18n)
 await (await ant.approve(rewards.target,30000n*10n**18n)).wait()
 await (await rewards.fund()).wait()
 const treasury=(await provider.getSigner(2)).address
 for(const [name,asset,price] of [['Galaxy 01',usd,12000000n],['BMJewels 02',ant,500n*10n**18n]]){
 const uri='data:application/json;base64,'+Buffer.from(JSON.stringify({name,description:'Sample edition'})).toString('base64')
 await (await market.list(asset.target,treasury,price,10,uri)).wait()
 }
 const a=1000000n*10n**18n,b=10000n*10n**6n
 await (await ant.approve(pool.target,a)).wait()
 await (await usd.approve(pool.target,b)).wait()
 await (await pool.add(a,b,1,9999999999)).wait()
 return {rpc,provider,signer,ant,usd,pool,studio,market,rewards,lpVault,stop}
}
