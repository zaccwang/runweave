import {fetchForecast,sampleForecast,findWindows,formatTime,clothing,formatRetrieved,forecastDates} from './weather.mjs';
import {parseCSV,parseGPX,mergeActivities,summarize,demoActivities} from './history.mjs';
import {request,setWeatherWindow,chooseWindRoute,fitWorkout,getRegionId,loadExampleWorkout} from './app.mjs';
import {getRegion} from './regions.mjs';
import {compactWindowLabel} from './ui-presentation.mjs';
const $=id=>document.getElementById(id);
let weatherEpoch=0;
const changed=()=>window.dispatchEvent(new Event('runweave-context-change'));
let forecast=null,active=null,records=[],demo=false,windowsExpanded=false;
function updateWindowVisibility(){
 const holder=$('windows'),cards=[...holder.querySelectorAll('button')],toggle=$('weatherToggle');
 // CSS uses the same visibility state as the controls: one horizontal
 // selected card, or the expanded grid of available windows.
 holder.dataset.expanded=String(windowsExpanded);
 const chosen=cards.find(card=>card.classList.contains('chosen'))||cards[0];
 cards.forEach(card=>{card.hidden=!windowsExpanded&&card!==chosen;});
 toggle.hidden=cards.length<=1;
 toggle.setAttribute('aria-expanded',String(windowsExpanded));
 toggle.textContent=windowsExpanded?'Hide other start times':'Other start times ('+Math.max(0,cards.length-1)+')';
}
$('weatherToggle').onclick=()=>{windowsExpanded=!windowsExpanded;updateWindowVisibility();};

