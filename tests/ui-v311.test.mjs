import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(site,file)=>readFileSync(new URL(`../${site}/${file}`,import.meta.url),'utf8');
const run=read('runweave','index.html'),route=read('routeweave','index.html'),preview=read('routeweave','preview.html');
test('V3.1.1: one peer button in the route rail, consent unchanged and assistant separate',()=>{
 const rail=run.slice(run.indexOf('id="routeSidebar"'),run.indexOf('id="route-detail"'));
 const hub=run.slice(run.indexOf('id="agentTools"'),run.indexOf('id="how-it-works"'));
 assert.equal((run.match(/id="peerGenerate"/g)||[]).length,1);
 assert.match(rail,/id="resultsInfo"[\s\S]*id="peer-compare"[\s\S]*id="peerGenerate"[\s\S]*id="routes"/);
 assert.match(rail,/id="peerStatus"[\s\S]*href="#execution-trace"/);
 assert.doesNotMatch(hub,/id="peerGenerate"/);
 assert.match(hub,/id="assistant"[\s\S]*id="execution-trace"/);
 assert.match(run,/Exact request payload/);
 assert.match(run,/No personal history, weather, or model key is sent/);
 assert.match(read('runweave','app.mjs'),/routeSource='RouteWeave · remote bridge'/);
});
test('V3.1.1: compact optional forecast preserves controls, licensing, consent and failure state',()=>{
 assert.match(run,/id="weatherPanel" data-forecast-state="empty"/);
 assert.match(run,/Choose a live or sample city forecast/);
 assert.match(run,/Forecast rank is not a safety score/);
 assert.match(run,/CC BY 4.0/);
 const js=read('runweave','context-ui.mjs');
 assert.match(js,/dataset\.forecastState=available\?'ready':'empty'/);
 assert.match(js,/dataset\.forecastState='loading'/);
 assert.match(js,/dataset\.forecastState='error'/);
 assert.match(js,/if\(!window\.confirm\('Request '/);
});
test('V3.1.1: distinguish the public specialist, keep release metadata off both headers and retry actually hidden',()=>{
 for(const [site,html,version,ui] of [['runweave',run,'V11.1','V3.1.1'],['routeweave',preview,'V11','V3.2']]){
  assert.doesNotMatch(html.match(/<header[\s\S]*?<\/header>/)[0],/V11|UI V3/);
  assert.ok(html.match(/<footer>[\s\S]*?<\/footer>/)[0].includes(`id="buildVersion">${version} · UI ${ui}`));
  assert.match(html,/<button id="retryRegion"[^>]* hidden>/);
  assert.match(read(site,'styles.css'),/#retryRegion\[hidden\]\{display:none!important\}/);
 }
 assert.match(route,/Public specialist agent/);
 assert.match(route,/Route intelligence<br>for the agentic web/);
 assert.match(route,/href="\.\/developer\.html"/);
 assert.match(route,/href="\.\/routeweave\.network\.json"/);
 assert.match(route,/<details id="assistant" class="assistant panel">/);
 assert.match(route,/Open to load the optional assistant/);
 const js=read('routeweave','site.js');
 assert.match(js,/stripIgnoredUrlKey\(window.location, window.history\)/);
 assert.match(js,/window.addEventListener\("hashchange", revealLinkedAssistant\)/);
 assert.match(js,/start: \(\) => AssistantMount.start\(\)/);
 assert.doesNotMatch(js,/await AssistantMount.start\(\)/);
 assert.equal(read('routeweave','assistant-loader.mjs'),read('runweave','assistant-loader.mjs'));
});
