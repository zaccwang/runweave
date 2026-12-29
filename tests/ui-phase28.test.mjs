import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../runweave/styles.css',import.meta.url),'utf8');
const app=readFileSync(new URL('../runweave/app.mjs',import.meta.url),'utf8');
const trace=readFileSync(new URL('../runweave/trace-panel.mjs',import.meta.url),'utf8');

test('Phase 2.8: selected-route actions follow candidates and precede the existing detail section',()=>{
 const positions=['id="routes"','id="routeActions"','id="inspectWorkout"','id="download"','id="route-detail"','id="comparisonPanel"','id="agentTools"'].map(k=>html.indexOf(k));
 assert(positions.every(n=>n>=0)&&positions.every((n,i)=>i===0||n>positions[i-1]));
 assert.match(html,/<div id="routeActions"[^>]*role="group" hidden>/);
 assert.match(html,/<a id="inspectWorkout"[^>]*href="#route-detail">Inspect workout/);
 assert.match(html,/<button type="button" id="download" disabled class="primary">Export GPX/);
 assert.match(html,/<section[^>]*id="route-detail"[^>]*tabindex="-1"[^>]*aria-labelledby="workoutRouteHeading"/);
 assert.match(app,/\$\('routeActions'\)\.hidden=true;\$\('download'\)\.disabled=true/);
 assert.match(app,/\$\('download'\)\.disabled=false;\$\('routeActions'\)\.hidden=false/);
 assert.match(app,/a\.download='runweave-'\+regionId\+'-route-'\+String\.fromCharCode\(97\+selected\)\+'\.gpx'/);
});
test('Phase 2.8: optional agent hub and consent remain distinct from local planning',()=>{
 const order=['id="routeSidebar"','id="peer-compare"','id="peerGenerate"','id="routes"','id="comparisonPanel"','id="agentTools"','id="assistant"','id="agent-app"','id="execution-trace"','id="how-it-works"'].map(k=>html.indexOf(k));
 assert(order.every(n=>n>=0)&&order.every((n,i)=>i===0||n>order[i-1]));
 assert.match(html,/<a href="#agentTools">Agent<\/a>/);
 assert.match(html,/<section id="agentTools"[^>]*aria-labelledby="agentToolsHeading"[^>]*tabindex="-1">/);
 assert.match(html,/Local route planning works without a model key/);
 assert.match(html,/<button[^>]*id="peerGenerate" disabled>/);
 assert.match(html,/<details id="assistant" class="assistant disclosure agent-tool-card">/);
 assert.match(html,/<details id="execution-trace" class="trace-panel disclosure agent-tool-card">/);
 for(const slot of ['header','chat','agents','settings'])assert.equal((html.match(new RegExp('data-ns-slot="'+slot+'"','g'))||[]).length,1);
 assert.match(html,/<dialog id="peerConsent" aria-labelledby="peerConsentHeading" aria-describedby="peerConsentDescription">/);
 assert.match(html,/<pre id="peerPayload" tabindex="0" aria-labelledby="peerPayloadLabel">/);
 assert.match(html,/No personal history, weather, or model key is sent/);
 assert.match(html,/value="decline" autofocus>Keep local/);
 assert.match(html,/value="allow">Allow once/);
 assert.match(app,/dlg\.returnValue!=='allow'/);
 assert.match(trace,/Local route planning does not create a peer or AI receipt/);
});
test('Phase 2.8: real tool disclosures expand full width and consent is responsive',()=>{
 const phase=css.split('/* UI V2 Phase 2.8')[1];assert(phase);
 assert.match(phase,/#routeActions\[hidden\]\{display:none!important\}/);
 assert.match(phase,/\.route-actions\{[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(phase,/\.agent-tool-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(phase,/\.agent-tool-grid:has\(>details\[open\]\)\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(phase,/#peerConsent #peerPayload\{[\s\S]*?overflow:auto;white-space:pre-wrap/);
 assert.match(phase,/@media\(max-width:760px\)\{[\s\S]*?\.agent-tool-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
});