function weatherRender(){
 const holder=$('windows');holder.replaceChildren();active=null;windowsExpanded=false;updateWindowVisibility();setWeatherWindow(null);$('windPick').disabled=true;
 $('weatherSourceDetail').hidden=true;$('weatherSourceDetail').textContent='';
 $('weatherSelection').hidden=true;$('weatherSelection').textContent='';
 $('clothing').textContent='Clothing guidance appears after choosing a window.';changed();
 const range=$('weatherRange').value,now=Date.now(),regionId=getRegionId(),dates=forecastDates(now,regionId);
 const dayText=range==='today'?'Today ('+dates.today+')':range==='tomorrow'?'Tomorrow ('+dates.tomorrow+')':'Next 48 hours';
 const available=forecast&&forecast.regionId===regionId;
 $('weatherPanel').dataset.forecastState=available?'ready':'empty';
 if(!available)return;
 try{
  const source=forecast.source;
  $('weatherSourceDetail').textContent=source+' · retrieved '+formatRetrieved(forecast.fetchedAt,regionId)+' · '+getRegion(regionId).name+' city grid only';$('weatherSourceDetail').hidden=false;
  const rows=findWindows(forecast,Number($('budget').value),now,range);
  if(!rows.length){
   $('weatherStatus').textContent=source+' · '+dayText+': no complete remaining forecast window for this budget. '+(range==='today'?'Try Tomorrow or adjust your time budget.':'Choose a different date or adjust your time budget.');
   $('clothing').textContent='No clothing guidance without a complete forecast.';return;
  }
  $('weatherStatus').textContent=source+' · '+dayText;
  rows.forEach((w,i)=>{
   const b=document.createElement('button');b.className='window-card';b.setAttribute('aria-pressed','false');
   b.dataset.startEpoch=String(w.start);b.dataset.endEpoch=String(w.end);b.dataset.localDate=w.localDate;
   const heading=document.createElement('div');heading.className='window-heading';
   const tag=document.createElement('small');tag.className='window-rank';tag.textContent=w.recommendation;
   const selected=document.createElement('small');selected.className='window-selected';selected.textContent='Selected';selected.hidden=true;
   heading.append(tag,selected);
   const title=document.createElement('strong');title.className='window-time';title.textContent=compactWindowLabel(w.start,w.end,getRegion(regionId).timezone);
   const metrics=document.createElement('div');metrics.className='window-metrics';
   const low=Math.round(w.apparent),high=Math.round(w.warm);
   for(const [label,value,glyph] of [['Feels like',(low===high?String(low):low+'–'+high)+'°C',''],['Max rain chance',w.rain+'%','☂'],['Max gust',Math.round(w.gust)+' km/h','≋']]){
    const cell=document.createElement('div'),number=document.createElement('b'),key=document.createElement('small');
    number.textContent=value;
    if(glyph){const icon=document.createElement('span');icon.className='weather-glyph';icon.textContent=glyph;icon.setAttribute('aria-hidden','true');key.append(icon);}
    key.append(document.createTextNode(label));cell.append(number,key);metrics.append(cell);
   }
   const notes=document.createElement('small');notes.className='window-daylight';
   const dayIcon=document.createElement('span');dayIcon.className='weather-glyph';dayIcon.textContent=w.daylight?'☼':'☾';dayIcon.setAttribute('aria-hidden','true');
   notes.append(dayIcon,document.createTextNode(w.daylight?'Daylight throughout':'Partly or wholly dark'));
   b.append(heading,title,metrics,notes);
   if(w.severe){const warning=document.createElement('span');warning.className='window-warning';warning.textContent=w.reasons.at(-1);b.append(warning);}
   b.onclick=()=>{
    if(w.start*1000<Date.now()){weatherRender();return;}
    holder.querySelectorAll('button').forEach(e=>{
     e.classList.toggle('chosen',e===b);e.setAttribute('aria-pressed',String(e===b));
     e.querySelector('.window-selected').hidden=e!==b;
    });
    active=w;updateWindowVisibility();
    const label=forecast.source+' · '+title.textContent;
    setWeatherWindow(w,label);
    $('weatherSelection').textContent='Headwind uses start-hour city wind · not a safety score.';
    $('weatherSelection').hidden=false;
    $('clothing').textContent=clothing(w);changed();
   };holder.append(b);
  });
  holder.querySelector('button').click();
 }catch(e){$('weatherPanel').dataset.forecastState='error';$('weatherStatus').textContent=e.message;$('clothing').textContent='No clothing guidance without a complete forecast.';}
}
function clearWeather(){
 weatherEpoch++;forecast=null;active=null;weatherRender();$('liveWeather').disabled=false;
 $('weatherStatus').textContent='Choose a live or sample forecast for '+getRegion(getRegionId()).name+'. Live needs consent.';
 $('clothing').textContent='Clothing guidance appears after choosing a window.';changed();
}
window.addEventListener('runweave-region-change',clearWeather);
$('liveWeather').onclick=async()=>{
 const r=getRegion(getRegionId());
 if(!window.confirm('Request '+r.name+' city-level forecast from Open-Meteo? Only fixed regional coordinates ('+r.weatherGrid.latitude+', '+r.weatherGrid.longitude+') and forecast options are sent. No route start or activity data.'))return;
 const epoch=++weatherEpoch;forecast=null;active=null;weatherRender();$('liveWeather').disabled=true;$('exampleNotice').hidden=true;$('weatherPanel').dataset.forecastState='loading';$('weatherStatus').textContent='Fetching '+r.name+' forecast…';
 try{const f=await fetchForecast(r.id);if(epoch!==weatherEpoch||r.id!==getRegionId())return;forecast=f;weatherRender();}
 catch(e){if(epoch!==weatherEpoch)return;forecast=null;weatherRender();$('weatherPanel').dataset.forecastState='error';$('weatherStatus').textContent='Live forecast unavailable. Choose the explicitly illustrative demo, or continue without weather.';$('clothing').textContent='Weather unknown.';}
 finally{if(epoch===weatherEpoch)$('liveWeather').disabled=false;}
};
function loadSampleWeather(){
 weatherEpoch++;$('liveWeather').disabled=false;forecast=sampleForecast(Date.now(),getRegionId());weatherRender();
}
$('demoWeather').onclick=()=>{$('exampleNotice').hidden=true;loadSampleWeather();};
$('windPick').onclick=chooseWindRoute;
$('budget').addEventListener('input',()=>{if(forecast)weatherRender()});
$('weatherRange').addEventListener('change',()=>{$('exampleNotice').hidden=true;if(forecast)weatherRender()});
function renderHistory(){
 const s=summarize(records),a=s.seven,b=s.twentyEight;
 $('historyStats').hidden=!records.length;$('timeHistory').hidden=!records.length;
 for(const [id,val] of [['km7',a.km.toFixed(1)],['km28',b.km.toFixed(1)],['run7',a.runs],['run28',b.runs]])$(id).textContent=val;
 $('historySummary').textContent=records.length?(demo?'Sample · ':'Local · ')+records.length+' runs':'Local only';
 $('historyStatus').textContent=records.length?(demo?'Illustrative activities':'Your imported activities')+' · '+records.length+' runs · '+s.asOf+' (Pacific time). Missing days are not evidence of rest.':'No activity file imported. No training load is inferred.';
 const cap=Number($('weeklyCap').value),r=request();let target=r.phases.reduce((x,p)=>x+p.minutes/p.pace,0);
 const line=$('loadHint');$('fitCap').disabled=!(records.length&&$('weeklyCap').value&&cap>0&&cap<=250&&Number.isFinite(target)&&target*1.05>Math.max(0,cap-a.km));
 if(!records.length||!$('weeklyCap').value||!(cap>0&&cap<=250)||!Number.isFinite(target)){line.textContent='Optional: enter your own 7-day distance cap to compare today’s planned route. No training prescription.';}
 else {const left=Math.max(0,cap-a.km);line.textContent='Remaining under your stated cap: '+left.toFixed(1)+' km. Planned '+target.toFixed(1)+' km '+(target>left?'exceeds that remaining cap; consider adjusting the workout.':target*1.05>left?'is within the cap, but some routes may exceed it.':'is within that cap.')+' This is arithmetic, not a readiness or injury assessment.';}
 $('timeHistory').textContent='7 days: '+Math.round(a.minutes)+' known minutes'+(a.unknownDuration?' · '+a.unknownDuration+' missing duration':'')+(a.meanRpe!==null?' · mean reported RPE '+a.meanRpe.toFixed(1):'')+'; 28 days: '+Math.round(b.minutes)+' known minutes'+(b.unknownDuration?' · '+b.unknownDuration+' missing duration':'')+'.';
}
$('historyFiles').onchange=async()=>{
 let items=[];
 try{
  for(const file of $('historyFiles').files){if(file.size>20*1024*1024)throw Error('File exceeds 20 MB.');const text=await file.text();items.push(...(/\.gpx$/i.test(file.name)?parseGPX(text):/\.csv$/i.test(file.name)?parseCSV(text):(()=>{throw Error('Choose CSV or GPX');})()));}
  if(!items.length)throw Error('No activities found.');
  records=mergeActivities(demo?[]:records,items);demo=false;renderHistory();
 }catch(e){$('historyStatus').textContent='Import refused: '+e.message+' Existing activities were unchanged.';}
 finally{$('historyFiles').value='';}
};
$('demoHistory').onclick=()=>{if(records.length&&!demo&&!confirm('Replace current in-memory activities with illustrative sample?'))return;records=demoActivities();demo=true;renderHistory();};
$('clearHistory').onclick=()=>{records=[];demo=false;$('weeklyCap').value='';renderHistory();};
$('weeklyCap').oninput=renderHistory;
$('fitCap').onclick=()=>{const left=Math.max(0,Number($('weeklyCap').value)-summarize(records).seven.km),a=fitWorkout(left);renderHistory();if(!a.ok)$('loadHint').textContent=a.reason+' No workout changed.';else if(a.changed)$('loadHint').append(' Workout scaled with 5% route tolerance; generate a new loop.');};

