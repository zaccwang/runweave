import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeBounds,profilePlot,profileDistanceAtPoint} from '../runweave/ui-presentation.mjs';

test('Phase 2.3: thumbnails use one actual projected extent, independent of route ordering',()=>{
  const x=new Float32Array([20,100,-20,45,80]),y=new Float32Array([50,100,30,-30,0]);
  const a={nodes:[0,1,4,0]},b={nodes:[0,2,3,0]};
  const snapshot=structuredClone([a,b]);
  assert.deepEqual(routeBounds([a],x,y),{minX:20,maxX:100,minY:0,maxY:100});
  const combined={minX:-20,maxX:100,minY:-30,maxY:100};
  assert.deepEqual(routeBounds([a,b],x,y),combined);
  assert.deepEqual(routeBounds([b,a],x,y),combined);
  assert.deepEqual(routeBounds([{nodes:[0]}],x,y),{minX:20,maxX:20,minY:50,maxY:50});
  assert.equal(routeBounds([],x,y),null);
  assert.deepEqual([a,b],snapshot);
});

test('Phase 2.3: phase band, terrain and click inspection share exact distance axis',()=>{
  for(const [w,h] of [[1000,210],[700,170],[270,166]]){
    const p=profilePlot(w,h),x=f=>p.left+f*(p.right-p.left);
    for(const y of [(p.bandTop+p.bandBottom)/2,(p.top+p.bottom)/2]){
      for(const f of [0,.01,.25,.5,.99,1]){
        const d=profileDistanceAtPoint(7000,w,h,x(f),y);
        assert(Math.abs(d-7000*f)<1e-8,'incorrect chart seek at '+f);
      }
    }
    for(const [a,b] of [[p.left-1,p.top],[p.right+1,p.top],[x(.5),p.bandTop-1],[x(.5),p.bottom+1]]){
      assert.equal(profileDistanceAtPoint(7000,w,h,a,b),null,'axis label/margin should not seek');
    }
  }
  assert.equal(profilePlot(80,160),null);
  assert.equal(profileDistanceAtPoint(0,270,166,100,50),null);
  assert.equal(profileDistanceAtPoint(4000,270,166,NaN,50),null);
});

test('Phase 2.3: opt-in map overlay, chart description and native keyboard inspector',()=>{
  const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
  assert.match(html,/<button[^>]*id="showAlternatives"[^>]*aria-pressed="false"[^>]*aria-controls="map"[^>]*disabled/);
  assert.match(html,/id="alternativeLegend" hidden/);
  assert.match(html,/id="elevation"[^>]*role="img"[^>]*aria-label="[^"]*distance slider for keyboard access/);
  assert.match(html,/type="range" id="routePosition"/);
  assert.match(html,/id="clearInspection"/);
  assert.match(html,/V11\.1 · UI V2\.2\.4/);
});
