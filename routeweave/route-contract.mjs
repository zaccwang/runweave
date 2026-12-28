// V10: explicit human pace format and deterministic public-start lookup.
import {normalizePlan} from './engine.mjs';
import {getRegion,DEFAULT_REGION} from './regions.mjs';
export const GRAPH_VERSION=getRegion().graphVersion; // legacy baseline alias
export const PUBLIC_IDS=getRegion().publicIds; // legacy baseline alias
export function paceSeconds(value){
 if(typeof value!=='string'||!/^\d{1,2}:[0-5]\d$/.test(value))throw Error('Pace must be a verbatim M:SS string, e.g. 6:40.');
 const [m,s]=value.split(':').map(Number),n=m*60+s;
 if(n<120||n>1200)throw Error('Pace outside supported 2:00–20:00 min/km range.');
 return n;
}
export function formatPace(seconds){const n=Math.round(seconds);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
// Validate independently of the runtime's JSON Schema; reject undeclared args before
// any graph fetch or worker allocation, even when called by a different site.
function onlyKeys(value,keys){
 return value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
}
export function validatePublicRequest(args){
 if(!onlyKeys(args,['mode','publicStartId','budget','phases'])&&!onlyKeys(args,['regionId','mode','publicStartId','budget','phases']))throw Error('Use only regionId, mode, publicStartId, budget, phases.');
 const region=getRegion(Object.hasOwn(args,'regionId')?args.regionId:DEFAULT_REGION);
 if(!['easy','tempo','hill'].includes(args.mode))throw Error('Unsupported workout mode.');
 if(!Number.isInteger(args.publicStartId)||!region.publicIds.includes(args.publicStartId))throw Error('Use an available public start ID from get_coverage (not a graph node ID).');
 if(!Number.isFinite(args.budget)||args.budget<1||args.budget>480)throw Error('Budget must be 1–480 minutes.');
 if(!Array.isArray(args.phases)||args.phases.length<1||args.phases.length>8)throw Error('Use 1–8 phases.');
 const phases=args.phases.map((p,i)=>{
  if(!onlyKeys(p,['kind','minutes','pace'])||!['easy','work'].includes(p.kind)||!Number.isFinite(p.minutes)||p.minutes<.01||p.minutes>180)throw Error('Invalid phase fields, kind or duration.');
  return {name:'Phase '+(i+1),kind:p.kind,minutes:p.minutes,pace:paceSeconds(p.pace)/60};
 });
 const plan=normalizePlan({mode:args.mode,budget:args.budget,phases});
 return {phases,plan,region};
}
export function compilePublic(args,meta){
 const {phases,region}=validatePublicRequest(args);
 if(meta.nodeCount!==region.nodes||meta.bytes!==region.bytes)throw Error('Wrong region metadata.');
 const start=meta.testOrigins.find(x=>x.id===args.publicStartId)?.node;
 if(!Number.isInteger(start))throw Error('Public start unavailable for this graph.');
 const input={regionId:region.id,mode:args.mode,start,budget:args.budget,phases};
 const plan=normalizePlan(input);
 return {input,plan,publicStartId:args.publicStartId,requested:{regionId:region.id,mode:args.mode,publicStartId:args.publicStartId,budget:args.budget,phases:args.phases.map(p=>({kind:p.kind,minutes:p.minutes,pace:p.pace}))}};
}
function assert(cond,message){if(!cond)throw Error('Route result rejected: '+message);}
export function validateComputed(result,input){
 const plan=normalizePlan(input);
 assert(result.start===input.start,'start mismatch');
 assert(Math.abs(result.plan.target-plan.target)<1e-6&&Math.abs(result.plan.minutes-plan.minutes)<1e-6,'plan mismatch');
 assert(Array.isArray(result.routes)&&result.routes.length<=3,'route count');
 for(const r of result.routes){
  assert(Array.isArray(r.nodes)&&r.nodes[0]===input.start&&r.nodes.at(-1)===input.start,'open or wrong-start loop');
  assert(Number.isFinite(r.length)&&Math.abs(r.length/plan.target-1)<=.05000002,'distance outside ±5%');
  assert(Number.isFinite(r.estimatedMinutes)&&Math.abs(r.estimatedMinutes-r.length/plan.target*plan.minutes)<1e-6,'distance / moving time mismatch');
  assert(r.estimatedMinutes<=plan.budget+1e-6,'over time budget');
  assert(Number.isFinite(r.repeat)&&r.repeat>=0&&r.repeat<=.10000002,'repeat outside limit');
  assert(Number.isFinite(r.overlap)&&r.overlap>=0&&r.overlap<=.70000002,'overlap outside limit');
  assert(Number.isFinite(r.gain)&&r.gain>=0&&Number.isInteger(r.signals)&&r.signals>=0&&Number.isInteger(r.focusSignals)&&r.focusSignals>=0&&Number.isFinite(r.focusLongest)&&r.focusLongest>=0&&r.focusLongest<=r.length+1e-6,'invalid measured metrics');
 }
 return plan;
}
// Attribution accompanies produced route data even when an external agent renders it.
export function dataAttribution(regionId){
 const r=getRegion(regionId);
 return {roadData:'© OpenStreetMap contributors',copyrightUrl:'https://www.openstreetmap.org/copyright',databaseLicense:'ODbL-1.0',databaseLicenseUrl:'https://opendatacommons.org/licenses/odbl/1-0/',terrain:'USGS 3DEP',databaseUrl:new URL(r.binary,import.meta.url).href,metadataUrl:new URL(r.meta,import.meta.url).href};
}
export function summarizeComputed(result,input,{publicStartId=null,requested=null}={}){
 const plan=validateComputed(result,input);
 const region=getRegion(input.regionId??DEFAULT_REGION);
 return {ok:true,regionId:region.id,region:region.name,graphVersion:region.graphVersion,dataAttribution:dataAttribution(region.id),publicStartId,
  requested,normalized:{regionId:region.id,mode:plan.mode,publicStartId,budgetMinutes:plan.budget,plannedMovingMinutes:plan.minutes,targetKm:+(plan.target/1000).toFixed(6),phases:plan.phases.map(p=>({kind:p.kind,minutes:p.minutes,paceSeconds:Math.round(p.pace*60),pace:formatPace(p.pace*60)}))},
  routeCount:result.routes.length,targetKm:+(plan.target/1000).toFixed(6),computeMs:Math.round(result.ms),
  routes:result.routes.map((r,i)=>({id:String.fromCharCode(65+i),km:+(r.length/1000).toFixed(3),minutes:+r.estimatedMinutes.toFixed(2),pace:formatPace(r.estimatedMinutes/(r.length/1000)*60),ascentM:Math.round(r.gain),mappedSignals:r.signals,workSignals:r.focusSignals,longestWorkGapKm:+(r.focusLongest/1000).toFixed(3),repeatedPercent:+(r.repeat*100).toFixed(1),overlapPercent:+(r.overlap*100).toFixed(1)})),
  checks:{status:'pass',scope:'Worker-result consistency: start, closed loop, ±5% distance, duration/pace arithmetic, budget, repeat and overlap bounds. Not field verification.'},
  limitations:'Moving times exclude delays; mapped signals and elevation are estimates. No live closures or safety guarantee.'};
}
