import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sampleForecast,findWindows,forecastDates,localDayKey,formatTime} from '../runweave/weather.mjs';
const snapshot=JSON.parse(readFileSync(new URL('./open-meteo-response.json',import.meta.url)));
const now=Date.parse('2026-12-27T20:42:47Z'); // Sunday 12:42 PST
const forecast={raw:snapshot,regionId:'bellevue'};

test('recorded API forecast has today and tomorrow windows even when tomorrow scores better',()=>{
 const today=findWindows(forecast,45,now),tomorrow=findWindows(forecast,45,now,'tomorrow');
 assert(today.length>0);assert(tomorrow.length>0);
 assert(today.every(w=>w.localDate==='2026-12-27'));
 assert(tomorrow.every(w=>w.localDate==='2026-12-28'));
 assert(tomorrow[0].score<today[0].score);
 assert(today.some(w=>w.start===Date.parse('2026-12-27T20:45:00Z')/1000));
 assert(today.some(w=>w.recommendation.includes('earliest')||w.recommendation.includes('Earliest')));
 console.log('Recorded forecast today',today.map(w=>[formatTime(w.start),w.score.toFixed(2)]));
 console.log('Recorded forecast tomorrow',tomorrow.map(w=>[formatTime(w.start),w.score.toFixed(2)]));
});
test('day selection is destination-local across midnight and daylight-saving transitions',()=>{
 const instant=Date.parse('2026-12-28T06:30:00Z'); // Bellevue Sun 22:30, NY/Boston Mon 01:30
 assert.deepEqual(forecastDates(instant,'bellevue'),{today:'2026-12-27',tomorrow:'2026-12-28'});
 assert.deepEqual(forecastDates(instant,'new-york'),{today:'2026-12-28',tomorrow:'2026-12-29'});
 assert.deepEqual(forecastDates(instant,'boston'),{today:'2026-12-28',tomorrow:'2026-12-29'});
 for(const d of ['2027-03-14T07:30:00Z','2027-11-07T06:30:00Z']){
  const t=Date.parse(d),f=sampleForecast(t,'boston'),dates=forecastDates(t,'boston');
  const rows=findWindows(f,45,t,'tomorrow');
  assert(rows.length>0);assert(rows.every(w=>localDayKey(w.start,'boston')===dates.tomorrow));
  assert(rows.every(w=>w.end-w.start===2700));
 }
});
test('late-night today with no future departure reports empty (no silent date shift)',()=>{
 const t=Date.parse('2026-12-29T04:59:00Z'); // Boston 23:59
 const f=sampleForecast(t,'boston');
 assert.equal(findWindows(f,45,t,'today').length,0);
 const tomorrow=findWindows(f,45,t,'tomorrow');assert(tomorrow.length>0);
 assert(tomorrow.every(w=>w.localDate==='2026-12-29'));
});
test('near-term quarter-hour departure considers both crossed hourly forecast bins',()=>{
 const t=Date.parse('2026-12-27T20:43:00Z'),f=sampleForecast(t);
 const start=Math.floor(t/900000)*900+900,base=Math.floor(start/3600)*3600,i=f.raw.hourly.time.indexOf(base);
 f.raw.hourly.precipitation_probability[i]=10;f.raw.hourly.precipitation_probability[i+1]=92;
 f.raw.hourly.wind_gusts_10m[i]=4;f.raw.hourly.wind_gusts_10m[i+1]=70;f.raw.hourly.weather_code[i+1]=95;
 const w=findWindows(f,45,t).find(w=>w.start===start);
 assert(w);assert.equal(w.rain,92);assert.equal(w.gust,70);assert(w.severe);
 // Ending exactly on the hour does not require the next bin.
 const short=findWindows(f,15,t).find(w=>w.start===start);
 assert(short);assert.equal(short.rain,10);
 // Missing any intersected bin must exclude the corresponding candidate.
 f.raw.hourly.wind_speed_10m[i+1]=null;
 assert(!findWindows(f,45,t).some(w=>w.start===start));
});
test('48-hour view remains bounded and includes an earliest available option',()=>{
 const f=sampleForecast(now,'boston'),rows=findWindows(f,45,now,'next48');
 assert(rows.length>0&&rows.length<=3);
 assert(rows.every(w=>w.start>now/1000&&w.end<=now/1000+48*3600));
 assert(rows.some(w=>w.start===Math.floor(now/900000)*900+900));
});
test('incomplete today stays empty while tomorrow remains independently selectable',()=>{
 const f=sampleForecast(now);
 for(let i=0;i<f.raw.hourly.time.length;i++)if(localDayKey(f.raw.hourly.time[i])==='2026-12-27')f.raw.hourly.apparent_temperature[i]=null;
 assert.equal(findWindows(f,45,now,'today').length,0);
 assert(findWindows(f,45,now,'tomorrow').length>0);
});
