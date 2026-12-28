// Local-only, bounded evidence log. Never read or copy runtime raw trace, provider headers,
// API keys, private context, or health files. Free text is displayed in this tab, not exported.
const items=[];let serial=0,active=null;const changes=new EventTarget();
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
export function addTrace(entry){
 const row={id:++serial,at:new Date().toISOString(),...clone(entry)};
 items.push(row);if(items.length>40)items.shift();
 changes.dispatchEvent(new Event('change'));return row.id;
}
export function traceRows(){return clone(items);}
export function traceChanges(fn){changes.addEventListener('change',fn);}
export function clearTrace(){items.length=0;changes.dispatchEvent(new Event('change'));}
export function exportTrace(){
 // Strip all free-form content and map location identifiers. Public-start IDs,
 // canonical request values, action receipts and elapsed time are retained.
 return {version:'runweave-v11',exportedAt:new Date().toISOString(),notes:'Free-text chats, handoff text, context snapshots, private map start and geometry excluded. Not cryptographically attested.',events:clone(items).map(({text,answer,rawRequest,privateMap,...r})=>{
  if(privateMap){if(r.args){const {start,phases,...other}=r.args;r.args={...other,phases:phases?.map(({kind,minutes,pace})=>({kind,minutes,pace}))};}if(r.result?.reason)r.result={ok:false};}
  if(r.result?.reason)r.result={ok:false,checks:r.result.checks};
  if(r.args?.regionId!==undefined&&!['bellevue','new-york','boston'].includes(r.args.regionId))r.args.regionId='invalid';
  if(r.args?.phases)r.args.phases=r.args.phases.map(p=>({kind:['easy','work'].includes(p.kind)?p.kind:'invalid',minutes:Number.isFinite(p.minutes)?p.minutes:null,pace:typeof p.pace==='string'?(/^\d{1,2}:[0-5]\d$/.test(p.pace)?p.pace:'invalid'):Number.isFinite(p.pace)?p.pace:null}));
  // Only known structured fields from public route actions leave the tab.
  if(r.kind==='action'&&!['generate_loops','generate_map_loops'].includes(r.action)){delete r.args;delete r.result;}
  return r;
 })};
}
export function parseSimpleRequest(text){
 if(typeof text!=='string')return null;
 const unique=(rx,convert)=>[...new Set([...text.matchAll(rx)].map(m=>convert(m[1])))];
 const ids=unique(/\b(?:public\s+)?start\s+(?:id\s*)?(\d+)\b/gi,Number);
 const durations=unique(/\b(\d+(?:\.\d+)?)\s*[-– ]?\s*(?:minutes?|mins?)\b/gi,Number);
 const paces=unique(/\b(\d{1,2}:[0-5]\d)\b/g,x=>{const [m,s]=x.split(':').map(Number);return m*60+s;});
 if(ids.length!==1||durations.length!==1||paces.length!==1||!(/pace|\/km|per\s+kilo/i.test(text)))return null;
 const modes=unique(/\b(easy|tempo|hill)\b/gi,x=>x.toLowerCase());
 const regions=[...new Set([...text.matchAll(/\b(bellevue|new[- ]york|nyc|boston|cambridge)\b/gi)].map(m=>/new|nyc/i.test(m[1])?'new-york':/boston|cambridge/i.test(m[1])?'boston':'bellevue'))];
 return {publicStartId:ids[0],minutes:durations[0],paceSeconds:paces[0],mode:modes.length===1?modes[0]:null,...(regions.length===1?{regionId:regions[0]}:{})};
}
export function checkSimpleRequest(expect,args){
 if(!expect)return null;
 const p=args.phases?.[0],pace=p?.pace;
 const seconds=typeof pace==='string'&&/^\d{1,2}:[0-5]\d$/.test(pace)?pace.split(':').map(Number).reduce((m,s)=>m*60+s):NaN;
 const differences=[];
 if(expect.regionId&&(args.regionId??'bellevue')!==expect.regionId)differences.push('region');
 if(args.publicStartId!==expect.publicStartId)differences.push('public start');
 if(args.phases?.length!==1||p?.minutes!==expect.minutes)differences.push('single-phase duration');
 if(seconds!==expect.paceSeconds)differences.push('pace');
 if(expect.mode&&args.mode!==expect.mode)differences.push('mode');
 return differences.length?'The tool arguments conflict with the explicit simple request: '+differences.join(', ')+'. No route computation was executed. Ask for clarification or retry with the exact values.':null;
}
export function recordConsent(info,decision){
 const text=typeof info.requestText==='string'?info.requestText:'';
 const origin=String(info.peerOrigin||'');
 if(active&&decision==='allow')active.authorized={origin,expected:parseSimpleRequest(text)};
 addTrace({kind:'consent',channel:'Agent network',origin, status:decision==='allow'?'allowed':'declined',text});
}
function originOf(entry){try{return new URL(entry.base).origin;}catch{return '';}}
const safeActionNames=['get_coverage','get_capabilities','get_current_workout','get_selected_weather','get_workout_context','generate_loops'];
export function attachExecutionTrace(engine){
 // Wrap the public runtime instance, not its source files. The actual validated plan
 // and receipts cross this boundary before the model can summarize them.
 const execute=engine.actions.execute.bind(engine.actions);
 engine.actions.execute=async(plan,confirm,invocationId)=>{
  const started=performance.now();
  const denied=plan.find(p=>{
   if(p.entry?.name!=='generate_loops')return false;
   return checkSimpleRequest(active?.expected,p.args)||checkSimpleRequest(active?.authorized?.expected,p.args);
  });
  if(denied){
   const reason=checkSimpleRequest(active?.expected,denied.args)||checkSimpleRequest(active?.authorized?.expected,denied.args);
   const result={ok:false,reason,checks:{status:'blocked',scope:'Simple explicit request mismatch'}};
   addTrace({kind:'action',channel:'Agent network',origin:originOf(denied.entry),action:denied.entry.name,status:'blocked',args:denied.args,result});
   return plan.map((p,i)=>p===denied?{action:p.entry.ref,requestId:invocationId+':'+i,status:'succeeded',result}:{action:p.entry.ref,status:'not_started'});
  }
  const receipts=await execute(plan,confirm,invocationId);
  for(let i=0;i<plan.length;i++){
   const p=plan[i],r=receipts?.[i];if(!safeActionNames.includes(p.entry.name))continue;
   // Only route computation's structured result is retained. Other actions are status-only.
   const route=p.entry.name==='generate_loops',context=p.entry.name==='get_workout_context';
   addTrace({kind:'action',channel:originOf(p.entry)===location.origin?'Local agent':'Agent network',origin:originOf(p.entry),action:p.entry.name,requestId:r?.requestId,
     status:r?.status==='succeeded'?(r.result?.ok===false?'refused':'received'):(r?.status||'cancelled'),
     ...(route?{args:p.args,result:r?.result}:context?{result:r?.result}:{}),elapsedMs:Math.round(performance.now()-started)});
  }
  return receipts;
 };
 engine.trace.addEventListener('event',ev=>{
  const e=ev.detail;
  if(e.kind==='agent'&&['start','end'].includes(e.phase)&&['runweave_guide','workout_context','routeweave_guide'].includes(e.agent)){
   addTrace({kind:'agent',channel:e.agent==='routeweave_guide'?'Route agent':'Internal network',agent:e.agent,origin:e.origin,spanId:e.id,parentSpan:e.parent,status:e.phase==='start'?'started':e.status==='error'?'error':'completed',...(e.phase==='end'?{elapsedMs:Math.round(e.durationMs||0)}:{})});
  }
  if(e.kind==='remote_fetch'&&e.phase==='end')addTrace({kind:'discovery',channel:'Agent network',origin:e.peerOrigin||e.origin,status:e.status==='error'?'error':'received',elapsedMs:Math.round(e.durationMs||0),network:e.network});
 });
 const run=engine.runTurn.bind(engine);
 engine.runTurn=async(text,opts)=>{
  const ctx={expected:parseSimpleRequest(text),authorized:null};active=ctx;
  addTrace({kind:'turn',channel:'AI chat',status:'started'});
  try{const result=await run(text,opts);addTrace({kind:'answer',channel:'AI chat',status:'received',answer:String(result.text||'').slice(0,8000)});return result;}
  catch(e){addTrace({kind:'answer',channel:'AI chat',status:'error'});throw e;}
  finally{if(active===ctx)active=null;}
 };
}
