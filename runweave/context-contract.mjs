// Pure, allowlisted page-context projection. No GPX/CSV, training history, RPE,
// weekly cap, coordinates, graph node, route geometry or route summaries.
import {getRegion,DEFAULT_REGION} from './regions.mjs';
import {formatPace} from './route-contract.mjs';
const rounded=(v,n=3)=>Number.isFinite(v)?+v.toFixed(n):null;
export function contextSnapshot(plan,weather,now=Date.now()){
 const region=getRegion(plan?.regionId??DEFAULT_REGION);
 const goodPlan=plan?.ok===true&&Array.isArray(plan.phases)&&Number.isFinite(plan.budget)&&Number.isFinite(plan.targetKm);
 const workout=goodPlan?{status:'ready',mode:plan.mode,budgetMinutes:rounded(plan.budget),plannedMovingMinutes:rounded(plan.phases.reduce((sum,p)=>sum+p.minutes,0)),
  targetKm:rounded(plan.targetKm),phases:plan.phases.map(p=>({kind:p.kind==='work'?'work':'easy',minutes:rounded(p.minutes),pace:formatPace(p.pace*60),paceSeconds:Math.round(p.pace*60)}))}:
  {status:'needs_input',reason:'Enter valid workout phases and a sufficient time budget on the page.'};
 let forecast={status:'missing',regionId:region.id,region:region.name+' city grid',timezone:region.timezone,source:null,reason:'No selected weather window; use the weather panel.'};
 if(weather?.ok===true&&(weather.regionId??DEFAULT_REGION)===region.id&&weather.window&&Number.isFinite(weather.window.start)&&Number.isFinite(weather.window.end)){
  const w=weather.window, fetched=Date.parse(weather.fetchedAt);
  const stale=w.start*1000<now||!Number.isFinite(fetched)||now-fetched>3*3600000;
  forecast={status:stale?'stale':weather.illustrative?'illustrative':'forecast',source:weather.illustrative?'Illustrative forecast (not live)':'Open-Meteo forecast',
   illustrative:!!weather.illustrative,fetchedAt:weather.fetchedAt,regionId:region.id,region:region.name+' city grid',timezone:region.timezone,
   window:{startEpochSeconds:w.start,endEpochSeconds:w.end,label:w.label,apparentMinC:rounded(w.apparent,1),apparentMaxC:rounded(w.warm,1),
    maxPrecipitationProbabilityPercent:rounded(w.rain,1),maxGustKmh:rounded(w.gust,1),daylightThroughout:!!w.daylight,
    severeWeatherCodeFlag:!!w.severe,relativePenalty:rounded(w.score,2),scoreMeaning:'Lower relative penalty is preferred. Not a safety or comfort score.'},
   ...(stale?{reason:'Selected window has begun or forecast retrieval is over three hours old; refresh the weather panel.'}:{clothing:weather.clothing})};
 }
 return {ok:true,schema:'runweave.workout-context.v1',regionId:region.id,region:region.name,capturedAt:new Date(now).toISOString(),workout,weather:forecast,privacy:'User-entered workout and selected city weather only. No history, exact start, personal records or credentials.',limitations:'Moving time excludes delays. Forecast is not a safety guarantee; no medical or readiness inference.'};
}
