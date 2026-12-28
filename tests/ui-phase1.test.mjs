import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeMode,routePresentation} from '../runweave/ui-presentation.mjs';
const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../runweave/app.mjs',import.meta.url),'utf8');
const context=readFileSync(new URL('../runweave/context-ui.mjs',import.meta.url),'utf8');
const baseline={length:7010,estimatedMinutes:40,gain:139,focusGain:117,focusSignals:0,signals:3,focusLongest:3810,repeat:.045,phases:[{kind:'easy'},{kind:'work'},{kind:'easy'}]};
test('route comparison emphasizes training-mode metrics and retains measured values without mutating the route',()=>{
 const input=structuredClone(baseline);
 const tempo=routePresentation(input,'tempo',1.3);
 assert.deepEqual(tempo.primary,{value:'0',label:'Work-phase signals'});
 assert.deepEqual(Object.fromEntries(tempo.metrics),{
  Distance:'7.01 km','Moving time':'40.0 min','Estimated ascent':'139 m','All mapped signals':'3','Longest work gap':'3.81 km','Repeated edges':'4.5%','Work headwind estimate':'1.3 km/h'
 });
 assert.deepEqual(routePresentation(input,'hill').primary,{value:'117 m',label:'Work-phase ascent'});
 assert.deepEqual(routePresentation(input,'easy').primary,{value:'3',label:'Mapped signals'});
 assert.deepEqual(input,baseline);
});
test('presentation distinguishes multi-work gaps, no-work fallback, unavailable weather and zero headwind',()=>{
 const multi={...baseline,phases:[{kind:'work'},{kind:'easy'},{kind:'work'}]};
 assert(Object.fromEntries(routePresentation(multi,'tempo').metrics)['Work gaps (sum)']);
 const easy={...baseline,phases:[{kind:'easy'}],focusSignals:3,focusGain:139};
 assert.equal(routePresentation(easy,'tempo').primary.label,'Mapped signals');
 assert.equal(Object.fromEntries(routePresentation(easy,'easy',0).metrics)['Route headwind estimate'],'0.0 km/h');
 assert(!Object.fromEntries(routePresentation(easy,'easy',null).metrics)['Route headwind estimate']);
 assert.match(describeMode('tempo',2),/sum of longest work-phase gaps/);
 assert.match(describeMode('tempo',0),/whole-route mapped signals/);
 assert.match(describeMode('hill',1),/work-phase ascent per km/);
 assert.match(describeMode('easy',0),/balances estimated ascent per km/);
});
test('HTML retains unique app, consent, weather, history and runtime mount IDs after reordering',()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size);
 for (const src of [app,context]){
  const needed=[...src.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
  for(const id of needed)assert(ids.includes(id),'missing #'+id);
 }
 for(const id of ['peerConsent','peerPayload','peerDestination','agent-app','contextCard','execution-trace','traceDownload','traceClear','historyFiles','weatherStatus','regionSelect','download','plannedKm','plannedTime'])assert(ids.includes(id),id);
 for(const slot of ['header','chat','agents','settings'])assert(html.includes('data-ns-slot="'+slot+'"'));
 assert(html.indexOf('id="liveWeather"')<html.indexOf('id="map"'));
 assert(html.indexOf('id="generate"')<html.indexOf('id="historyFiles"'));
 assert(html.indexOf('id="generate"')<html.indexOf('id="run-context"'));
 assert(html.indexOf('id="run-context"')<html.indexOf('id="routes"'));
 assert(html.includes('name="viewport"'));
});
