import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../runweave/styles.css',import.meta.url),'utf8');
const context=readFileSync(new URL('../runweave/context-ui.mjs',import.meta.url),'utf8');

test('Phase 2.7: workout, weather controls, forecast choices, private history, then real route workspace',()=>{
 const order=['id="planner"','id="plannerHeading"','id="generate"','id="run-context"','id="weatherPanel"','id="context-heading"','id="liveWeather"','id="demoWeather"','id="weatherRange"','id="weatherStatus"','id="windows"','id="weatherToggle"','id="historyPanel"','id="historyFiles"','id="runSurface"','id="mapWorkspace"','id="route-detail"'];
 const indices=order.map(s=>html.indexOf(s));
 assert(indices.every(i=>i>=0));
 assert(indices.every((i,j)=>j===0||i>indices[j-1]),'Context is not in natural workflow order');
 assert.match(html,/<section id="run-context" class="panel setup-context" aria-label="Optional run context">/);
 assert.match(html,/<a href="#run-context">Context<\/a>/);
 assert.match(html,/<a href="#weatherPanel" class="inline-link">Weather<\/a>/);
 assert.match(html,/<a href="#historyPanel" class="inline-link">Activity history<\/a>/);
 assert.match(html,/<details class="panel context-card disclosure" id="historyPanel">/);
 assert.match(html,/GPX \/ CSV · stays in this tab · not available to agents/);
 assert.match(html,/Choose a live or sample city forecast\. Live requests need consent\./);
 assert.match(html,/id="windows"[^>]*role="group"[^>]*data-expanded="false"/);
});
test('Phase 2.7: weather strip responds to forecast expansion, history expansion and smaller viewports',()=>{
 const phase=css.split('/* UI V2 Phase 2.7')[1];
 assert(phase);
 assert.match(phase,/#run-context\.setup-context\{\s*display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(210px,235px\)/);
 assert.match(phase,/\.weather-toolbar\{\s*display:grid;grid-template-columns:minmax\(133px,1fr\) auto auto/);
 assert.match(phase,/\.weather-windows-row:has\(#windows:empty\)\{display:none\}/);
 assert.match(phase,/#windows\[data-expanded="true"\]\{grid-template-columns:repeat\(auto-fit,minmax\(min\(214px,100%\),1fr\)\)/);
 assert.match(phase,/grid-template-areas:"heading metrics daylight" "time metrics daylight" "warning warning warning"/);
 assert.match(phase,/#run-context:has\(#historyPanel\[open\]\) #weatherPanel,#run-context #historyPanel\[open\]\{grid-column:1\/-1\}/);
 assert.match(phase,/@media\(max-width:560px\)\{/);
 assert.match(phase,/#weatherPanel #windows\[data-expanded="true"\]\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(context,/holder\.dataset\.expanded=String\(windowsExpanded\)/);
 assert.match(context,/card\.hidden=!windowsExpanded&&card!==chosen/);
 assert.match(context,/if\(!window\.confirm\('Request '/);
 assert.match(context,/window\.addEventListener\('runweave-region-change',clearWeather\)/);
});
