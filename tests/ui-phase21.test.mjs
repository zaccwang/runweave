import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quickRoutePresentation,compactWindowLabel,comparisonRows} from '../runweave/ui-presentation.mjs';
const route={length:7010,estimatedMinutes:40,gain:139,focusGain:117,focusMetres:3810,focusSignals:0,signals:3,focusLongest:3810,repeat:.045,overlap:.2,phases:[{kind:'easy'},{kind:'work'},{kind:'easy'}]};
test('Phase 2.1: quick cards show four genuine metrics for each training mode and retain detailed metrics',()=>{
 const snapshot=structuredClone(route);
 const tempo=quickRoutePresentation(route,'tempo');
 assert.deepEqual(tempo,{distance:'7.01 km',movingTime:'40.0 min moving',objectives:[{label:'Work-phase signals',value:'0'},{label:'Longest work gap',value:'3.81 km'}]});
 assert.deepEqual(quickRoutePresentation(route,'hill').objectives,[{label:'Work ascent / km',value:'30.7 m/km'},{label:'Work-phase signals',value:'0'}]);
 assert.deepEqual(quickRoutePresentation(route,'easy').objectives,[{label:'Mapped signals',value:'3'},{label:'Ascent / km',value:'19.8 m/km'}]);
 const multi={...route,phases:[{kind:'work'},{kind:'easy'},{kind:'work'}]};
 assert.equal(quickRoutePresentation(multi,'tempo').objectives[1].label,'Work gaps (sum)');
 const noWork={...route,phases:[{kind:'easy'}],focusSignals:3,focusGain:139,focusMetres:7010};
 assert.equal(quickRoutePresentation(noWork,'tempo').objectives[1].label,'Longest route gap');
 assert.equal(quickRoutePresentation(noWork,'hill').objectives[0].label,'Ascent / km');
 assert(comparisonRows([route],'tempo',7010,[0]).some(r=>r.label==='Work headwind estimate'&&r.cells[0].value==='0.0 km/h'));
 assert.deepEqual(route,snapshot);
});
test('Phase 2.1: compact weather dates retain destination timezone and distinguish cross-midnight / DST',()=>{
 const seconds=s=>Date.parse(s)/1000;
 const same=compactWindowLabel(seconds('2026-12-28T17:00:00Z'),seconds('2026-12-28T17:45:00Z'),'America/Los_Angeles');
 assert.match(same,/Dec 28.*9:00 AM.*9:45 AM PST/);
 assert.equal((same.match(/Dec 28/g)||[]).length,1);
 const midnight=compactWindowLabel(seconds('2026-12-29T07:30:00Z'),seconds('2026-12-29T08:30:00Z'),'America/Los_Angeles');
 assert.match(midnight,/Dec 28.*11:30 PM PST.*Dec 29.*12:30 AM PST/);
 const dst=compactWindowLabel(seconds('2026-11-01T05:15:00Z'),seconds('2026-11-01T06:15:00Z'),'America/New_York');
 assert.match(dst,/1:15 AM EDT.*1:15 AM EST/);
});
test('Phase 2.1: primary input, technical disclosures, consent and runtime contracts remain available',()=>{
 const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
 for(const id of ['phaseEditor','comparisonPanel','historyPanel','assistant','execution-trace','how-it-works']){
  const tag=html.match(new RegExp('<details[^>]*id="'+id+'"[^>]*>'))?.[0];
  assert(tag,id+' must remain a native disclosure');
  assert(!/\sopen(?:\s|=|>)/.test(tag),id+' should default closed');
 }
 for(const id of ['peerConsent','peerPayload','agent-app','contextCard','weatherSourceDetail','phaseFocus','fitBudget','weatherToggle','comparisonTable','rankExplanation','traceEvents','download','originHint','regionCoverage'])assert(html.includes('id="'+id+'"'),id);
 assert.match(html,/No personal history, weather, or model key is sent/);
 assert.match(html,/Messages and tool results are sent to your chosen model provider/);
 assert.match(html,/id="weatherToggle"[^>]*aria-expanded="false"[^>]*aria-controls="windows"/);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
});
