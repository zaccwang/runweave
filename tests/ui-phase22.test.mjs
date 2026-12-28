import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
// A minimal test-only structural reader. Actual rendered layout is tested
// separately by Playwright; this asserts DOM order / ancestry and unique IDs.
const voidTags=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const root={name:'root',attrs:{},children:[],parent:null};
const stack=[root],ids=new Map();
for(const m of html.matchAll(/<(\/?)([a-z][\w-]*)\b([^>]*)>/gi)){
 const name=m[2].toLowerCase();
 if(m[1]){
  const i=stack.findLastIndex(n=>n.name===name);
  if(i>0)stack.splice(i);
  continue;
 }
 const attrs=Object.fromEntries([...m[3].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map(x=>[x[1],x[2]??true]));
 const node={name,attrs,children:[],parent:stack.at(-1)};
 node.parent.children.push(node);
 if(attrs.id){assert(!ids.has(attrs.id),'duplicate ID '+attrs.id);ids.set(attrs.id,node);}
 if(!voidTags.has(name))stack.push(node);
}
const id=n=>ids.get(n);
const hasClass=(node,c)=>String(node?.attrs.class??'').split(/\s+/).includes(c);
const ancestor=(node,predicate)=>{for(let n=node?.parent;n;n=n.parent)if(predicate(n))return n;return null};
test('Phase 2.2/2.4: toolbar below independent intro, fields in one logical group, map and route sidebar share a row',()=>{
 const planner=id('planner'),controls=ancestor(id('regionSelect'),n=>hasClass(n,'controls'));
 assert.equal(planner.parent.name,'main');
 assert.deepEqual(planner.parent.children.slice(0,2),[id('productIntro'),planner],'Intro must be separate from planner');
 const fields=ancestor(id('regionSelect'),n=>hasClass(n,'planner-fields'));
 assert(fields&&ancestor(fields,n=>n===controls));
 for(const key of ['origin','trainingLabel','budget','plannedKm','plannedTime','generate'])assert(ancestor(id(key),n=>n===fields),key+' outside toolbar');
 assert(ancestor(id('tryExample'),n=>n===id('productIntro')));
 assert(ancestor(id('phaseEditor'),n=>n===controls));
 const ctx=id('run-context'),right=ancestor(id('runSurface'),n=>hasClass(n,'right'));
 assert.deepEqual(controls.parent.children,[controls,ctx,right],'All context must sit directly between workout and map');
 assert.deepEqual(ctx.children,[id('weatherPanel'),id('historyPanel')]);
 for(const key of ['liveWeather','demoWeather','weatherRange','windows','weatherToggle','weatherStatus','weatherSourceDetail'])assert(ancestor(id(key),n=>n===id('weatherPanel')));
 for(const key of ['historyFiles','historyStats','weeklyCap','fitCap'])assert(ancestor(id(key),n=>n===id('historyPanel')));
 const row=id('mapWorkspace'),map=ancestor(id('map'),n=>hasClass(n,'map')),side=id('routeSidebar');
 assert.equal(map.parent,row);assert.equal(side.parent,row);
 assert.deepEqual(row.children,[map,side]);
 for(const key of ['compare','routes','routeActions','inspectWorkout','download','routeTarget','routeWeather','comparisonLink','windPick'])assert(ancestor(id(key),n=>n===side),key+' outside sidebar');
});
test('Phase 2.2: full-width workout immediately follows map row; comparison remains accessible after workout',()=>{
 const row=id('mapWorkspace'),workout=id('route-detail'),comparison=id('comparisonPanel');
 assert.equal(row.parent,workout.parent);
 assert.equal(workout.parent.children.indexOf(workout),row.parent.children.indexOf(row)+1);
 const surface=id('runSurface');assert.equal(row.parent,surface);
 assert.equal(comparison.parent,surface.parent);
 assert.equal(comparison.parent.children.indexOf(comparison),surface.parent.children.indexOf(surface)+1);
 assert.equal(id('comparisonLink').attrs.href,'#comparisonPanel');
 assert.equal(comparison.name,'details');assert(!('open' in comparison.attrs));
 for(const key of ['phaseLegend','elevation','routePosition','phaseFocus'])assert(ancestor(id(key),n=>n===workout));
 const tools=id('agentTools'),glass=id('routeActions');
 assert.equal(tools.parent,comparison.parent);
 assert.equal(comparison.parent.children.indexOf(tools),comparison.parent.children.indexOf(comparison)+1);
 assert.equal(id('peer-compare').parent,id('assistant').parent);
 assert.equal(id('assistant').parent,id('execution-trace').parent);
 assert(ancestor(id('assistant'),n=>n===tools));
 assert.deepEqual(glass.children,[id('inspectWorkout'),id('download')]);
 assert(id('peerConsent')&&id('agent-app')&&id('execution-trace'));
});
