import test from 'node:test';import assert from 'node:assert/strict';
import {sampleForecast,findWindows,forecastURL,workHeadwind,clothing} from '../runweave/weather.mjs';
import {parseCSV,mergeActivities,summarize,demoActivities,dayKey} from '../runweave/history.mjs';
const now=Date.parse('2026-12-27T20:00:00Z');
test('CSV, 7/28 dates and duplicates',()=>{
 const r=parseCSV('date,distance_km,duration_min,rpe\n2026-12-21,4,24,6\n2026-12-20,8,48,5\n2026-11-29,9,54,5\n',now);
 const s=summarize(mergeActivities(r,r),now);assert.equal(s.seven.km,4);assert.equal(s.twentyEight.km,12);assert.equal(s.seven.meanRpe,6);
 assert.throws(()=>parseCSV('date,distance_km,duration_min\n2026-02-30,4,24',now));assert.throws(()=>parseCSV('date,distance_km,duration_min\n2026-12-28,4,24',now));assert.throws(()=>parseCSV('date,distance_km,duration_min\n2026-12-27,-4,24',now));
});
test('demo history is marked by caller; date arithmetic',()=>{assert.equal(summarize(demoActivities(now),now).seven.km,16);assert.equal(dayKey(now),'2026-12-27');});
test('city-only forecast parameters and future windows',()=>{
 const u=new URL(forecastURL());assert.equal(u.searchParams.get('latitude'),'47.6');assert.equal(u.searchParams.get('longitude'),'-122.2');
 const w=findWindows(sampleForecast(now),90,now);assert.equal(w.length,3);for(const a of w){assert(a.start>=now/1000);assert.equal(a.end-a.start,5400);assert.equal(a.severe,false);assert(clothing(a).includes('comfort'));}
});
test('missing data is not scored as good weather',()=>{const f=sampleForecast(now);f.raw.hourly.wind_speed_10m.fill(null);assert.equal(findWindows(f,45,now).length,0);});
test('headwind projection and work phase distance weighting',()=>{
 const g={x:[0,0,0],y:[0,100,0]},r={nodes:[0,1,2],cumulative:[0,100,200],phases:[{kind:'work',from:0,to:100},{kind:'easy',from:100,to:200}]};
 assert.equal(workHeadwind(r,g,{wind:10,direction:0}),10);assert.equal(workHeadwind(r,g,{wind:10,direction:180}),0);
});
test('actual Open-Meteo API response snapshot yields future windows',async()=>{
 const {readFileSync}=await import('node:fs');
 const raw=JSON.parse(readFileSync(new URL('./open-meteo-response.json',import.meta.url)));
 const out=findWindows({raw,source:'recorded Open-Meteo response'},45,Date.parse('2026-12-27T20:42:47Z'));
 assert.equal(out.length,3);assert(out.every(w=>Number.isFinite(w.wind)&&Number.isFinite(w.rain)));
});
