const solc=require('solc'),fs=require('fs'),p=__dirname;
const o=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources:{a:{content:fs.readFileSync(p+'/ClassExchange.sol','utf8')},...(fs.existsSync(p+'/../test/Mock.sol')?{b:{content:fs.readFileSync(p+'/../test/Mock.sol','utf8')}}:{})},settings:{viaIR:true,evmVersion:'paris',metadata:{appendCBOR:false},optimizer:{enabled:true,runs:1},outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}})));
for(const e of o.errors||[])console.log(e.formattedMessage);
const c=o.contracts.a.ClassExchange;console.log('initcode bytes',c.evm.bytecode.object.length/2);
fs.writeFileSync(p+'/../src/contract.json',JSON.stringify({abi:c.abi,bytecode:c.evm.bytecode.object}));
if(o.contracts.b){const m={};for(const k in o.contracts.b)m[k]={abi:o.contracts.b[k].abi,bytecode:o.contracts.b[k].evm.bytecode.object};fs.writeFileSync(p+'/../test/mock.json',JSON.stringify(m))}
