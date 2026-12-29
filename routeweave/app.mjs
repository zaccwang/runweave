import {REGIONS,getRegion,DEFAULT_REGION} from './regions.mjs';
import {loadGraph,latLon} from './region-loader.mjs';
import {decodeGraph,nearest,normalizePlan} from './engine.mjs';
import {parsePreviewRequest} from './portal-model.mjs';
import {stripIgnoredUrlKey} from './assistant-loader.mjs';
const $=id=>document.getElementById(id);
const colors={easy:'#315b96',work:'#00866b'};
const modePresets={
  tempo:[{name:'Warm-up',kind:'easy',minutes:10,pace:'6:15'},{name:'Tempo',kind:'work',minutes:20,pace:'5:15'},{name:'Cool-down',kind:'easy',minutes:10,pace:'6:15'}],
  easy:[{name:'Easy run',kind:'easy',minutes:35,pace:'6:40'}],
  hill:[{name:'Warm-up',kind:'easy',minutes:10,pace:'6:30'},{name:'Hill work',kind:'work',minutes:20,pace:'6:00'},{name:'Cool-down',kind:'easy',minutes:10,pace:'6:30'}]
};
let regionId=DEFAULT_REGION,regionEpoch=0,oriDefault=null,workerTimer=null;
export function getRegionId(){return regionId;}
let mode='tempo',phases=structuredClone(modePresets.tempo),g,worker,ready=false,busy=false,start=-1,result=null,selected=0,reqId=0,view={x:0,y:0,scale:.1},dirty=true;
const canvas=$('map'),ctx=canvas.getContext('2d'),profile=$('elevation');
const phaseNames=['Warm-up','Easy run','Tempo','Hill work','Interval','Recovery','Cool-down'];
const parsePace=value=>{let m=String(value).trim().match(/^(\d{1,2}):(\d{2})$/);return m&&Number(m[2])<60?Number(m[1])+Number(m[2])/60:NaN;};
function request(){return {regionId,mode,start,budget:Number($('budget').value),phases:phases.map(p=>({...p,pace:parsePace(p.pace)}))}}
function status(t,error=false){$('status').textContent=t;$('status').classList.toggle('error',error)}
function invalidate(){if(ready)$('generate').textContent='Generate routes';dirty=true;result=null;selected=0;reqId++;busy=false;$('download').disabled=true;renderResults();draw();}
function updateSummary(){
  let planned=phases.reduce((s,p)=>s+Number(p.minutes),0),km=phases.reduce((s,p)=>s+Number(p.minutes)/parsePace(p.pace),0);
  $('plannedKm').innerHTML=Number.isFinite(km)?km.toFixed(2)+' <em>km</em>':'—';
  $('plannedTime').innerHTML=Number.isFinite(planned)?planned.toFixed(planned%1?1:0)+' <em>min</em>':'—';
  try{normalizePlan(request());$('generate').disabled=!ready||busy; if(dirty&&ready)status('Ready to calculate.');}
  catch(e){$('generate').disabled=true;status(e.message,true);}
}
function phaseChanged(){
  invalidate();updateSummary();
}
function renderPhases(){
 const holder=$('phases');holder.replaceChildren();
 phases.forEach((p,i)=>{
  const div=document.createElement('div');div.className='phase'+(p.kind==='work'?' workphase':'');
  const sel=document.createElement('select');sel.setAttribute('aria-label','Phase '+(i+1)+' type');
  for(const name of phaseNames){let o=document.createElement('option');o.value=o.textContent=name;sel.append(o);}
  sel.value=p.name;
  sel.onchange=()=>{p.name=sel.value;p.kind=['Tempo','Hill work','Interval'].includes(p.name)?'work':'easy';div.classList.toggle('workphase',p.kind==='work');phaseChanged()};
  const min=document.createElement('input');min.type='number';min.min='0.01';min.max='180';min.step='any';min.value=p.minutes;min.setAttribute('aria-label','Phase '+(i+1)+' minutes');min.oninput=()=>{p.minutes=Number(min.value);phaseChanged()};
  const pace=document.createElement('input');pace.value=p.pace;pace.placeholder='6:00';pace.inputMode='text';pace.setAttribute('aria-label','Phase '+(i+1)+' pace min:sec');pace.oninput=()=>{p.pace=pace.value;phaseChanged()};
  const del=document.createElement('button');del.textContent='×';del.setAttribute('aria-label','Remove phase '+(i+1));del.disabled=phases.length===1;del.onclick=()=>{phases.splice(i,1);renderPhases();phaseChanged()};
  div.append(sel,min,pace,del);holder.append(div);
 });
 $('addphase').disabled=phases.length>=8;
}
$('addphase').onclick=()=>{phases.push({name:'Easy run',kind:'easy',minutes:5,pace:'6:30'});renderPhases();phaseChanged()};
$('budget').oninput=phaseChanged;
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;phases=structuredClone(modePresets[mode]);document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('active',x===b));renderPhases();phaseChanged()};
function setStart(n,snap=0,preset='',initializing=false){
 if(!initializing)pendingPreview=null;
 start=n;$('origin').value=preset;
 const {lat,lon}=latLon(g.meta,g.x[n],g.y[n]);
 $('originHint').textContent='Start: '+lat.toFixed(5)+', '+lon.toFixed(5)+(snap>0?' · snapped '+Math.round(snap)+' m':'');
 invalidate();updateSummary();
}
function launch(){
 if(!ready||busy||!g||start<0)return;
 try{normalizePlan(request())}catch(e){status(e.message,true);return;}
 busy=true;dirty=false;result=null;renderResults();$('generate').disabled=true;$('generate').textContent='Finding loops…';status('Searching local road network…');
 worker.postMessage({type:'generate',id:++reqId,req:request()});
}
$('generate').onclick=launch;
function startWorker(buffer,meta,epoch){
 const w=new Worker('./worker.mjs',{type:'module'});worker=w;const r=getRegion(regionId);
 workerTimer=setTimeout(()=>{if(epoch===regionEpoch&&worker===w){w.terminate();ready=false;busy=false;status('Road network worker timed out. Retry the region.',true);$('retryRegion').hidden=false;}},20000);
 w.onmessage=({data:m})=>{
  if(epoch!==regionEpoch||w!==worker)return;
  if(m.type==='ready'){clearTimeout(workerTimer);if(m.regionId!==regionId||m.graphVersion!==r.graphVersion){status('Region worker version mismatch.',true);$('retryRegion').hidden=false;return;}ready=true;$('generate').textContent='Generate routes';updateSummary();launch();return;}
  if(m.id===undefined&&m.type==='error'){clearTimeout(workerTimer);ready=false;busy=false;status(m.message,true);$('retryRegion').hidden=false;return;}
  if(m.id!==reqId||m.regionId!==regionId)return;
  if(m.type==='progress'){status('Search pass '+m.stage+' / 5 · '+m.count+' diverse loops found');return;}
  busy=false;$('generate').textContent='Generate routes';$('generate').disabled=!ready;
  
  if(m.type==='error'){status(m.message,true);return;}
  if(m.graphVersion!==r.graphVersion){status('Region result version mismatch.',true);return;}
  result=m.result;selected=0;
  status(result.routes.length?result.routes.length+' route'+(result.routes.length===1?'':'s')+' · '+Math.round(result.ms)+' ms · '+result.stage+' search pass'+(result.stage>1?'es':''):'No route met all constraints. Try another origin or a longer duration.',!result.routes.length);
  renderResults();if(result.routes.length)fitRoutes();else draw();
 };
 w.onerror=()=>{if(epoch!==regionEpoch||w!==worker)return;clearTimeout(workerTimer);ready=false;busy=false;status('Routing worker failed. Retry the region.',true);$('retryRegion').hidden=false;};
 const workerBuffer=buffer.slice(0); // Keep the main-thread graph's typed-array backing buffer intact.
 w.postMessage({type:'init',regionId:r.id,meta,buffer:workerBuffer},[workerBuffer]);
}
function resolution(el){const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight),dpr=Math.min(2,devicePixelRatio||1);if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);}const c=el.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return {w,h,c};}
function point(x,y,w,h){return [(x-view.x)*view.scale+w/2,(view.y-y)*view.scale+h/2]}
function unpoint(x,y,w,h){return [(x-w/2)/view.scale+view.x,view.y-(y-h/2)/view.scale]}
function interp(r,d){
 let lo=0,hi=r.cumulative.length-1;
 while(lo+1<hi){const m=(lo+hi)>>1;if(r.cumulative[m]<=d)lo=m;else hi=m;}
 const a=r.nodes[lo],b=r.nodes[hi],t=Math.min(1,Math.max(0,(d-r.cumulative[lo])/(r.cumulative[hi]-r.cumulative[lo])));
 return [g.x[a]+(g.x[b]-g.x[a])*t,g.y[a]+(g.y[b]-g.y[a])*t];
}
function trace(c,r,project,from=0,to=r.length){
 c.beginPath();c.moveTo(...project(...interp(r,from)));
 for(let i=1;i<r.nodes.length-1;i++)if(r.cumulative[i]>from&&r.cumulative[i]<to)c.lineTo(...project(g.x[r.nodes[i]],g.y[r.nodes[i]]));
 c.lineTo(...project(...interp(r,to)));c.stroke();
}
function draw(){
 const {w,h,c}=resolution(canvas);c.fillStyle='#e9efe9';c.fillRect(0,0,w,h);
 if(!g)return;
 const project=(x,y)=>point(x,y,w,h);
 const [minX,maxY]=unpoint(-8,-8,w,h),[maxX,minY]=unpoint(w+8,h+8,w,h);
 // Real walking graph rendered locally, with edge categories from OSM.
 for(let cls of [0,1,3,2]){
  c.beginPath();
  for(let u=0;u<g.x.length;u++)if(g.x[u]>minX-120&&g.x[u]<maxX+120&&g.y[u]>minY-120&&g.y[u]<maxY+120){
   const [ax,ay]=project(g.x[u],g.y[u]);
   for(let k=g.offset[u];k<g.offset[u+1];k++){
    const v=g.neighbor[k];if(v<=u||g.road[k]!==cls)continue;
    c.moveTo(ax,ay);c.lineTo(...project(g.x[v],g.y[v]));
   }
  }
  c.lineWidth=cls===2?2.4:cls===3?1.3:cls===1?1.05:.65;
  c.strokeStyle=cls===2?'#bdc7bd':cls===3?'#fff':cls===1?'#9dc1a7':'#d0dad1';c.stroke();
 }
 if(view.scale>.065){
  c.fillStyle='#6b7e71';c.font='10px system-ui';c.textAlign='center';let occupied=[];
  for(const l of g.meta.labels){
   const [x,y]=project(l.x,l.y);if(x<40||x>w-40||y<40||y>h-35||occupied.some(p=>Math.hypot(x-p[0],y-p[1])<100))continue;occupied.push([x,y]);c.save();c.strokeStyle='#edf3eb';c.lineWidth=3;c.strokeText(l.name,x,y);c.fillText(l.name,x,y);c.restore();
  }
 }
 c.lineCap='round';c.lineJoin='round';
 if(result?.routes.length){
  for(let j=0;j<result.routes.length;j++)if(j!==selected){c.lineWidth=2.2;c.strokeStyle='#789b9388';c.setLineDash([5,4]);trace(c,result.routes[j],project);}
  c.setLineDash([]);
  const r=result.routes[selected];c.strokeStyle='#fff';c.lineWidth=8;trace(c,r,project);
  for(const p of r.phases){c.lineWidth=4.8;c.strokeStyle=colors[p.kind];trace(c,r,project,p.from,p.to);}
  c.strokeStyle='#fff';c.lineWidth=1.5;c.fillStyle='#e68b38';for(const d of r.hits){const [x,y]=project(...interp(r,d));c.beginPath();c.arc(x,y,3.5,0,Math.PI*2);c.fill();c.stroke();}
  for(const phase of r.phases.slice(1)){let [x,y]=project(...interp(r,phase.from));c.beginPath();c.arc(x,y,4.5,0,Math.PI*2);c.fillStyle='#fff';c.fill();c.strokeStyle='#26584b';c.lineWidth=1.5;c.stroke();}
 }
 if(start>=0){
  const [x,y]=project(g.x[start],g.y[start]);c.beginPath();c.arc(x,y,8,0,2*Math.PI);c.fillStyle='#235449';c.fill();c.strokeStyle='#fff';c.lineWidth=2.5;c.stroke();c.fillStyle='#fff';c.beginPath();c.arc(x,y,2.5,0,2*Math.PI);c.fill();
 }
 let metres=[50,100,200,500,1000,2000,5000].reduce((a,b)=>Math.abs(b*view.scale-72)<Math.abs(a*view.scale-72)?b:a);
 $('scale').style.width=Math.round(metres*view.scale)+'px';$('scale').textContent=metres>=1000?metres/1000+' km':metres+' m';
}
function resetView(){if(!g){draw();return;}const [a,c,b,d]=g.meta.bounds,w=canvas.clientWidth,h=canvas.clientHeight;view={x:(a+b)/2,y:(c+d)/2,scale:Math.max(.01,Math.min((w-36)/Math.max(1,b-a),(h-36)/Math.max(1,d-c)))};draw();}
function fitRoutes(){
 if(!result?.routes.length){resetView();return;}
 let xs=[],ys=[];for(const r of result.routes)for(const node of r.nodes){xs.push(g.x[node]);ys.push(g.y[node]);}
 let a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys);
 view={x:(a+b)/2,y:(c+d)/2,scale:Math.min((canvas.clientWidth-115)/Math.max(200,b-a),(canvas.clientHeight-105)/Math.max(200,d-c))};
 draw();
}
$('fit').onclick=fitRoutes;$('reset').onclick=resetView;
function changeZoom(f,px=canvas.clientWidth/2,py=canvas.clientHeight/2){
 const before=unpoint(px,py,canvas.clientWidth,canvas.clientHeight);view.scale=Math.min(1.2,Math.max(.02,view.scale*f));const after=unpoint(px,py,canvas.clientWidth,canvas.clientHeight);view.x+=before[0]-after[0];view.y+=before[1]-after[1];draw();
}
$('plus').onclick=()=>changeZoom(1.35);$('minus').onclick=()=>changeZoom(1/1.35);
canvas.addEventListener('wheel',e=>{e.preventDefault();const rect=canvas.getBoundingClientRect();changeZoom(Math.exp(-e.deltaY*.0015),e.clientX-rect.left,e.clientY-rect.top)},{passive:false});
let drag;
canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,cx:view.x,cy:view.y,moved:false};});
canvas.addEventListener('pointermove',e=>{if(!drag)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;if(drag.moved){view.x=drag.cx-dx/view.scale;view.y=drag.cy+dy/view.scale;draw();}});
canvas.addEventListener('pointercancel',()=>drag=null);
canvas.addEventListener('pointerup',e=>{if(!drag)return;let moved=drag.moved;drag=null;if(moved||!g)return;const rect=canvas.getBoundingClientRect(),p=unpoint(e.clientX-rect.left,e.clientY-rect.top,canvas.clientWidth,canvas.clientHeight),n=nearest(g,...p);if(n.distance>350){status('No mapped path within 350 m. Choose a point closer to the network.',true);return;}setStart(n.node,n.distance);});
canvas.addEventListener('keydown',e=>{if(e.key==='+'||e.key==='=')changeZoom(1.35);else if(e.key==='-')changeZoom(1/1.35);else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();view.x+=e.key==='ArrowLeft'?-60/view.scale:e.key==='ArrowRight'?60/view.scale:0;view.y+=e.key==='ArrowUp'?60/view.scale:e.key==='ArrowDown'?-60/view.scale:0;draw();}});
function mini(el,r){
 const {w,h,c}=resolution(el),xs=r.nodes.map(n=>g.x[n]),ys=r.nodes.map(n=>g.y[n]),a=Math.min(...xs),b=Math.max(...xs),lo=Math.min(...ys),hi=Math.max(...ys),s=Math.min((w-18)/Math.max(1,b-a),(h-14)/Math.max(1,hi-lo));
 const project=(x,y)=>[(x-(a+b)/2)*s+w/2,((lo+hi)/2-y)*s+h/2];
 c.lineWidth=2.2;c.lineCap='round';c.lineJoin='round';for(const p of r.phases){c.strokeStyle=colors[p.kind];trace(c,r,project,p.from,p.to);}
}
function renderResults(){
 const holder=$('routes');holder.replaceChildren();
 if(!result?.routes.length){let el=document.createElement('div');el.className='empty panel';el.textContent=result?'No candidate met all constraints.':'Your route options will appear here.';holder.append(el);$('resultsInfo').textContent=result?'No valid routes · broaden your search or adjust the plan.':'Choose a starting point and generate a loop.';$('download').disabled=true;renderDetail();return}
 $('resultsInfo').textContent=result.routes.length+' matching loops · '+(result.ms/1000).toFixed(2)+' s browser compute · '+result.candidates+' valid candidates';
 result.routes.forEach((r,i)=>{
  const el=document.createElement('button');el.className='route'+(selected===i?' active':'');el.setAttribute('aria-pressed',selected===i);
  el.innerHTML='<div class="r-title">ROUTE '+String.fromCharCode(65+i)+(i===0?'<span class="recommend">TOP MATCH</span>':'')+'</div><strong>'+(r.length/1000).toFixed(2)+' <small>km</small></strong><canvas class="minimap" aria-label="Route outline"></canvas><div class="route-stat"><span>Moving time</span><b>'+r.estimatedMinutes.toFixed(1)+' min</b></div><div class="route-stat"><span>Estimated ascent</span><b>'+Math.round(r.gain)+' m</b></div><div class="route-stat"><span>'+(mode==='tempo'||mode==='hill'?'Work-phase signals':'Mapped signals')+'</span><b>'+r.focusSignals+'</b></div><div class="route-stat"><span>'+(r.phases.filter(p=>p.kind==='work').length>1?'Work gaps (sum)':'Longest '+(r.phases.some(p=>p.kind==='work')?'work':'route')+' gap')+'</span><b>'+(r.focusLongest/1000).toFixed(2)+' km</b></div>';
  el.onclick=()=>{selected=i;renderResults();draw();};holder.append(el);mini(el.querySelector('canvas'),r);
 });
 $('download').disabled=false;renderDetail();
}
function renderDetail(){
 $('phasebar').replaceChildren();$('phaseLegend').replaceChildren();
 const r=result?.routes[selected];
 $('selectedBadge').textContent=r?'ROUTE '+String.fromCharCode(65+selected):'NO ROUTE';
 $('detailMetrics').textContent=r?'Repeated '+(100*r.repeat).toFixed(1)+'% · max shared '+(100*r.overlap).toFixed(1)+'% · '+r.signals+' mapped signals':'Generate a route to inspect the workout.';
 $('detailInfo').textContent=r?'Stage distances follow your entered duration and pace.':'Distance, phase boundaries and terrain elevation.';
 if(r)for(const p of r.phases){
  let b=document.createElement('div');b.style.background=colors[p.kind];b.style.flexGrow=p.to-p.from;b.title=p.name;$('phasebar').append(b);
  let el=document.createElement('span'),dot=document.createElement('i');dot.style.background=colors[p.kind];el.append(dot,document.createTextNode(p.name+' '+((p.to-p.from)/1000).toFixed(2)+' km · '+p.estimatedMinutes.toFixed(1)+'m · '+p.signals+' signals · +'+Math.round(p.gain)+'m'));$('phaseLegend').append(el);
 }
 drawElevation(r);
}
function drawElevation(r){
 const {w,h,c}=resolution(profile);c.clearRect(0,0,w,h);if(!r)return;
 const data=r.elevation,lo=Math.floor(Math.min(...data)/10)*10,hi=Math.max(lo+10,Math.ceil(Math.max(...data)/10)*10),L=36,R=w-14,T=12,B=h-22,px=t=>L+t*(R-L),py=e=>B-(e-lo)/(hi-lo)*(B-T);
 for(const p of r.phases){c.fillStyle=p.kind==='work'?'#dff0e5':'#edf1f8';c.fillRect(px(p.from/r.length),T,px(p.to/r.length)-px(p.from/r.length),B-T);}
 c.fillStyle='#6b8179';c.strokeStyle='#c4d5ca';c.font='10px system-ui';c.textAlign='right';
 for(let i=0;i<=3;i++){const z=lo+(hi-lo)*i/3,y=py(z);c.beginPath();c.moveTo(L,y);c.lineTo(R,y);c.stroke();c.fillText(Math.round(z)+'m',L-5,y+3);}
 c.beginPath();for(let i=0;i<data.length;i++){const x=px(i/data.length),y=py(data[i]);i?c.lineTo(x,y):c.moveTo(x,y);}c.lineTo(R,py(data[0]));c.strokeStyle='#285b4d';c.lineWidth=2;c.stroke();
 c.fillStyle='#6b8179';c.textAlign='center';for(let i=0;i<=4;i++)c.fillText((r.length*i/4000).toFixed(1)+' km',px(i/4),h-6);
}
$('download').onclick=()=>{
 const r=result?.routes[selected];if(!r)return;
 let points=r.nodes.map(n=>{const {lat,lon}=latLon(g.meta,g.x[n],g.y[n]);return '<trkpt lat="'+lat.toFixed(7)+'" lon="'+lon.toFixed(7)+'"><ele>'+g.z[n].toFixed(1)+'</ele></trkpt>';}).join('');
 const xml='<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="RouteWeave V11" xmlns="http://www.topografix.com/GPX/1/1"><metadata><desc>Contains data © OpenStreetMap contributors (https://www.openstreetmap.org/copyright), ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/). USGS 3DEP terrain estimate. Research route; verify conditions.</desc></metadata><trk><name>RouteWeave '+(r.length/1000).toFixed(2)+' km</name><trkseg>'+points+'</trkseg></trk></gpx>';
 const url=URL.createObjectURL(new Blob([xml],{type:'application/gpx+xml'})),a=document.createElement('a');a.href=url;a.download='routeweave-'+regionId+'-route.gpx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
// The portal can pass ONLY a validated public request in a fragment. The map
// independently computes it using the existing local worker; no API geometry.
stripIgnoredUrlKey(window.location,window.history);
let pendingPreview=null;
try{
 pendingPreview=parsePreviewRequest(window.location.hash);
 if(pendingPreview){
  mode=pendingPreview.mode;
  phases=pendingPreview.phases.map(p=>({...p,name:p.kind==='work'?(mode==='hill'?'Hill work':mode==='tempo'?'Tempo':'Interval'):'Easy run'}));
  $('budget').value=pendingPreview.budget;
  for(const b of document.querySelectorAll('[data-mode]'))b.classList.toggle('active',b.dataset.mode===mode);
  $('previewInputNotice').textContent='Loaded public request: '+getRegion(pendingPreview.regionId).name+' · start ID '+pendingPreview.publicStartId+'. Recomputing independently in this browser; later edits apply only to this viewer.';
 }
}catch{$('previewInputNotice').textContent='Invalid public request fragment. Showing the default local example instead; it is not a preview of that request.';}
renderPhases();renderDetail();
const regionSelect=$('regionSelect');
for(const r of REGIONS){const o=document.createElement('option');o.value=r.id;o.textContent=r.name;regionSelect.append(o);}
async function selectRegion(id){
 const r=getRegion(id),epoch=++regionEpoch;regionId=r.id;regionSelect.value=r.id;
 clearTimeout(workerTimer);worker?.terminate();worker=null;ready=false;busy=false;start=-1;g=null;oriDefault=null;drag=null;
 $('generate').disabled=true;$('generate').textContent='Loading road network…';$('retryRegion').hidden=true;
 $('origin').replaceChildren(new Option('Choose on map',''));$('origin').disabled=true;$('originHint').textContent='Loading selected region…';
 $('regionCoverage').textContent=r.coverage+' · '+(r.bytes/1e6).toFixed(1)+' MB graph';$('coverageNodes').textContent=r.nodes.toLocaleString('en-US');
 document.querySelector('.header-place').textContent=r.name;canvas.setAttribute('aria-label','Interactive '+r.name+' walking network; click to choose a start.');
 $('mapHint').textContent='Loading '+r.name+'…';
 $('graphDownload').href='./'+r.binary;$('graphMetaDownload').href='./'+r.meta;
 
 invalidate();window.dispatchEvent(new CustomEvent('runweave-region-change',{detail:{regionId:r.id}}));
 status('Loading and verifying '+r.name+' region pack…');
 try{
  const {graph,meta,buffer}=await loadGraph(r.id);
  if(epoch!==regionEpoch)return;g=graph;
  for(const a of meta.testOrigins){const o=document.createElement('option');o.value=a.node;o.textContent='Public start ID '+a.id;$('origin').append(o);}
  oriDefault=meta.testOrigins.find(x=>x.id=== (r.id==='new-york'?13:12))||meta.testOrigins[0];
  if(!oriDefault)throw Error('Region has no public start.');
  $('origin').prepend(new Option(r.name+' · demo origin','default'));$('origin').disabled=false;
  $('origin').onchange=()=>{if(!g||!$('origin').value){status('Click the map to choose a start.');return;}const n=$('origin').value==='default'?oriDefault.node:Number($('origin').value);setStart(n,0,$('origin').value);view.x=g.x[n];view.y=g.y[n];draw();};
  const publicStart=pendingPreview?.regionId===r.id?meta.testOrigins.find(a=>a.id===pendingPreview.publicStartId):null;
  if(pendingPreview?.regionId===r.id&&!publicStart)throw Error('Preview public start unavailable in the verified graph.');
  setStart(publicStart?.node??oriDefault.node,0,publicStart?String(publicStart.node):'default',true);resetView();$('mapHint').textContent='Click to choose start · Drag to pan';startWorker(buffer,meta,epoch);
 }catch(e){if(epoch!==regionEpoch)return;status('Unable to load '+r.name+': '+e.message,true);$('retryRegion').hidden=false;$('mapHint').textContent='Region unavailable';}
}
regionSelect.onchange=()=>{pendingPreview=null;$('previewInputNotice').textContent='Local map geometry is computed on your device; it is not returned by the public API.';selectRegion(regionSelect.value);};$('retryRegion').onclick=()=>selectRegion(regionId);
await selectRegion(pendingPreview?.regionId??DEFAULT_REGION);
new ResizeObserver(()=>{draw();renderDetail();if(result?.routes.length)document.querySelectorAll('.minimap').forEach((a,i)=>mini(a,result.routes[i]));}).observe(canvas);
