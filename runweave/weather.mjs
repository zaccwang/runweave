// City-level forecast only. No coordinates from map or GPX are accepted.
import {getRegion,DEFAULT_REGION} from './regions.mjs';
export function weatherRegion(id=DEFAULT_REGION){const r=getRegion(id);return {...r.weatherGrid,timezone:r.timezone};}
export const WEATHER_REGION=weatherRegion(); // legacy tests
const fields=['temperature_2m','apparent_temperature','precipitation_probability','wind_speed_10m','wind_direction_10m','wind_gusts_10m','weather_code'];
export function forecastURL(regionId=DEFAULT_REGION){
 const params=new URLSearchParams({...weatherRegion(regionId),hourly:fields.join(','),daily:'sunrise,sunset',forecast_days:'3',timeformat:'unixtime',wind_speed_unit:'kmh'});
 return 'https://api.open-meteo.com/v1/forecast?'+params;
}
export async function fetchForecast(regionId=DEFAULT_REGION){
 const r=getRegion(regionId);
 const response=await fetch(forecastURL(r.id),{signal:AbortSignal.timeout(12000),credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('Forecast HTTP '+response.status);
 return {raw:await response.json(),regionId:r.id,timezone:r.timezone,source:'Open-Meteo forecast',fetchedAt:new Date().toISOString(),demo:false};
}
export function sampleForecast(now=Date.now(),regionId=DEFAULT_REGION){
 const r=getRegion(regionId),base=Math.floor(now/3600000)*3600-86400;
 const times=Array.from({length:96},(_,i)=>base+i*3600);
 const hourly={time:times};
 for(const f of fields)hourly[f]=times.map((_,i)=>({temperature_2m:8+Math.sin(i/3)*3,apparent_temperature:5+Math.sin(i/3)*3,precipitation_probability:i%24<5?85:15,wind_speed_10m:i%24<5?22:10,wind_direction_10m:210,wind_gusts_10m:i%24<5?34:18,weather_code:i%24<5?61:3})[f]);
 // Demo daylight is a fixed approximate local 08:00–16:00, not actual solar data.
 const hour=new Intl.DateTimeFormat('en-CA',{timeZone:r.timezone,hour:'numeric',hourCycle:'h23'});
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:r.timezone,year:'numeric',month:'2-digit',day:'2-digit'});
 const map=new Map();for(const t of times){const d=day.format(t*1000),h=Number(hour.format(t*1000));if(!map.has(d))map.set(d,{});if(h===8)map.get(d).sunrise=t;if(h===16)map.get(d).sunset=t;}
 const complete=[...map.values()].filter(x=>x.sunrise!==undefined&&x.sunset!==undefined);
 return {raw:{hourly,daily:{sunrise:complete.map(x=>x.sunrise),sunset:complete.map(x=>x.sunset)}},regionId:r.id,timezone:r.timezone,source:'Illustrative forecast (not live)',fetchedAt:new Date(now).toISOString(),demo:true};
}
export function formatTime(epoch,regionId=DEFAULT_REGION){return new Intl.DateTimeFormat('en-US',{timeZone:getRegion(regionId).timezone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(epoch*1000);}
export function formatRetrieved(date,regionId=DEFAULT_REGION){return new Intl.DateTimeFormat('en-US',{timeZone:getRegion(regionId).timezone,dateStyle:'medium',timeStyle:'long'}).format(new Date(date));}
// Calendar date in the selected running area's timezone, not the browser's timezone.
export function localDayKey(epoch,regionId=DEFAULT_REGION){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:getRegion(regionId).timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(epoch*1000);
 const get=type=>parts.find(p=>p.type===type).value;
 return get('year')+'-'+get('month')+'-'+get('day');
}
export function forecastDates(now=Date.now(),regionId=DEFAULT_REGION){
 const today=localDayKey(now/1000,regionId);
 // Add a civil calendar day, not 24 hours to a local timestamp (DST).
 const tomorrow=new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 return {today,tomorrow};
}
export function findWindows(forecast,minutes,now=Date.now(),range='today'){
 if(!Number.isFinite(minutes)||minutes<1||minutes>480)throw Error('Enter a valid time budget first.');
 if(!Number.isFinite(now)||!['today','tomorrow','next48'].includes(range))throw Error('Invalid forecast time range.');
 const {hourly:h,daily:d}=forecast.raw; if(!h?.time?.length||!d?.sunrise||!d?.sunset)throw Error('Incomplete forecast.');
 const regionId=forecast.regionId??DEFAULT_REGION, dates=forecastDates(now,regionId);
 // The next quarter-hour is a proposed departure, not a 15-minute weather forecast.
 // Every intersecting hourly bin must be present, including the current hour.
 const first=Math.floor(now/900000)*900+900, duration=minutes*60;
 const rows=[];
 for(let i=0;i<h.time.length;i++){
  const base=h.time[i];
  if(!Number.isFinite(base))continue;
  for(let offset=0;offset<3600;offset+=900){
   const start=base+offset,end=start+duration;
   if(start<first)continue;
   const localDate=localDayKey(start,regionId);
   if(range==='next48' ? end>now/1000+48*3600 : localDate!==dates[range])continue;
   // Half-open [start,end): do not include an hour that starts exactly at end.
   const n=Math.ceil((offset+duration)/3600),ids=Array.from({length:n},(_,j)=>i+j);
   if(i+n>h.time.length||ids.some((k,j)=>h.time[k]!==base+j*3600||fields.some(f=>!Number.isFinite(h[f]?.[k]))))continue;
   const min=f=>Math.min(...ids.map(k=>h[f][k])),max=f=>Math.max(...ids.map(k=>h[f][k]));
   const apparent=min('apparent_temperature'),warm=max('apparent_temperature'),rain=max('precipitation_probability'),gust=max('wind_gusts_10m');
   const daylight=d.sunrise.some((s,j)=>Number.isFinite(s)&&Number.isFinite(d.sunset[j])&&start>=s&&end<=d.sunset[j]);
   const severe=ids.some(k=>h.weather_code[k]>=95||[56,57,66,67,71,73,75,77,85,86].includes(h.weather_code[k]));
   const score=rain*.35+gust*.55+Math.max(0,5-apparent)*2+Math.max(0,warm-20)*2+(daylight?0:25)+(severe?1000:0);
   const reasons=[daylight?'Daylight throughout':'Partly or wholly dark',rain+'% max precipitation probability',Math.round(gust)+' km/h max gust'];
   if(severe)reasons.push('Thunderstorm, ice or snow code — consider indoor alternatives');
   rows.push({start,end,localDate,apparent,warm,rain,gust,daylight,severe,score,reasons,wind:h.wind_speed_10m[i],direction:h.wind_direction_10m[i]});
  }
 }
 if(!rows.length)return [];
 const earliest=rows.reduce((a,b)=>a.start<=b.start?a:b);
 const ranked=rows.sort((a,b)=>a.score-b.score||a.start-b.start);
 // For today/next 48 hours, keep the best-ranked and earliest complete
 // departure. For tomorrow, avoid forcing a midnight departure into the list;
 // simply show best-ranked alternatives. Spread alternatives by at least an
 // hour rather than filling the list with adjacent 15-minute duplicates.
 const selected=[ranked[0]];
 if(range!=='tomorrow'&&earliest!==ranked[0])selected.push(earliest);
 for(const row of ranked){
  if(selected.length>=3)break;
  if(selected.every(x=>Math.abs(x.start-row.start)>=3600))selected.push(row);
 }
 // Near midnight or missing data may leave fewer than three distinct windows.
 return selected.map((w,i)=>({...w,recommendation:i===0?(w===earliest?'Best-ranked · earliest start':'Best-ranked'):w===earliest?'Earliest start':'Alternative'}));
}
export function clothing(w){
 let a=w.apparent<5?'Long sleeves and a removable warm layer':w.apparent<12?'Light long sleeve or removable layer':'Light breathable top';
 if(w.rain>=40||w.gust>=25)a+='; consider a wind/rain shell';
 if(!w.daylight)a+='; use visibility gear';
 return a+'. Adjust to your comfort; forecasts are not safety guarantees.';
}
// Distance-weighted projected headwind during work (all phases if easy). Uses snapshot wind at start.
export function workHeadwind(route,g,w){
 let total=0,sum=0;const work=route.phases.filter(p=>p.kind==='work'),phases=work.length?work:route.phases;
 const rad=w.direction*Math.PI/180, east=Math.sin(rad),north=Math.cos(rad);
 for(let i=1;i<route.nodes.length;i++){
  const a=route.nodes[i-1],b=route.nodes[i],dx=g.x[b]-g.x[a],dy=g.y[b]-g.y[a],norm=Math.hypot(dx,dy);
  if(!norm)continue;
  const len=phases.reduce((s,p)=>s+Math.max(0,Math.min(p.to,route.cumulative[i])-Math.max(p.from,route.cumulative[i-1])),0);
  sum+=len*w.wind*Math.max(0,(dx*east+dy*north)/norm);total+=len;
 }
 return total?sum/total:0;
}
