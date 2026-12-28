import {normalizePlan} from './engine.mjs';
import {GRAPH_VERSION,compilePublic,summarizeComputed,validatePublicRequest,dataAttribution} from './route-contract.mjs';
import {REGIONS,REGION_IDS,getRegion,DEFAULT_REGION} from './regions.mjs';
import {readMeta} from './region-loader.mjs';
export {GRAPH_VERSION};
let worker=null,activeRegion=null,ready=null,seq=0,queue=Promise.resolve(),pending=new Map();
const metadata=new Map();
function metaFor(id){if(!metadata.has(id))metadata.set(id,readMeta(id).catch(e=>{metadata.delete(id);throw e}));return metadata.get(id);}
function reset(reason){worker?.terminate();worker=null;ready=null;activeRegion=null;for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error(reason));}pending.clear();}
function getWorker(id){
 if(worker&&activeRegion===id)return ready;
 reset('Switching region worker.');
 activeRegion=id;const region=getRegion(id),w=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});worker=w;
 ready=new Promise((resolve,reject)=>{
  const initTimer=setTimeout(()=>{reject(Error('Route worker initialization timed out'));if(worker===w)reset('Route worker initialization timed out');},20000);
  w.onmessage=({data:m})=>{
   if(worker!==w)return;
   if(m.type==='ready'){clearTimeout(initTimer);if(m.regionId!==id||m.graphVersion!==region.graphVersion){reject(Error('Worker region/version mismatch'));reset('Worker region/version mismatch');}else resolve();return;}
   if(m.id===undefined&&m.type==='error'){clearTimeout(initTimer);reject(Error(m.message));reset('Route worker failed to initialize');return;}
   const p=pending.get(m.id);if(!p||m.type==='progress')return;
   pending.delete(m.id);clearTimeout(p.timer);
   if(m.type==='result'&&m.regionId===id&&m.graphVersion===region.graphVersion)p.resolve(m.result);else p.reject(Error(m.message||'Worker region mismatch'));
  };
  w.onerror=()=>{clearTimeout(initTimer);reject(Error('Route worker unavailable'));if(worker===w)reset('Route worker unavailable');};
  w.postMessage({type:'init',regionId:id});
 });
 return ready;
}
const only=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const regionProp={type:'string',enum:REGION_IDS,description:'Explicit supported region ID. If omitted for a legacy call, Bellevue only; never guess another city.'};
export const coverageSchema={type:'object',properties:{regionId:regionProp},additionalProperties:false};
export async function getCoverage(args={}){
 if(!only(args,[])&&!only(args,['regionId']))return {ok:false,code:'INVALID_REQUEST',reason:'Only regionId is accepted.'};
 try{
  const r=getRegion(Object.hasOwn(args,'regionId')?args.regionId:DEFAULT_REGION),meta=await metaFor(r.id);
  return {ok:true,regionId:r.id,graphVersion:r.graphVersion,dataAttribution:dataAttribution(r.id),region:r.name,coverage:r.coverage,nodes:r.nodes,edges:r.edges,
   regions:REGIONS.map(({id,name,coverage,graphVersion,nodes,bytes,timezone})=>({regionId:id,name,coverage,graphVersion,nodes,bytes,timezone})),
   publicStarts:meta.testOrigins.map(({id,node,lat,lon})=>({id,node,lat,lon})),limitations:'Bounded static OSM study areas, estimated terrain and mapped signals, no live closures or traffic; 1–14 km. Public bridge: up to six compute requests per minute per frame, one in flight; public summaries only.'};
 }catch(e){return {ok:false,code:'INVALID_REQUEST',reason:String(e.message||e)};}
}
const phasesPublic={type:'array',minItems:1,maxItems:8,items:{type:'object',additionalProperties:false,required:['kind','minutes','pace'],properties:{kind:{type:'string',enum:['easy','work']},minutes:{type:'number',minimum:0.01,maximum:180},pace:{type:'string',minLength:4,maxLength:5,description:'Verbatim M:SS min/km e.g. 6:40. Never convert or alter the requested pace.'}}}};
export const publicRequestSchema={type:'object',additionalProperties:false,required:['mode','publicStartId','budget','phases'],properties:{regionId:regionProp,mode:{type:'string',enum:['easy','tempo','hill']},publicStartId:{type:'integer',minimum:0,maximum:29,description:'Copy the public start ID from coverage for this region, not the underlying graph node.'},budget:{type:'number',minimum:1,maximum:480,description:'With one duration use that duration.'},phases:phasesPublic}};
export const mapRequestSchema={type:'object',additionalProperties:false,required:['regionId','graphVersion','mode','start','budget','phases','detail'],properties:{regionId:regionProp,graphVersion:{type:'string'},mode:{type:'string',enum:['easy','tempo','hill']},start:{type:'integer',minimum:0,maximum:Math.max(...REGIONS.map(r=>r.nodes))-1},budget:{type:'number',minimum:1,maximum:480},phases:{type:'array',minItems:1,maxItems:8,items:{type:'object',additionalProperties:false,required:['name','kind','minutes','pace'],properties:{name:{type:'string',maxLength:40},kind:{type:'string',enum:['easy','work']},minutes:{type:'number',minimum:0.01,maximum:180},pace:{type:'number',minimum:2,maximum:20}}}},detail:{type:'string',enum:['summary','geometry']}}};
export function validateMap(args){
 if(!only(args,['regionId','graphVersion','mode','start','budget','phases','detail']))throw Error('Map request requires regionId, graphVersion and exact route parameters.');
 const r=getRegion(args.regionId);
 if(args.graphVersion!==r.graphVersion)throw Error('Map graph version mismatch. Refresh both sites.');
 if(!Number.isInteger(args.start)||args.start<0||args.start>=r.nodes||!['easy','tempo','hill'].includes(args.mode)||!['summary','geometry'].includes(args.detail)||!Number.isFinite(args.budget)||args.budget<1||args.budget>480||!Array.isArray(args.phases)||args.phases.length<1||args.phases.length>8||args.phases.some(p=>!only(p,['name','kind','minutes','pace'])||typeof p.name!=='string'||p.name.length>40||!['easy','work'].includes(p.kind)||!Number.isFinite(p.minutes)||p.minutes<.01||p.minutes>180||!Number.isFinite(p.pace)||p.pace<2||p.pace>20))throw Error('Invalid map route parameters.');
 normalizePlan(args);return r;
}
function compute(input){
 const task=async()=>{
  const id=getRegion(input.regionId).id;normalizePlan(input);
  await getWorker(id);
  return new Promise((resolve,reject)=>{const requestId=++seq,timer=setTimeout(()=>{pending.delete(requestId);reject(Error('Route computation timed out'));reset('Route computation timed out');},15000);pending.set(requestId,{resolve,reject,timer});worker.postMessage({type:'generate',id:requestId,req:input});});
 };
 const p=queue.then(task,task);queue=p.catch(()=>{});return p;
}
export async function solvePublic(args){
 let region;try{({region}=validatePublicRequest(args));}catch(e){return {ok:false,code:'INVALID_REQUEST',reason:String(e.message||e)};}
 try{const {input,publicStartId,requested}=compilePublic(args,await metaFor(region.id));return summarizeComputed(await compute(input),input,{publicStartId,requested});}
 catch(e){return {ok:false,reason:String(e.message||e)};}
}
const clean=r=>{const {keys,...rest}=r;return {...rest,cumulative:rest.cumulative.map(v=>+v.toFixed(2)),elevation:rest.elevation.map(v=>+v.toFixed(1))};};
export async function solveMap(args){
 try{const r=validateMap(args),result=await compute(args),summary=summarizeComputed(result,args);
  if(args.detail==='geometry')return {ok:true,regionId:r.id,graphVersion:r.graphVersion,summary,result:{...result,routes:result.routes.map(clean)}};
  return summary;
 }catch(e){return {ok:false,code:'INVALID_REQUEST',reason:String(e.message||e)};}
}
export function definitions(extra={}){return [
 {name:'get_coverage',effect:'read',description:'Read available study regions and public starts for the requested regionId (legacy default Bellevue). Call before generating loops. No private data.',inputSchema:coverageSchema,execute:getCoverage,...extra},
 {name:'generate_loops',effect:'read',description:'Compute up to three constrained closed running routes. Pass the explicitly requested regionId and publicStartId from that region coverage, exact duration and M:SS pace. Do not invent numeric results; receipt is authoritative.',inputSchema:publicRequestSchema,execute:solvePublic,...extra}];}
export function mapDefinition(extra={}){return {name:'generate_map_loops',effect:'read',description:'Consented map geometry operation with region and exact graph version; not an AI tool.',inputSchema:mapRequestSchema,execute:solveMap,...extra};}
