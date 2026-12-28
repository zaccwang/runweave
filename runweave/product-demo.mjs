// Independent, precomputed public example. No import of app.mjs, Worker,
// network APIs, private route data, or planner controls.
import {DEMO} from './demo-data.mjs';
import {demoScene,demoPoint,createDemoPlayer} from './demo-model.mjs';
import {inspectDistance} from './ui-presentation.mjs';

const colors={easy:'#315b96',work:'#00866b'};
const km=m=>(m/1000).toFixed(2)+' km';
const $=id=>document.getElementById(id);
const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
function make(tag,cls,value){
 const el=document.createElement(tag);
 if(cls)el.className=cls;if(value!==undefined)el.textContent=value;
 return el;
}
function populate(){
 text($('demoTarget'),km(DEMO.plan.target));
 text($('demoBudget'),DEMO.plan.minutes+' min planned · '+DEMO.plan.budget+' min budget');
 for(const p of DEMO.plan.phases){
  const row=make('div','demo-plan-phase');
  const mark=make('span','demo-phase-dot '+p.kind);
  mark.setAttribute('aria-hidden','true');
  const name=make('span','demo-phase-name',p.name);
  const seconds=Math.round(p.pace*60),pace=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' /km';
  row.append(mark,name,make('span','demo-phase-time',p.minutes+' min · '+pace));$('demoPlanPhases').append(row);
 }
 for(const r of DEMO.routes){
  const row=make('div','demo-candidate candidate-'+r.rank);
  const line=make('span','demo-route-swatch');line.setAttribute('aria-hidden','true');
  const name=make('span','demo-candidate-name','Route '+String.fromCharCode(64+r.rank));
  if(r.rank===1)name.append(make('small','demo-match','Top match'));
  row.append(line,name,make('span','demo-candidate-value',km(r.length)+' · +'+Math.round(r.gain)+' m'));
  $('demoCandidates').append(row);
 }
 const r=DEMO.routes[0];
 for(const [i,p] of r.phases.entries()){
  const span=make('span','demo-phase-segment '+p.kind,String(i+1));
  span.style.flexBasis=((p.to-p.from)/r.length*100)+'%';
  span.title=p.name+' · '+km(p.to-p.from);$('demoPhaseBar').append(span);
 }
 $('demoPhaseBar').setAttribute('aria-label',r.phases.map(p=>p.name+' '+km(p.to-p.from)).join(', '));
}
function resizeCanvas(canvas){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(w<1||h<1)return null;
 const dpr=Math.min(2,window.devicePixelRatio||1);
 const pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr));
 if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
 const c=canvas.getContext('2d');
 if(!c)return null;
 c.setTransform(dpr,0,0,dpr,0,0);
 return {c,w,h,dpr,pw,ph};
}
function fit(w,h){
 const [a,b,c,d]=DEMO.extent;
 const scale=Math.min(w/(c-a),h/(d-b));
 return ([x,y])=>[w/2+(x-(a+c)/2)*scale,h/2+(y-(b+d)/2)*scale];
}
function trace(c,r,project,from,to,stroke,width,dash=[]){
 if(to<=from)return;
 c.strokeStyle=stroke;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.setLineDash(dash);
 c.beginPath();c.moveTo(...project(demoPoint(r,from)));
 for(const p of r.points)if(p[2]>from&&p[2]<to)c.lineTo(...project(p));
 c.lineTo(...project(demoPoint(r,to)));c.stroke();c.setLineDash([]);
}
function pin(c,x,y,fill,r=4){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();c.strokeStyle='#fff';c.lineWidth=1.4;c.stroke();
}
function mapRenderer(canvas){
 const bg=document.createElement('canvas');let key='';
 return scene=>{
  const s=resizeCanvas(canvas);if(!s)return;
  const {c,w,h,dpr,pw,ph}=s,project=fit(w,h),next=w+'/'+h+'/'+dpr;
  // Pixel strokes/markers grow mildly with the larger hero without changing
  // geographic coordinates or the actual route-to-distance relationship.
  const weight=Math.max(1,Math.min(1.55,h/192));
  if(key!==next){
   key=next;bg.width=pw;bg.height=ph;const b=bg.getContext('2d');
   b.setTransform(dpr,0,0,dpr,0,0);b.fillStyle='#eef3e9';b.fillRect(0,0,w,h);
   for(const [i,roads] of DEMO.roads.entries()){
    b.beginPath();
    for(let j=0;j<roads.length;j+=4){b.moveTo(...project([roads[j],roads[j+1]]));b.lineTo(...project([roads[j+2],roads[j+3]]));}
    b.strokeStyle=i===0?'#bfcfc0':'#ffffff';b.lineWidth=(i===0?1.15:.85)*weight;b.stroke();
   }
  }
  c.clearRect(0,0,w,h);c.drawImage(bg,0,0,w,h);
  const a=DEMO.routes[0];
  if(scene.stage===1){
   // Alternatives first; Route A keeps the strong visual hierarchy.
   for(const i of [2,1,0]){
    const r=DEMO.routes[i],to=r.length*scene.reveal[i];
    if(i===0)trace(c,r,project,0,to,'#fff',5.1*weight);
    trace(c,r,project,0,to,['#00866b','#536f96','#a38358'][i],(i===0?3.3:2.1)*weight,i===0?[]:i===1?[4*weight,3*weight]:[2*weight,3*weight]);
   }
  }else if(scene.stage===2){
   trace(c,a,project,0,a.length,'#fff',5.4*weight);
   for(const p of a.phases)trace(c,a,project,p.from,p.to,colors[p.kind],3.4*weight);
   for(const p of a.phases.slice(1))pin(c,...project(demoPoint(a,p.from)),colors[p.kind],3.1*weight);
  }
  pin(c,...project(a.points[0]),'#163d35',4.6*weight);
  if(scene.stage===2){
   const [x,y]=project(demoPoint(a,a.length*scene.distanceFraction));
   c.beginPath();c.arc(x,y,6*weight,0,Math.PI*2);c.fillStyle='#fff';c.fill();
   pin(c,x,y,'#c6ef73',4.2*weight);c.beginPath();c.arc(x,y,4.2*weight,0,Math.PI*2);c.strokeStyle='#163d35';c.lineWidth=1.15;c.stroke();
  }
 };
}
function drawElevation(canvas,route,point){
 const s=resizeCanvas(canvas);if(!s)return;
 const {c,w,h}=s,v=route.elevation,lo=Math.floor(Math.min(...v)/10)*10,hi=Math.max(lo+10,Math.ceil(Math.max(...v)/10)*10);
 const font=h>=90?12:9,l=font===12?28:20,r=w-6,t=6,b=h-font-6;if(r<=l||b<=t)return;
 const x=d=>l+(r-l)*d/route.length,y=e=>b-(b-t)*(e-lo)/(hi-lo);
 c.clearRect(0,0,w,h);
 for(const p of route.phases){c.fillStyle=p.kind==='easy'?'#e5edf9':'#e1f1e3';c.fillRect(x(p.from),t,x(p.to)-x(p.from),b-t);}
 c.strokeStyle='#b6c8ba';c.lineWidth=.6;c.beginPath();c.moveTo(l,t);c.lineTo(r,t);c.moveTo(l,b);c.lineTo(r,b);c.stroke();
 c.beginPath();c.moveTo(l,b);
 for(let i=0;i<=v.length;i++)c.lineTo(x(route.length*i/v.length),y(v[i%v.length]));
 c.lineTo(r,b);c.closePath();c.fillStyle='#28745a20';c.fill();
 c.beginPath();for(let i=0;i<=v.length;i++){const px=x(route.length*i/v.length),py=y(v[i%v.length]);if(i===0)c.moveTo(px,py);else c.lineTo(px,py);}
 c.lineWidth=1.5;c.strokeStyle='#23745d';c.stroke();
 const px=x(point.distance);
 c.beginPath();c.moveTo(px,t);c.lineTo(px,b);c.lineWidth=1;c.strokeStyle='#235449';c.stroke();
 if(point.elevation!==null)pin(c,px,y(point.elevation),'#163d35',2.8);
 c.font=font+'px system-ui,sans-serif';c.fillStyle='#526a60';c.textBaseline='top';c.textAlign='left';
 c.fillText(String(hi),1,t);c.textBaseline='bottom';c.fillText(String(lo),1,b);
 c.textBaseline='top';c.fillText('0',l,b+3);c.textAlign='right';c.fillText(km(route.length),r,b+3);
}
function mount(slot){
 const play=$('demoPlay'),buttons=Array.from(slot.querySelectorAll('[data-demo-stage]')),
 panels=[$('demoPlan'),$('demoCompare'),$('demoInspect')],map=$('demoMap'),elevation=$('demoElevation');
 if(!map.getContext('2d')||!elevation.getContext('2d'))return;
 populate();slot.hidden=false;
 const drawMap=mapRenderer(map),reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 let stage=-1,lastScene=demoScene(0),visibleInViewport=false;
 // Only the sticky navigation geometry is read. A demo hidden behind it
 // must pause too (the planner anchor leaves a small header clearance).
 const header=document.querySelector('.site-header');
 const viewportTop=()=>Math.max(0,Math.ceil(header?.getBoundingClientRect().bottom??0));
 const inViewport=()=>{const r=slot.getBoundingClientRect();return r.bottom>viewportTop()&&r.top<window.innerHeight;};
 const visible=()=>visibleInViewport&&!document.hidden;
 function render(scene){
  lastScene=scene;
  if(stage!==scene.stage){
   stage=scene.stage;slot.dataset.stage=String(stage);
   for(const [i,p] of panels.entries())p.hidden=i!==stage;
   for(const [i,btn] of buttons.entries())btn.setAttribute('aria-pressed',String(i===stage));
   text($('demoMapLabel'),['Public start','Candidate loops','Route A · top match'][stage]);
  }
  drawMap(scene);
  if(scene.stage===2){
   const r=DEMO.routes[0],point=inspectDistance(r,r.length*scene.distanceFraction);
   const p=r.phases[point.phaseIndex];
   text($('demoInspectDistance'),(point.distance/1000).toFixed(1)+' km');
   text($('demoCurrentPhase'),(point.phaseIndex+1)+'. '+p.name);
   $('demoCurrentPhase').dataset.kind=p.kind;
   drawElevation(elevation,r,point);
  }
 }
 visibleInViewport=inViewport();
 const player=createDemoPlayer({
  requestFrame:fn=>requestAnimationFrame(fn),cancelFrame:id=>cancelAnimationFrame(id),
  onFrame:render,reducedMotion:reduced.matches,visible:visible(),
  onState:s=>{
   slot.dataset.playing=String(s.playing);slot.dataset.running=String(s.running);
   text(play,s.playing?'Pause':'Play');play.setAttribute('aria-label',s.playing?'Pause demo':'Play demo');
  }
 });
 play.addEventListener('click',()=>player.setPlaying(!player.state().playing));
 for(const [i,btn] of buttons.entries())btn.addEventListener('click',()=>player.seekStage(i));
 function visibility(){player.setVisible(visible());}
 document.addEventListener('visibilitychange',visibility);
 let observer=null,resizeObserver=null,marginTop=-1;
 function observeViewport(){
  const top=viewportTop();
  if(observer&&marginTop===top)return;
  observer?.disconnect();
  marginTop=top;
  observer=new IntersectionObserver(entries=>{
   visibleInViewport=entries[0].isIntersecting;visibility();
  },{threshold:0,rootMargin:'-'+top+'px 0px 0px 0px'});
  observer.observe(slot);
 }
 if('IntersectionObserver' in window){
  observeViewport();
 }else{
  window.addEventListener('scroll',()=>{visibleInViewport=inViewport();visibility();},{passive:true});
 }
 const onResize=()=>{
  visibleInViewport=inViewport();visibility();
  if('IntersectionObserver' in window)observeViewport();
  render(lastScene);
 };
 if('ResizeObserver' in window){
  resizeObserver=new ResizeObserver(onResize);resizeObserver.observe(map);resizeObserver.observe(slot);
  if(header)resizeObserver.observe(header);
 }else window.addEventListener('resize',onResize,{passive:true});
 const motion=e=>player.setReducedMotion(e.matches);
 if(reduced.addEventListener)reduced.addEventListener('change',motion);else reduced.addListener(motion);
 // Browser back/forward cache: pause while leaving; re-check on re-entry.
 window.addEventListener('pagehide',()=>player.setVisible(false));
 window.addEventListener('pageshow',()=>{visibleInViewport=inViewport();visibility();});
}
// Failure remains bounded to the optional showcase. The planner is independent.
const slot=$('demoSlot');
if(slot){try{mount(slot);}catch(error){slot.hidden=true;console.warn('RunWeave product preview unavailable:',error);}}
