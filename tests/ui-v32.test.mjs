import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {Worker as Thread} from 'node:worker_threads';
import {REGIONS,getRegion} from '../routeweave/regions.mjs';
import {exampleRequest,parseRequest,canonicalPublicRequest,previewHref,parsePreviewRequest,createPlaygroundExecutor} from '../routeweave/portal-model.mjs';
import {createPublicGate} from '../routeweave/public-gate.mjs';
import {traceRows,exportTrace,clearTrace} from '../routeweave/trace-store.mjs';
const read=n=>readFileSync(new URL('../routeweave/'+n,import.meta.url),'utf8');
const html=read('index.html'),preview=read('preview.html');
const threads=[];after(()=>Promise.all(threads.map(t=>t.terminate())));
test('V3.2: service portal is not a second runner planner; local preview preserves geometry workflow',()=>{
 assert.match(html,/class="service-portal"/);
 const order=['id="capabilities"','id="playground"','id="regions"','id="connect"','id="assistant"','id="execution-trace"'];
 assert(order.every((v,i)=>html.includes(v)&&(!i||html.indexOf(v)>html.indexOf(order[i-1]))));
 assert.doesNotMatch(html,/id="map"|id="phases"|id="download"|src="[^"]*app\.mjs"/);
 assert.match(html,/get_coverage/);assert.match(html,/generate_loops/);
 assert.match(html,/same public action handlers locally/);
 assert.match(html,/Geometry is not part of the public response/);
 assert.doesNotMatch(html,/<textarea\b|contenteditable\s*=/i);
 assert.match(html,/<pre id="requestPreview"/);
 assert.match(html,/id="editRequest"[^>]*aria-expanded="false"/);
 assert.match(html,/href="\.\/developer\.html"/);assert.match(html,/href="\.\/routeweave\.network\.json"/);
 assert.match(html,/id="buildVersion"[^>]*>V11 · UI V3\.2/);
 assert.match(preview,/src="app\.mjs"/);assert.match(preview,/id="map"/);assert.match(preview,/id="download"/);
 assert.doesNotMatch(preview,/src="site\.js"|id="agent-app"/);
 assert.match(preview,/not geometry returned by a public action/);
 for(const s of [html,preview]){const ids=[...s.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);}
});
test('V3.2: samples use canonical regional starts and preview fragment rejects private or invalid request fields',()=>{
 for(const r of REGIONS){
  const args=exampleRequest('generate_loops',r.id);
  assert(r.publicIds.includes(args.publicStartId));assert.equal(args.phases[0].pace,'6:40');
  assert.deepEqual(parsePreviewRequest(previewHref(args).split('#').map((v,i)=>i?'#'+v:v)[1]),args);
  assert.deepEqual(exampleRequest('get_coverage',r.id),{regionId:r.id});
 }
 assert.equal(parsePreviewRequest('#other'),null);
 for(const v of ['{', '[1]', 'null', '"x"', '', ' '.repeat(4097)])assert.throws(()=>parseRequest(v));
 const sample=exampleRequest('generate_loops');
 for(const x of [{...sample,start:123},{...sample,detail:'geometry'},{...sample,publicStartId:99999},{...sample,phases:[{...sample.phases[0],pace:'6:60'}]},{...sample,private:'SECRET'}]){
  assert.throws(()=>previewHref(x));assert.throws(()=>parsePreviewRequest('#request='+encodeURIComponent(JSON.stringify(x))));
 }
 const {regionId,...legacy}=sample;assert.deepEqual(canonicalPublicRequest(legacy),sample);
 assert.throws(()=>parsePreviewRequest('#request=%'));
});
test('V3.2: playground dispatch is public-only, preserves real handler outputs and uses a bounded gate',async()=>{
 let called=0;const result={ok:true,routeCount:0};
 const run=createPlaygroundExecutor({actions:[{name:'generate_loops',execute:async()=>{called++;return result;}},{name:'generate_map_loops',execute:()=>{throw Error('must not dispatch');}},{name:'get_coverage',execute:async a=>a}],gate:createPublicGate({limit:1,clock:()=>0})});
 assert.equal((await run('generate_map_loops',{})).code,'INVALID_REQUEST');
 assert.deepEqual(await run('get_coverage',{regionId:'boston'}),{regionId:'boston'});
 assert.equal(await run('generate_loops',{}),result);
 assert.equal((await run('generate_loops',{})).code,'RATE_LIMIT');assert.equal(called,1);
});
test('V3.2: real portal DOM controller exercises real worker, actual responses, trace and no stale map link',async()=>{
 // Test-only DOM transport; production worker, public contract and service are real.
 class E{
  constructor(){this.children=[];this.dataset={};this.hidden=false;this.disabled=false;this.value='';this.textContent='';this.attrs={};}
  append(...v){this.children.push(...v);}
  replaceChildren(...v){this.children=v;}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(){}
  focus(){}
  scrollIntoView(){}
 }
 const ids=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new E()]));
 ids.requestEditor.append(ids.requestPreview);
 ids.actionSelect.value='generate_loops';
 globalThis.document={getElementById:id=>ids[id],createElement:()=>new E(),querySelectorAll:()=>[]};
 globalThis.window={addEventListener(){}};
 globalThis.location={origin:'https://routeweave.example',hash:''};
 let files=[];
 globalThis.fetch=async u=>{files.push(new URL(u).pathname);return new Response(await readFile(new URL(u)));};
 globalThis.Worker=class{
  constructor(url){const t=new Thread(new URL('./node-worker-adapter.mjs',import.meta.url),{workerData:{url:url.href}});this.thread=t;threads.push(t);t.on('message',data=>this.onmessage?.({data}));t.on('error',e=>this.onerror?.(e));}
  postMessage(data){this.thread.postMessage(data);}terminate(){this.thread.terminate();}
 };
 clearTrace();await import('../routeweave/portal.mjs');
 assert.equal(ids.serviceRegionCount.textContent,'3');assert.equal(ids.serviceNodeCount.textContent,REGIONS.reduce((s,r)=>s+r.nodes,0).toLocaleString('en-US'));
 assert.equal(files.length,0);assert.equal(threads.length,0);
 assert.equal(ids.playground.dataset.state,'idle');assert(ids.previewRequest.hidden);assert(ids.copyResponse.disabled);
 const submit=()=>ids.playgroundForm.onsubmit({preventDefault(){}});
 ids.actionSelect.value='get_coverage';ids.actionSelect.onchange();await submit();
 const coverage=JSON.parse(ids.responseJSON.textContent);
 assert(coverage.ok);assert.equal(coverage.regionId,'bellevue');assert(coverage.publicStarts.some(r=>r.id===12));
 assert(files.every(f=>f.endsWith('graph.json')));assert.equal(threads.length,0);
 assert.equal(traceRows().at(-1).action,'get_coverage');
 // A valid custom draft remains the executed public input after closing the editor.
 ids.editRequest.onclick();const custom=ids.requestEditor.children[0];
 custom.value='{"regionId":"boston"}';custom.oninput();ids.editRequest.onclick();
 assert.equal(ids.requestEditor.children[0],ids.requestPreview);
 assert.deepEqual(JSON.parse(ids.requestPreview.textContent),{regionId:'boston'});
 await submit();assert.equal(JSON.parse(ids.responseJSON.textContent).regionId,'boston');
 assert.equal(threads.length,0);
 ids.actionSelect.value='generate_loops';ids.actionSelect.onchange();
 ids.exampleRegion.value='new-york';ids.exampleRegion.onchange();
 const submitted=JSON.parse(ids.requestPreview.textContent);assert.equal(submitted.publicStartId,13);
 assert.equal(ids.requestEditor.children[0],ids.requestPreview);
 const pending=submit();assert.equal(ids.playground.dataset.state,'running');assert(ids.executeAction.disabled&&ids.editRequest.disabled);
 ids.editRequest.onclick();assert.equal(ids.requestEditor.children[0],ids.requestPreview);
 await pending;
 const result=JSON.parse(ids.responseJSON.textContent);
 assert.equal(ids.playground.dataset.state,'success');assert(result.ok);assert.equal(result.regionId,'new-york');assert.equal(result.graphVersion,getRegion('new-york').graphVersion);assert.equal(result.routeCount,3);
 assert.equal(result.checks.status,'pass');assert(!result.routes.some(r=>'nodes' in r||'geometry' in r));assert.equal(result.targetKm,5.25);
 assert.equal(traceRows().at(-1).channel,'Local API playground');assert.deepEqual(traceRows().at(-1).result,result);
 assert.deepEqual(parsePreviewRequest(ids.previewRequest.href.slice(ids.previewRequest.href.indexOf('#'))),submitted);assert(!ids.previewRequest.hidden);
 assert(!ids.executeAction.disabled&&!ids.editRequest.disabled);
 ids.editRequest.onclick();let editor=ids.requestEditor.children[0];assert.equal(editor.id,'requestJSON');assert.equal(editor.value,JSON.stringify(submitted,null,2));
 assert.equal(ids.editRequest.attrs['aria-expanded'],'true');
 editor.value='{';editor.oninput();assert(ids.previewRequest.hidden&&ids.copyResponse.disabled);
 ids.editRequest.onclick();assert.equal(ids.requestEditor.children[0],ids.requestPreview);assert.equal(ids.requestPreview.textContent,'{');
 assert.equal(ids.editRequest.attrs['aria-expanded'],'false');
 await submit();assert.equal(ids.playground.dataset.state,'invalid');
 ids.editRequest.onclick();editor=ids.requestEditor.children[0];assert.equal(editor.value,'{');
 const traceCount=traceRows().length;
 editor.value=JSON.stringify({...submitted,private:'SECRET_SENTINEL'});editor.oninput();await submit();
 assert.equal(ids.playground.dataset.state,'refused');assert.equal(JSON.parse(ids.responseJSON.textContent).code,'INVALID_REQUEST');assert(ids.previewRequest.hidden);
 assert.equal(traceRows().length,traceCount+1);assert(!JSON.stringify(traceRows()).includes('SECRET_SENTINEL'));assert(!JSON.stringify(exportTrace()).includes('SECRET_SENTINEL'));
});
