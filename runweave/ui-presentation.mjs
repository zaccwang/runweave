// UI-only presentation helpers. Do not rank, filter or mutate routes here.
const km = m => (m / 1000).toFixed(2) + ' km';
const metres = m => Math.round(m) + ' m';
export function describeMode(mode, workCount) {
  const scope = workCount ? 'work-phase' : 'whole-route';
  if (mode === 'easy') return 'Easy ranking balances estimated ascent per km, mapped signals, distance error and repeated edges; fewer focus signals break ties.';
  if (mode === 'hill') return 'Hill ranking favors ' + scope + ' ascent per km while penalizing mapped signals, distance error and repeated edges; fewer total mapped signals break ties.';
  const gap = workCount > 1 ? 'the sum of longest work-phase gaps' : 'longer gaps between mapped signals';
  return 'Tempo ranking prioritizes fewer ' + scope + ' mapped signals, then ' + gap + ' (100 m bands), total mapped signals, and distance/repeat/terrain trade-offs. Gaps are based on mapped signals, not guaranteed uninterrupted running.';
}
export function routePresentation(route, mode, headwind = null) {
  const workCount = route.phases.filter(p => p.kind === 'work').length;
  const gap = workCount > 1 ? 'Work gaps (sum)' : workCount ? 'Longest work gap' : 'Longest route gap';
  const focusLabel = workCount ? 'Work-phase signals' : 'Mapped signals';
  const primary = mode === 'hill'
    ? {value: metres(route.focusGain), label: workCount ? 'Work-phase ascent' : 'Estimated ascent'}
    : mode === 'easy'
      ? {value: String(route.signals), label:'Mapped signals'}
      : {value: String(route.focusSignals), label:focusLabel};
  const metrics = [
    ['Distance', km(route.length)],
    ['Moving time', route.estimatedMinutes.toFixed(1) + ' min'],
    ...(mode === 'hill' && !workCount ? [] : [['Estimated ascent', metres(route.gain)]]),
    ...(mode === 'hill' ? [[focusLabel, String(route.focusSignals)]] : []),
    ...(mode !== 'easy' && workCount ? [['All mapped signals', String(route.signals)]] : []),
    [gap, km(route.focusLongest)],
    ['Repeated edges', (route.repeat * 100).toFixed(1) + '%']
  ];
  if (Number.isFinite(headwind)) metrics.push([workCount ? 'Work headwind estimate' : 'Route headwind estimate', headwind.toFixed(1) + ' km/h']);
  return {primary, metrics, workCount};
}

