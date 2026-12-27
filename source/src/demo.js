// Practice mode: same screens and rules, but everything lives in this browser. No wallet, no network.
class Practice{
 constructor(){this.live=false;this.M=null;this.account=null;this.load()}
 load(){try{const s=JSON.parse(localStorage.getItem('tbx-practice'));if(s?.v===1){this.S=s.S;this.W=s.W;this.account=s.account;this.n=s.n;return}}catch{}this.reset()}
 save(){try{localStorage.setItem('tbx-practice',JSON.stringify({v:1,S:this.S,W:this.W,account:this.account,n:this.n}))}catch{}}
 reset(){
  let q=7;const r=()=>(q=(q*48271)%2147483647)/2147483647,bots=['0.0.4810','0.0.4822','0.0.4835','0.0.4851'],now=Date.now()/1e3;
  this.n=5;this.account=null;
  this.S={owner:'0.0.4800',sales:[],bids:[],acts:[],cols:[['Harbor Owls','HOWL',0,bots[0],500,27],['Rust Bots','RUST',1,bots[1],300,40],['Kelp Fish','KELP',2,bots[2],0,0],['Jelly Crew','JELLY',3,bots[3],1000,12]].map(([name,symbol,k,creator,royaltyBps,pp],cid)=>({cid,token:'0.0.'+(51200+cid*37),ok:cid<3,name,symbol,creator,royaltyBps,poolPrice:pp*1e8,pool:[],nfts:Array.from({length:cid<3?24:10},(_,i)=>({serial:i+1,owner:cid<3?bots[Math.floor(r()*4)]:creator,meta:rollMeta(k,r),spender:null}))}))};
  this.W={balance:1000e8,assoc:[],all:[],history:[]};
  let id=0;for(const c of this.S.cols.slice(0,3))for(const n of c.nfts){const x=r(),rare=traits(n.meta).filter(([k,v])=>k!=='Kind'&&T[k].indexOf(v)>=T[k].length-2).length;
   if(x<.42){n.spender='x';this.S.sales.push({id:id++,seller:n.owner,cid:c.cid,serial:n.serial,price:Math.round((12+c.cid*7+r()*14)*(1+rare*.55))*1e8})}
   else if(x<.78&&c.poolPrice){n.spender='x';c.pool.push({seller:n.owner,serial:n.serial})}}
  this.nid=id;
  for(let i=0;i<9;i++){const c=this.S.cols[Math.floor(r()*3)],n=c.nfts[Math.floor(r()*24)];this.S.acts.push({kind:i%4==1?6:5,cid:c.cid,serial:n.serial,amount:Math.round(14+r()*30)*1e8,from:bots[i%4],to:i%4==1?null:bots[(i+1)%4],ts:now-600-i*1900,key:'s'+i})}
 }
 async init(){}async refresh(){return true}hasExtension(){return true}
 async me(){return this.M=this.account?{balance:this.W.balance,assoc:new Set(this.W.assoc),all:new Set(this.W.all),history:this.W.history}:null}
 async connect(){this.account='0.0.4877';this.save();await this.me()}
 async disconnect(){this.account=this.M=null;this.save()}
 async allActs(){return this.S.acts}
 mayMove(c,s,who){const n=c.nfts.find(x=>x.serial===s);return !!n&&n.owner===who&&(!!n.spender||(who===this.account&&this.W.all.includes(c.token)))}
 act(kind,cid,serial,amount,from,to){this.S.acts.unshift({kind,cid,serial,amount,from,to:to||null,ts:Date.now()/1e3,key:'p'+Math.random()});this.S.acts.length>200&&this.S.acts.pop()}
 pay(a,x){if(a===this.account)this.W.balance+=x}
 move(c,serial,from,to){const n=c.nfts.find(x=>x.serial===serial);n.owner=to;n.spender=null;this.S.sales=this.S.sales.filter(s=>!(s.cid===c.cid&&s.serial===serial));c.pool=c.pool.filter(p=>p.serial!==serial)}
 split(c,seller,amt,fee){const f=amt*fee/1e4,r=seller===c.creator?0:amt*c.royaltyBps/1e4;this.pay(this.S.owner,f);this.pay(c.creator,r);this.pay(seller,amt-f-r)}
 async exec(op,a,on=()=>{},who=this.account){
  const mine=who===this.account,S=this.S,c=S.cols[a.cid],fee={associate:.5e8,approve:.5e8,revoke:.5e8,create:10e8,mint:.2e8}[op]??1e8,cost=['buy','offer','draw'].includes(op)?a.price:0,ts=Date.now()/1e3;
  const id=`${who}@${Math.floor(ts)}.${String(Math.floor(Math.random()*1e9)).padStart(9,'0')}`,out={id,fee,got:[]};
  if(mine){on('wallet',id);if(this.W.balance<cost+fee)throw Error('Not enough practice HBAR in this account.');on('sent',id);await new Promise(r=>setTimeout(r,900))}
  const need=()=>{if(!c.ok)throw Error('Not approved by teacher')},has=()=>{if(mine&&!this.W.assoc.includes(c.token))throw Error('This account is not associated with the token yet')},sale=S.sales.find(x=>x.id===a.id),bid=S.bids.find(x=>x.id===a.id);
  switch(op){
   case'associate':this.W.assoc.push(a.token);break;
   case'approve':if(a.all)this.W.all.push(a.token);else S.cols.find(x=>x.token===a.token).nfts.find(n=>n.serial===a.serial).spender='x';break;
   case'revoke':if(a.all)this.W.all=this.W.all.filter(t=>t!==a.token);else S.cols.find(x=>x.token===a.token).nfts.find(n=>n.serial===a.serial).spender=null;break;
   case'list':need();S.sales=S.sales.filter(s=>!(s.cid===a.cid&&s.serial===a.serial));S.sales.push({id:this.nid++,seller:who,cid:a.cid,serial:a.serial,price:a.price});this.act(3,a.cid,a.serial,a.price,who);break;
   case'unlist':S.sales=S.sales.filter(s=>!(s.cid===a.cid&&s.serial===a.serial));this.act(4,a.cid,a.serial,0,who);break;
   case'buy':{if(!sale)throw Error('No longer listed');const d=S.cols[sale.cid];if(mine&&!this.W.assoc.includes(d.token))throw Error('This account is not associated with the token yet');if(!this.mayMove(d,sale.serial,sale.seller))throw Error('The seller has taken back permission');this.pay(who,-sale.price);this.move(d,sale.serial,sale.seller,who);this.split(d,sale.seller,sale.price,200);this.act(5,sale.cid,sale.serial,sale.price,sale.seller,who);out.got=[{token:d.token,serial:sale.serial}];break}
   case'offer':need();this.pay(who,-a.price);S.bids.push({id:this.nid++,bidder:who,cid:a.cid,serial:a.serial,amount:a.price});this.act(6,a.cid,a.serial,a.price,who);break;
   case'cancelOffer':S.bids=S.bids.filter(b=>b!==bid);this.pay(who,bid.amount);this.act(7,bid.cid,bid.serial,bid.amount,who);break;
   case'acceptOffer':{const d=S.cols[bid.cid];S.bids=S.bids.filter(b=>b!==bid);this.move(d,bid.serial,who,bid.bidder);this.split(d,who,bid.amount,200);this.act(8,bid.cid,bid.serial,bid.amount,who,bid.bidder);break}
   case'deposit':need();S.sales=S.sales.filter(s=>!(s.cid===a.cid&&s.serial===a.serial));c.pool.push({seller:who,serial:a.serial});this.act(9,a.cid,a.serial,0,who);break;
   case'withdraw':c.pool=c.pool.filter(p=>p.serial!==a.serial);this.act(10,a.cid,a.serial,0,who);break;
   case'draw':{need();has();const p=c.pool.filter(e=>e.seller!==who);if(!p.length)throw Error('Nothing to draw');const e=p[Math.floor(Math.random()*p.length)];this.pay(who,-a.price);this.move(c,e.serial,e.seller,who);this.split(c,e.seller,a.price,0);this.act(11,a.cid,e.serial,a.price,e.seller,who);out.got=[{token:c.token,serial:e.serial}];break}
   case'create':out.entity='0.0.'+(51900+this.n++);this.pend={token:out.entity,name:a.name,symbol:a.symbol,nfts:[]};this.W.assoc.push(out.entity);break;
   case'mint':{const d=S.cols.find(x=>x.token===a.token)||this.pend;for(const m of a.metas)d.nfts.push({serial:d.nfts.length+1,owner:who,meta:m,spender:null});break}
   case'submit':{const cid=S.cols.length;S.cols.push({cid,...this.pend,ok:false,creator:who,royaltyBps:a.royaltyBps,poolPrice:a.poolPrice,pool:[]});this.act(1,cid,0,0,who);break}
   case'setOk':c.ok=a.ok;this.act(2,a.cid,0,a.ok?1:0,who);break;
   case'setPoolPrice':c.poolPrice=a.price;break;
  }
  if(mine){this.W.balance-=fee;this.W.history.unshift({id,type:{associate:'TOKENASSOCIATE',approve:'CRYPTOAPPROVEALLOWANCE',revoke:a.all?'CRYPTOAPPROVEALLOWANCE':'CRYPTODELETEALLOWANCE',create:'TOKENCREATION',mint:'TOKENMINT'}[op]||'CONTRACTCALL',ok:true,result:'SUCCESS',fee,ts});await this.me()}
  this.save();return out;
 }
 // simulated classmates keep the market moving
 async tick(){
  const S=this.S,me=this.account,bots=['0.0.4810','0.0.4822','0.0.4835','0.0.4851'],bot=bots[Math.floor(Math.random()*4)],any=l=>l[Math.floor(Math.random()*l.length)];
  const b=S.bids.find(b=>b.bidder===me&&bots.includes(S.cols[b.cid].nfts.find(n=>n.serial===b.serial)?.owner)&&b.amount>=.8*(S.sales.find(s=>s.cid===b.cid&&s.serial===b.serial)?.price||worth(S.cols[b.cid],b.serial)));
  const x=S.sales.find(s=>s.seller===me&&this.mayMove(S.cols[s.cid],s.serial,me));
  let note='';
  if(b){const o=S.cols[b.cid].nfts.find(n=>n.serial===b.serial).owner;await this.exec('acceptOffer',{id:b.id},()=>{},o);note=`Your offer on ${S.cols[b.cid].name} #${b.serial} was accepted.`}
  else if(x&&Math.random()<.7){const w=worth(S.cols[x.cid],x.serial);if(x.price<=w*1.2){await this.exec('buy',{id:x.id},()=>{},bot);note=`${S.cols[x.cid].name} #${x.serial} sold for ${H(x.price)}.`}else if(!S.bids.some(q=>q.cid===x.cid&&q.serial===x.serial)){await this.exec('offer',{cid:x.cid,serial:x.serial,price:Math.round(w*.9/1e8)*1e8||1e8},()=>{},bot);note=`New offer on your ${S.cols[x.cid].name} #${x.serial}.`}}
  else{const p=S.cols.find(c=>c.pool.some(e=>e.seller===me)&&Math.random()<.4);const others=S.sales.filter(s=>bots.includes(s.seller)&&s.seller!==bot);
   if(p){await this.exec('draw',{cid:p.cid,price:p.poolPrice},()=>{},bot);const a=S.acts[0];if(a.from===me)note=`Someone drew your ${p.name} #${a.serial} from the pool.`}
   else if(others.length>12)await this.exec('buy',{id:any(others).id},()=>{},bot);
   else{const c=any(S.cols.filter(c=>c.ok)),n=any(c.nfts.filter(n=>bots.includes(n.owner)&&!c.pool.some(p=>p.serial===n.serial)&&!S.sales.some(s=>s.cid===c.cid&&s.serial===n.serial)));if(n){n.spender='x';await this.exec('list',{cid:c.cid,serial:n.serial,price:Math.max(3e8,Math.round(worth(c,n.serial)*(.85+Math.random()*.5)/1e8)*1e8)},()=>{},n.owner)}}}
  await this.me();this.save();return note;
 }
}
