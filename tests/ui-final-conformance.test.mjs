import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installAssistantLoader,markAssistantControls} from '../runweave/assistant-loader.mjs';
const read=(site,name)=>readFileSync(new URL('../'+site+'/'+name,import.meta.url),'utf8');
const controls={'ns-key':'key','ns-apply':'key-save','ns-input':'input','ns-send':'send'};

test('F1: both root pages expose a real, visible setup button; comparison is not chat',()=>{
  for(const site of ['runweave','routeweave']){
    const html=read(site,'index.html'),js=read(site,'site.js');
    const header=html.match(/<header[\s\S]*?<\/header>/)[0];
    assert.match(header,/<button type="button" id="assistantLaunch" aria-controls="assistant" aria-expanded="false" aria-label="AI assistant setup">Assistant setup<\/button>/);
    assert.match(html,/<details id="assistant"[^>]*>/);
    assert.doesNotMatch(html,/<details id="assistant"[^>]*\bopen\b/);
    assert.match(js,/launcher: document.querySelector\("#assistantLaunch"\),\s*location: window.location/);
    assert.match(js,/await import\("\.\/runtime\/index\.js"\)/);
  }
  assert.match(read('runweave','index.html'),/id="peerGenerate" disabled>Compare with RouteWeave<\/button>/);
  assert.equal(read('runweave','assistant-loader.mjs'),read('routeweave','assistant-loader.mjs'));
});

test('F1: explicit setup opens the actual lazy runtime once, retains fragment across key-save reload, marks real controls',async()=>{
  const details=new EventTarget(),launcher=new EventTarget(),location={hash:''};
  let scrolled=0,starts=0;
  const attrs={},actual={};
  Object.assign(details,{open:false,dataset:{},scrollIntoView(){scrolled++;}});
  Object.assign(launcher,{setAttribute:(k,v)=>attrs[k]=v});
  const mount={setAttribute(){},querySelector(selector){return actual[selector];}};
  const status={textContent:''};
  const start=async()=>{
    starts++;
    for(const id of Object.keys(controls)){
      const node={attrs:{},setAttribute(k,v){this.attrs[k]=v;}};
      actual['#'+id]=node;
    }
    return {engine:true};
  };
  const loader=installAssistantLoader({details,mount,status,start,launcher,location});
  await Promise.resolve();
  assert.equal(starts,0);assert.equal(attrs['aria-expanded'],'false');
  assert.equal(details.dataset.assistantState,'idle');assert.deepEqual(actual,{});
  launcher.dispatchEvent(new Event('click'));
  assert.equal(location.hash,'#assistant');assert.equal(attrs['aria-expanded'],'true');assert.equal(scrolled,1);
  await loader.activate();
  assert.equal(starts,1);assert.equal(details.dataset.assistantState,'ready');
  for(const [id,mark] of Object.entries(controls))assert.equal(actual['#'+id].attrs['data-agent-check'],mark);
  details.open=false;details.dispatchEvent(new Event('toggle'));assert.equal(attrs['aria-expanded'],'false');
  launcher.dispatchEvent(new Event('click'));await loader.activate();
  assert.equal(starts,1);assert.equal(scrolled,2);assert.equal(attrs['aria-expanded'],'true');
  assert.equal(location.hash,'#assistant');
  // A missing optional runtime control does not create a fake one.
  assert.doesNotThrow(()=>markAssistantControls({querySelector:()=>null}));
});
