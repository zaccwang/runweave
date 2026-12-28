import {validateGraph,runCases,summarize} from '../tests/benchmark-core.mjs';
self.onmessage=async({data})=>{
  try{
    const region=data.region;
    if(!['bellevue','new-york','boston'].includes(region))throw Error('Invalid region');
    const base=new URL('../packs/'+region+'/',import.meta.url);
    const t0=performance.now();
    const [meta,buffer]=await Promise.all([
      fetch(new URL('graph.json',base),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Metadata '+r.status);return r.json();}),
      fetch(new URL('graph.bin',base),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Graph '+r.status);return r.arrayBuffer();})
    ]);
    const t1=performance.now();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),x=>x.toString(16).padStart(2,'0')).join('');
    const g=validateGraph(meta,buffer,hash,region);
    const t2=performance.now();
    self.postMessage({type:'loaded',nodes:meta.nodeCount,graphBytes:meta.bytes});
    const rows=runCases(g,(row,i,n)=>self.postMessage({type:'progress',row,i,n}));
    const result=summarize(meta,rows,'browser-worker',{
      graphSHA256:hash,fetchMs:Number((t1-t0).toFixed(3)),hashDecodeValidateMs:Number((t2-t1).toFixed(3)),
      coldWorkerReadyMs:Number((t2-t0).toFixed(3)),userAgent:self.navigator.userAgent});
    self.postMessage({type:'done',result});
  }catch(e){self.postMessage({type:'error',message:String(e.message||e)});}
};
