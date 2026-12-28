import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plannerState} from '../runweave/ui-presentation.mjs';

test('Phase 2.4: first-use states accurately reflect the worker and real results',()=>{
 assert.equal(plannerState().kind,'loading');
 assert.equal(plannerState().spin,true);
 assert.equal(plannerState({ready:true}).kind,'ready');
 assert.equal(plannerState({ready:true}).action,'generate');
 assert.equal(plannerState({ready:true,busy:true}).kind,'searching');
 assert.equal(plannerState({ready:true,busy:true,searchPass:2}).progress,'Search pass 2 of 5 completed');
 assert.equal(plannerState({ready:true,busy:true,searchPass:6}).progress,null);
 assert.equal(plannerState({ready:true,busy:true,peerPending:true}).title,'Waiting for RouteWeave');
 assert.equal(plannerState({ready:true,busy:false,routeCount:0}).kind,'empty');
 assert.equal(plannerState({ready:true,routeCount:1}).kind,'results');
 assert.equal(plannerState({ready:true,routeCount:3,busy:true,peerPending:true}).kind,'results');
});
test('Phase 2.4: failures have appropriate recovery, not fake empty routes or progress',()=>{
 assert.equal(plannerState({regionFailure:'missing graph',ready:false}).action,'retry-region');
 assert.equal(plannerState({regionFailure:'worker failure',ready:false}).kind,'region-error');
 assert.equal(plannerState({ready:true,validationFailure:'budget'}).kind,'invalid');
 assert.equal(plannerState({ready:true,validationFailure:'budget'}).action,'review-workout');
 assert.equal(plannerState({ready:true,searchFailure:'worker request failed'}).kind,'search-error');
 assert.equal(plannerState({ready:true,searchFailure:'worker request failed'}).action,'generate');
 assert.equal(plannerState({ready:true,routeCount:0}).action,'review-workout');
});
test('Phase 2.4: independent semantic intro, optional demo mount and accessible state controls',()=>{
 const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
 const heading=html.match(/<h1\b[^>]*>/g);assert.equal(heading.length,1);
 assert.match(html,/<section[^>]*id="productIntro"[^>]*aria-labelledby="hero-title"/);
 assert.match(html,/<div id="demoSlot" hidden class="product-demo"/);
 assert.match(html,/<section[^>]*id="planner"[^>]*aria-labelledby="plannerHeading"/);
 assert.match(html,/<section[^>]*id="runSurface"[^>]*aria-label="Route and workout workspace"/);
 assert.match(html,/<div id="routeState"[^>]*data-state="loading"/);
 assert.match(html,/<div class="state-copy" role="status" aria-live="polite"/);
 assert.match(html,/id="routes"[^>]*aria-busy="true" hidden/);
 assert.match(html,/id="routeStateAction"[^>]*hidden/);
 assert.match(html,/id="detailLimits" hidden/);
});
