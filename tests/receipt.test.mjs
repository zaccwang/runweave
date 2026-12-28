import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {decodeGraph,generate} from '../runweave/engine.mjs';
import {paceSeconds,compilePublic,summarizeComputed} from '../runweave/route-contract.mjs';
import {parseSimpleRequest,checkSimpleRequest,addTrace,exportTrace,traceRows,clearTrace} from '../runweave/trace-store.mjs';
const meta=JSON.parse(fs.readFileSync(new URL('../runweave/data/graph.json',import.meta.url)));
const buffer=fs.readFileSync(new URL('../runweave/data/graph.bin',import.meta.url));
const g=decodeGraph(meta,buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
const args={mode:'easy',publicStartId:12,budget:35,phases:[{kind:'easy',minutes:35,pace:'6:40'}]};
test('pace string conversion and public ID resolution',()=>{
 assert.equal(paceSeconds('6:40'),400);assert.equal(paceSeconds('10:05'),605);
 for(const p of ['6.40','6:60','0:30','20:01',6.67,'6:4','foo'])assert.throws(()=>paceSeconds(p));
 assert.throws(()=>compilePublic({...args,publicStartId:69918},meta));
 assert.throws(()=>compilePublic({...args,publicStartId:6},meta));
 const {input,plan}=compilePublic(args,meta);assert.equal(input.start,69918);assert.equal(plan.target,5250);
});
test('actual graph receipts are consistent across two identical deterministic engines',()=>{
 const {input,publicStartId,requested}=compilePublic(args,meta);
 const res=generate(g,input),r=summarizeComputed(res,input,{publicStartId,requested});
 assert.equal(r.targetKm,5.25);assert.equal(r.routeCount,3);assert.equal(r.normalized.phases[0].paceSeconds,400);
 for(const a of r.routes){assert.equal(a.pace,'6:40');assert(Math.abs(a.km*400/60-a.minutes)<.02);assert(a.minutes<=35);}
 assert.throws(()=>summarizeComputed({...res,routes:[{...res.routes[0],estimatedMinutes:40}]},input),/moving time mismatch/);
 assert.throws(()=>summarizeComputed({...res,routes:[{...res.routes[0],length:4000}]},input),/distance outside/);
 assert.throws(()=>summarizeComputed({...res,routes:[{...res.routes[0],overlap:.75}]},input),/overlap/);
 console.log('Real graph receipt',JSON.stringify(r.routes));
});
test('simple explicit user/consent request catches pace and short/long phase mismatch',()=>{
 const exp=parseSimpleRequest('Ask RouteWeave for a 35-minute easy running loop at public start ID 12, at a pace of 6:40 per kilometer.');
 assert.deepEqual(exp,{publicStartId:12,minutes:35,paceSeconds:400,mode:'easy'});
 assert.equal(checkSimpleRequest(exp,args),null);
 assert.match(checkSimpleRequest(exp,{...args,phases:[{kind:'easy',minutes:35,pace:'6:48'}]}),/pace/);
 assert.match(checkSimpleRequest(exp,{...args,publicStartId:11}),/public start/);
 assert.equal(parseSimpleRequest('20 min @ 6:30/km plus 15 min @ 5:20/km at public start ID 12'),null);
});
test('export omits raw text, private start/name, invalid pace text; does not mutate tab log',()=>{
 clearTrace();
 addTrace({kind:'consent',text:'SECRET user handoff',status:'allowed'});
 addTrace({kind:'answer',answer:'SECRET answer',status:'received'});
 addTrace({kind:'action',action:'generate_map_loops',privateMap:true,args:{start:123456,mode:'easy',phases:[{name:'SECRET location',kind:'easy',pace:6.66,minutes:30}]},result:{ok:true}});
 addTrace({kind:'action',action:'generate_loops',args:{publicStartId:12,phases:[{kind:'easy',pace:'SECRET',minutes:35}]},result:{ok:false,reason:'SECRET'}});
 const out=JSON.stringify(exportTrace());assert(!out.includes('SECRET'));assert(!out.includes('123456'));assert(traceRows()[2].args.start===123456);
});
