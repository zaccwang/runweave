import {decodeGraph,generate} from '../engine.mjs';

export const BASELINE_SHA='dfe9e58ac7ea9da48a014a17a732ced448a4f30cc7ccee0d0aa9f7bf36d69d69';
export const DISTANCES=[3,5,8,10];
const arrNames=['x','y','z','signal','offset','neighbor','length','road'];
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
export function validateGraph(meta,buf,checksum,region){
  assert(meta.nodeCount>=2&&meta.edgeCount>=2,'Empty graph');
  assert(Number.isInteger(meta.nodeCount)&&Number.isInteger(meta.edgeCount),'Invalid graph dimensions');
  assert(meta.bytes===20*meta.nodeCount+12*meta.edgeCount+4&&buf.byteLength===meta.bytes,'Binary size mismatch');
  assert(meta.bytes<=25*1024**2,'Graph file exceeds 25 MiB');
  const expected=region==='bellevue'?BASELINE_SHA:meta.graphSHA256;
  assert(typeof expected==='string'&&expected===checksum,'Graph SHA256 mismatch');
  assert(region==='bellevue'||(meta.regionId===region&&meta.graphVersion===region+'-'+checksum.slice(0,16)),'Region identity mismatch');
  assert(meta.schema&&Object.keys(meta.schema).length===arrNames.length,'Unexpected schema');
  let offset=0;
  for(const [i,name] of arrNames.entries()){
    const v=meta.schema[name],len=i<4?meta.nodeCount:i===4?meta.nodeCount+1:meta.edgeCount;
    const type=['x','y','z','length'].includes(name)?'float32':'uint32';
    assert(v?.offset===offset&&v?.length===len&&v?.type===type,'Invalid field '+name);
    offset+=len*4;
  }
  const g=decodeGraph(meta,buf);
  assert(g.offset[0]===0,'Invalid CSR beginning');
  assert(g.x.every(Number.isFinite)&&g.y.every(Number.isFinite)&&g.z.every(Number.isFinite),'Nonfinite coordinate or elevation');
  for(let u=0;u<g.x.length;u++){
    assert(g.offset[u]<=g.offset[u+1]&&g.offset[u+1]<=g.neighbor.length,'Invalid CSR offsets');
    for(let k=g.offset[u];k<g.offset[u+1];k++){
      const v=g.neighbor[k];
      assert(v<g.x.length&&u!==v&&Number.isFinite(g.length[k])&&g.length[k]>0,'Invalid graph edge');
      let back=false;for(let j=g.offset[v];j<g.offset[v+1];j++){if(g.neighbor[j]===u&&Math.abs(g.length[j]-g.length[k])<.001){back=true;break;}}
      assert(back,'Missing reciprocal edge or asymmetric length');
    }
  }
  assert(Array.isArray(meta.testOrigins),'Missing origins');
  assert(new Set(meta.testOrigins.map(x=>x.id)).size===meta.testOrigins.length&&new Set(meta.testOrigins.map(x=>x.node)).size===meta.testOrigins.length,'Duplicate test origin ID or node');
  assert(meta.testOrigins.every(o=>Number.isInteger(o.id)&&Number.isInteger(o.node)&&o.node>=0&&o.node<g.x.length&&Number.isFinite(o.lat)&&Number.isFinite(o.lon)),'Bad test origin');
  return g;
}
function verify(g,req,result,target,minutes){
  assert(result.start===req.start,'Wrong origin');
  assert(Array.isArray(result.routes)&&result.routes.length<=3,'Bad route count');
  const prior=[];
  for(const r of result.routes){
    const nodes=r.nodes;assert(Array.isArray(nodes)&&nodes.length>=2&&nodes[0]===req.start&&nodes.at(-1)===req.start,'Not a closed route');
    let length=0,keys=new Map();
    for(let i=1;i<nodes.length;i++){
      let u=nodes[i-1],v=nodes[i],k=g.offset[u];assert(Number.isInteger(u)&&u>=0&&u<g.x.length&&Number.isInteger(v)&&v>=0&&v<g.x.length,'Bad node index');
      while(k<g.offset[u+1]&&g.neighbor[k]!==v)k++;
      assert(k<g.offset[u+1],'Invalid route edge');let l=g.length[k];length+=l;keys.set(Math.min(u,v)*g.x.length+Math.max(u,v),l);
    }
    const uniq=[...keys.values()].reduce((a,b)=>a+b,0);
    assert(Math.abs(length-r.length)<=.01,'Route length mismatch');
    assert(Math.abs(length/target-1)<=.05000001,'Distance >5% tolerance');
    assert(1-uniq/length<=.10000001&&Math.abs(r.repeat-(1-uniq/length))<1e-6,'Repeat >10% or inconsistent');
    const expectedMinutes=minutes*length/target;
    assert(Math.abs(r.estimatedMinutes-expectedMinutes)<.0001&&expectedMinutes<=req.budget+1e-7,'Moving time arithmetic/budget');
    for(const p of prior){let shared=0;for(const [k,l] of keys)if(p.keys.has(k))shared+=l;assert(shared/Math.min(length,p.length)<=.70000001,'Overlap >70%');}
    prior.push({keys,length});
    assert(r.phases.length===req.phases.length&&r.phases[0].from===0&&Math.abs(r.phases.at(-1).to-length)<1e-6,'Phase bounds');
    for(let i=1;i<r.phases.length;i++)assert(r.phases[i].from===r.phases[i-1].to,'Phase gap');
    assert(Number.isFinite(r.gain)&&r.gain>=0,'Bad elevation gain');
  }
}
export function runCases(g,progress=()=>{}){
  const out=[];let total=g.meta.testOrigins.length*DISTANCES.length;
  for(const {id,node} of g.meta.testOrigins)for(const km of DISTANCES){
    const minutes=km*6,req={start:node,mode:'tempo',budget:minutes*1.05+0.1,phases:[
      {name:'Warm-up',kind:'easy',minutes:minutes/4,pace:6},
      {name:'Tempo',kind:'work',minutes:minutes/2,pace:6},
      {name:'Cool-down',kind:'easy',minutes:minutes/4,pace:6}]};
    const start=performance.now(),r=generate(g,req),computeMs=performance.now()-start;
    verify(g,req,r,km*1000,minutes);
    const row={id,km,count:r.routes.length,computeMs:Number(computeMs.toFixed(3)),engineMs:r.ms,
      stage:r.stage,routes:r.routes.map(x=>({km:x.length/1000,movingMinutes:x.estimatedMinutes,repeat:x.repeat,signals:x.focusSignals,gain:x.gain}))};
    out.push(row);progress(row,out.length,total);
  }
  return out;
}
function percentile(vals,q){if(!vals.length)return null;const v=[...vals].sort((a,b)=>a-b);return v[Math.max(0,Math.ceil(q*v.length)-1)];}
export function summarize(meta,rows,environment,extra={}){
  const total=rows.length,one=rows.filter(x=>x.count>=1).length,three=rows.filter(x=>x.count===3).length;
  const p95=percentile(rows.map(x=>x.computeMs),.95);
  const checks={minimumCases:total>=76,oneRouteRate:total>0&&one/total>=.90,threeRouteRate:total>0&&three/total>=.85,
    graphPreferredSize:meta.bytes<=8_000_000,workerP95:environment==='browser-worker'&&p95!==null?p95<=500:null};
  const spatial=checks.minimumCases&&checks.oneRouteRate&&checks.threeRouteRate;
  return {regionId:meta.regionId||'bellevue',graphVersion:meta.graphVersion||'bellevue-2026-12-27-v5',
    environment,createdAt:new Date().toISOString(),nodes:meta.nodeCount,edges:meta.edgeCount,graphBytes:meta.bytes,graphMB:Number((meta.bytes/1e6).toFixed(3)),
    origins:meta.testOrigins.length,rejectedOrigins:meta.rejectedOrigins||[],cases:total,atLeastOne:one,allThree:three,
    oneRatePercent:total?Number((100*one/total).toFixed(2)):0,threeRatePercent:total?Number((100*three/total).toFixed(2)):0,
    distanceBreakdown:DISTANCES.map(km=>{const x=rows.filter(r=>r.km===km);return {km,cases:x.length,atLeastOne:x.filter(r=>r.count>=1).length,allThree:x.filter(r=>r.count===3).length};}),
    computeMedianMs:percentile(rows.map(x=>x.computeMs),.5),computeP95Ms:p95,computeMaxMs:percentile(rows.map(x=>x.computeMs),1),
    allReturnedRoutesPassedAssertions:true,checks,spatialStatus:spatial?'PASS':'FAIL',
    qualification:!spatial?'FAIL_SPATIAL':environment==='browser-worker'?(checks.workerP95&&checks.graphPreferredSize?'PASS_FEASIBILITY':'REVIEW_PERFORMANCE_OR_SIZE'):'PENDING_BROWSER',
    ...extra,rows};
}
