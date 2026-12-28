import {traceRows,traceChanges,clearTrace,exportTrace} from './trace-store.mjs';
const $=id=>document.getElementById(id);
const el=(tag,txt,cls)=>{const d=document.createElement(tag);if(txt!==undefined)d.textContent=txt;if(cls)d.className=cls;return d;};
function fmt(n,dec=0){return Number.isFinite(n)?n.toFixed(dec):'—';}
function summary(receipt){
 const wrap=el('div',undefined,'trace-result');
 const n=receipt.normalized;
 wrap.append(el('h3','Latest successful route receipt'),el('p',`${receipt.region||receipt.regionId||'Bellevue'} · Target ${fmt(n.targetKm,3)} km · ${fmt(n.plannedMovingMinutes,1)} min moving · ${fmt(n.budgetMinutes,1)} min budget · ${receipt.routeCount} routes · ${receipt.graphVersion}`,'context-note'));
 const phaseText=n.phases.map(p=>`${p.kind} ${p.minutes} min @ ${p.pace}/km`).join(' · ');
 wrap.append(el('p',phaseText,'trace-plan'));
 const sc=el('div',undefined,'trace-scroll'),table=el('table',undefined,'trace-table'),head=el('thead'),tr=el('tr');
 for(const t of ['Route','km','Moving min','Pace /km','Ascent','Mapped signals','Repeat'])tr.append(el('th',t));head.append(tr);table.append(head);
 const body=el('tbody');for(const r of receipt.routes){const line=el('tr');for(const t of [r.id,fmt(r.km,3),fmt(r.minutes,2),r.pace,fmt(r.ascentM)+' m',fmt(r.mappedSignals),fmt(r.repeatedPercent,1)+'%'])line.append(el('td',t));body.append(line);}
 table.append(body);sc.append(table);wrap.append(sc);
 const check=el('p','PASS · '+receipt.checks.scope,'trace-pass');wrap.append(check);return wrap;
}
function contextSummary(receipt){
 const wrap=el('div',undefined,'trace-result'),w=receipt.workout,f=receipt.weather;
 wrap.append(el('h3','Latest workout context receipt'));
 wrap.append(el('p',w.status==='ready'?w.mode+' · '+fmt(w.targetKm,3)+' km · '+fmt(w.plannedMovingMinutes,1)+' min moving · '+fmt(w.budgetMinutes,1)+' min budget':w.reason,'trace-plan'));
 if(w.status==='ready')wrap.append(el('p',w.phases.map(p=>p.kind+' '+p.minutes+' min @ '+p.pace+'/km').join(' · '),'context-note'));
 wrap.append(el('p','Weather: '+f.status+(f.source?' · '+f.source:'')+(f.window?' · '+f.window.label:''),'context-note'));
 if(f.fetchedAt)wrap.append(el('p','Retrieved: '+f.fetchedAt+' · '+(f.timezone||''),'context-note'));
 if(f.window)wrap.append(el('p','Feels like '+fmt(f.window.apparentMinC,1)+'–'+fmt(f.window.apparentMaxC,1)+'°C · '+fmt(f.window.maxPrecipitationProbabilityPercent)+'% max rain · '+fmt(f.window.maxGustKmh)+' km/h max gust','context-note'));
 if(f.reason)wrap.append(el('p',f.reason,'context-note'));
 wrap.append(el('p','Grounded context snapshot · no GPX, history, private start or credentials · tab only, omitted from export.','context-note'));
 return wrap;
}
let invalidatedAt=0;
function authoritative(row){
 const root=$('contextCard');if(!root)return;
 root.replaceChildren();const r=row?.result;
 if(!r||Date.parse(r.capturedAt)<invalidatedAt||r.regionId!==$('regionSelect')?.value){root.hidden=true;return;}
 root.hidden=false;
 const w=r.workout,f=r.weather;
 root.append(el('h3','Verified context · '+r.region),el('p','Actual tool receipt. Use these values when the AI explanation differs.','context-note'));
 if(w.status==='ready'){
  const k=el('div',undefined,'context-kpis');
  for(const [name,value] of [['Target',fmt(w.targetKm,2)+' km'],['Moving time',fmt(w.plannedMovingMinutes,1)+' min'],['Time budget',fmt(w.budgetMinutes,1)+' min']]){
   const d=el('div');d.append(el('small',name),el('strong',value));k.append(d);
  }
  root.append(k,el('p',w.mode+' · '+w.phases.map(p=>p.kind+' '+p.minutes+' min @ '+p.pace+'/km').join(' · '),'context-note'));
 }else root.append(el('p',w.reason,'context-note'));
 root.append(el('p','Weather: '+f.status+(f.source?' · '+f.source:''),'context-note'));
 if(f.window){
  root.append(el('p',f.window.label,'context-time'));
  const k=el('div',undefined,'context-kpis');
  for(const [name,value] of [['Feels like',fmt(f.window.apparentMinC,1)+'–'+fmt(f.window.apparentMaxC,1)+'°C'],['Max rain',fmt(f.window.maxPrecipitationProbabilityPercent)+'%'],['Max gust',fmt(f.window.maxGustKmh,1)+' km/h']]){
   const d=el('div');d.append(el('small',name),el('strong',value));k.append(d);
  }
  root.append(k,el('p',(f.window.daylightThroughout?'Daylight throughout':'Partly or wholly dark')+' · '+(f.window.severeWeatherCodeFlag?'Severe weather code flagged':'No flagged severe weather code'),'context-note'));
 }
 if(f.fetchedAt){const date=new Date(f.fetchedAt),formatted=new Intl.DateTimeFormat('en-US',{timeZone:f.timezone,dateStyle:'medium',timeStyle:'long'}).format(date);root.append(el('p','Retrieved: '+formatted+' · '+f.fetchedAt+' UTC','context-note'));}
 if(f.clothing&&f.status!=='stale')root.append(el('p',f.clothing,'context-clothing'));
 if(f.reason)root.append(el('p',f.reason,'context-note'));
 root.append(el('p','Snapshot · '+r.capturedAt+' · no personal activity or exact start. Forecasts are not safety guarantees.','context-note'));
}
window.addEventListener('runweave-context-change',()=>{invalidatedAt=Date.now();authoritative(null);});
window.addEventListener('runweave-region-change',()=>{invalidatedAt=Date.now();authoritative(null);});
function render(){
 const rows=traceRows(),root=$('traceEvents'),latest=$('traceLatest');
 if(!root)return;
 root.replaceChildren();latest.replaceChildren();
 const received=[...rows].reverse().find(r=>r.kind==='action'&&r.result?.ok&&r.result?.normalized&&['generate_loops','generate_map_loops'].includes(r.action));
 if(received){latest.append(summary(received.result));latest.append(el('p',`Source: ${received.origin} · ${received.channel} · ${new Date(received.at).toLocaleTimeString()}`,'context-note'));}
 else latest.append(el('p','No route tool receipt yet. Local route planning does not create a peer or AI receipt.','context-note'));
 const context=$('traceContext');if(context){context.replaceChildren();const found=[...rows].reverse().find(r=>r.action==='get_workout_context'&&r.result?.schema==='runweave.workout-context.v1');if(found)context.append(contextSummary(found.result));authoritative(found);}

 $('traceCount').textContent=rows.length?rows.length+' event'+(rows.length===1?'':'s')+' · this tab':'No events yet';
 for(const r of [...rows].reverse()){
  const item=el('details',undefined,'trace-event'),label=el('summary');
  label.append(el('span',r.kind==='action'?r.action:r.kind==='agent'?(r.agent==='workout_context'?'Workout Context Agent':r.agent==='runweave_guide'?'RunWeave Concierge':'RouteWeave Agent'):r.kind==='answer'?'LLM explanation':r.kind==='discovery'?'Peer discovery':r.kind==='consent'?'Consent decision':r.kind==='turn'?'Chat turn':r.kind),el('span',r.status,'trace-state '+r.status));
  item.append(label,el('p',`${new Date(r.at).toLocaleTimeString()} · ${r.channel||''}${r.origin?' · '+r.origin:''}${Number.isFinite(r.elapsedMs)?' · '+r.elapsedMs+' ms':''}`,'context-note'));
  if(r.text)item.append(el('h4','Full handoff (tab only)'),el('pre',r.text));
  if(r.args)item.append(el('h4','Submitted parameters'),el('pre',JSON.stringify(r.args,null,2)));
  if(r.result)item.append(el('h4',r.action==='get_workout_context'?'Actual context snapshot (tab only)':'Actual tool result (geometry omitted for map calls)'),el('pre',JSON.stringify(r.result,null,2)));
  if(r.answer)item.append(el('h4','Model explanation — not source of truth'),el('pre',r.answer));
  root.append(item);
 }
 $('traceDownload').disabled=rows.length===0;$('traceClear').disabled=rows.length===0;
}
if($('traceEvents')){
 traceChanges(render);render();
 $('traceClear').onclick=clearTrace;
 $('traceDownload').onclick=()=>{
  if(!confirm('Export this local trace? It includes structured workout and public-start route results; private map starts, context snapshots, chat and handoff free text are excluded.'))return;
  const blob=new Blob([JSON.stringify(exportTrace(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='runweave-v11-execution-trace.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
}
