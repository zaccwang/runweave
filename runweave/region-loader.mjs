import {getRegion} from './regions.mjs';
import {decodeGraph} from './engine.mjs';
export async function digest(buffer){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function read(url){const r=await fetch(new URL(url,import.meta.url),{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Region data unavailable: '+r.status);return r.arrayBuffer();}
export async function validateMeta(regionId,raw){
 const region=getRegion(regionId);
 if(await digest(raw)!==region.metaSHA256)throw Error('Region metadata version mismatch.');
 const meta=JSON.parse(new TextDecoder().decode(raw));
 if(meta.bytes!==region.bytes||meta.nodeCount!==region.nodes||meta.edgeCount!==region.edges||!Array.isArray(meta.testOrigins)||JSON.stringify(meta.testOrigins.map(x=>x.id))!==JSON.stringify(region.publicIds))throw Error('Region metadata inconsistent.');
 return meta;
}
export async function readMeta(regionId){const r=getRegion(regionId);return validateMeta(r.id,await read(r.meta));}
export async function validateGraph(regionId,meta,buffer){
 const region=getRegion(regionId);
 if(buffer.byteLength!==region.bytes||await digest(buffer)!==region.graphSHA256)throw Error('Region graph version mismatch.');
 if(meta.bytes!==region.bytes||meta.nodeCount!==region.nodes||meta.edgeCount!==region.edges||!meta.center?.every(Number.isFinite)||!meta.scale?.every(x=>Number.isFinite(x)&&x>0))throw Error('Region graph metadata inconsistent.');
 return decodeGraph(meta,buffer);
}
export async function loadGraph(regionId){
 const r=getRegion(regionId);
 const [meta,buffer]=await Promise.all([readMeta(r.id),read(r.binary)]);
 const graph=await validateGraph(r.id,meta,buffer);
 return {graph,meta,buffer};
}
export function latLon(meta,x,y){return {lat:meta.center[1]+y/meta.scale[1],lon:meta.center[0]+x/meta.scale[0]};}
