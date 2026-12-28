// Read-only animation model. It is deliberately independent from app.mjs,
// workers, local activity history, weather, and peer/agent state.
export const DEMO_DURATION=14000;
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
export const STAGES=['plan','compare','inspect'];
// An explicit stage selection shows its useful completed/representative view.
export const STATIC_TIME=[1500,7100,10100];
export function demoScene(ms){
 const t=Number.isFinite(ms)?((ms%DEMO_DURATION)+DEMO_DURATION)%DEMO_DURATION:0;
 if(t<3000)return {stage:0,reveal:[0,0,0],distanceFraction:null};
 if(t<7500){
  const reveal=[0,1,2].map(i=>clamp((t-3000-i*850)/1700));
  return {stage:1,reveal,distanceFraction:null};
 }
 // Illustrative time-compressed distance walkthrough, NOT simulated pace.
 const distanceFraction=clamp((t-7500)/5200);
 return {stage:2,reveal:[1,0,0],distanceFraction};
}
export function demoPoint(route,distance){
 const a=route.points,d=clamp(distance,0,route.length);
 if(d<=0)return a[0].slice(0,2);
 if(d>=route.length)return a.at(-1).slice(0,2);
 let lo=0,hi=a.length-1;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(a[mid][2]<=d)lo=mid;else hi=mid;}
 const p=a[lo],q=a[hi],f=q[2]>p[2]?clamp((d-p[2])/(q[2]-p[2])):0;
 return [p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f];
}
// Dependency-injected rAF clock: no outstanding frames while paused/offscreen
// or in a hidden document, and no elapsed-time jump when resumed.
export function createDemoPlayer({requestFrame,cancelFrame,onFrame,onState=()=>{},reducedMotion=false,visible=true}){
 let elapsed=reducedMotion?STATIC_TIME[2]:0,playing=!reducedMotion,active=visible;
 let handle=null,last=null,lastPaint=null,destroyed=false;
 const state=()=>({elapsed,playing,active,running:!destroyed&&playing&&active});
 const paint=()=>onFrame(demoScene(elapsed),elapsed);
 const schedule=()=>{if(!destroyed&&playing&&active&&handle===null)handle=requestFrame(tick);};
 function tick(now){
  handle=null;
  if(destroyed||!playing||!active)return;
  if(last!==null)elapsed=(elapsed+Math.max(0,now-last))%DEMO_DURATION;
  last=now;
  if(lastPaint===null||now-lastPaint>=32){lastPaint=now;paint();}
  schedule();
 }
 function sync(){
  if(handle!==null){cancelFrame(handle);handle=null;}
  last=null;lastPaint=null;
  onState(state());schedule();
 }
 function setPlaying(next){if(destroyed||playing===Boolean(next))return;playing=Boolean(next);sync();}
 function setVisible(next){if(destroyed||active===Boolean(next))return;active=Boolean(next);sync();}
 function seekStage(i){
  if(destroyed||!Number.isInteger(i)||i<0||i>=STATIC_TIME.length)return;
  playing=false;elapsed=STATIC_TIME[i];paint();sync();
 }
 function setReducedMotion(next){if(next)seekStage(2);}
 function destroy(){destroyed=true;sync();}
 paint();sync();
 return {state,setPlaying,setVisible,seekStage,setReducedMotion,destroy};
}
