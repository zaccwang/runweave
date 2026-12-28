import fs from 'node:fs';
import {decodeGraph,generate,nearest,normalizePlan} from '../runweave/engine.mjs';
const meta=JSON.parse(fs.readFileSync(new URL('../runweave/data/graph.json',import.meta.url)));
const buf=fs.readFileSync(new URL('../runweave/data/graph.bin',import.meta.url));
const g=decodeGraph(meta,buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));
const out=[];
for(const {id,node} of meta.testOrigins)for(const km of [3,5,8,10]){
 const total=km*6,req={start:node,mode:'tempo',budget:total*1.05+0.1,phases:[{name:'Warm-up',minutes:total/4,pace:6},{name:'Tempo',kind:'work',minutes:total/2,pace:6},{name:'Cool-down',minutes:total/4,pace:6}]};
 const r=generate(g,req);
 verify(r);
 out.push({id,km,count:r.routes.length,ms:r.ms,length:r.routes[0]?.length,signals:r.routes[0]?.focusSignals,continuous:r.routes[0]?.focusLongest,repeat:r.routes[0]?.repeat,stage:r.stage});
 console.log(id,km,r.routes.length,Math.round(r.ms));
}
function verify(res){
 const all=[];
 for(const r of res.routes){
  const nodes=r.nodes;if(nodes[0]!==res.start||nodes.at(-1)!==res.start)throw Error('open route');
  let m=new Map(),length=0;
  for(let i=1;i<nodes.length;i++){
   let u=nodes[i-1],v=nodes[i],k=g.offset[u];while(k<g.offset[u+1]&&g.neighbor[k]!==v)k++;
   if(k===g.offset[u+1])throw Error('invalid edge');
   let l=g.length[k];length+=l;m.set(Math.min(u,v)*g.x.length+Math.max(u,v),l);
  }
  let uniq=[...m.values()].reduce((a,b)=>a+b,0);
  if(Math.abs(length-r.length)>.01||Math.abs(length/res.plan.target-1)>.05000001||1-uniq/length>.10000001||r.estimatedMinutes>res.plan.budget+1e-7)throw Error('threshold');
  for(const [n,L] of all){let sum=0;for(const [k,l] of m)if(n.has(k))sum+=l;if(sum/Math.min(length,L)>.70000001)throw Error('overlap')}
  all.push([m,length]);
  if(Math.abs(r.phases[0].from)>1e-8||Math.abs(r.phases.at(-1).to-length)>1e-7)throw Error('phase bounds');
  for(let i=1;i<r.phases.length;i++)if(r.phases[i].from!==r.phases[i-1].to)throw Error('phase gap');
 }
}
const hard={start:nearest(g,0,0).node,mode:'tempo',budget:41,phases:[{name:'Warm-up',minutes:10,pace:6.25},{name:'Tempo',kind:'work',minutes:20,pace:5.25},{name:'Cool-down',minutes:10,pace:6.25}]};
for(const mode of ['tempo','easy','hill']){let r=generate(g,{...hard,mode});verify(r);console.log(mode,r.routes.map(x=>({length:x.length,gain:x.gain,focus:x.focusSignals,phases:x.phases.map(p=>p.to-p.from)})));}
try{normalizePlan({...hard,budget:20});throw Error('budget validation failed')}catch(e){if(!e.message.includes('exceeds'))throw e}
fs.writeFileSync(new URL('./node-benchmark.json',import.meta.url),JSON.stringify(out,null,2));
