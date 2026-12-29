import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installAssistantLoader,stripIgnoredUrlKey} from '../runweave/assistant-loader.mjs';

function setup(start,open=false) {
  const details=new EventTarget();
  Object.assign(details,{open,dataset:{}});
  const mount={attrs:{},setAttribute(k,v){this.attrs[k]=v;}};
  const status={textContent:''};
  const loader=installAssistantLoader({details,mount,status,start:()=>start(status)});
  return {details,mount,status,loader,toggle(open){details.open=open;details.dispatchEvent(new Event('toggle'));}};
}
test('V3: closed assistant does no startup, opening is a single flight and preserves provider status',async()=>{
  let count=0,finish;
  const t=setup(status=>{count++;return new Promise(resolve=>{finish=()=>{status.textContent='Needs key';resolve({engine:true});};});});
  await Promise.resolve();
  assert.equal(count,0);assert.equal(t.details.dataset.assistantState,'idle');assert.equal(t.mount.attrs['aria-busy'],'false');
  t.toggle(true);const p=t.loader.activate();
  assert.equal(t.details.dataset.assistantState,'loading');assert.equal(t.mount.attrs['aria-busy'],'true');
  t.toggle(false);t.toggle(true);assert.equal(t.loader.activate(),p);
  await Promise.resolve();assert.equal(count,1);
  finish();assert.deepEqual(await p,{engine:true});
  assert.equal(t.details.dataset.assistantState,'ready');assert.equal(t.mount.attrs['aria-busy'],'false');assert.equal(t.status.textContent,'Needs key');
  t.toggle(false);t.toggle(true);assert.equal(t.loader.activate(),p);assert.equal(count,1);
});
test('V3: already-open assistant starts without requiring another toggle',async()=>{
  let count=0;
  const t=setup(()=>{count++;return {engine:true};},true);
  await t.loader.activate();
  assert.equal(count,1);assert.equal(t.details.dataset.assistantState,'ready');
});
test('V3: rejected, thrown or null startup leaves a stable failure state instead of repeated partial mounts',async()=>{
  for(const start of [()=>Promise.reject(new Error('unavailable')),()=>{throw new Error('unavailable');},()=>null]){
    let count=0;const t=setup(()=>{count++;return start();});
    t.toggle(true);assert.equal(await t.loader.activate(),null);
    assert.equal(t.details.dataset.assistantState,'failed');assert.equal(t.mount.attrs['aria-busy'],'false');
    assert.match(t.status.textContent,/Reload.*planning locally/);
    t.toggle(false);t.toggle(true);await t.loader.activate();assert.equal(count,1);
  }
});
test('V3: ignored URL key is removed immediately without changing other parameters or anchor',()=>{
  const calls=[],history={replaceState(...args){calls.push(args);}};
  stripIgnoredUrlKey({href:'http://localhost/?view=demo&key=illustrative&key=another#assistant'},history);
  assert.deepEqual(calls,[[null,'','/?view=demo#assistant']]);
  stripIgnoredUrlKey({href:'http://localhost/?view=demo#assistant'},history);assert.equal(calls.length,1);
  assert.doesNotThrow(()=>stripIgnoredUrlKey({href:'http://localhost/?key=illustrative'},{replaceState(){throw new Error('blocked');}}));
});
test('V3: actual entry defers runtime, retains eager trace and uses the existing runtime mount',()=>{
  const site=readFileSync(new URL('../runweave/site.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
  assert.match(site,/import '\.\/trace-panel\.mjs'/);
  assert.match(site,/await import\("\.\/runtime\/index\.js"\)/);
  assert.doesNotMatch(site,/await AssistantMount\.start\(\)/);
  assert.match(site,/stripIgnoredUrlKey\(window\.location, window\.history\);[\s\S]*?installAssistantLoader\(\{/);
  assert.match(site,/start: \(\) => AssistantMount\.start\(\)/);
  assert.match(html,/V11\.1 · UI V3\.1\.1/);
  assert.match(html,/<div id="agent-app" aria-busy="false">/);
});