// Rounded display values are also used for comparison emphasis so visually
// identical values never receive contradictory "best" highlights.
const rounded = (n, digits=0) => Number.isFinite(n) ? Number(n.toFixed(digits)) : null;
const fmt = (n, digits, unit='') => n===null ? '—' : n.toFixed(digits)+unit;
const signed = (n,digits,unit) => n===null?'—':(n>0?'+':'')+n.toFixed(digits)+unit;
export function comparisonRows(routes, mode, targetMetres, headwinds=[]) {
  if (!routes.length) return [];
  const work = routes[0].phases.filter(p=>p.kind==='work').length;
  const density = r => (r.focusMetres>0 ? r.focusGain/r.focusMetres*1000 : NaN);
  const totalDensity = r => r.length>0?r.gain/r.length*1000:NaN;
  const rows=[];
  const add=(label,values,{digits=0,unit='',prefer=null,showSign=false}={})=>{
    const ns=values.map(n=>rounded(n,digits));
    const known=ns.filter(n=>n!==null);
    const best=prefer&&known.length===routes.length&&new Set(known).size>1
      ? (prefer==='higher'?Math.max(...known):Math.min(...known)) : null;
    rows.push({label,preference:prefer,cells:ns.map(n=>({value:n===null?'—':showSign?signed(n,digits,unit):fmt(n,digits,unit),emphasized:best!==null&&n===best}))});
  };
  const map=f=>routes.map(f);
  const focusSignals=work?'Work-phase signals':'Mapped signals';
  const gap=work>1?'Work gaps (sum)':work?'Longest work gap':'Longest route gap';
  const focusAscent=work?'Work ascent / km':'Ascent / km';
  if(mode==='tempo'){
    add(focusSignals,map(r=>r.focusSignals),{prefer:'lower'});
    add(gap,map(r=>r.focusLongest/1000),{digits:2,unit:' km',prefer:'higher'});
  }else if(mode==='hill'){
    add(focusAscent,map(density),{digits:1,unit:' m/km',prefer:'higher'});
    add(focusSignals,map(r=>r.focusSignals),{prefer:'lower'});
  }else{
    add('Ascent / km',map(totalDensity),{digits:1,unit:' m/km',prefer:'lower'});
    add('Mapped signals',map(r=>r.signals),{prefer:'lower'});
  }
  if(mode!=='tempo')add(gap,map(r=>r.focusLongest/1000),{digits:2,unit:' km'});
  if(mode!=='easy'&&work)add('All mapped signals',map(r=>r.signals));
  add('Estimated ascent',map(r=>r.gain),{unit:' m'});
  if(mode==='hill'&&work)add('Work-phase ascent',map(r=>r.focusGain),{unit:' m'});
  add('Distance',map(r=>r.length/1000),{digits:2,unit:' km'});
  add('vs. target',map(r=>targetMetres>0?(r.length-targetMetres)/1000:NaN),{digits:2,unit:' km',showSign:true});
  add('Moving time',map(r=>r.estimatedMinutes),{digits:1,unit:' min'});
  add('Repeated edges',map(r=>r.repeat*100),{digits:1,unit:'%'});
  add('Max shared route',map(r=>r.overlap*100),{digits:1,unit:'%'});
  if(headwinds.some(Number.isFinite))add(work?'Work headwind estimate':'Route headwind estimate',routes.map((_,i)=>headwinds[i]),{digits:1,unit:' km/h',prefer:'lower'});
  return rows;
}

// Display samples are cyclic: the final endpoint of a closed loop has the
// first sample's elevation. Phase intervals are half-open except the finish.
export function inspectDistance(route, distance) {
  if(!route||!Number.isFinite(distance)||!(route.length>0)||!route.phases?.length)return null;
  const d=Math.max(0,Math.min(route.length,distance));
  let phaseIndex=route.phases.findIndex(p=>d>=p.from&&d<p.to);
  if(phaseIndex<0)phaseIndex=route.phases.length-1;
  const p=route.phases[phaseIndex];
  if(!(p.to>p.from)||!Number.isFinite(p.estimatedMinutes))return null;
  const elapsed=route.phases.slice(0,phaseIndex).reduce((sum,x)=>sum+x.estimatedMinutes,0)+p.estimatedMinutes*Math.max(0,Math.min(1,(d-p.from)/(p.to-p.from)));
  const data=route.elevation;
  let elevation=null;
  if(data?.length){
    const x=d/route.length*data.length,i=Math.floor(x),a=data[i%data.length],b=data[(i+1)%data.length];
    if(Number.isFinite(a)&&Number.isFinite(b))elevation=a+(x-i)*(b-a);
  }
  return {distance:d,phaseIndex,elapsed,elevation};
}
export function phasePresentation(p){
  const seconds=Math.round(p.pace*60);
  return {range:(p.from/1000).toFixed(2)+'–'+(p.to/1000).toFixed(2)+' km',
    distance:km(p.to-p.from),minutes:p.estimatedMinutes.toFixed(1)+' min',
    pace:Number.isFinite(seconds)?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' /km':'—',
    ascent:metres(p.gain),signals:String(p.signals)};
}