document.querySelector('.controls').addEventListener('input',renderHistory);
document.querySelector('.controls').addEventListener('click',()=>queueMicrotask(renderHistory));
renderHistory();
// One guided example using real local routing and explicitly illustrative weather.
// It does not import/replace/clear activities, call peers, or connect to an AI provider.
const exampleButton=$('tryExample');
exampleButton.disabled=false;
exampleButton.onclick=async()=>{
 exampleButton.disabled=true;exampleButton.setAttribute('aria-busy','true');
 // Scroll immediately on the explicit click, not after asynchronous routing.
 // Honor reduced motion; focus the planner without causing a second jump.
 const planner=$('planner');
 planner.focus({preventScroll:true});
 planner.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 try{
  const loaded=await loadExampleWorkout();
  if(!loaded)return;
  $('weatherRange').value='tomorrow';loadSampleWeather();renderHistory();
  $('exampleNotice').textContent=active?'Bellevue sample · illustrative forecast for tomorrow; local history unchanged.':'Bellevue sample · illustrative forecast has no complete window; local route planning still works.';
  $('exampleNotice').hidden=false;
 }finally{exampleButton.disabled=false;exampleButton.removeAttribute('aria-busy');}
};
export function getWeatherContext(){
 if(!forecast||!active||forecast.regionId!==getRegionId())return {ok:false,regionId:getRegionId(),reason:'No selected forecast. Use the weather panel first.'};
 return {ok:true,source:forecast.source,illustrative:forecast.demo,fetchedAt:forecast.fetchedAt,window:{...active,scoreMeaning:'Raw relative penalty, lower is better. Not a 0–10 comfort or safety score.',label:formatTime(active.start,forecast.regionId)+' – '+formatTime(active.end,forecast.regionId)},clothing:clothing(active),regionId:forecast.regionId,timezone:forecast.timezone,region:getRegion(forecast.regionId).name+' city grid'};
}
