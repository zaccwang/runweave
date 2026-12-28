import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEMO} from '../runweave/demo-data.mjs';
import {buildDemo,demoModule} from '../tools/build_product_demo.mjs';
import {DEMO_DURATION,STATIC_TIME,demoScene,demoPoint,createDemoPlayer} from '../runweave/demo-model.mjs';
import {inspectDistance} from '../runweave/ui-presentation.mjs';

test('Phase 2.5: actual public Bellevue worker-engine data is reproducible, licensed and small',()=>{
 const fixture=buildDemo();assert.deepEqual(DEMO,fixture);
 assert.equal(DEMO.publicStartId,12);
 assert.equal(DEMO.plan.budget,45);assert.equal(DEMO.plan.minutes,40);assert.equal(DEMO.plan.mode,'tempo');
 assert.equal(DEMO.source.license,'ODbL-1.0');assert.equal(DEMO.source.terrain,'USGS 3DEP');
 assert(Buffer.byteLength(demoModule(fixture))<90000);
 assert.match(demoModule(fixture),/OpenStreetMap contributors/);
 assert.equal(DEMO.routes.length,3);
 assert.deepEqual(DEMO.routes.map(r=>r.rank),[1,2,3]);
 for(const r of DEMO.routes){
  assert.deepEqual(r.points[0].slice(0,2),r.points.at(-1).slice(0,2));
  assert.deepEqual(r.points[0].slice(0,2),DEMO.routes[0].points[0].slice(0,2));
  assert.equal(r.points[0][2],0);assert.equal(r.points.at(-1)[2],r.length);
  assert(r.points.every((p,i)=>!i||p[2]>=r.points[i-1][2]));
  assert(Math.abs(r.length/DEMO.plan.target-1)<=.05);assert(r.estimatedMinutes<=45);
  assert.equal(r.phases[0].from,0);assert.equal(r.phases.at(-1).to,r.length);
  assert(r.phases.every((p,i)=>!i||p.from===r.phases[i-1].to));
  assert(r.elevation.length>0&&r.elevation.every(Number.isFinite));
 }
});
test('Phase 2.5: 14 second storyline, stage previews, actual-distance cursor and real phase boundaries',()=>{
 assert.equal(DEMO_DURATION,14000);assert.equal(demoScene(0).stage,0);
 assert.equal(demoScene(3000).stage,1);assert(demoScene(4500).reveal[0]>0);assert(demoScene(4500).reveal[2]<1);
 assert.deepEqual(demoScene(STATIC_TIME[1]).reveal,[1,1,1]);
 assert.equal(demoScene(7500).stage,2);assert.equal(demoScene(7500).distanceFraction,0);
 assert.equal(demoScene(STATIC_TIME[2]).distanceFraction,.5);
 assert.equal(demoScene(13999).distanceFraction,1);assert.equal(demoScene(14000).stage,0);
 assert.equal(demoScene(28000).stage,0);
 const r=DEMO.routes[0];
 assert.deepEqual(demoPoint(r,0),r.points[0].slice(0,2));
 assert.deepEqual(demoPoint(r,r.length),r.points.at(-1).slice(0,2));
 const node=r.points[200];assert.deepEqual(demoPoint(r,node[2]),node.slice(0,2));
 const point=inspectDistance(r,r.length*.5);
 assert.equal(point.phaseIndex,1);assert(Number.isFinite(point.elevation));assert.equal(point.distance,r.length*.5);
 for(const [i,p] of r.phases.entries())assert.equal(inspectDistance(r,p.from).phaseIndex,i);
 assert.equal(inspectDistance(r,r.length).phaseIndex,2);
});
function scheduler(){
 const queue=new Map();let id=0;
 return {queue,requestFrame:f=>{queue.set(++id,f);return id},cancelFrame:id=>queue.delete(id),
  step:t=>{assert.equal(queue.size,1);const [id,f]=queue.entries().next().value;queue.delete(id);f(t);}};
}
test('Phase 2.5: paused, offscreen and reduced-motion demo has no scheduled frames or time jump',()=>{
 const s=scheduler(),paints=[],player=createDemoPlayer({...s,onFrame:(scene,t)=>paints.push([scene,t])});
 assert.equal(s.queue.size,1);s.step(100);s.step(1100);
 assert.equal(player.state().elapsed,1000);
 player.setPlaying(false);assert.equal(s.queue.size,0);
 const count=paints.length;assert.equal(player.state().elapsed,1000);
 player.setPlaying(true);s.step(20000);assert.equal(player.state().elapsed,1000);
 s.step(21000);assert.equal(player.state().elapsed,2000);assert(paints.length>count);
 player.setVisible(false);assert.equal(s.queue.size,0);
 player.setVisible(true);s.step(40000);assert.equal(player.state().elapsed,2000);
 player.seekStage(1);assert.equal(s.queue.size,0);assert.equal(player.state().elapsed,STATIC_TIME[1]);assert(!player.state().playing);
 player.setPlaying(true);assert.equal(s.queue.size,1);
 player.setReducedMotion(true);assert.equal(s.queue.size,0);assert.equal(player.state().elapsed,STATIC_TIME[2]);
 player.setReducedMotion(false);assert.equal(s.queue.size,0);
 player.setPlaying(true);player.destroy();assert.equal(s.queue.size,0);
 const sr=scheduler(),reduced=createDemoPlayer({...sr,reducedMotion:true,onFrame:()=>{}});
 assert.equal(sr.queue.size,0);assert.equal(reduced.state().elapsed,STATIC_TIME[2]);assert(!reduced.state().playing);
 reduced.destroy();
});
test('Phase 2.5: isolated demo mounts independently with native buttons and attribution',()=>{
 const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
 const src=readFileSync(new URL('../runweave/product-demo.mjs',import.meta.url),'utf8');
 assert.match(html,/id="demoSlot" hidden class="product-demo"/);
 assert.equal((html.match(/data-demo-stage="/g)||[]).length,3);
 assert.match(html,/<button type="button" id="demoPlay"/);
 assert.match(html,/id="demoMap" role="img"/);assert.match(html,/id="demoElevation" role="img"/);
 assert.match(html,/src="product-demo.mjs"/);
 assert.match(html,/Fixed public example · not live/);assert.match(html,/OSM contributors/);
 assert.match(html,/href="#planner">Plan my own run/);
 assert(!/from ['"]\.\/app\.mjs|\bnew Worker\(|\bfetch\(|\blocalStorage\b/.test(src));
});
