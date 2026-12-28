import fs from 'node:fs';
import {decodeGraph,generate,nearest} from '../runweave/engine.mjs';
const meta=JSON.parse(fs.readFileSync(new URL('../runweave/data/graph.json',import.meta.url)));
const buf=fs.readFileSync(new URL('../runweave/data/graph.bin',import.meta.url));
const g=decodeGraph(meta,buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));
const rows=[];
for(const {id,node} of meta.testOrigins){
 const req={start:node,budget:42,phases:[{name:'Warm-up',minutes:10,pace:6.25},{name:'Tempo',kind:'work',minutes:20,pace:5.25},{name:'Cool-down',minutes:10,pace:6.25}]};
 const data={id};
 for(const mode of ['tempo','easy','hill']){
  let x=generate(g,{...req,mode});
  const r=x.routes[0];
  data[mode]=r?{count:x.routes.length,signals:r.focusSignals,climb:r.gain,workClimb:r.focusGain,km:r.length/1000,mins:r.estimatedMinutes,phases:r.phases}:null;
 }
 rows.push(data)
}
fs.writeFileSync(new URL('phase-check.json',import.meta.url),JSON.stringify(rows,null,2))
console.log(rows.length);
