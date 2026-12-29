// Local playground adapter, not a new public API or privileged geometry action.
import {definitions} from './route-service.mjs';
import {createPublicGate} from './public-gate.mjs';
import {getRegion,DEFAULT_REGION} from './regions.mjs';
import {validatePublicRequest} from './route-contract.mjs';

export const MAX_REQUEST_CHARS=4096;
export function exampleRequest(action,regionId=DEFAULT_REGION){
 const r=getRegion(regionId);
 if(action==='get_coverage')return {regionId:r.id};
 if(action!=='generate_loops')throw Error('Choose a public action.');
 const preferred=r.id==='new-york'?13:12;
 return {regionId:r.id,mode:'easy',publicStartId:r.publicIds.includes(preferred)?preferred:r.publicIds[0],budget:35,phases:[{kind:'easy',minutes:35,pace:'6:40'}]};
}
export function parseRequest(text){
 if(typeof text!=='string'||!text.trim()||text.length>MAX_REQUEST_CHARS)throw Error('Enter a JSON object of at most 4096 characters.');
 let value;try{value=JSON.parse(text);}catch{throw Error('Invalid JSON. Correct the syntax and execute again.');}
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Action arguments must be a JSON object.');
 return value;
}
export function canonicalPublicRequest(args){
 const {region}=validatePublicRequest(args);
 return {regionId:region.id,mode:args.mode,publicStartId:args.publicStartId,budget:args.budget,phases:args.phases.map(({kind,minutes,pace})=>({kind,minutes,pace}))};
}
export function previewHref(args){
 return './preview.html#request='+encodeURIComponent(JSON.stringify(canonicalPublicRequest(args)));
}
export function parsePreviewRequest(hash){
 if(typeof hash!=='string'||!hash.startsWith('#request='))return null;
 // Fragments contain only a bounded, validated public tuple; no private node or free text.
 if(hash.length>MAX_REQUEST_CHARS*3+9)throw Error('Invalid preview request.');
 try{return canonicalPublicRequest(parseRequest(decodeURIComponent(hash.slice(9))));}
 catch{throw Error('Invalid public request for the map preview.');}
}
export function createPlaygroundExecutor({actions=definitions(),gate=createPublicGate()}={}){
 const byName=new Map(actions.filter(d=>['get_coverage','generate_loops'].includes(d.name)).map(d=>[d.name,d.execute]));
 return async (action,args)=>{
  const execute=byName.get(action);
  if(!execute)return {ok:false,code:'INVALID_REQUEST',reason:'Choose one of the two public actions.'};
  return action==='generate_loops'?gate(()=>execute(args)):execute(args);
 };
}
