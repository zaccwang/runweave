// Test-only DOM and Canvas shim plus the REAL worker via Node transport.
// Checks application control wiring, data and privacy; NOT a browser layout test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker as NodeWorker} from 'node:worker_threads';
const site=new URL('../runweave/',import.meta.url);
const html=await readFile(new URL('index.html',site),'utf8');

test('actual app + context modules: sample switches region, computes loops, keeps imported history, no external network',async()=>{
 const nodes=new Map(),workers=[],fetches=[],errors=[],downloaded=[];let resizeMap,failRegionFetch=false,nextWorkerResult=null;
 const canvasCalls=new Set(['setLineDash','arc','fillRect']);
 let doc;
 class E extends EventTarget{
  constructor(tag='div'){super();this.tag=tag.toLowerCase();this.children=[];this.style={};this.attrs={};this.hidden=false;this.disabled=false;this.value='';this.className='';this.dataset={};this.clientWidth=700;this.clientHeight=380;this._text='';this.files=[];this.open=true;}
  get tagName(){return this.tag.toUpperCase()}
  get classList(){const self=this;return {toggle(c,on){const x=new Set(self.className.split(/\s+/).filter(Boolean));if(on===undefined)on=!x.has(c);on?x.add(c):x.delete(c);self.className=[...x].join(' ');return on;},contains(c){return self.className.split(/\s+/).includes(c)}}}
  set textContent(t){this._text=String(t);this.children=[]} get textContent(){return this._text+this.children.map(x=>x.textContent??String(x)).join(' ')}
  set innerHTML(t){this.textContent=t}
  get innerHTML(){return this.textContent}
  append(...x){this.children.push(...x)}
  prepend(...x){this.children.unshift(...x)}
  replaceChildren(...x){this._text='';this.children=x}
  setAttribute(k,v){this.attrs[k]=String(v)}
  removeAttribute(k){delete this.attrs[k]}
  contains(el){return this===el||this.children.some(x=>x instanceof E&&x.contains(el))}
  querySelectorAll(q){const out=[];for(const e of this.children)if(e instanceof E){const matches=q.startsWith('.')?q.slice(1).split('.').every(c=>e.classList.contains(c)):e.tag===q;if(matches)out.push(e);out.push(...e.querySelectorAll(q));}return out;}
  querySelector(q){return this.querySelectorAll(q)[0]??null}
  getContext(){
   if(!this.context){
    this.calls=[];this.context=new Proxy({},{
     get:(o,p)=>p in o?o[p]:(...args)=>{if(canvasCalls.has(p))this.calls.push([p,...args]);},
     set:(o,p,v)=>(o[p]=v,true)
    });
   }
   return this.context;
  }
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}}
  focus(options){doc.activeElement=this;this.focusOptions=options}
  click(){if(this.tag==='a'&&this.download)downloaded.push({name:this.download,href:this.href});return this.onclick?.()}
  showModal(){this.open=true;}
  scrollIntoView(options){this.scrollOptions=options;this.scrollCalls=(this.scrollCalls??0)+1}
 }
 for(const match of html.matchAll(/<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/g)){
  const e=new E(match[1]);e.open=/\sopen(?:\s|=|>)/.test(match[0]);e.hidden=/\shidden(?:\s|=|>)/.test(match[0]);nodes.set(match[2],e);
 }
 const presets=['easy','tempo','hill'].map(mode=>{const e=new E('button');e.dataset.mode=mode;return e});
 const controls=new E('aside'),headerPlace=new E('span');
 doc={getElementById:id=>nodes.get(id),createElement:tag=>new E(tag),createTextNode:t=>{const e=new E('#text');e.textContent=t;return e},querySelector:q=>q==='.header-place'?headerPlace:q==='.controls'?controls:null,querySelectorAll:q=>q==='[data-mode]'?presets:q==='.minimap'?nodes.get('routes').querySelectorAll('.minimap'):[],activeElement:null};
 const el=id=>nodes.get(id);
 el('budget').value='45';el('weatherRange').value='today';
 const originals=new Map();
 const set=(k,v)=>{originals.set(k,Object.getOwnPropertyDescriptor(globalThis,k));Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true})};
 const win=new EventTarget();win.confirm=()=>{throw Error('Unexpected confirmation/network flow in local sample')};
 let reduceMotion=false;
 set('document',doc);set('window',win);set('devicePixelRatio',1);set('matchMedia',()=>({matches:reduceMotion}));set('ResizeObserver',class{constructor(callback){resizeMap=callback}observe(){}});
 set('Option',class extends E{constructor(t,v){super('option');this.textContent=t;this.value=v}});
 set('fetch',async input=>{
  const u=new URL(input);fetches.push(u.href);
  assert.equal(u.protocol,'file:','External fetch attempted');
  if(failRegionFetch&&u.pathname.endsWith('/new-york/graph.json'))return new Response('unavailable',{status:503});
  return new Response(await readFile(u));
 });
 set('Worker',class{
  constructor(url){
   this.worker=new NodeWorker(new URL('./node-worker-adapter.mjs',import.meta.url),{workerData:{url:new URL(url,site).href}});
   workers.push(this.worker);
   this.worker.on('message',data=>{try{this.onmessage?.({data})}catch(e){errors.push(e)}});
   this.worker.on('error',e=>{errors.push(e);this.onerror?.(e)});
  }
  postMessage(msg,transfer){
   // Controlled failure/empty messages for UI state tests. All normal
   // generation still uses the actual regional Node worker.
   if(msg.type==='generate'&&nextWorkerResult){
    const fixture=nextWorkerResult;nextWorkerResult=null;
    queueMicrotask(()=>{
     this.onmessage?.({data:{type:'progress',id:msg.id,regionId:msg.req.regionId,stage:2,count:0}});
     assert.match(el('routeStateProgress').textContent,/Search pass 2 of 5 completed/);
     this.onmessage?.({data:{id:msg.id,regionId:msg.req.regionId,...fixture}});
    });
   }else this.worker.postMessage(msg,transfer);
  }
  terminate(){this.worker.terminate()}
 });
 const wait=async cond=>{const deadline=Date.now()+15000;while(!cond()){if(errors.length)throw errors[0];if(Date.now()>deadline)throw Error('Worker did not produce UI result');await new Promise(r=>setTimeout(r,25));}};
 try{
  const app=await import('../runweave/app.mjs');
  const ctx=await import('../runweave/context-ui.mjs');
  await wait(()=>app.getPublicPlan().routes?.length>0);
  assert(el('routes').children.length===3);
  assert(el('routeState').hidden&&!el('routes').hidden&&!el('selectedBadge').hidden&&!el('detailLimits').hidden);
  assert.equal(el('routeState').dataset.state,'results');
  assert.equal(el('routes').attrs['aria-busy'],'false');
  assert.equal(el('mapTitle').textContent,'Route A');
  assert(!el('routeActions').hidden&&!el('download').disabled);
  assert.equal(el('download').attrs['aria-label'],'Export Route A as GPX');
  assert.equal(el('inspectWorkout').attrs['aria-label'],'Inspect Route A workout');
  // Capture actual local GPX blobs from two REAL worker-generated candidates.
  const beforeExport=app.getPublicPlan(),blobs=[],create=URL.createObjectURL;
  URL.createObjectURL=blob=>{blobs.push(blob);return create.call(URL,blob);};
  let first,second;
  try{
   el('download').click();
   el('routes').children[1].click();
   assert.equal(el('download').attrs['aria-label'],'Export Route B as GPX');
   assert.equal(el('inspectWorkout').attrs['aria-label'],'Inspect Route B workout');
   assert.equal(el('selectedBadge').textContent,'ROUTE B');
   el('download').click();
   assert.deepEqual(downloaded.map(x=>x.name),['runweave-bellevue-route-a.gpx','runweave-bellevue-route-b.gpx']);
   assert.equal(blobs.length,2);assert(blobs.every(b=>b.type==='application/gpx+xml'));
   [first,second]=await Promise.all(blobs.map(b=>b.text()));
   for(const xml of [first,second]){
    assert.match(xml,/OpenStreetMap contributors/);
    const points=[...xml.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)">/g)];
    assert(points.length>2);assert.deepEqual(points[0].slice(1),points.at(-1).slice(1));
   }
   assert.notEqual(first,second,'Selected GPX geometry did not change');
   assert.deepEqual(app.getPublicPlan(),beforeExport);
  }finally{URL.createObjectURL=create;}
  el('routes').children[0].click();
  // Grouped tools retain the genuine peer consent / local trace behavior.
  const trace=await import('../runweave/trace-store.mjs');
  await import('../runweave/trace-panel.mjs');
  assert.equal(el('traceCount').textContent,'No events yet');
  assert(el('traceDownload').disabled);
  const beforeDecline=fetches.length,planBeforeDecline=app.getPublicPlan();
  el('peerGenerate').click();
  assert(el('peerConsent').open);
  const payload=JSON.parse(el('peerPayload').textContent);
  assert.equal(payload.regionId,'bellevue');assert(!('history' in payload)&&!('weather' in payload));
  el('peerConsent').returnValue='decline';el('peerConsent').open=false;await el('peerConsent').onclose();
  assert.match(el('peerStatus').textContent,/Declined. No peer request was sent/);
  assert.equal(trace.traceRows().at(-1).status,'declined');
  assert.equal(el('traceCount').textContent,'1 event · this tab');assert(!el('traceDownload').disabled);
  assert.match(el('traceEvents').textContent,/Consent decision.*declined/);
  assert.equal(fetches.length,beforeDecline);assert.deepEqual(app.getPublicPlan(),planBeforeDecline);
  trace.clearTrace();assert.equal(el('traceCount').textContent,'No events yet');assert(el('traceDownload').disabled);
  assert.equal(el('showAlternatives').attrs['aria-pressed'],'false');
  assert(!el('showAlternatives').disabled&&el('alternativeLegend').hidden);
  const alternativeStrokes=()=>el('map').calls.filter(c=>c[0]==='setLineDash'&&c[1]?.[0]===5);
  assert.equal(alternativeStrokes().length,0,'Alternatives should not draw by default');
  const beforeToggle=app.getPublicPlan();
  el('map').calls.length=0;el('showAlternatives').click();
  assert.equal(el('showAlternatives').attrs['aria-pressed'],'true');assert(!el('alternativeLegend').hidden);
  assert.equal(alternativeStrokes().length,2,'Alternative paths should be rendered');
  el('map').calls.length=0;el('showAlternatives').click();
  assert.equal(alternativeStrokes().length,0);assert(el('alternativeLegend').hidden);
  assert.deepEqual(app.getPublicPlan(),beforeToggle,'Map layer changed routing results');
  const starts=el('routes').querySelectorAll('.minimap').map(c=>c.calls.filter(a=>a[0]==='arc').at(-1).slice(1,3));
  assert(starts.every(p=>p.every((v,i)=>Math.abs(v-starts[0][i])<1e-8)),'Thumbnails do not share the same origin/extent');
  for(const id of ['phaseEditor','comparisonPanel','historyPanel','assistant','execution-trace','how-it-works'])assert(!el(id).open,id+' initially expanded');
  assert(el('phaseFocus').hidden&&el('inspectionSummary').hidden&&el('fitBudget').hidden);
  win.location={hash:'#assistant'};win.dispatchEvent(new Event('hashchange'));assert(el('assistant').open);el('assistant').open=false;
  win.location.hash='#execution-trace';win.dispatchEvent(new Event('hashchange'));assert(el('execution-trace').open);el('execution-trace').open=false;
  win.location.hash='';
  el('historyFiles').files=[{name:'example.csv',size:100,text:async()=> 'date,distance_km,duration_min,rpe\n2026-12-26,5.0,32,4\n'}];
  await el('historyFiles').onchange();
  const imported=el('historyStatus').textContent;
  assert.match(imported,/Your imported activities/);
  // Real loader failure on a locally intercepted regional metadata fetch.
  failRegionFetch=true;el('regionSelect').value='new-york';const failedLoad=el('regionSelect').onchange();
  assert.equal(el('routeState').dataset.state,'loading');assert(el('routeActions').hidden&&el('download').disabled&&el('phaseExplorer').hidden);
  await failedLoad;assert.equal(el('routeState').dataset.state,'region-error');
  assert(!el('routeStateAction').hidden&&!el('retryRegion').hidden&&el('generate').disabled);
  assert(el('routes').hidden&&el('detailLimits').hidden);
  failRegionFetch=false;el('routeStateAction').click();
  await wait(()=>app.getPublicPlan().regionId==='new-york'&&app.getPublicPlan().routes?.length>0);
  assert.equal(el('routeState').dataset.state,'results');assert(el('retryRegion').hidden);
  presets[0].click();el('generate').click();await wait(()=>app.getPublicPlan().mode==='easy'&&app.getPublicPlan().routes?.length>0);
  const loadingSample=el('tryExample').onclick();
  // Handoff happens before the asynchronous route/region load, exactly once.
  assert.equal(doc.activeElement,el('planner'));
  assert.deepEqual(el('planner').focusOptions,{preventScroll:true});
  assert.deepEqual(el('planner').scrollOptions,{block:'start',behavior:'smooth'});
  assert.equal(el('planner').scrollCalls,1);
  await loadingSample;
  await wait(()=>app.getPublicPlan().regionId==='bellevue'&&app.getPublicPlan().routes?.length>0);
  const plan=app.getPublicPlan(),weather=ctx.getWeatherContext();
  assert.equal(plan.mode,'tempo');assert.equal(plan.budget,45);assert.equal(plan.phases.length,3);assert.equal(plan.routes.length,3);
  assert.equal(el('weatherRange').value,'tomorrow');assert(weather.ok&&weather.illustrative);
  assert.equal(el('historyStatus').textContent,imported);
  assert.match(el('routes').children[0].textContent,/Top match/);
  assert.match(el('routes').children[0].textContent,/Longest work gap/);
  assert(!el('routes').children[0].textContent.includes('headwind estimate'));
  assert(el('routes').children.every(r=>r.querySelectorAll('.quick-metric').length===2));
  assert.equal(el('windows').querySelectorAll('button').filter(x=>!x.hidden).length,1);
  assert.equal(el('windows').dataset.expanded,'false');
  assert(!el('comparisonPanel').open);assert(!el('comparisonLink').hidden);
  win.location.hash='#comparisonPanel';win.dispatchEvent(new Event('hashchange'));assert(el('comparisonPanel').open);
  win.location.hash='';
  el('routes').children[1].click();
  assert.equal(el('routes').children[1].attrs['aria-pressed'],'true');
  assert.equal(doc.activeElement,el('routes').children[1]);
  assert.equal(el('selectedBadge').textContent,'ROUTE B');assert.equal(el('mapTitle').textContent,'Route B');
  assert(!el('windPick').disabled);
  // Phase 2 runs against the real computed route, not mocked metrics.
  assert(!el('comparisonPanel').hidden);assert(el('comparisonPanel').open);
  assert.match(el('comparisonTable').textContent,/Work-phase signals/);
  assert.match(el('comparisonTable').textContent,/Longest work gap/);
  assert.match(el('comparisonTable').textContent,/Work headwind estimate/);
  assert.equal(el('comparisonTable').querySelector('thead').children[0].children[2].attrs['aria-label'],'Route B (selected)');
  assert.match(el('routeWeather').textContent,/Illustrative forecast/);
  assert(!el('weatherSelection').hidden);
  // Context reordering must not introduce automatic or consent-free live
  // requests. Refusal preserves the currently selected illustrative window.
  const beforeRefusal=ctx.getWeatherContext(),requestsBeforeRefusal=fetches.length,confirm0=win.confirm;
  let consentText='';
  win.confirm=message=>{consentText=message;return false;};
  await el('liveWeather').onclick();
  win.confirm=confirm0;
  assert.match(consentText,/Only fixed regional coordinates/);
  assert.match(consentText,/No route start or activity data/);
  assert.equal(fetches.length,requestsBeforeRefusal);
  assert.deepEqual(ctx.getWeatherContext(),beforeRefusal);
  const originalPlan=app.getPublicPlan();
  // Real worker result: phase band precisely follows distance fractions,
  // regardless of the compact phase buttons' wrapping and readability.
  const band=el('elevation').calls.filter(c=>c[0]==='fillRect'&&c[2]===6&&c[4]===14).slice(-3);
  const fractions=originalPlan.phases.map(p=>p.minutes/p.pace),sum=fractions.reduce((a,b)=>a+b,0),plotWidth=el('elevation').clientWidth-55;
  assert.equal(band.length,3);
  for(let i=0;i<3;i++)assert(Math.abs(band[i][3]-plotWidth*fractions[i]/sum)<1e-6,'Phase band width differs from distance fraction');
  // Click midway through actual route on the terrain plot; slider and
  // highlighted phase follow it. Clicks on axis labels must not change it.
  const seek=(x,y)=>{const e=new Event('click');Object.assign(e,{clientX:x,clientY:y});el('elevation').dispatchEvent(e);};
  seek(40+plotWidth/2,48);
  assert.equal(el('routePosition').value,'500');assert.match(el('mapInspection').textContent,/Phase 2 · Tempo/);
  seek(10,48);assert.equal(el('routePosition').value,'500');
  assert.deepEqual(app.getPublicPlan(),originalPlan);
  const phaseButtons=el('phaseLegend').querySelectorAll('button');
  assert.equal(phaseButtons.length,3);phaseButtons[1].click();
  assert.equal(phaseButtons[1].attrs['aria-pressed'],'true');
  assert.match(el('inspectionSummary').textContent,/Phase 2 · Tempo/);assert(!el('phaseFocus').hidden);assert.match(el('phaseFocus').textContent,/mapped signals/);
  assert.match(el('mapInspection').textContent,/Phase 2 · Tempo/);
  assert(!el('mapInspection').hidden);
  assert.match(el('positionDistance').textContent,/km/);
  assert.deepEqual(app.getPublicPlan(),originalPlan,'Inspection changed the route plan');
  el('routePosition').value='1000';el('routePosition').oninput();
  assert.match(el('inspectionSummary').textContent,/Phase 3 · Cool-down/);
  assert.equal(phaseButtons[2].attrs['aria-pressed'],'true');
  const activeText=el('mapInspection').textContent;
  const windows=el('windows').querySelectorAll('button');
  if(windows.length>1){
   assert(windows[1].hidden);el('weatherToggle').click();
   assert(windows.every(x=>!x.hidden));assert.equal(el('weatherToggle').attrs['aria-expanded'],'true');assert.equal(el('windows').dataset.expanded,'true');
   windows[1].click();assert.equal(windows[1].attrs['aria-pressed'],'true');
   assert.equal(el('mapInspection').textContent,activeText);assert.match(el('routeWeather').textContent,/Illustrative forecast/);
   el('weatherToggle').click();assert.equal(windows.filter(x=>!x.hidden).length,1);assert(!windows[1].hidden);assert.equal(el('windows').dataset.expanded,'false');
  }
  assert.deepEqual(app.getPublicPlan(),originalPlan,'Weather selection reranked/changed routes');
  el('clearInspection').click();
  assert(el('mapInspection').hidden&&el('phaseFocus').hidden&&el('inspectionSummary').hidden);assert(el('clearInspection').disabled);
  el('phaseLegend').querySelectorAll('button')[0].click();
  el('routes').children[0].click();
  assert(el('mapInspection').hidden,'Phase cursor leaked to a different route');
  assert.match(el('routes').children[0].textContent,/Top match/);
  // Layout reflow: fit the automatic map when its actual canvas narrows;
  // an explicit user zoom should retain its scale on the subsequent resize.
  const scaleLabel=()=>el('scale').style.width+'|'+el('scale').textContent;
  const initialViewScale=scaleLabel();
  el('map').clientWidth=285;el('map').clientHeight=300;resizeMap();
  assert.notEqual(scaleLabel(),initialViewScale,'Automatic fit did not respond to narrower viewport');
  el('plus').click();const manualViewScale=scaleLabel();
  el('map').clientWidth=700;el('map').clientHeight=380;resizeMap();
  assert.equal(scaleLabel(),manualViewScale,'Responsive layout overrode user zoom');
  el('showAlternatives').click();
  assert.equal(scaleLabel(),manualViewScale,'Overlay toggle overrode manual zoom');
  el('routes').children[1].click();
  assert.equal(scaleLabel(),manualViewScale,'Route selection overrode manual zoom');
  assert.equal(el('mapTitle').textContent,'Route B');
  el('routes').children[0].click();el('showAlternatives').click();
  el('fit').click();assert.equal(scaleLabel(),initialViewScale);
  assert.deepEqual(app.getPublicPlan(),originalPlan,'Map layout altered route computation');
  const makeWheel=ctrl=>{const event=new Event('wheel',{cancelable:true});Object.assign(event,{ctrlKey:ctrl,metaKey:false,deltaY:-300,clientX:350,clientY:190});return event;};
  const scale=el('scale').style.width,plain=makeWheel(false);el('map').dispatchEvent(plain);
  assert(!plain.defaultPrevented);assert.equal(el('scale').style.width,scale);
  const zoom=makeWheel(true);el('map').dispatchEvent(zoom);assert(zoom.defaultPrevented);
  // Actual scrolling and touch gestures still require the real browser test.
  el('phaseLegend').querySelectorAll('button')[0].click();
  presets[2].click();
  assert(el('phaseExplorer').hidden&&el('mapInspection').hidden&&el('comparisonPanel').hidden&&el('comparisonLink').hidden&&!el('comparisonPanel').open,'Stale inspection/comparison after plan edit');
  assert(el('showAlternatives').disabled&&el('alternativeLegend').hidden&&el('mapTitle').textContent==='Your running loop');
  el('generate').click();await wait(()=>app.getPublicPlan().mode==='hill'&&app.getPublicPlan().routes?.length>0);
  assert.match(el('comparisonTable').textContent,/Work ascent \/ km/);
  el('phaseLegend').querySelectorAll('button')[0].click();
  el('regionSelect').value='boston';await el('regionSelect').onchange();
  assert(el('mapInspection').hidden&&el('routeWeather').hidden);
  await wait(()=>app.getPublicPlan().regionId==='boston'&&app.getPublicPlan().routes?.length>0);
  assert(!ctx.getWeatherContext().ok&&!el('comparisonTable').textContent.includes('headwind estimate'));
  assert.equal(el('windows').querySelectorAll('button').length,0);assert.equal(el('windows').dataset.expanded,'false');assert(el('weatherToggle').hidden);

  el('budget').value='20';el('budget').oninput();assert(!el('fitBudget').hidden);assert(el('generate').disabled);
  assert.equal(el('routeState').dataset.state,'invalid');assert(el('peerGenerate').disabled&&el('detailLimits').hidden);
  el('routeStateAction').click();assert.equal(doc.activeElement,el('budget'));
  el('budget').value='45';el('budget').oninput();assert(el('fitBudget').hidden);
  assert.equal(el('routeState').dataset.state,'ready');assert(!el('generate').disabled);
  nextWorkerResult={type:'error',message:'Synthetic search failure for UI recovery'};
  el('routeStateAction').click();assert.equal(el('routeState').dataset.state,'searching');
  assert.equal(el('routes').attrs['aria-busy'],'true');assert(el('peerGenerate').disabled);
  await wait(()=>el('routeState').dataset.state==='search-error');
  assert.equal(el('routeStateAction').textContent,'Retry search');assert(!el('generate').disabled);
  // Recover with actual worker; then simulate a legitimate zero-result
  // response without running an arbitrary long search for an empty region.
  el('routeStateAction').click();
  await wait(()=>app.getPublicPlan().routes?.length>0);
  const {getRegion}=await import('../runweave/regions.mjs');
  nextWorkerResult={type:'result',graphVersion:getRegion('boston').graphVersion,result:{routes:[]}};
  el('generate').click();await wait(()=>el('routeState').dataset.state==='empty');
  assert.match(el('routeStateTitle').textContent,/No qualifying loops/);
  assert(el('routeActions').hidden&&el('download').disabled&&el('comparisonPanel').hidden&&el('phaseExplorer').hidden);
  el('routeStateAction').click();assert.equal(doc.activeElement,el('planner'));
  el('generate').click();await wait(()=>app.getPublicPlan().routes?.length>0);
  assert.equal(el('routeState').dataset.state,'results');
  assert(el('routeState').hidden&&!el('routes').hidden);
  assert(fetches.every(x=>x.startsWith(site.href+'data/')));
  assert.equal(errors.length,0);
  console.log('UI shim: real Bellevue → New York → Bellevue sample → Boston; comparison, phase seek, route/weather selection, invalidation and private history checked; no non-file fetches.');
  // Reduced-motion handoff uses non-animated scrolling (the stylesheet
  // also disables smooth scroll for this preference).
  reduceMotion=true;
  const previousScrollCalls=el('planner').scrollCalls;
  await el('tryExample').onclick();
  assert.equal(el('planner').scrollOptions.behavior,'auto');
  assert.equal(el('planner').scrollCalls,previousScrollCalls+1);
  await wait(()=>app.getPublicPlan().routes?.length>0);
  assert.equal(app.getPublicPlan().regionId,'bellevue');
  assert.equal(el('historyStatus').textContent,imported);
  assert(fetches.every(x=>x.startsWith(site.href+'data/')));
  assert.equal(errors.length,0);
 }finally{
  await Promise.allSettled(workers.map(w=>w.terminate()));
  for(const [key,val] of originals)val?Object.defineProperty(globalThis,key,val):delete globalThis[key];
 }
});
