process.chdir(__dirname);const {ethers}=require('ethers'),fs=require('fs'),assert=require('assert');
module.exports={async boot(){const hre=require('hardhat');const p=new ethers.BrowserProvider(hre.network.provider,undefined,{cacheTimeout:-1});p.pollingInterval=20;const M=JSON.parse(fs.readFileSync('mock.json')),C=JSON.parse(fs.readFileSync('../src/contract.json'));
const s=[];for(let i=0;i<4;i++)s.push(await p.getSigner(i));
const r=await(await new ethers.ContractFactory(M.MockRand.abi,M.MockRand.bytecode,s[0]).deploy()).waitForDeployment();
await p.send('hardhat_setCode',['0x0000000000000000000000000000000000000169',await p.getCode(await r.getAddress())]);
return{p,s,M,C,hre}}};
if(require.main===module)(async()=>{const{p,s:[T,A,B,D],M,C}=await module.exports.boot();
const x=await(await new ethers.ContractFactory(C.abi,C.bytecode,T).deploy()).waitForDeployment(),X=await x.getAddress();
const n=await(await new ethers.ContractFactory(M.MockNft.abi,M.MockNft.bytecode,A).deploy()).waitForDeployment(),N=await n.getAddress();
const w=async t=>(await t).wait(),bad=async(f,m)=>{try{await w(f())}catch(e){assert(String(e).includes(m),'wanted '+m+' got '+e);return}assert.fail('should revert '+m)},bal=a=>p.getBalance(a),own=i=>n.ownerOf(i);
for(let i=1;i<=6;i++)await w(n.mint(A,i));
await w(x.connect(A).submit(N,500,1000));await bad(()=>x.connect(A).submit(N,0,0),'Already added');
await bad(()=>x.connect(A).list(0,1,5000),'Not approved');await bad(()=>x.connect(A).setOk(0,true),'Teacher only');await w(x.setOk(0,true));
await w(x.connect(A).list(0,1,5000));
await bad(()=>x.connect(B).buy(0,{value:4999}),'Wrong amount');await bad(()=>x.connect(B).buy(0,{value:5000}),'NOT_ASSOCIATED');
await w(n.associate(B));await w(n.associate(D));await bad(()=>x.connect(B).buy(0,{value:5000}),'no allowance');
await w(n.approveAll(A,X,true));let a0=await bal(A),t0=await bal(T);await w(x.connect(B).buy(0,{value:5000}));
assert.equal(await own(1),B.address);assert.equal(await bal(A)-a0,4900n);assert.equal(await bal(T)-t0,100n);await bad(()=>x.connect(D).buy(0,{value:5000}),'No longer');
// resale pays royalty to creator
await w(x.connect(B).list(0,1,10000));await w(n.approve(B,X,1,true));a0=await bal(A);await w(x.connect(D).buy(1,{value:10000}));assert.equal(await bal(A)-a0,500n);assert.equal(await own(1),D.address);
// relist replaces
await w(x.connect(A).list(0,2,10));await w(x.connect(A).list(0,2,20));let S=await x.getSales(0);assert.equal(S[2].price,0n);assert.equal(S[3].price,20n);await w(x.connect(A).unlist(0,2));await bad(()=>x.connect(B).buy(3,{value:20}),'No longer');
// offers, and accepting kills own listing
await w(x.connect(A).list(0,3,9999));await w(x.connect(B).offer(0,3,{value:700}));await w(x.connect(D).offer(0,3,{value:800}));await bad(()=>x.connect(A).cancelOffer(0),'Not your');
a0=await bal(A);await w(x.connect(A).acceptOffer(0));assert.equal(await bal(A)-a0,686n);assert.equal(await own(3),B.address);await bad(()=>x.connect(D).buy(4,{value:9999}),'No longer');
await bad(()=>x.connect(A).acceptOffer(1),'not owner');await w(x.connect(D).cancelOffer(1));await bad(()=>x.connect(D).cancelOffer(1),'Not your');assert.equal(await bal(X),0n);
// pool
for(const i of[2,4,5])await w(x.connect(A).deposit(0,i));await bad(()=>x.connect(A).deposit(0,2),'Already');await bad(()=>x.connect(A).draw(0,{value:1000}),'Nothing');
await bad(()=>x.connect(B).draw(0,{value:1}),'Wrong amount');await bad(()=>x.setPoolPrice(0,5),'not empty');
await w(x.connect(A).withdraw(0,4));await bad(()=>x.connect(A).withdraw(0,4),'Not in pool');
a0=await bal(A);await w(x.connect(B).draw(0,{value:1000}));assert.equal(await bal(A)-a0,1000n);
// a stale entry is dropped, not paid
const left=(await x.getPool(0))[0].serial;await w(n.associate(T));await w(n.connect(A).transferFrom(A,T,left));await w(x.connect(A).deposit(0,6));await w(x.connect(D).draw(0,{value:1000}));assert.equal(await own(6),D.address);assert.equal((await x.getPool(0)).length<=1,true);
await bad(()=>x.connect(A).selfMove(N,A,B,4),'');await w(x.setOk(0,false));await bad(()=>x.connect(A).list(0,4,5),'Not approved');assert.equal(await bal(X),0n);
console.log('contract tests passed');process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
