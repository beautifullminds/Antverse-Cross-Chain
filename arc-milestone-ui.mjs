import {BrowserProvider, Contract, getAddress, formatUnits, parseUnits} from "ethers";
const chain=5042002, hex='0x4cef52', usdc='0x3600000000000000000000000000000000000000', explorer='https://explorer.testnet.arc.io';
const abi=['function listings(uint256) view returns(address asset,address treasury,uint256 price,uint256 remaining,string uri)','function buy(uint256,address,uint256,uint256) returns(uint256)','event Purchased(uint256 indexed item,uint256 indexed tokenId,address indexed buyer,address asset,uint256 paid)','function ownerOf(uint256) view returns(address)'];
const tokenAbi=['function decimals() view returns(uint8)','function allowance(address,address) view returns(uint256)','function approve(address,uint256) returns(bool)'];
const el=id=>document.getElementById(id), status=t=>el('status').textContent=t;
let p, signer, quote;
const guard=async()=>{if(Number(await window.ethereum.request({method:'eth_chainId'}))!==chain)throw Error('Wrong network: Arc testnet required.');};
const reset=()=>{quote=null;el('buy').disabled=true;el('quote').textContent='';};
const run=fn=>async()=>{try{await fn()}catch(e){status(e.shortMessage||e.message);reset()}};
el('connect').onclick=run(async()=>{
 if(!window.ethereum)throw Error('Install an EVM wallet first.');
 try{await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:hex}]})}catch(e){if(e.code!==4902)throw e;await window.ethereum.request({method:'wallet_addEthereumChain',params:[{chainId:hex,chainName:'Arc Testnet',nativeCurrency:{name:'USDC',symbol:'USDC',decimals:18},rpcUrls:['https://rpc.testnet.arc.io'],blockExplorerUrls:[explorer]}]});await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:hex}]})}
 await guard();await window.ethereum.request({method:'eth_requestAccounts'});p=new BrowserProvider(window.ethereum);signer=await p.getSigner();reset();el('load').disabled=false;status('Connected: '+await signer.getAddress());
 window.ethereum.on?.('chainChanged',()=>location.reload());window.ethereum.on?.('accountsChanged',()=>location.reload());
});
['market','item'].forEach(id=>el(id).addEventListener('input',reset));
async function read(){
 await guard();const address=getAddress(el('market').value),id=BigInt(el('item').value);if(id<1n)throw Error('Enter a positive listing ID.');
 if(await p.getCode(address)==='0x')throw Error('No testnet contract at address.');
 const m=new Contract(address,abi,signer), t=new Contract(usdc,tokenAbi,signer), l=await m.listings(id);
 if(l.asset.toLowerCase()!==usdc||await t.decimals()!==6n||l.remaining<1n||l.price<=0n||l.price>parseUnits('1',6))throw Error('Listing is unavailable or outside the pilot USDC rules.');
 if(l.treasury.toLowerCase()===(await signer.getAddress()).toLowerCase())throw Error('Use a buyer wallet distinct from creator.');
 return {address,id,m,t,price:l.price,treasury:l.treasury,remaining:l.remaining};
}
el('load').onclick=run(async()=>{reset();quote=await read();el('quote').textContent='Listing #'+quote.id+' · '+formatUnits(quote.price,6)+' test USDC · Seller '+quote.treasury+' · Remaining '+quote.remaining;el('buy').disabled=false;status('Review the seller and marketplace address before proceeding. Only use the verified pilot contract.');});
el('buy').onclick=run(async()=>{const old=quote;el('buy').disabled=true;if(!old)throw Error('Inspect listing first.');const q=await read();if(q.address!==old.address||q.id!==old.id||q.price!==old.price||q.treasury!==old.treasury)throw Error('Listing changed. Inspect again.');const who=await signer.getAddress();if(await q.t.allowance(who,q.address)!==q.price){status('Review exact test USDC approval in your wallet.');await (await q.t.approve(q.address,q.price)).wait();}await guard();status('Review testnet purchase in your wallet.');const deadline=BigInt((await p.getBlock('latest')).timestamp+600);const receipt=await (await q.m.buy(q.id,usdc,q.price,deadline)).wait();if(receipt.status!==1)throw Error('Purchase reverted.');const event=receipt.logs.map(l=>{try{return q.m.interface.parseLog(l)}catch{return null}}).find(l=>l?.name==='Purchased');if(!event||await q.m.ownerOf(event.args.tokenId)!==who)throw Error('Purchase evidence could not be verified.');el('receipt').href=explorer+'/tx/'+receipt.hash;el('receipt').hidden=false;status('Confirmed testnet purchase. NFT #'+event.args.tokenId+' • '+receipt.hash);reset();});
