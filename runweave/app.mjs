import {REGIONS,getRegion,DEFAULT_REGION} from './regions.mjs';
import {loadGraph,latLon} from './region-loader.mjs';
import {addTrace} from './trace-store.mjs';
import {remoteSolve} from './peer.mjs';
import {ROUTE_ORIGIN} from './peer-config.mjs';
import {workHeadwind} from './weather.mjs';
import {describeMode,quickRoutePresentation,comparisonRows,inspectDistance,phasePresentation,routeBounds,profilePlot,profileDistanceAtPoint,plannerState} from './ui-presentation.mjs';

import {decodeGraph,nearest,normalizePlan} from './engine.mjs';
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
let inspectionRoute=null,inspectionDistance=null,viewKind='region',showAlternatives=false;
let regionFailure='',searchFailure='',validationFailure='',searchPass=null,peerPending=false;
const phaseNames=['Warm-up','Easy run','Tempo','Hill work','Interval','Recovery','Cool-down'];
const parsePace=value=>{let m=String(value).trim().match(/^(\d{1,2}):(\d{2})$/);return m&&Number(m[2])<60?Number(m[1])+Number(m[2])/60:NaN;};
export function request(){return {regionId,mode,start,budget:Number($('budget').value),phases:phases.map(p=>({...p,pace:parsePace(p.pace)}))}}
function status(t,error=false){$('status').textContent=t;$('status').classList.toggle('error',error)}
function invalidate(){
 $('exampleNotice').hidden=true;
 if(ready)$('generate').textContent='Generate routes';
 dirty=true;result=null;selected=0;showAlternatives=false;reqId++;busy=false;peerPending=false;
 searchFailure='';validationFailure='';searchPass=null;
 $('peerStatus').textContent='Local only · No request for this workout.';
 $('download').disabled=true;renderResults();draw();
 window.dispatchEvent(new Event('runweave-context-change'));
}
function updateSummary(){
  let planned=phases.reduce((s,p)=>s+Number(p.minutes),0),km=phases.reduce((s,p)=>s+Number(p.minutes)/parsePace(p.pace),0);
  $('plannedKm').innerHTML=Number.isFinite(km)?km.toFixed(2)+' <em>km</em>':'—';
  $('plannedTime').innerHTML=Number.isFinite(planned)?planned.toFixed(planned%1?1:0)+' <em>min</em>':'—';
  $('phaseCount').textContent=phases.length+' phase'+(phases.length===1?'':'s');
  const budget=Number($('budget').value);
  $('fitBudget').hidden=!(Number.isFinite(planned)&&Number.isFinite(budget)&&budget>0&&planned>budget);
  validationFailure='';
  try{normalizePlan(request());}
  catch(e){validationFailure=e.message;}
  const available=ready&&!busy&&!validationFailure&&g&&start>=0;
  $('generate').disabled=!available;$('peerGenerate').disabled=!available;
  if(ready&&validationFailure)status(validationFailure,true);
  else if(ready&&dirty&&!busy)status('');
  renderRouteState();
}
export function fitWorkout(maxKm=Infinity){
 const raw=request(),mins=raw.phases.reduce((s,p)=>s+p.minutes,0),km=raw.phases.reduce((s,p)=>s+p.minutes/p.pace,0);
 if(!Number.isFinite(mins)||!Number.isFinite(km)||!(mins>0&&km>0&&raw.budget>0))return {ok:false,reason:'Enter a valid pace, phases and time budget.'};
 const scale=Math.min(1,raw.budget/mins,maxKm/(km*1.05));
 if(scale>=1)return {ok:true,changed:false};
 // Round down to 0.1 minute; never automatically discard a phase.
 const next=phases.map(p=>({...p,minutes:Math.floor(p.minutes*scale*10)/10}));
 if(next.some(p=>p.minutes<1))return {ok:false,reason:'A phase would become shorter than one minute. Edit the workout yourself.'};
 try{normalizePlan({...raw,phases:next.map(p=>({...p,pace:parsePace(p.pace)}))})}catch(e){return {ok:false,reason:e.message}}
 phases=next;renderPhases();phaseChanged();return {ok:true,changed:true};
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
  const min=document.createElement('input');min.type='number';min.min='1';min.max='180';min.step='0.1';min.value=p.minutes;min.setAttribute('aria-label','Phase '+(i+1)+' minutes');min.oninput=()=>{p.minutes=Number(min.value);phaseChanged()};
  const pace=document.createElement('input');pace.value=p.pace;pace.placeholder='6:00';pace.inputMode='text';pace.setAttribute('aria-label','Phase '+(i+1)+' pace min:sec');pace.oninput=()=>{p.pace=pace.value;phaseChanged()};
  const del=document.createElement('button');del.textContent='×';del.setAttribute('aria-label','Remove phase '+(i+1));del.disabled=phases.length===1;del.onclick=()=>{phases.splice(i,1);renderPhases();phaseChanged()};
  div.append(sel,min,pace,del);holder.append(div);
 });
 $('addphase').disabled=phases.length>=8;
}
$('addphase').onclick=()=>{phases.push({name:'Easy run',kind:'easy',minutes:5,pace:'6:30'});renderPhases();phaseChanged()};
$('budget').oninput=phaseChanged;
function setMode(next){
 mode=next;phases=structuredClone(modePresets[mode]);
 document.querySelectorAll('[data-mode]').forEach(x=>{const active=x.dataset.mode===mode;x.classList.toggle('active',active);x.setAttribute('aria-pressed',String(active))});
 renderPhases();phaseChanged();
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>setMode(b.dataset.mode);
function setStart(n,snap=0,preset=''){
 viewKind='manual';start=n;$('origin').value=preset;
 const {lat,lon}=latLon(g.meta,g.x[n],g.y[n]);
 $('originSummary').textContent=preset?'Or pick a start on the map.':'Map start selected'+(snap>0?' · snapped '+Math.round(snap)+' m':'');
 $('originHint').textContent='Start: '+lat.toFixed(5)+', '+lon.toFixed(5)+(snap>0?' · snapped '+Math.round(snap)+' m':'');
 invalidate();updateSummary();
}
export function launch(){
 if(!ready||busy||!g||start<0)return;
 try{normalizePlan(request())}catch(e){validationFailure=e.message;status(e.message,true);renderRouteState();return;}
 busy=true;dirty=false;result=null;showAlternatives=false;peerPending=false;
 searchFailure='';validationFailure='';searchPass=null;routeSource='Local worker';
 $('generate').disabled=true;$('peerGenerate').disabled=true;$('generate').textContent='Finding loops…';status('');
 renderResults();draw();
 try{worker.postMessage({type:'generate',id:++reqId,req:request()});}
 catch(e){failRegion('Routing worker unavailable. Retry the area.');}
}
$('generate').onclick=()=>{if(ready&&!busy&&!validationFailure)$('peerStatus').textContent='Local only · No request for this search.';launch();};
function failRegion(message){
 if(peerPending)$('peerStatus').textContent='Independent comparison interrupted. Retry the area.';
 clearTimeout(workerTimer);worker?.terminate();worker=null;ready=false;busy=false;peerPending=false;
 regionFailure=message||'Area unavailable. Retry the area.';searchPass=null;result=null;selected=0;showAlternatives=false;reqId++;
 $('generate').disabled=true;$('generate').textContent='Area unavailable';$('peerGenerate').disabled=true;
 $('retryRegion').hidden=false;status(regionFailure,true);
 $('mapHint').textContent=g?'Router unavailable · retry area':'Map unavailable · retry area';
 renderResults();draw();
}
function failSearch(message){
 busy=false;peerPending=false;searchFailure=message||'Route search interrupted.';searchPass=null;
 $('generate').textContent='Generate routes';status(searchFailure,true);
 updateSummary();renderResults();draw();
}
function startWorker(buffer,meta,epoch){
 const w=new Worker('./worker.mjs',{type:'module'});worker=w;const r=getRegion(regionId);
 workerTimer=setTimeout(()=>{if(epoch===regionEpoch&&worker===w)failRegion('Road network worker timed out. Retry the area.');},20000);
 w.onmessage=({data:m})=>{
  if(epoch!==regionEpoch||w!==worker)return;
  if(m.type==='ready'){clearTimeout(workerTimer);if(m.regionId!==regionId||m.graphVersion!==r.graphVersion){failRegion('Region worker version mismatch. Retry the area.');return;}ready=true;regionFailure='';$('generate').textContent='Generate routes';updateSummary();launch();return;}
  if(m.id===undefined&&m.type==='error'){failRegion(m.message);return;}
  if(m.id!==reqId||m.regionId!==regionId)return;
  if(m.type==='progress'){searchPass=m.stage;renderRouteState();return;}
  busy=false;$('generate').textContent='Generate routes';$('generate').disabled=!ready;
  $('peerGenerate').disabled=!ready;
  if(m.type==='error'){failSearch(m.message);return;}
  if(m.graphVersion!==r.graphVersion){failRegion('Region result version mismatch. Retry the area.');return;}
  result=m.result;selected=0;searchPass=null;searchFailure='';
  status('');
  renderResults();if(result.routes.length)fitRoutes();else draw();
 };
 w.onerror=()=>{if(epoch!==regionEpoch||w!==worker)return;failRegion('Routing worker failed. Retry the area.');};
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
function currentInspection(r=result?.routes[selected]){return inspectionRoute===r?inspectDistance(r,inspectionDistance):null;}
function draw(){
 const {w,h,c}=resolution(canvas);c.fillStyle='#f0f3ee';c.fillRect(0,0,w,h);
 if(!g){$('scale').textContent='';$('scale').style.width='0px';return;}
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
  c.lineWidth=cls===2?2.2:cls===3?1.4:cls===1?1:.65;
  c.strokeStyle=cls===2?'#becabe':cls===3?'#fff':cls===1?'#aec7b1':'#d4ddd3';c.stroke();
 }
 if(view.scale>.065){
  c.fillStyle='#63776b';c.font='11px system-ui';c.textAlign='center';let occupied=[];
  for(const l of g.meta.labels){
   const [x,y]=project(l.x,l.y);if(x<40||x>w-40||y<40||y>h-35||occupied.some(p=>Math.hypot(x-p[0],y-p[1])<100))continue;occupied.push([x,y]);c.save();c.strokeStyle='#f0f3ee';c.lineWidth=3;c.strokeText(l.name,x,y);c.fillText(l.name,x,y);c.restore();
  }
 }
 c.lineCap='round';c.lineJoin='round';
 if(result?.routes.length){
  if(showAlternatives)for(let j=0;j<result.routes.length;j++)if(j!==selected){c.lineWidth=2.2;c.strokeStyle='#6e8c8199';c.setLineDash([5,4]);trace(c,result.routes[j],project);}
  c.setLineDash([]);
  const r=result.routes[selected],inspected=currentInspection(r);
  c.strokeStyle='#fff';c.lineWidth=9;trace(c,r,project);
  for(const [i,p] of r.phases.entries()){
   const active=inspected?.phaseIndex===i;
   c.lineWidth=active?7:5.4;c.strokeStyle=colors[p.kind];c.globalAlpha=inspected&&!active ? .38 : 1;
   trace(c,r,project,p.from,p.to);c.globalAlpha=1;
  }
  c.strokeStyle='#fff';c.lineWidth=1.5;c.fillStyle='#e68b38';for(const d of r.hits){const [x,y]=project(...interp(r,d));c.beginPath();c.arc(x,y,3.5,0,Math.PI*2);c.fill();c.stroke();}
  for(const [i,phase] of r.phases.entries()){
   if(!i)continue; // Phase 1 begins at the start/finish marker.
   const [x,y]=project(...interp(r,phase.from));
   c.beginPath();c.arc(x,y,8,0,Math.PI*2);c.fillStyle='#fff';c.fill();c.strokeStyle=colors[phase.kind];c.lineWidth=2;c.stroke();
   c.font='bold 10px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#163d35';c.fillText(String(i+1),x,y);
   c.textBaseline='alphabetic';
  }
 }
 if(start>=0){
  const [x,y]=project(g.x[start],g.y[start]);c.beginPath();c.arc(x,y,8,0,2*Math.PI);c.fillStyle='#235449';c.fill();c.strokeStyle='#fff';c.lineWidth=2.5;c.stroke();c.fillStyle='#fff';c.beginPath();c.arc(x,y,2.5,0,2*Math.PI);c.fill();
 }
 const inspected=currentInspection();
 if(inspected){
  const r=result.routes[selected],[x,y]=project(...interp(r,inspected.distance));
  c.beginPath();c.arc(x,y,11,0,2*Math.PI);c.strokeStyle='#fff';c.lineWidth=5;c.stroke();c.strokeStyle='#173d35';c.lineWidth=2.5;c.stroke();
  c.beginPath();c.arc(x,y,4,0,2*Math.PI);c.fillStyle='#c6ef73';c.fill();c.strokeStyle='#173d35';c.lineWidth=1;c.stroke();
 }
 let metres=[50,100,200,500,1000,2000,5000].reduce((a,b)=>Math.abs(b*view.scale-72)<Math.abs(a*view.scale-72)?b:a);
 $('scale').style.width=Math.round(metres*view.scale)+'px';$('scale').textContent=metres>=1000?metres/1000+' km':metres+' m';
}
function resetView(){viewKind='region';if(!g){draw();return;}const [a,c,b,d]=g.meta.bounds,w=canvas.clientWidth,h=canvas.clientHeight;view={x:(a+b)/2,y:(c+d)/2,scale:Math.max(.01,Math.min((w-36)/Math.max(1,b-a),(h-36)/Math.max(1,d-c)))};draw();}
function fitRoutes(){
 if(!result?.routes.length){resetView();return;}
 viewKind='fit';
 const bounds=routeBounds(showAlternatives?result.routes:[result.routes[selected]],g.x,g.y);
 if(!bounds){resetView();return;}
 const {minX:a,maxX:b,minY:c,maxY:d}=bounds;
 view={x:(a+b)/2,y:(c+d)/2,scale:Math.max(.01,Math.min((canvas.clientWidth-115)/Math.max(200,b-a),(canvas.clientHeight-105)/Math.max(200,d-c)))};
 draw();
}
$('fit').onclick=fitRoutes;$('reset').onclick=resetView;
function syncMapControls(){
 const n=result?.routes.length??0;
 for(const id of ['fit','reset','plus','minus','panMap'])$(id).disabled=!g;
 $('showAlternatives').disabled=n<2;
 $('showAlternatives').setAttribute('aria-pressed',String(n>1&&showAlternatives));
 $('showAlternatives').textContent=n>1&&showAlternatives?'Hide alternatives':'Show alternatives';
 $('alternativeLegend').hidden=!(n>1&&showAlternatives);
 $('mapTitle').textContent=n?'Route '+String.fromCharCode(65+selected):'Your running loop';
}
function drawSelection(){
 if(viewKind==='fit')fitRoutes();else draw();
}
$('showAlternatives').onclick=()=>{
 if((result?.routes.length??0)<2)return;
 showAlternatives=!showAlternatives;syncMapControls();drawSelection();
};
function changeZoom(f,px=canvas.clientWidth/2,py=canvas.clientHeight/2){
 viewKind='manual';const before=unpoint(px,py,canvas.clientWidth,canvas.clientHeight);view.scale=Math.min(1.2,Math.max(.02,view.scale*f));const after=unpoint(px,py,canvas.clientWidth,canvas.clientHeight);view.x+=before[0]-after[0];view.y+=before[1]-after[1];draw();
}
$('plus').onclick=()=>changeZoom(1.35);$('minus').onclick=()=>changeZoom(1/1.35);
canvas.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const rect=canvas.getBoundingClientRect();changeZoom(Math.exp(-e.deltaY*.0015),e.clientX-rect.left,e.clientY-rect.top)},{passive:false});
let drag,touchPan=false;
function updateMapHint(){
 if(!g)return;
 $('mapHint').textContent=touchPan?'Touch pan on · tap Touch pan again to restore page scrolling':'Tap/click to set start · drag with mouse · Ctrl/⌘ + scroll';
}
$('panMap').onclick=()=>{touchPan=!touchPan;canvas.classList.toggle('map-pan-active',touchPan);$('panMap').setAttribute('aria-pressed',String(touchPan));updateMapHint();};
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0||!e.isPrimary)return;
 const pan=e.pointerType!=='touch'||touchPan;
 if(pan)canvas.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:view.x,cy:view.y,moved:false,pan};
});
canvas.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;if(drag.moved&&drag.pan){viewKind='manual';view.x=drag.cx-dx/view.scale;view.y=drag.cy+dy/view.scale;draw();}});
canvas.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)drag=null;});
canvas.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;let moved=drag.moved;drag=null;if(moved||!g)return;const rect=canvas.getBoundingClientRect(),p=unpoint(e.clientX-rect.left,e.clientY-rect.top,canvas.clientWidth,canvas.clientHeight),n=nearest(g,...p);if(n.distance>350){status('No mapped path within 350 m. Choose a point closer to the network.',true);return;}setStart(n.node,n.distance);});
canvas.addEventListener('keydown',e=>{if(e.key==='+'||e.key==='=')changeZoom(1.35);else if(e.key==='-')changeZoom(1/1.35);else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();viewKind='manual';view.x+=e.key==='ArrowLeft'?-60/view.scale:e.key==='ArrowRight'?60/view.scale:0;view.y+=e.key==='ArrowUp'?60/view.scale:e.key==='ArrowDown'?-60/view.scale:0;draw();}});
function mini(el,r,bounds){
 const {w,h,c}=resolution(el);
 c.clearRect(0,0,w,h);
 if(!bounds||w<18||h<18)return;
 const {minX:a,maxX:b,minY:lo,maxY:hi}=bounds,s=Math.min((w-16)/Math.max(1,b-a),(h-14)/Math.max(1,hi-lo));
 const project=(x,y)=>[(x-(a+b)/2)*s+w/2,((lo+hi)/2-y)*s+h/2];
 c.lineWidth=4.4;c.strokeStyle='#fff';c.lineCap='round';c.lineJoin='round';trace(c,r,project);
 c.lineWidth=2.6;for(const p of r.phases){c.strokeStyle=colors[p.kind];trace(c,r,project,p.from,p.to);}
 const [sx,sy]=project(g.x[r.nodes[0]],g.y[r.nodes[0]]);
 c.beginPath();c.arc(sx,sy,3,0,Math.PI*2);c.fillStyle='#235449';c.fill();c.strokeStyle='#fff';c.lineWidth=1.25;c.stroke();
}
let activeWeather=null,weatherLabel='',routeSource='Local worker';
export function setWeatherWindow(w,label=''){activeWeather=w;weatherLabel=w?label:'';renderResults();draw();}
export function chooseWindRoute(){if(!activeWeather||!result?.routes.length)return;selected=result.routes.reduce((best,r,i)=>workHeadwind(r,g,activeWeather)<workHeadwind(result.routes[best],g,activeWeather)?i:best,0);renderResults();drawSelection();}
export function getPublicPlan(){const r=request();let plan;try{plan=normalizePlan(r)}catch(e){return {ok:false,regionId,reason:e.message}};return {ok:true,regionId,mode:r.mode,budget:r.budget,phases:r.phases.map(({kind,minutes,pace})=>({kind,minutes,pace})),targetKm:plan.target/1000,routeSource,routes:result?.routes.map(r=>({km:r.length/1000,minutes:r.estimatedMinutes,ascentM:r.gain,workSignals:r.focusSignals}))??[],peer:ROUTE_ORIGIN,limitations:'No exact origin, history, or raw GPX is included. No live road information.'};}
function renderRouteState(){
 const state=plannerState({ready,busy,routeCount:result?.routes.length??null,regionFailure,validationFailure,searchFailure,searchPass,peerPending});
 const box=$('routeState'),holder=$('routes'),action=$('routeStateAction');
 box.dataset.state=state.kind;box.hidden=state.kind==='results';holder.hidden=!box.hidden;
 holder.setAttribute('aria-busy',String(state.kind==='loading'||state.kind==='searching'));
 $('routeStateSpinner').hidden=!state.spin;
 for(const [id,value] of [['routeStateTitle',state.title??''],['routeStateBody',state.body??''],['routeStateProgress',state.progress??'']]){
  if($(id).textContent!==value)$(id).textContent=value;
 }
 $('routeStateProgress').hidden=!state.progress;
 action.hidden=!state.action;action.dataset.action=state.action??'';action.textContent=state.label??'';
 // Keep the route rail and workout in agreement even while a worker has
 // no result. All old result controls are disabled by renderResults.
 if(!box.hidden)$('resultsInfo').textContent='';
}
$('routeStateAction').onclick=()=>{
 switch($('routeStateAction').dataset.action){
  case 'retry-region':$('routeStateTitle').focus({preventScroll:true});$('retryRegion').click();break;
  case 'generate':$('routeStateTitle').focus({preventScroll:true});$('generate').click();break;
  case 'review-workout':
   $('planner').focus({preventScroll:true});$('planner').scrollIntoView({block:'start'});
   if(validationFailure&&!$('fitBudget').hidden)$('budget').focus({preventScroll:true});
   else if(validationFailure)$('phaseEditor').open=true;
   break;
 }
};
function renderResults({focusSelected=false}={}){
 const holder=$('routes'),target=$('routeTarget'),explain=$('rankExplanation');
 const restoreFocus=focusSelected||holder.contains(document.activeElement)||document.activeElement===$('routeStateTitle')||document.activeElement===$('routeStateAction');
 syncMapControls();renderRouteState();
 holder.replaceChildren();target.hidden=true;explain.textContent='';$('rankDetails').hidden=true;
 $('comparisonPanel').hidden=true;$('comparisonLink').hidden=true;$('comparisonTable').replaceChildren();$('computeInfo').textContent='';$('routeWeather').hidden=true;$('routeWeather').textContent='';
 $('windPick').disabled=!(activeWeather&&result?.routes.length);
 if(!result?.routes.length){
  $('comparisonPanel').open=false;$('rankDetails').open=false;
  $('routeActions').hidden=true;$('download').disabled=true;
  $('download').setAttribute('aria-label','Export selected route as GPX');$('download').title='Export selected route as GPX';
  $('inspectWorkout').setAttribute('aria-label','Inspect selected workout');
  renderDetail();return
 }
 const plan=normalizePlan(request()),count=plan.phases.filter(p=>p.kind==='work').length;
 target.textContent='Target '+(plan.target/1000).toFixed(2)+' km · '+Number(plan.minutes.toFixed(1))+' min moving';
 target.hidden=false;$('rankDetails').hidden=false;explain.textContent=describeMode(mode,count)+' Top match is the first ranked returned route; selection does not change the engine rank.';
 $('windPick').textContent=count?'Lowest work headwind (est.)':'Lowest route headwind (est.)';
 $('resultsInfo').textContent=result.routes.length+' loop'+(result.routes.length===1?'':'s')+' · '+routeSource;
 $('computeInfo').textContent=(result.ms/1000).toFixed(2)+' s compute · '+result.candidates+' valid candidates · '+result.stage+' search pass'+(result.stage===1?'':'es');
 const headwinds=result.routes.map(r=>activeWeather?workHeadwind(r,g,activeWeather):null);
 if(activeWeather&&weatherLabel){
  $('routeWeather').textContent='Headwind estimate · '+weatherLabel;
  $('routeWeather').hidden=false;
 }
 const previewBounds=routeBounds(result.routes,g.x,g.y);
 result.routes.forEach((r,i)=>{
  const el=document.createElement('button');el.type='button';el.className='route'+(selected===i?' active':'');el.setAttribute('aria-pressed',String(selected===i));
  const view=quickRoutePresentation(r,mode);
  const title=document.createElement('div');title.className='r-title';
  const routeName=document.createElement('span');routeName.textContent='Route '+String.fromCharCode(65+i);title.append(routeName);
  const flags=document.createElement('span');flags.className='r-flags';
  if(i===0){const top=document.createElement('span');top.className='recommend';top.textContent='Top match';flags.append(top)}
  if(selected===i){const sel=document.createElement('span');sel.className='selection-state';sel.textContent='✓ Selected';flags.append(sel)}
  title.append(flags);
  const distance=document.createElement('div');distance.className='route-distance';
  const value=document.createElement('strong');value.textContent=view.distance;
  const moving=document.createElement('span');moving.textContent=view.movingTime;distance.append(value,moving);
  const preview=document.createElement('canvas');preview.className='minimap';preview.setAttribute('aria-hidden','true');preview.title='Route outline · same scale as other candidates';
  const objectives=document.createElement('div');objectives.className='route-objectives';
  for(const metric of view.objectives){
   const item=document.createElement('div');item.className='quick-metric';
   const number=document.createElement('b'),label=document.createElement('span');number.textContent=metric.value;label.textContent=metric.label;item.append(number,label);objectives.append(item);
  }
  el.append(title,distance,preview,objectives);
  el.onclick=()=>{selected=i;renderResults({focusSelected:true});drawSelection();};
  holder.append(el);mini(preview,r,previewBounds);
 });
 renderComparison(plan,headwinds);
 if(restoreFocus)holder.querySelector('.route.active')?.focus({preventScroll:true});
 const chosen='Route '+String.fromCharCode(65+selected);
 $('download').setAttribute('aria-label','Export '+chosen+' as GPX');$('download').title='Export '+chosen+' as GPX';
 $('inspectWorkout').setAttribute('aria-label','Inspect '+chosen+' workout');
 $('download').disabled=false;$('routeActions').hidden=false;renderDetail();
}
function renderComparison(plan,headwinds){
 const routes=result.routes,rows=comparisonRows(routes,mode,plan.target,headwinds);
 const table=document.createElement('table');table.className='comparison-table';table.setAttribute('aria-label','Measured candidate route metrics');
 const thead=document.createElement('thead'),header=document.createElement('tr'),metric=document.createElement('th');
 metric.setAttribute('scope','col');metric.textContent='Metric';header.append(metric);
 routes.forEach((_,i)=>{
  const th=document.createElement('th');th.setAttribute('scope','col');th.textContent='Route '+String.fromCharCode(65+i);
  if(i===selected){th.className='selected-column';th.setAttribute('aria-label',th.textContent+' (selected)');}
  header.append(th);
 });
 thead.append(header);table.append(thead);
 const body=document.createElement('tbody');
 for(const row of rows){
  const tr=document.createElement('tr'),th=document.createElement('th');th.setAttribute('scope','row');th.textContent=row.label;
  if(row.preference){const direction=document.createElement('small');direction.textContent=row.preference==='lower'?'↓ Lower':'↑ Higher';th.append(direction);}
  tr.append(th);
  row.cells.forEach((cell,i)=>{
   const td=document.createElement('td');td.textContent=cell.value;
   if(i===selected)td.className='selected-column';
   if(cell.emphasized){
    const mark=document.createElement('span');mark.className='metric-best';mark.textContent=cell.value;
    mark.setAttribute('aria-label',cell.value+' (best shown value for this metric)');td.replaceChildren(mark);
   }
   tr.append(td);
  });
  body.append(tr);
 }
 table.append(body);$('comparisonTable').append(table);
 $('comparisonNote').textContent=routes.length>1?'Highlights show individual metric leaders at displayed precision, not overall rank. Equal rows stay neutral; tied leaders share emphasis.':'One qualifying loop; no relative highlights.';
 $('comparisonPanel').hidden=false;$('comparisonLink').hidden=false;
}
function renderDetail(){
 $('phaseLegend').replaceChildren();
 const r=result?.routes[selected];
 if(inspectionRoute!==r){inspectionRoute=r??null;inspectionDistance=null;}
 $('selectedBadge').textContent=r?'ROUTE '+String.fromCharCode(65+selected):'NO ROUTE';
 $('selectedBadge').hidden=!r;$('detailLimits').hidden=!r;if(!r)$('detailLimits').open=false;
 $('detailMetrics').textContent=r?'Repeated '+(100*r.repeat).toFixed(1)+'% · max shared '+(100*r.overlap).toFixed(1)+'% · '+r.signals+' mapped signals':'Generate a route to inspect the workout.';
 $('detailInfo').textContent=r?(r.length/1000).toFixed(2)+' km · '+r.estimatedMinutes.toFixed(1)+' min est. moving · +'+Math.round(r.gain)+' m ascent (est.)':'Generate a loop to explore its phases and elevation.';
 $('phaseExplorer').hidden=!r;
 $('routePosition').disabled=!r;
 if(r)for(const [i,p] of r.phases.entries()){
  const data=phasePresentation(p);
  const el=document.createElement('button');el.type='button';el.className='phase-choice '+(p.kind==='work'?'work-choice':'easy-choice');
  const title=document.createElement('strong');
  const marker=document.createElement('span');marker.className='phase-number';marker.textContent=String(i+1);
  const name=document.createElement('span');name.className='phase-name';name.textContent=p.name;
  title.append(marker,name);
  const time=document.createElement('span');time.className='phase-brief';time.textContent=data.minutes+' · '+data.pace;
  el.append(title,time);
  el.setAttribute('aria-label',p.name+', '+data.range+', '+data.minutes+', '+data.pace+', estimated ascent '+data.ascent+', '+data.signals+' mapped signals');
  el.setAttribute('aria-pressed','false');el.onclick=()=>{inspectionDistance=(p.from+p.to)/2;updateInspector();draw();};
  $('phaseLegend').append(el);
 }
 const elev=r?.elevation;
 $('elevationRange').textContent=elev?.length?Math.round(Math.min(...elev))+'–'+Math.round(Math.max(...elev))+' m elevation':'—';
 $('positionEnd').textContent=r?'Finish · '+(r.length/1000).toFixed(2)+' km':'Finish';
 updateInspector();
}
function updateInspector(){
 const r=result?.routes[selected],point=currentInspection(r),slider=$('routePosition');
 slider.value=point?String(Math.round(point.distance/r.length*1000)):'0';
 $('clearInspection').disabled=!point;$('clearInspection').hidden=!point;
 $('positionDistance').textContent=point?(point.distance/1000).toFixed(2)+' km':'—';
 $('phaseLegend').querySelectorAll('button').forEach((b,i)=>{
  const active=point?.phaseIndex===i;b.classList.toggle('inspected',active);b.setAttribute('aria-pressed',String(active));
 });
 $('mapInspection').hidden=!point;$('inspectionMapLink').hidden=!point;$('inspectionSummary').hidden=!point;$('phaseFocus').hidden=!point;
 if(point){
  const p=r.phases[point.phaseIndex],distance=(point.distance/1000).toFixed(2)+' km';
  const estimate=point.elevation===null?'elevation unavailable':Math.round(point.elevation)+' m elevation (estimate)';
  const label='Phase '+(point.phaseIndex+1)+' · '+p.name+' · '+distance;
  const data=phasePresentation(p);
  $('phaseFocus').replaceChildren();
  const name=document.createElement('strong');name.textContent='Phase '+(point.phaseIndex+1)+' · '+p.name;
  const detail=document.createElement('span');detail.textContent=data.range+' · '+data.pace+' · '+data.signals+' mapped signals · +'+data.ascent+' ascent (est.)';
  $('phaseFocus').append(name,detail);
  $('inspectionSummary').textContent=label+' · '+point.elapsed.toFixed(1)+' min elapsed moving · '+estimate;
  $('mapInspection').textContent=label+' from start · highlighted segment';
  slider.setAttribute('aria-valuetext',distance+', phase '+(point.phaseIndex+1)+' '+p.name+', '+point.elapsed.toFixed(1)+' minutes moving');
 }else{
  $('inspectionSummary').textContent='';$('phaseFocus').replaceChildren();
  $('mapInspection').textContent='';slider.setAttribute('aria-valuetext','0 km, whole loop shown');
 }
 drawElevation(r);
}
$('routePosition').oninput=()=>{
 const r=result?.routes[selected];if(!r)return;
 inspectionDistance=Math.max(0,Math.min(1,Number($('routePosition').value)/1000))*r.length;updateInspector();draw();
};
$('clearInspection').onclick=()=>{inspectionDistance=null;updateInspector();draw();$('routePosition').focus({preventScroll:true});};
// Click/tap the plot to seek the real route distance. Native range input
// remains the keyboard and fine-adjustment path; no pointer capture/scroll trap.
profile.addEventListener('click',e=>{
 const r=result?.routes[selected];if(!r?.elevation?.length)return;
 const rect=profile.getBoundingClientRect();if(!rect.width||!rect.height)return;
 const d=profileDistanceAtPoint(r.length,profile.clientWidth,profile.clientHeight,
  (e.clientX-rect.left)*profile.clientWidth/rect.width,(e.clientY-rect.top)*profile.clientHeight/rect.height);
 if(d===null)return;
 inspectionDistance=d;updateInspector();draw();
});
function drawElevation(r){
 if(!r)return;
 const {w,h,c}=resolution(profile);c.clearRect(0,0,w,h);
 const plot=profilePlot(w,h),data=r.elevation;
 if(!data?.length||!plot)return;
 const {left:L,right:R,top:T,bottom:B,bandTop,bandBottom}=plot;
 const lo=Math.floor(Math.min(...data)/10)*10,hi=Math.max(lo+10,Math.ceil(Math.max(...data)/10)*10),px=t=>L+t*(R-L),py=e=>B-(e-lo)/(hi-lo)*(B-T);
 const inspected=currentInspection(r);
 for(const [i,p] of r.phases.entries()){
  c.fillStyle=inspected?.phaseIndex===i?(p.kind==='work'?'#c7e8d6':'#d2e1f5'):p.kind==='work'?'#e6f3e9':'#edf1f8';
  const x=px(p.from/r.length),end=px(p.to/r.length);
  c.fillRect(x,T,end-x,B-T);
  // Exact distance-proportional band, even for very short phases.
  c.fillStyle=colors[p.kind];c.globalAlpha=inspected&&inspected.phaseIndex!==i ? .44 : 1;
  c.fillRect(x,bandTop,end-x,bandBottom-bandTop);c.globalAlpha=1;
  if(end-x>=18){
   c.fillStyle='#fff';c.font='bold 10px system-ui';c.textAlign='center';c.textBaseline='middle';
   c.fillText(String(i+1),(x+end)/2,(bandTop+bandBottom)/2);c.textBaseline='alphabetic';
  }
 }
 c.fillStyle='#4b6259';c.strokeStyle='#c4d5ca';c.font='11px system-ui';c.textAlign='right';
 for(let i=0;i<=3;i++){const z=lo+(hi-lo)*i/3,y=py(z);c.beginPath();c.moveTo(L,y);c.lineTo(R,y);c.stroke();c.fillText(Math.round(z)+'m',L-5,y+3);}
 c.beginPath();c.moveTo(L,B);
 data.forEach((e,i)=>c.lineTo(px(i/data.length),py(e)));
 c.lineTo(R,py(data[0]));c.lineTo(R,B);c.closePath();c.fillStyle='#285b4d13';c.fill();
 c.beginPath();data.forEach((e,i)=>i?c.lineTo(px(i/data.length),py(e)):c.moveTo(L,py(e)));c.lineTo(R,py(data[0]));c.strokeStyle='#285b4d';c.lineWidth=2;c.stroke();
 for(const [i,p] of r.phases.entries()){
  const x=px(p.from/r.length);
  c.strokeStyle='#73877d';c.lineWidth=1;c.setLineDash([3,3]);c.beginPath();c.moveTo(x,T);c.lineTo(x,B);c.stroke();c.setLineDash([]);
 }
 if(inspected){
  const x=px(inspected.distance/r.length);c.strokeStyle='#173d35';c.lineWidth=1.5;c.beginPath();c.moveTo(x,bandTop);c.lineTo(x,B);c.stroke();
  if(inspected.elevation!==null){c.beginPath();c.arc(x,py(inspected.elevation),4.5,0,Math.PI*2);c.fillStyle='#c6ef73';c.fill();c.strokeStyle='#173d35';c.stroke();}
 }
 c.fillStyle='#4b6259';c.font='11px system-ui';c.textAlign='center';c.lineWidth=1;
 // Keep edge labels within the actual canvas at narrow widths.
 const ticks=w<420?2:4;
 for(let i=0;i<=ticks;i++){c.textAlign=i===0?'left':i===ticks?'right':'center';c.fillText((r.length*i/(ticks*1000)).toFixed(1)+' km',px(i/ticks),h-6);}
}
$('download').onclick=()=>{
 const r=result?.routes[selected];if(!r)return;
 let points=r.nodes.map(n=>{const {lat,lon}=latLon(g.meta,g.x[n],g.y[n]);return '<trkpt lat="'+lat.toFixed(7)+'" lon="'+lon.toFixed(7)+'"><ele>'+g.z[n].toFixed(1)+'</ele></trkpt>';}).join('');
 const xml='<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="RunWeave V11" xmlns="http://www.topografix.com/GPX/1/1"><metadata><desc>Contains data © OpenStreetMap contributors (https://www.openstreetmap.org/copyright), ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/). USGS 3DEP terrain estimate. Research route; verify conditions.</desc></metadata><trk><name>RunWeave '+(r.length/1000).toFixed(2)+' km</name><trkseg>'+points+'</trkseg></trk></gpx>';
 const url=URL.createObjectURL(new Blob([xml],{type:'application/gpx+xml'})),a=document.createElement('a');a.href=url;a.download='runweave-'+regionId+'-route-'+String.fromCharCode(97+selected)+'.gpx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
renderPhases();renderDetail();
$('phaseEditor').open=false;
const regionSelect=$('regionSelect');
for(const r of REGIONS){const o=document.createElement('option');o.value=r.id;o.textContent=r.name;regionSelect.append(o);}
async function selectRegion(id){
 const r=getRegion(id),epoch=++regionEpoch;regionId=r.id;regionSelect.value=r.id;
 clearTimeout(workerTimer);worker?.terminate();worker=null;ready=false;busy=false;peerPending=false;regionFailure='';searchFailure='';validationFailure='';searchPass=null;start=-1;g=null;oriDefault=null;drag=null;
 $('generate').disabled=true;$('generate').textContent='Loading road network…';$('retryRegion').hidden=true;
 $('origin').replaceChildren(new Option('Choose on map',''));$('origin').disabled=true;$('originHint').textContent='Loading selected region…';$('originSummary').textContent='Loading start locations…';
 $('regionCoverage').textContent=r.coverage+' · bounded study area';$('coverageNodes').textContent=r.nodes.toLocaleString('en-US');$('graphSize').textContent=(r.bytes/1e6).toFixed(1)+' MB graph';$('mapRegion').textContent=r.name;
 document.querySelector('.header-place').textContent=r.name;canvas.setAttribute('aria-label','Interactive '+r.name+' walking network; click to choose a start.');
 $('mapHint').textContent='Loading '+r.name+'…';
 $('graphDownload').href='./'+r.binary;$('graphMetaDownload').href='./'+r.meta;
 activeWeather=null;weatherLabel='';$('peerGenerate').disabled=true;$('peerStatus').textContent='Local only · No request sent.';
 invalidate();window.dispatchEvent(new CustomEvent('runweave-region-change',{detail:{regionId:r.id}}));
 status('');
 try{
  const {graph,meta,buffer}=await loadGraph(r.id);
  if(epoch!==regionEpoch)return;g=graph;
  for(const a of meta.testOrigins){const o=document.createElement('option');o.value=a.node;o.textContent='Public start ID '+a.id;$('origin').append(o);}
  oriDefault=meta.testOrigins.find(x=>x.id=== (r.id==='new-york'?13:12))||meta.testOrigins[0];
  if(!oriDefault)throw Error('Region has no public start.');
  $('origin').prepend(new Option(r.name+' · demo origin','default'));$('origin').disabled=false;
  $('origin').onchange=()=>{if(!g||!$('origin').value){status('Click the map to choose a start.');return;}const n=$('origin').value==='default'?oriDefault.node:Number($('origin').value);setStart(n,0,$('origin').value);view.x=g.x[n];view.y=g.y[n];draw();};
  setStart(oriDefault.node,0,'default');resetView();updateMapHint();startWorker(buffer,meta,epoch);
 }catch(e){if(epoch!==regionEpoch)return;failRegion('Unable to load '+r.name+': '+e.message);}
}
regionSelect.onchange=()=>selectRegion(regionSelect.value);$('retryRegion').onclick=()=>selectRegion(regionId);
// Explicit local example. This resets only public workout inputs, not activity history.
export async function loadExampleWorkout(){
 $('budget').value='45';setMode('tempo');
 if(regionId!==DEFAULT_REGION||!g||!oriDefault||regionFailure){await selectRegion(DEFAULT_REGION);}
 else {setStart(oriDefault.node,0,'default');resetView();if(ready)launch();}
 const stillExample=regionId===DEFAULT_REGION&&g&&oriDefault&&start===oriDefault.node&&mode==='tempo'&&Number($('budget').value)===45&&JSON.stringify(phases)===JSON.stringify(modePresets.tempo);
 if(stillExample)$('peerStatus').textContent='Local sample · No request sent.';
 return Boolean(stillExample);
}

await selectRegion(DEFAULT_REGION);
// Responsive map rail: re-fit an automatic view when its actual canvas size
// changes, but preserve explicit user zoom/pan/start selection.
new ResizeObserver(()=>{
 if(viewKind==='fit'&&result?.routes.length)fitRoutes();
 else if(viewKind==='region')resetView();
 else draw();
 drawElevation(result?.routes[selected]);
 if(result?.routes.length){
  const bounds=routeBounds(result.routes,g.x,g.y);
  document.querySelectorAll('.minimap').forEach((a,i)=>mini(a,result.routes[i],bounds));
 }
}).observe(canvas);

// Explicit one-shot, no-key request to the official action bridge.
const dlg=$('peerConsent');
$('peerLink').href=ROUTE_ORIGIN;
$('peerGenerate').onclick=()=>{
 if(!ready||busy||!g||start<0)return;
 let raw=request();try{normalizePlan(raw)}catch(e){$('peerStatus').textContent=e.message;return;}
 const payload={...raw,graphVersion:getRegion(raw.regionId).graphVersion,phases:raw.phases.map((p,i)=>({...p,name:'Phase '+(i+1)}))};
 $('peerPayload').textContent=JSON.stringify(payload,null,2);
 $('peerDestination').textContent=ROUTE_ORIGIN;
 dlg.returnValue='';dlg.showModal();
 dlg.onclose=async()=>{
  if(raw.regionId!==regionId){$('peerStatus').textContent='Region changed. Request again.';return;}
  if(dlg.returnValue!=='allow'){addTrace({kind:'consent',channel:'Direct action bridge',origin:ROUTE_ORIGIN,status:'declined',args:{...payload,detail:'geometry'},privateMap:true});$('peerStatus').textContent='Declined. No peer request was sent. Local routes remain available.';return;}
  if(JSON.stringify(request())!==JSON.stringify(raw)){$('peerStatus').textContent='Workout changed. Request again.';return;}
  addTrace({kind:'consent',channel:'Direct action bridge',origin:ROUTE_ORIGIN,status:'allowed',args:{...payload,detail:'geometry'},privateMap:true});
  const id=++reqId;busy=true;peerPending=true;searchFailure='';searchPass=null;$('generate').disabled=true;$('peerGenerate').disabled=true;renderRouteState();
  $('peerStatus').textContent='Contacting RouteWeave…';let remoteTimer;
  try{
   const out=await Promise.race([remoteSolve(payload),new Promise((_,reject)=>remoteTimer=setTimeout(()=>reject(Error('Peer timeout')),22000))]);
   if(id!==reqId)return;
   if(out.regionId!==regionId||out.graphVersion!==getRegion(regionId).graphVersion||out.result.start!==start||!Array.isArray(out.result.routes)||out.result.routes.length>3||out.result.routes.some(r=>!Array.isArray(r.nodes)||r.nodes[0]!==start||r.nodes.at(-1)!==start||r.nodes.length!==r.cumulative?.length||r.nodes.some(n=>!Number.isInteger(n)||n<0||n>=g.x.length)||!Number.isFinite(r.length)||!Array.isArray(r.phases)))throw Error('Peer returned incompatible route geometry.');
   result=out.result;for(const route of result.routes)route.phases.forEach((p,i)=>p.name=raw.phases[i]?.name||p.name);routeSource='RouteWeave · remote bridge';selected=0;showAlternatives=false;dirty=false;
   $('peerStatus').textContent='Received '+result.routes.length+' loop'+(result.routes.length===1?'':'s')+' · official action bridge.';
   status('');renderResults();fitRoutes();
  }catch(e){if(id===reqId){$('peerStatus').textContent='Peer unavailable: '+e.message+'. Falling back to local worker.';addTrace({kind:'fallback',channel:'Local worker',origin:location.origin,status:'fallback'});busy=false;launch();}}
  finally{clearTimeout(remoteTimer);if(id===reqId){busy=false;peerPending=false;updateSummary();}}
 };
};

$('fitBudget').onclick=()=>{const a=fitWorkout();if(!a.ok)status(a.reason,true);else status(a.changed?'Workout scaled to your time budget. Generate a new route.':'Workout already fits the entered time budget.');};

function openLinkedDisclosure(hash){
 if(!hash?.startsWith('#'))return;
 const target=document.getElementById(hash.slice(1));
 if(target?.tagName==='DETAILS')target.open=true;
 let parent=target?.closest?.('details');
 while(parent){parent.open=true;parent=parent.parentElement?.closest('details');}
}
for(const link of document.querySelectorAll('a[href^="#"]'))link.addEventListener('click',()=>openLinkedDisclosure(link.hash));
window.addEventListener('hashchange',()=>openLinkedDisclosure(window.location?.hash));
openLinkedDisclosure(window.location?.hash);
