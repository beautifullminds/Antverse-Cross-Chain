// Isolated Arc testnet grant pilot. Never use a mainnet key.
import { Contract, ContractFactory, JsonRpcProvider, Wallet, parseUnits, getAddress } from "ethers";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from 'node:child_process';
import contracts from "./build.mjs";
const CHAIN = 5042002;
const USDC = "0x3600000000000000000000000000000000000000";
const RPC = "https://rpc.testnet.arc.io";
const EXPLORER = "https://explorer.testnet.arc.io";
const abi = ["function decimals() view returns(uint8)", "function balanceOf(address) view returns(uint256)", "function approve(address,uint256) returns(bool)", "function allowance(address,address) view returns(uint256)", "function transfer(address,uint256) returns(bool)"];
const send = async (tx) => { const r = await (await tx).wait(); assert.equal(r.status,1); return r; };
const deploy = async (name, signer, ...args) => (await new ContractFactory(contracts[name].abi,contracts[name].bytecode,signer).deploy(...args)).waitForDeployment();
const uri = (creator, title) => 'data:application/json;base64,'+Buffer.from(JSON.stringify({name:title,description:"ANTVERSE testnet-only pilot edition",creator})).toString('base64');
const [action, ...args] = process.argv.slice(2);
async function localTest(){
 const child=spawn(process.execPath,['node_modules/@foundry-rs/anvil/bin.mjs','--port','18546','--silent','--no-cors','--chain-id','31337'],{stdio:'inherit'});
 try {
 const p=new JsonRpcProvider('http://127.0.0.1:18546',31337,{cacheTimeout:-1,pollingInterval:50,batchMaxCount:1});
 for(let i=0;i<40;i++){try{await p.getBlockNumber();break}catch{await new Promise(r=>setTimeout(r,250))}}
 const admin=await p.getSigner(0), buyer=await p.getSigner(6), mock=await deploy('DemoToken',admin,'TEST USDC',6), m=await deploy('Marketplace',admin,admin.address);
 const price=100000n;
 await send(mock.transfer(buyer.address,price*10n));
 for(let i=1;i<=5;i++){
 const creator=await p.getSigner(i), before=await mock.balanceOf(creator.address);
 for(let j=1;j<=2;j++){
 const id=BigInt((i-1)*2+j), meta=uri(creator.address,'Pilot '+i+'-'+j);
 await send(m.list(mock.target,creator.address,price,1,meta));
 await assert.rejects(m.connect(buyer).list.staticCall(mock.target,creator.address,price,1,meta));
 await assert.rejects(m.connect(buyer).buy.staticCall(id,mock.target,price,9999999999));
 await send(mock.connect(buyer).approve(m.target,price));
 await assert.rejects(m.connect(buyer).buy.staticCall(id,mock.target,price+1n,9999999999));
 await assert.rejects(m.connect(buyer).buy.staticCall(id,mock.target,price,1));
 const r=await send(m.connect(buyer).buy(id,mock.target,price,9999999999));
 assert.equal(await m.ownerOf(id),buyer.address); assert.equal(await m.tokenURI(id),meta);
 assert.equal((await m.listings(id)).remaining,0n);
 assert(r.logs.some(l=>{try{return m.interface.parseLog(l)?.name==="Purchased"}catch{return false}}));
 await assert.rejects(m.connect(buyer).buy.staticCall(id,mock.target,price,9999999999));
 }
 assert.equal(await mock.balanceOf(creator.address),before+price*2n);
 }
 assert.equal(await m.count(),10n); assert.equal(await mock.balanceOf(buyer.address),0n);
 console.log('PASS: 5 simulated creator payees, 10 listings, 10 purchases; NFT ownership, metadata, payment, event, wrong price, expiry, allowance, unauthorized listing and sold-out checks. LOCAL ONLY.');
 } finally {child.kill()}
}
async function testnet(){
 const p=new JsonRpcProvider(RPC,CHAIN,{cacheTimeout:-1,batchMaxCount:1});
 assert.equal(Number((await p.getNetwork()).chainId),CHAIN);
 const token=new Contract(USDC,abi,p);
 assert.equal(await token.decimals(),6n);
 if(action==='check'){ console.log(JSON.stringify({chain:CHAIN,block:await p.getBlockNumber(),usdc:USDC,decimals:6,explorer:EXPLORER}));return; }
 if(process.env.ARC_TESTNET_ONLY!=='yes') throw Error('Set ARC_TESTNET_ONLY=yes for isolated testnet writes.');
 if(!process.env.ARC_TESTNET_KEY)throw Error('Use a dedicated testnet wallet key in environment only; never use production keys.');
 const w=new Wallet(process.env.ARC_TESTNET_KEY,p);
 assert((await p.getBalance(w.address))>0n,'Fund this TESTNET wallet at faucet.circle.com: '+w.address);
 if(action==='deploy'){
 const m=await deploy('Marketplace',w,w.address);
 console.log(JSON.stringify({chain:CHAIN,market:m.target,owner:w.address,tx:m.deploymentTransaction().hash,explorer:EXPLORER+'/address/'+m.target})); return;
 }
 const address=getAddress(args[0]); assert((await p.getCode(address))!=='0x');
 const m=new Contract(address,contracts.Marketplace.abi,w);
 if(action==='list'){
 const creator=getAddress(args[1]), title=args[2]; assert(title&&title.length<=100); assert.equal(await m.owner(),w.address);
 const price=parseUnits(args[3],6); assert(price>0n&&price<=parseUnits('1',6),'Testnet pilot max 1 USDC per edition');
 const r=await send(m.list(USDC,creator,price,1,uri(creator,title)));
 const e=r.logs.map(l=>{try{return m.interface.parseLog(l)}catch{return null}}).find(l=>l?.name==='Listed');
 assert(e);console.log(JSON.stringify({chain:CHAIN,market:address,item:e.args[0].toString(),creator,price:price.toString(),tx:r.hash,explorer:EXPLORER+'/tx/'+r.hash}));return;
 }
 if(action==='buy'){
 const id=BigInt(args[1]), l=await m.listings(id);
 assert.equal(l.asset.toLowerCase(),USDC.toLowerCase()); assert(l.remaining>0n && l.price>0n && l.price<=parseUnits('1',6));
 assert.notEqual(l.treasury.toLowerCase(),w.address.toLowerCase());
 const t=token.connect(w), before=await token.balanceOf(l.treasury);
 if(await t.allowance(w.address,address)!==l.price)await send(t.approve(address,l.price));
 const deadline=BigInt((await p.getBlock('latest')).timestamp+600);
 const r=await send(m.buy(id,USDC,l.price,deadline));
 const e=r.logs.map(l=>{try{return m.interface.parseLog(l)}catch{return null}}).find(l=>l?.name==='Purchased');
 assert(e); assert.equal(await m.ownerOf(e.args.tokenId),w.address);
 assert((await token.balanceOf(l.treasury))>=before+l.price);
 console.log(JSON.stringify({chain:CHAIN,market:address,item:id.toString(),tokenId:e.args.tokenId.toString(),buyer:w.address,creator:l.treasury,paid:l.price.toString(),tx:r.hash,explorer:EXPLORER+'/tx/'+r.hash}));return;
 }
 throw Error('Use check, deploy, list MARKET CREATOR TITLE PRICE, buy MARKET ITEM, or local-test');
}
if(action==='local-test')await localTest();else await testnet();
