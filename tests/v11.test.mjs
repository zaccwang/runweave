import test,{after} from 'node:test';import assert from 'node:assert/strict';
import {Worker as Thread} from 'node:worker_threads';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {REGIONS,getRegion} from '../runweave/regions.mjs';
import {compilePublic,validatePublicRequest,summarizeComputed} from '../runweave/route-contract.mjs';
import {decodeGraph,generate} from '../runweave/engine.mjs';
import {latLon,validateGraph,validateMeta} from '../runweave/region-loader.mjs';
import {forecastURL,formatTime,sampleForecast,findWindows} from '../runweave/weather.mjs';
import {contextSnapshot} from '../runweave/context-contract.mjs';
import {parseSimpleRequest,checkSimpleRequest,addTrace,traceRows,exportTrace,clearTrace} from '../runweave/trace-store.mjs';
const root=new URL('../',import.meta.url),raw=async(site,url)=>readFile(new URL(site+'/'+url,root));
const expected={bellevue:12,'new-york':13,boston:12};const request=(region,id=expected[region])=>({regionId:region,mode:'easy',publicStartId:id,budget:35,phases:[{kind:'easy',minutes:35,pace:'6:40'}]});
const threads=[];
after(()=>Promise.all(threads.map(t=>t.terminate())));
test('all canonical uploaded pack hashes, site copies, public IDs and coordinate inverses',async()=>{
 for(const r of REGIONS){
  const bin=await raw('runweave',r.binary),metaBytes=await raw('runweave',r.meta),buf=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength);
  assert.equal(createHash('sha256').update(bin).digest('hex'),r.graphSHA256);assert(bin.equals(await raw('routeweave',r.binary)));assert(metaBytes.equals(await raw('routeweave',r.meta)));
  const m=await validateMeta(r.id,metaBytes);const g=await validateGraph(r.id,m,buf);const o=m.testOrigins.find(x=>x.id===expected[r.id]),p=latLon(m,g.x[o.node],g.y[o.node]);
  assert(Math.abs(o.lat-p.lat)<.00002&&Math.abs(o.lon-p.lon)<.00002);assert.equal(g.x.length,r.nodes);
  const {input,requested,publicStartId}=compilePublic(request(r.id),m),receipt=summarizeComputed(generate(g,input),input,{requested,publicStartId});
  assert.equal(receipt.regionId,r.id);assert.equal(receipt.graphVersion,r.graphVersion);assert.equal(receipt.routeCount,3);assert.equal(receipt.targetKm,5.25);
  console.log(r.id,receipt.routes.map(x=>x.km),p);
 }
});
test('unknown regions, nonmatching public ID, mismatched metadata/hash reject',async()=>{
 assert.throws(()=>validatePublicRequest(request('mars',12)));
 assert.throws(()=>validatePublicRequest(request('new-york',12)));
 assert.doesNotThrow(()=>validatePublicRequest(request('boston',12)));
 const r=getRegion('new-york'),mb=await raw('runweave',r.meta),m=JSON.parse(mb);
 assert.throws(()=>compilePublic(request('boston'),m),/Wrong region/);
 await assert.rejects(validateMeta('boston',mb),/version mismatch/);
 await assert.rejects(validateGraph('boston',m,new ArrayBuffer(0)),/version mismatch/);
});
test('actual site service loads one region on demand, switches worker, returns region-versioned public and private map receipts',async()=>{
 let files=[];globalThis.fetch=async u=>{files.push(new URL(u).pathname);return new Response(await readFile(new URL(u)));};
 globalThis.Worker=class{
  constructor(url){const t=new Thread(new URL('./node-worker-adapter.mjs',import.meta.url),{workerData:{url:url.href}});this.thread=t;threads.push(t);t.on('message',data=>this.onmessage?.({data}));t.on('error',e=>this.onerror?.(e));}
  postMessage(data){this.thread.postMessage(data);}terminate(){this.thread.terminate();}
 };
 const s=await import('../routeweave/route-service.mjs');
 assert.equal((await s.getCoverage({regionId:'earth'})).ok,false);assert.equal(files.length,0);
 assert.equal((await s.solvePublic(request('new-york',12))).code,'INVALID_REQUEST');assert.equal(files.length,0);
 const c=await s.getCoverage({regionId:'new-york'});assert.equal(c.regionId,'new-york');assert.equal(c.regions.length,3);assert(files.every(x=>x.includes('/new-york/')));
 for(const id of ['new-york','boston','bellevue','new-york']){
  const out=await s.solvePublic(request(id));assert.equal(out.ok,true,JSON.stringify(out));assert.equal(out.regionId,id);assert.equal(out.graphVersion,getRegion(id).graphVersion);assert.equal(out.routeCount,3);
 }
 const region=getRegion('boston'),co=await s.getCoverage({regionId:region.id}),start=co.publicStarts.find(x=>x.id===12).node;
 const payload={regionId:region.id,graphVersion:region.graphVersion,mode:'easy',start,budget:35,detail:'geometry',phases:[{name:'Phase 1',kind:'easy',minutes:35,pace:6+2/3}]};
 assert.equal((await s.solveMap({...payload,graphVersion:getRegion().graphVersion})).ok,false);
 assert.equal((await s.solveMap({...payload,regionId:'new-york'})).ok,false);
 const out=await s.solveMap(payload);assert.equal(out.ok,true);assert.equal(out.summary.regionId,'boston');assert.equal(out.result.start,start);assert.equal(out.result.routes.length,3);
 console.log('service switched New York → Boston → Bellevue → New York → Boston'); 
});
test('weather region uses fixed city grid + timezone including DST, mismatch cannot leak previous city data',()=>{
 const date=Date.parse('2027-07-01T20:00:00Z'),epoch=date/1000;
 for(const id of ['bellevue','new-york','boston']){
  const r=getRegion(id),u=new URL(forecastURL(id));assert.equal(u.searchParams.get('latitude'),String(r.weatherGrid.latitude));assert.equal(u.searchParams.get('longitude'),String(r.weatherGrid.longitude));assert.equal(u.searchParams.get('timezone'),r.timezone);
  const sample=sampleForecast(date,id);assert.equal(sample.regionId,id);assert.equal(findWindows(sample,45,date).length,3);
 }
 assert.match(formatTime(epoch,'bellevue'),/1:00 PM PDT/);assert.match(formatTime(epoch,'boston'),/4:00 PM EDT/);
 const x=contextSnapshot({regionId:'boston',ok:true,mode:'tempo',budget:45,targetKm:7.01,phases:[{kind:'work',minutes:40,pace:5.7}],history:'PRIVATE_SENTINEL'},
 {regionId:'new-york',ok:true,fetchedAt:new Date(date).toISOString(),window:{start:epoch+3600,end:epoch+6300}},date);
 assert.equal(x.weather.status,'missing');assert.equal(x.regionId,'boston');assert(!JSON.stringify(x).includes('PRIVATE_SENTINEL'));
});
test('explicit regional request guard rejects silently using default city',()=>{
 const x=parseSimpleRequest('Ask RouteWeave for a 35-minute easy loop in New York at public start ID 13, pace 6:40/km.');
 assert.equal(x.regionId,'new-york');assert.match(checkSimpleRequest(x,request('boston',13)),/region/);assert.equal(checkSimpleRequest(x,request('new-york',13)),null);
});
test('authoritative context card displays actual receipt not incorrect model text and clears on region switch (DOM shim)',async()=>{
 class E{constructor(tag,txt=''){this.tag=tag;this._text=txt;this.children=[];this.hidden=false;}set textContent(t){this._text=String(t);this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent).join(' ');}append(...x){this.children.push(...x);}replaceChildren(...x){this._text='';this.children=x;}}
 const ids=Object.fromEntries(['traceEvents','traceLatest','traceContext','traceCount','traceDownload','traceClear','contextCard','regionSelect'].map(id=>[id,new E(id)]));ids.regionSelect.value='boston';
 globalThis.document={getElementById:id=>ids[id],createElement:tag=>new E(tag)};globalThis.window=new EventTarget();
 await import('../runweave/trace-panel.mjs');
 clearTrace();
 const now=Date.now(),start=Math.ceil(now/3600000)*3600;
 const receipt=contextSnapshot({regionId:'boston',ok:true,mode:'tempo',budget:45,targetKm:7.01,phases:[{kind:'work',minutes:40,pace:5.7}]},{ok:true,regionId:'boston',fetchedAt:new Date(now).toISOString(),window:{start,end:start+2700,label:'Actual 45-minute EDT window',apparent:6.5,warm:6.5,rain:23,gust:2.9,daylight:true,severe:false,score:9.64}},now);
 addTrace({kind:'action',action:'get_workout_context',status:'received',result:receipt});
 assert.equal(ids.contextCard.hidden,false);assert.match(ids.contextCard.textContent,/Actual 45-minute EDT window/);assert.match(ids.contextCard.textContent,/7.01 km/);
 addTrace({kind:'answer',answer:'wrong model date February 6, 2099; target 999 km',status:'received'});
 assert(!ids.contextCard.textContent.includes('2099'));assert(!ids.contextCard.textContent.includes('999 km'));assert.match(ids.contextCard.textContent,/Actual 45-minute EDT window/);
 assert(!JSON.stringify(exportTrace()).includes('Actual 45-minute EDT window'));
 ids.regionSelect.value='new-york';window.dispatchEvent(new Event('runweave-region-change'));assert(ids.contextCard.hidden);
 delete globalThis.document;delete globalThis.window;
});
