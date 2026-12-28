// RunWeave V5 -- deterministic, offline routing on a reciprocal walking graph.
export function decodeGraph(meta, buffer) {
  if(buffer.byteLength!==meta.bytes) throw Error('Incomplete route graph.');
  const g={meta};
  for(const [k,s] of Object.entries(meta.schema)){
    const T=s.type==='float32'?Float32Array: s.type==='uint32'?Uint32Array:null;
    if(!T)throw Error('Unknown graph array type: '+s.type);
    g[k]=new T(buffer,s.offset,s.length);
  }
  if(g.offset.length!==meta.nodeCount+1 || g.offset[meta.nodeCount]!==meta.edgeCount)throw Error('Bad graph offsets.');
  return g;
}
export function nearest(g,x,y) {
  let best=-1,dd=Infinity;
  for(let i=0;i<g.x.length;i++){
    let d=(g.x[i]-x)**2+(g.y[i]-y)**2;
    if(d<dd){dd=d;best=i;}
  }
  return {node:best,distance:Math.sqrt(dd)};
}
class Heap{
  constructor(){this.ids=[];this.ds=[];}
  push(v,d){let a=this.ids,b=this.ds,i=a.length;a.push(v);b.push(d);while(i){const j=(i-1)>>1;if(b[j]<=d)break;a[i]=a[j];b[i]=b[j];i=j;}a[i]=v;b[i]=d;}
  pop(){let a=this.ids,b=this.ds,v=a[0],d=b[0],x=a.pop(),y=b.pop(),i=0;
    if(a.length){while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&b[j+1]<b[j])j++;if(b[j]>=y)break;a[i]=a[j];b[i]=b[j];i=j;}a[i]=x;b[i]=y;}
    return [v,d];}
}
function key(g,u,v){return Math.min(u,v)*g.x.length+Math.max(u,v);}
function edge(g,u,v){for(let k=g.offset[u];k<g.offset[u+1];k++)if(g.neighbor[k]===v)return k;throw Error('Broken route edge.');}
function search(g,s,limit,penalty){
  const n=g.x.length,d=new Float64Array(n).fill(Infinity),real=new Float64Array(n).fill(Infinity),p=new Int32Array(n).fill(-1),seen=[];
  const h=new Heap();d[s]=real[s]=0;h.push(s,0);
  while(h.ids.length){
    const [u,c]=h.pop();if(c!==d[u])continue;if(c>limit)break;seen.push(u);
    for(let k=g.offset[u];k<g.offset[u+1];k++){
      const v=g.neighbor[k],len=g.length[k],w=c+len*(penalty?.has(key(g,u,v))?6:1);
      if(w<d[v]&&w<=limit){d[v]=w;real[v]=real[u]+len;p[v]=u;h.push(v,w);}
    }
  }
  return {d,p,real,seen};
}
function path(s,t,p){
  let r=[t];while(s!==t){t=p[t];if(t<0||r.length>p.length)throw Error('Missing predecessor.');r.push(t);}return r.reverse();
}
export function normalizePlan(raw){
  const phases=raw.phases.map((p,i)=>{
    const minutes=Number(p.minutes),pace=Number(p.pace);
    if(!(minutes>0&&minutes<=180&&pace>=2&&pace<=20))throw Error('Each phase needs 0–180 min and 2–20 min/km.');
    return {name:String(p.name||'Phase '+(i+1)).slice(0,40),kind:p.kind==='work'?'work':'easy',minutes,pace,metres:minutes/pace*1000};
  });
  if(phases.length<1||phases.length>8)throw Error('Use 1–8 phases.');
  const target=phases.reduce((s,p)=>s+p.metres,0),minutes=phases.reduce((s,p)=>s+p.minutes,0);
  const budget=Number(raw.budget);
  if(target<1000||target>14000)throw Error('Supported distance: 1–14 km.');
  if(!Number.isFinite(budget)||budget<=0||budget>480)throw Error('Time budget must be between 0 and 480 minutes.');
  if(minutes>budget+1e-8)throw Error('Planned time exceeds your budget. Shorten a phase or increase the budget.');
  const mode=['tempo','easy','hill'].includes(raw.mode)?raw.mode:'tempo';
  return {phases,target,minutes,budget,mode};
}
function routeMetrics(g,r,plan){
  const cumulative=[0],keys=new Map(),hits=[],z=r.map(i=>g.z[i]);let lastRaw=-Infinity;
  for(let i=1;i<r.length;i++){let u=r[i-1],v=r[i],e=edge(g,u,v),l=g.length[e];keys.set(key(g,u,v),l);cumulative.push(cumulative.at(-1)+l);}
  const L=cumulative.at(-1);if(!(L>0))return null;
  let unique=0;for(const len of keys.values())unique+=len;
  let cursor=0;
  const phases=plan.phases.map((p,i)=>{
    let begin=cursor;cursor+=p.metres/plan.target*L;
    return {...p,from:begin,to:i===plan.phases.length-1?L:cursor,estimatedMinutes:p.minutes*L/plan.target,signals:0,longest:0};
  });
  // Consecutive mapped signals within 35m are grouped, not actual stop predictions.
  for(let i=0;i<r.length-1;i++)if(g.signal[r[i]]){let d=cumulative[i];if(d-lastRaw>35)hits.push(d);lastRaw=d;}
  let focusSignals=0,focusLongest=0,workCount=0;
  for(const p of phases){
    let h=hits.filter(d=>d>=p.from&&d<p.to),last=p.from;
    for(const d of [...h,p.to]){p.longest=Math.max(p.longest,d-last);last=d;}
    p.signals=h.length;
    if(p.kind==='work'){focusSignals+=p.signals;focusLongest+=p.longest;workCount++;}
  }
  if(!workCount){focusSignals=hits.length;let last=0;for(const d of [...hits,L]){focusLongest=Math.max(focusLongest,d-last);last=d;}}
  // Resample terrain every ~10m and smooth +/- 20m, then compute gain for the full loop.
  const n=Math.max(3,Math.ceil(L/10)),elev=[];let ix=1;
  for(let j=0;j<n;j++){const d=j*L/n;while(ix<cumulative.length-1&&cumulative[ix]<d)ix++;const t=(d-cumulative[ix-1])/(cumulative[ix]-cumulative[ix-1]);elev.push(z[ix-1]+t*(z[ix]-z[ix-1]));}
  let smooth=elev.map((_,j)=>[1,4,6,4,1].reduce((s,k,i)=>s+k*elev[(j+i-2+n)%n],0)/16);
  let gain=0;
  for(const p of phases)p.gain=0;
  for(let i=0;i<n;i++){
    const rise=Math.max(0,smooth[(i+1)%n]-smooth[i]),a=i*L/n,b=(i+1)*L/n;
    gain+=rise;
    for(const p of phases)p.gain+=rise*Math.max(0,Math.min(b,p.to)-Math.max(a,p.from))/(b-a);
  }
  const workPhases=phases.filter(p=>p.kind==='work'),focusGain=workPhases.length?workPhases.reduce((s,p)=>s+p.gain,0):gain;
  const focusMetres=workPhases.length?workPhases.reduce((s,p)=>s+p.to-p.from,0):L;
  const displayCount=Math.min(260,n);
  const elevation=Array.from({length:displayCount},(_,j)=>{const x=j*n/displayCount,i=Math.floor(x);return smooth[i]+(x-i)*(smooth[(i+1)%n]-smooth[i]);});
  const estimatedMinutes=L/plan.target*plan.minutes;
  return {nodes:r,cumulative,keys,length:L,repeat:Math.max(0,1-unique/L),signals:hits.length,hits,focusSignals,focusLongest,gain,focusGain,focusMetres,phases,estimatedMinutes,elevation};
}
export function overlap(a,b){
  let shared=0;const [x,y]=a.keys.size<=b.keys.size?[a.keys,b.keys]:[b.keys,a.keys];for(const [k,l] of x)if(y.has(k))shared+=l;return shared/Math.min(a.length,b.length);
}
function getScore(m,plan){
  let error=Math.abs(m.length/plan.target-1),grade=m.gain/m.length*1000;
  if(plan.mode==='easy')return [grade*.8+m.signals*2+error*35+m.repeat*20,m.focusSignals];
  if(plan.mode==='hill')return [-(m.focusGain/m.focusMetres*1000-1.2*m.focusSignals)+error*20+m.repeat*15,m.signals];
  return [m.focusSignals,-Math.floor(m.focusLongest/100),m.signals,error+m.repeat+m.gain/m.length*4];
}
const cmp=(a,b)=>{for(let i=0;i<a.score.length;i++)if(a.score[i]!==b.score[i])return a.score[i]-b.score[i];return 0;};
function select(pool){
  const short=[];for(const m of [...pool].sort(cmp)){if(short.every(s=>overlap(m,s)<.95))short.push(m);if(short.length>=60)break;}
  let best=[];
  // Select the highest scoring first choice for which a diverse triple exists.
  const matrix=short.map((a,i)=>short.map((b,j)=>i!==j&&overlap(a,b)<=.7));
  for(let i=0;i<short.length;i++){
    if(!best.length)best=[short[i]];
    for(let j=i+1;j<short.length;j++)if(matrix[i][j]){
      if(best.length<2)best=[short[i],short[j]];
      for(let k=j+1;k<short.length;k++)if(matrix[i][k]&&matrix[j][k])return [short[i],short[j],short[k]];
    }
  }
  return best;
}
export function generate(g,req,onProgress=()=>{}){
  const begin=performance.now(),plan=normalizePlan(req),target=plan.target,s=Number(req.start);
  if(!Number.isInteger(s)||s<0||s>=g.x.length)throw Error('Choose a point on the map.');
  const base=search(g,s,target*.54),pool=[],dedup=new Set();
  let searches=1,stage=0,chosen=[];
  function add(r){
    let m=routeMetrics(g,r,plan);
    if(!m||Math.abs(m.length/target-1)>.05000001||m.repeat>.10000001||m.estimatedMinutes>plan.budget+1e-8)return;
    let hash=[...m.keys.keys()].sort((a,b)=>a-b).join(',');
    if(dedup.has(hash))return;dedup.add(hash);
    m.score=getScore(m,plan);
    let reverse=routeMetrics(g,[...r].reverse(),plan);
    reverse.score=getScore(reverse,plan);
    pool.push(cmp(m,reverse)<=0?m:reverse);
  }
  function anchors(radius,angles,offset,alternative=false){
    const used=new Set();
    for(let i=0;i<angles;i++){
      let theta=i*Math.PI*2/angles+offset;
      const a=nearest(g,g.x[s]+target*radius*Math.cos(theta),g.y[s]+target*radius*Math.sin(theta)).node;
      if(used.has(a)||!(base.d[a]>0&&base.d[a]<target*.51))continue;used.add(a);
      const first=path(s,a,base.p);
      let inbound=base;
      if(alternative){
        let pen=new Set(first.slice(1).map((v,i)=>key(g,first[i],v)));
        inbound=search(g,s,target*1.5,pen);searches++;
      }
      const b=search(g,a,target*.56);searches++;
      const by=new Map();
      for(const v of b.seen){
        let len=base.d[a]+b.d[v]+inbound.real[v];
        if(b.d[v]<target*.12||base.d[v]<target*.12||!Number.isFinite(len)||Math.abs(len/target-1)>.05)continue;
        const group=Math.floor(Math.atan2(g.y[v]-g.y[s],g.x[v]-g.x[s])*8/Math.PI),err=Math.abs(len-target);
        if(!by.has(group)||err<by.get(group).err)by.set(group,{v,err});
      }
      for(const {v} of by.values())add(first.concat(path(a,v,b.p).slice(1),path(s,v,inbound.p).reverse().slice(1)));
    }
  }
  const stages=[[.24,12,0,false],[.16,16,.11,false],[.32,16,.22,false],[.215,24,.09,false],[.235,24,0,true]];
  for(stage=0;stage<stages.length;stage++){
    anchors(...stages[stage]);chosen=select(pool);
    onProgress({stage:stage+1,count:chosen.length,candidates:pool.length});
    if(chosen.length===3)break;
  }
  const result=chosen.map((m,i)=>{
    const shared=Math.max(0,...chosen.filter(n=>n!==m).map(n=>overlap(m,n)));
    const {keys,score,...data}=m;return {...data,rank:i+1,overlap:shared};
  });
  return {plan,routes:result,candidates:pool.length,searches,stage:Math.min(stage+1,stages.length),ms:performance.now()-begin,start:s};
}