// Four visible route metrics: distance, moving time, and two objectives.
// The full table retains headwind, total gain, errors, overlap, etc.
export function quickRoutePresentation(route,mode){
  const workCount=route.phases.filter(p=>p.kind==='work').length;
  const density=(gain,distance)=>distance>0&&Number.isFinite(gain)?(gain/distance*1000).toFixed(1)+' m/km':'—';
  const signals={label:workCount?'Work-phase signals':'Mapped signals',value:String(route.focusSignals)};
  let objectives;
  if(mode==='hill')objectives=[{label:workCount?'Work ascent / km':'Ascent / km',value:density(route.focusGain,route.focusMetres)},signals];
  else if(mode==='easy')objectives=[{label:'Mapped signals',value:String(route.signals)},{label:'Ascent / km',value:density(route.gain,route.length)}];
  else objectives=[signals,{label:workCount>1?'Work gaps (sum)':workCount?'Longest work gap':'Longest route gap',value:km(route.focusLongest)}];
  return {distance:km(route.length),movingTime:route.estimatedMinutes.toFixed(1)+' min moving',objectives};
}
// Keep local date and timezone visible without repeating the date on every
// same-day endpoint. DST/cross-midnight endpoints remain unambiguous.
export function compactWindowLabel(start,end,timezone){
  const date=new Intl.DateTimeFormat('en-US',{timeZone:timezone,weekday:'short',month:'short',day:'numeric'});
  const time=new Intl.DateTimeFormat('en-US',{timeZone:timezone,hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  const a=new Date(start*1000),b=new Date(end*1000),ad=date.format(a),bd=date.format(b);
  const zone=d=>time.formatToParts(d).find(p=>p.type==='timeZoneName')?.value;
  const sameZone=zone(a)===zone(b);
  const first=ad===bd&&sameZone?new Intl.DateTimeFormat('en-US',{timeZone:timezone,hour:'numeric',minute:'2-digit'}).format(a):time.format(a);
  return ad+' · '+first+' – '+(ad===bd?'':bd+' · ')+time.format(b);
}

// All candidate outlines share one projected-coordinate extent. Unlike
// per-card auto-fit, this preserves their relative footprint and start point.
export function routeBounds(routes,x,y){
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const route of routes)for(const node of route.nodes){
    const a=x[node],b=y[node];
    if(!Number.isFinite(a)||!Number.isFinite(b))continue;
    minX=Math.min(minX,a);maxX=Math.max(maxX,a);minY=Math.min(minY,b);maxY=Math.max(maxY,b);
  }
  return Number.isFinite(minX)?{minX,maxX,minY,maxY}:null;
}

// Single plot transform for rendering and pointer inspection. The phase band,
// terrain, distance axis and cursor all share the same horizontal scale.
export function profilePlot(width,height){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<90||height<84)return null;
  return {left:40,right:width-15,bandTop:6,bandBottom:20,top:29,bottom:height-27};
}
export function profileDistanceAtPoint(length,width,height,x,y){
  const p=profilePlot(width,height);
  if(!p||!Number.isFinite(length)||length<=0||!Number.isFinite(x)||!Number.isFinite(y)||
     x<p.left||x>p.right||y<p.bandTop||y>p.bottom)return null;
  return length*(x-p.left)/(p.right-p.left);
}

// Presentation only: distinguish real asynchronous states from an empty
// result. No guessed route cards, completion percentages or safety claims.
export function plannerState({ready=false,busy=false,routeCount=null,regionFailure='',validationFailure='',searchFailure='',searchPass=null,peerPending=false}={}){
  if(regionFailure)return {kind:'region-error',title:'Map unavailable',body:'Reload the selected running area, or choose another area.',action:'retry-region',label:'Retry area'};
  if(!ready)return {kind:'loading',title:'Loading the road network',body:'Preparing the local map and router.',spin:true};
  if(routeCount>0)return {kind:'results'};
  if(validationFailure)return {kind:'invalid',title:'Review your workout',body:'Resolve the message in the workout settings to generate loops.',action:'review-workout',label:'Review settings'};
  if(busy)return peerPending
    ?{kind:'searching',title:'Waiting for RouteWeave',body:'Running the requested independent comparison.',spin:true}
    :{kind:'searching',title:'Finding your loops',body:'Searching the local road network for this workout.',spin:true,
      progress:Number.isInteger(searchPass)&&searchPass>=1&&searchPass<=5?'Search pass '+searchPass+' of 5 completed':null};
  if(searchFailure)return {kind:'search-error',title:'Search interrupted',body:'Try generating again, or change your workout.',action:'generate',label:'Retry search'};
  if(routeCount===0)return {kind:'empty',title:'No qualifying loops',body:'Try a different start or adjust your workout. Route constraints are unchanged.',action:'review-workout',label:'Adjust workout'};
  return {kind:'ready',title:'Ready for a new loop',body:'Generate routes using your updated workout and start.',action:'generate',label:'Generate routes'};
}
