import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Phase 2.5: actual demo module mounts, renders and stays isolated with DOM/canvas test doubles',async()=>{
 const calls=new Map(),queue=new Map();let id=0,intersection,resize,rootMargin;
 const context=new Proxy({},{
  get:(o,k)=>o[k]??((...args)=>{calls.set(k,(calls.get(k)||0)+1);for(const n of args)if(typeof n==='number')assert(Number.isFinite(n));}),
  set:(o,k,v)=>(o[k]=v,true)
 });
 class Element extends EventTarget{
  constructor(){super();this.children=[];this.dataset={};this.style={};this.attributes={};this.hidden=false;this.textContent='';this.clientWidth=260;this.clientHeight=160;}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(k,v){this.attributes[k]=v;}
  getContext(){return context;}
  getBoundingClientRect(){return {top:40,bottom:350};}
  click(){this.dispatchEvent(new Event('click'));}
 }
 const html=readFileSync(new URL('../runweave/index.html',import.meta.url),'utf8');
 const nodes=new Map([...html.matchAll(/id="(demo\w+)"/g)].map(m=>[m[1],new Element()]));
 const get=id=>{assert(nodes.has(id),'demo must not access planner control: '+id);return nodes.get(id);};
 const slot=get('demoSlot');slot.hidden=true;
 Object.assign(get('demoMap'),{clientWidth:630,clientHeight:308});
 Object.assign(get('demoElevation'),{clientWidth:405,clientHeight:110});
 const buttons=Array.from({length:3},()=>new Element());
 slot.querySelectorAll=s=>{assert.equal(s,'[data-demo-stage]');return buttons;};
 const header=new Element();header.getBoundingClientRect=()=>({top:0,bottom:62});
 const doc=Object.assign(new EventTarget(),{hidden:false,getElementById:get,createElement:()=>new Element(),querySelector:s=>{assert.equal(s,'.site-header');return header;}});
 const reduced=Object.assign(new EventTarget(),{matches:false});
 const IO=class {constructor(cb,options){intersection=cb;rootMargin=options.rootMargin}observe(n){assert.equal(n,slot)}disconnect(){}};
 const RO=class {constructor(cb){resize=cb}observe(n){assert(n===slot||n===get('demoMap')||n===header)}};
 const win=Object.assign(new EventTarget(),{innerHeight:900,devicePixelRatio:1,matchMedia:()=>reduced,IntersectionObserver:IO,ResizeObserver:RO});
 const block=()=>{throw Error('Unexpected external or persistent access')};
 const globals={document:doc,window:win,IntersectionObserver:IO,ResizeObserver:RO,requestAnimationFrame:fn=>{queue.set(++id,fn);return id},cancelAnimationFrame:id=>queue.delete(id),fetch:block,Worker:block};
 const saved=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,v] of Object.entries(globals))Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
 try{
  await import('../runweave/product-demo.mjs');
  assert.equal(slot.hidden,false);assert.equal(slot.dataset.stage,'0');assert.equal(slot.dataset.running,'true');
  assert.equal(rootMargin,'-62px 0px 0px 0px');
  assert.equal(get('demoPlanPhases').children.length,3);assert.equal(get('demoCandidates').children.length,3);
  assert.equal(get('demoPhaseBar').children.length,3);assert.match(get('demoTarget').textContent,/7\.01 km/);
  assert(calls.get('drawImage')>0);
  const frame=t=>{assert.equal(queue.size,1);const [id,fn]=queue.entries().next().value;queue.delete(id);fn(t);};
  frame(100);frame(3200);assert.equal(slot.dataset.stage,'1');
  assert.equal(buttons[1].attributes['aria-pressed'],'true');
  buttons[2].click();assert.equal(slot.dataset.stage,'2');assert.equal(slot.dataset.playing,'false');
  assert.equal(get('demoInspect').hidden,false);assert.equal(get('demoCompare').hidden,true);
  assert.match(get('demoCurrentPhase').textContent,/2\./);assert(calls.get('fillText')>0);assert.equal(queue.size,0);
  // Exercise the real renderer at desktop and mobile canvas sizes.
  assert.equal(get('demoMap').width,630);assert.equal(get('demoMap').height,308);
  assert.equal(get('demoElevation').height,110);
  Object.assign(get('demoMap'),{clientWidth:250,clientHeight:180});
  Object.assign(get('demoElevation'),{clientWidth:218,clientHeight:91});
  header.getBoundingClientRect=()=>({top:0,bottom:92});
  resize();assert.equal(rootMargin,'-92px 0px 0px 0px');assert.equal(get('demoMap').width,250);assert.equal(get('demoMap').height,180);
  assert.equal(get('demoElevation').height,91);
  get('demoPlay').click();assert.equal(queue.size,1);
  // A visible-under-the-nav demo is actually occluded by the sticky header.
  slot.getBoundingClientRect=()=>({top:-300,bottom:80});resize();
  assert.equal(queue.size,0);assert.equal(slot.dataset.running,'false');
  slot.getBoundingClientRect=()=>({top:120,bottom:500});resize();
  assert.equal(queue.size,1);
  intersection([{isIntersecting:false}]);assert.equal(queue.size,0);assert.equal(slot.dataset.running,'false');
  intersection([{isIntersecting:true}]);assert.equal(queue.size,1);
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));assert.equal(queue.size,0);
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));assert.equal(queue.size,1);
  win.dispatchEvent(new Event('pagehide'));assert.equal(queue.size,0);
  win.dispatchEvent(new Event('pageshow'));assert.equal(queue.size,1);
  reduced.dispatchEvent(Object.assign(new Event('change'),{matches:true}));assert.equal(queue.size,0);
  assert.equal(slot.dataset.stage,'2');assert.equal(get('demoPlay').textContent,'Play');
 }finally{
  for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
 }
});
