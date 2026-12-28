import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../runweave/styles.css',import.meta.url),'utf8');
const context=readFileSync(new URL('../runweave/context-ui.mjs',import.meta.url),'utf8');

test('Phase 2.6: natural hero reading and keyboard order before the actual planner',()=>{
 const landmarks=['id="productIntro"','id="hero-title"','id="tryExample"','href="#planner">Plan my own run','id="sampleDescription"','id="demoSlot"','id="demoPlay"','id="planner"','id="runSurface"','id="route-detail"'];
 const positions=landmarks.map(s=>html.indexOf(s));
 assert(positions.every(i=>i>=0));
 assert(positions.every((i,j)=>j===0||i>positions[j-1]),'Hero/CTA/demo/workspace order differs from reading order');
 assert.match(html,/<button[^>]*id="tryExample"[^>]*aria-controls="planner"[^>]*aria-describedby="sampleDescription"/);
 assert.match(html,/<section[^>]*id="planner"[^>]*tabindex="-1"/);
 assert.match(html,/V11\.1 · UI V2\.2\.6/);
 assert.match(html,/id="demoSlot" hidden class="product-demo"/);
});
test('Phase 2.6: single-column hero with capped expanded demo, responsive stacking and optional fallback',()=>{
 const phase=css.split('/* UI V2 Phase 2.6')[1];
 assert(phase);
 assert.match(phase,/\.product-intro\{\s*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(phase,/\.product-intro h1 span\{display:inline\}/);
 assert.match(phase,/--demo-height:clamp\(244px,24vw,308px\)/);
 assert.match(phase,/max-width:1120px/);
 assert.match(phase,/@media\(max-width:620px\)\{\s*\.demo-body\{grid-template-columns:minmax\(0,1fr\)/);
 assert(!css.includes('.product-intro:has(#demoSlot:not([hidden]))'),'Old conditional grid could reposition the demo');
 assert.match(css,/#demoSlot\[hidden\]/);
 assert.match(phase,/#planner\{scroll-margin-top:110px\}/);
 assert.match(context,/planner\.focus\(\{preventScroll:true\}\);\s*planner\.scrollIntoView\(\{block:'start',behavior:matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches\?'auto':'smooth'\}\);/);
 assert(context.indexOf('planner.scrollIntoView')<context.indexOf('const loaded=await loadExampleWorkout()'));
});
