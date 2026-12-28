import {generate} from './engine.mjs';
import {loadGraph,validateGraph} from './region-loader.mjs';
import {getRegion} from './regions.mjs';
let graph,regionId,version;
self.onmessage=async({data})=>{
 if(data.type==='init'){
  try{
   const r=getRegion(data.regionId);
   graph=data.buffer?await validateGraph(r.id,data.meta,data.buffer):(await loadGraph(r.id)).graph;
   regionId=r.id;version=r.graphVersion;
   postMessage({type:'ready',regionId,graphVersion:version});
  }catch(e){postMessage({type:'error',message:e.message});}
 }else if(data.type==='generate'){
  try{
   if(!graph||data.req.regionId!==regionId)throw Error('Routing region is not loaded.');
   const result=generate(graph,data.req,p=>postMessage({type:'progress',id:data.id,regionId,...p}));
   postMessage({type:'result',id:data.id,regionId,graphVersion:version,result});
  }catch(e){postMessage({type:'error',id:data.id,regionId,message:e.message});}
 }
};
