// File contents never leave the tab. Summaries deliberately have no GPS trace.
const DAY=86400000, dateFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'});
export const dayKey=ms=>dateFmt.format(ms);
export function validDay(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s;}
function csvCells(text){
 const rows=[];let row=[],cell='',q=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=c;}else if(c==='"'&&!cell)q=true;else if(c===','){row.push(cell.trim());cell='';}else if(c==='\n'){row.push(cell.trim());rows.push(row);row=[];cell='';}else if(c!=='\r')cell+=c;}
 if(q)throw Error('Unterminated CSV quote.');if(cell||row.length){row.push(cell.trim());rows.push(row);}return rows.filter(r=>r.some(Boolean));
}
export function parseCSV(text,now=Date.now()){
 const rows=csvCells(text.replace(/^\uFEFF/,'')),header=rows.shift()?.map(x=>x.toLowerCase())||[];
 for(const h of ['date','distance_km','duration_min'])if(!header.includes(h))throw Error('CSV needs date, distance_km, duration_min headers.');
 if(new Set(header).size!==header.length)throw Error('Duplicate CSV headers.');
 return rows.map((row,i)=>{
  const read=k=>row[header.indexOf(k)]??'',date=read('date'),distance=Number(read('distance_km')),duration=Number(read('duration_min')),rpe=read('rpe')?Number(read('rpe')):null;
  if(!validDay(date)||date>dayKey(now)||!(distance>0&&distance<=250)||!read('duration_min')||!(duration>0&&duration<=1440)||rpe!==null&&!(rpe>=0&&rpe<=10))throw Error('Invalid activity in CSV row '+(i+2)+'.');
  return {date,distance,duration,rpe,durationType:'reported'};
 });
}
function hav(a,b){const f=Math.PI/180,da=(b.lat-a.lat)*f,dl=(b.lon-a.lon)*f,x=Math.sin(da/2)**2+Math.cos(a.lat*f)*Math.cos(b.lat*f)*Math.sin(dl/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.min(1,x)));}
export function parseGPX(text,now=Date.now()){
 const doc=new DOMParser().parseFromString(text,'application/xml');
 if(doc.querySelector('parsererror')||doc.documentElement.localName!=='gpx')throw Error('Invalid GPX XML.');
 const els=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
 let records=[];
 for(const track of els(doc,'trk')){
  let distance=0,first=Infinity,last=-Infinity,duration=0,hasTimedSegment=false;
  for(const seg of els(track,'trkseg')){
   let previous=null,segFirst=Infinity,segLast=-Infinity;
   for(const p of els(seg,'trkpt')){
    const lat=Number(p.getAttribute('lat')),lon=Number(p.getAttribute('lon'));
    if(!p.hasAttribute('lat')||!p.hasAttribute('lon')||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Invalid GPX coordinate.');
    const t=Date.parse(els(p,'time')[0]?.textContent||'');
    if(previous)distance+=hav(previous,{lat,lon});
    if(Number.isFinite(t)){first=Math.min(first,t);last=Math.max(last,t);segFirst=Math.min(segFirst,t);segLast=Math.max(segLast,t);}
    previous={lat,lon};
   }
   if(segLast>segFirst){duration+=(segLast-segFirst)/60000;hasTimedSegment=true;}
  }
  if(!(distance>0&&distance<=250))throw Error('GPX track distance missing or outside supported range.');
  if(!Number.isFinite(first)||last>now)throw Error('GPX needs past activity timestamps. Planned route exports are not activities.');
  records.push({date:dayKey(first),distance,duration:hasTimedSegment?duration:null,rpe:null,durationType:'GPX segment elapsed'});
 }
 if(!records.length)throw Error('No GPX tracks.');
 return records;
}
export function mergeActivities(old,items){
 // Conservative duplicate detection, no GPS is stored. Same-day identical rounded summaries may collapse distinct activities.
 const key=r=>[r.date,r.distance.toFixed(2),r.duration===null?'unknown':r.duration.toFixed(1)].join('|');
 const map=new Map(old.map(r=>[key(r),r]));for(const a of items)if(!map.has(key(a)))map.set(key(a),a);
 return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
export function summarize(records,now=Date.now()){
 const last=dayKey(now),start=n=>new Date(Date.parse(last)-(n-1)*DAY).toISOString().slice(0,10);
 const stats=rs=>({runs:rs.length,km:rs.reduce((s,r)=>s+r.distance,0),minutes:rs.reduce((s,r)=>s+(r.duration??0),0),unknownDuration:rs.filter(r=>r.duration===null).length,meanRpe:rs.some(r=>r.rpe!==null)?rs.filter(r=>r.rpe!==null).reduce((s,r)=>s+r.rpe,0)/rs.filter(r=>r.rpe!==null).length:null});
 return {asOf:last,seven:stats(records.filter(r=>r.date>=start(7)&&r.date<=last)),twentyEight:stats(records.filter(r=>r.date>=start(28)&&r.date<=last))};
}
export function demoActivities(now=Date.now()){
 const d=Date.parse(dayKey(now));
 return [1,3,5,8,11,13,17,21,24].map((x,i)=>({date:new Date(d-x*DAY).toISOString().slice(0,10),distance:[5,7,4,8,6,5,7,5,4][i],duration:[32,45,25,50,40,32,45,35,26][i],rpe:4+i%3,durationType:'illustrative'}));
}
