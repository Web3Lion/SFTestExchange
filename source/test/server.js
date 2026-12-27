const http=require('http'),fs=require('fs'),{ethers}=require('ethers'),sdk=require('@hiero-ledger/sdk');
(async()=>{const{p,s,M,C}=await require('./contract.test.js').boot();
const acc={'0.0.1001':s[0],'0.0.1002':s[1],'0.0.1003':s[2]},addrOf=a=>acc[a].address,idOf=x=>Object.keys(acc).find(k=>acc[k].address.toLowerCase()===x.toLowerCase());
const lz=id=>ethers.getAddress('0x'+BigInt(id.split('.')[2]).toString(16).padStart(40,'0')),num=x=>'0.0.'+BigInt(x);
const mockCode=await (async()=>{const n=await(await new ethers.ContractFactory(M.MockNft.abi,M.MockNft.bytecode,s[3]).deploy()).waitForDeployment();return p.getCode(await n.getAddress())})();
let seq=5000,contract=null,cid=null;const files={},toks={},txs={},log=[],assoc=new Set(),sizes={};
const T=t=>new ethers.Contract(lz(t),M.MockNft.abi,s[3]),w=async t=>(await t).wait(),fx=a=>a===cid?contract:null;
const why=e=>{const m=/reverted with reason string '([^']+)'|execution reverted: "([^"]+)"/.exec(String(e.message)+JSON.stringify(e.info||''));return m?m[1]||m[2]:e.message};
async function run(a,bytes){const t=sdk.Transaction.fromBytes(Buffer.from(bytes,'base64')),n=t.constructor.name.replace(/^_/,''),me=addrOf(a),S=acc[a],id=t.transactionId.toString(),key=(()=>{const[x,y]=id.split('@'),[q,z]=y.split('.');return x+'-'+q+'-'+z.padStart(9,'0')})();sizes[n]=Math.max(sizes[n]||0,Buffer.from(bytes,'base64').length);
 const r={result:'SUCCESS',entity_id:null,charged_tx_fee:123456,name:n,transaction_id:key,nonce:0,consensus_timestamp:(Date.now()/1e3).toFixed(9),nft_transfers:[]};
 try{
 if(n==='FileCreateTransaction'){r.entity_id='0.0.'+seq++;files[r.entity_id]=Buffer.from(t.contents).toString()}
 else if(n==='FileAppendTransaction')files[t.fileId.toString()]+=Buffer.from(t.contents).toString();
 else if(n==='ContractCreateTransaction'){const c=await(await new ethers.ContractFactory(C.abi,files[t.bytecodeFileId.toString()],S).deploy()).waitForDeployment();contract=await c.getAddress();r.entity_id=cid='0.0.'+seq++}
 else if(n==='TokenCreateTransaction'){r.entity_id='0.0.'+seq++;toks[r.entity_id]={name:t.tokenName,symbol:t.tokenSymbol,tr:a,meta:[]};if(!t.supplyKey)throw Error('no key');await p.send('hardhat_setCode',[lz(r.entity_id),mockCode]);await w(T(r.entity_id).associate(me));assoc.add(a+r.entity_id)}
 else if(n==='TokenMintTransaction'){const k=toks[t.tokenId.toString()];for(const m of t.metadata){if(m.length>100)throw Error('METADATA_TOO_LONG');k.meta.push(Buffer.from(m).toString('base64'));await w(T(t.tokenId.toString()).mint(addrOf(k.tr),k.meta.length))}}
 else if(n==='TokenAssociateTransaction')for(const q of t.tokenIds){await w(T(q.toString()).associate(me));assoc.add(a+q)}
 else if(n==='AccountAllowanceApproveTransaction')for(const q of t.tokenNftApprovals){const sp=fx(q.spenderAccountId.toString());if(!sp)throw Error('bad spender '+q.spenderAccountId);if(q.allSerials!=null)await w(T(q.tokenId.toString()).approveAll(me,sp,q.allSerials));for(const z of q.serialNumbers||[])await w(T(q.tokenId.toString()).approve(me,sp,z.toString(),true))}
 else if(n==='AccountAllowanceDeleteTransaction')for(const q of t.tokenNftAllowanceDeletions)for(const z of q.serialNumbers)await w(T(q.tokenId.toString()).approve(me,contract,z.toString(),false));
 else if(n==='ContractExecuteTransaction'){const f=ethers.hexlify(t.functionParameters),before={};
  const rc=await(await S.sendTransaction({to:contract,data:f,value:BigInt((t.payableAmount?.toTinybars()||0).toString()),gasLimit:3000000})).wait();
  const I=new ethers.Interface(C.abi);rc.logs.forEach((l,i)=>{log.unshift({timestamp:r.consensus_timestamp,index:i,data:l.data,topics:[...l.topics]});const e=I.parseLog(l).args;if([5n,8n,11n].includes(e[0])){const cols=ccols;r.nft_transfers.push({token_id:cols[Number(e[1])],serial_number:Number(e[2]),receiver_account_id:idOf(e[5]),sender_account_id:idOf(e[4])})}if(e[0]===1n)ccols.push(num(e[5]))})}
 else throw Error('unhandled '+n)}catch(e){r.result=n==='ContractExecuteTransaction'?'CONTRACT_REVERT_EXECUTED':e.message;r.why=why(e);console.log('TX FAIL',n,r.why)}
 r.payer=a;txs[key]=r}
const ccols=[];
const h=async(q,b)=>{const u=new URL(q.url,'http://x'),P=u.pathname.replace('/api/v1','');let m;
 if(P==='/')return{html:fs.readFileSync('../build/test.html')};
 if(P==='/sizes')return sizes;
 if(P==='/wallet'){const j=JSON.parse(b);await run(j.a,j.tx);return{}}
 if(P==='/contracts/call'){const j=JSON.parse(b);if(j.to!==lz(cid).toLowerCase())throw{s:400,d:'bad to '+j.to};const tx={to:contract,data:j.data,value:'0x'+BigInt(j.value||0).toString(16),...(j.from?{from:addrOf(num(j.from))}:{})};try{return{result:j.estimate?'0x'+BigInt(await p.send('eth_estimateGas',[tx])).toString(16):await p.send('eth_call',[tx,'latest'])}}catch(e){throw{s:400,d:why(e)}}}
 if(m=/^\/contracts\/([\d.]+)\/results\/logs/.exec(P))return{logs:log.slice(0,100),links:{next:null}};
 if(m=/^\/contracts\/results\/(.+)/.exec(P)){const r=txs[m[1]];return{error_message:r?.why?'0x08c379a0'+ethers.AbiCoder.defaultAbiCoder().encode(['string'],[r.why]).slice(2):null}}
 if(m=/^\/transactions\/(.+)/.exec(P)){if(!txs[m[1]])throw{s:404,d:'x'};return{transactions:[txs[m[1]]]}}
 if(P==='/transactions')return{transactions:Object.values(txs).filter(t=>t.payer===u.searchParams.get('account.id')).reverse()};
 if(m=/^\/accounts\/([^/]+)\/tokens/.exec(P))return{tokens:Object.keys(toks).filter(t=>assoc.has(m[1]+t)).map(t=>({token_id:t})),links:{}};
 if(m=/^\/accounts\/([^/]+)\/allowances/.exec(P)){const o=[];for(const t in toks)if(cid&&await T(t).all(addrOf(m[1]),contract))o.push({approved_for_all:true,owner:m[1],spender:cid,token_id:t});return{allowances:o,links:{}}}
 if(m=/^\/accounts\/([^/]+)$/.exec(P)){const a=m[1].startsWith('0x')?idOf(m[1]):m[1];return{account:a,balance:{balance:Number((await p.getBalance(addrOf(a)))%BigInt(1e13))},key:{_type:'ECDSA_SECP256K1',key:'02'+'79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798'}}}
 if(m=/^\/tokens\/([\d.]+)\/nfts/.exec(P)){const k=toks[m[1]],o=[];for(let i=1;i<=k.meta.length;i++){const sp=await T(m[1]).spender(i);o.push({serial_number:i,account_id:idOf(await T(m[1]).ownerOf(i)),metadata:k.meta[i-1],spender:sp===contract?cid:null,deleted:false})}return{nfts:o,links:{}}}
 if(m=/^\/tokens\/([\d.]+)$/.exec(P))return toks[m[1]];
 throw{s:404,d:P}};
http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d);q.on('end',async()=>{try{const o=await h(q,b);r.writeHead(200,{'content-type':o.html?'text/html':'application/json'});r.end(o.html||JSON.stringify(o))}catch(e){if(!e.s)console.log('SERVER',q.url,e);r.writeHead(e.s||500,{'content-type':'application/json'});r.end(JSON.stringify({_status:{messages:[{message:'ERR',detail:e.d||String(e)}]}}))}})}).listen(8123,()=>console.log('up'))})();
