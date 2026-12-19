export async function status(){
 const key=process.env.CIRCLE_API_KEY
 if(!key)return 'Circle Wallets · offline'
 try{
 const r=await fetch('https://api.circle.com/v1/w3s/wallets?pageSize=1',{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(6000)})
 if(!r.ok)return 'Circle Wallets · HTTP '+r.status
 return Array.isArray((await r.json()).data?.wallets)?'Circle Wallets · read access confirmed':'Unexpected Circle response'
 }catch{return 'Circle Wallets · unreachable'}
}
if(process.argv[1]?.endsWith('circle.mjs'))console.log(await status())
