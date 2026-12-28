import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonRows,inspectDistance,phasePresentation} from '../runweave/ui-presentation.mjs';
const phases=[
 {name:'Warm-up',kind:'easy',from:0,to:1000,pace:6,estimatedMinutes:6,gain:12,signals:1},
 {name:'Tempo',kind:'work',from:1000,to:3000,pace:5,estimatedMinutes:10,gain:44,signals:0},
 {name:'Cool-down',kind:'easy',from:3000,to:4000,pace:6,estimatedMinutes:6,gain:8,signals:2}
];
const base={length:4000,estimatedMinutes:22,gain:64,focusGain:44,focusMetres:2000,signals:3,focusSignals:0,focusLongest:2000,repeat:.02,overlap:.3,phases,elevation:[30,40,60,50]};
const row=(rows,label)=>rows.find(r=>r.label===label);
const marked=r=>r.cells.map(c=>c.emphasized);
test('Phase 2: metric leaders are independent of engine order, rounded ties neutral, all units genuine',()=>{
 const routes=[structuredClone(base),{...structuredClone(base),focusSignals:2,focusLongest:1500,length:4020,gain:77,overlap:.52},{...structuredClone(base),focusSignals:0,focusLongest:1999,length:3990,gain:90}];
 const snapshot=structuredClone(routes);
 const rows=comparisonRows(routes,'tempo',4000,[2.31,1.24,1.21]);
 assert.deepEqual(marked(row(rows,'Work-phase signals')),[true,false,true]);
 assert.deepEqual(row(rows,'Longest work gap').cells.map(c=>c.value),['2.00 km','1.50 km','2.00 km']);
 assert.deepEqual(marked(row(rows,'Longest work gap')),[true,false,true]);
 assert.deepEqual(row(rows,'vs. target').cells.map(c=>c.value),['0.00 km','+0.02 km','-0.01 km']);
 assert.deepEqual(marked(row(rows,'vs. target')),[false,false,false]);
 assert.deepEqual(marked(row(rows,'Work headwind estimate')),[false,true,true]);
 assert.equal(row(rows,'Max shared route').cells[1].value,'52.0%');
 assert.deepEqual(routes,snapshot,'UI modified input routes');
 const equal=comparisonRows([base,{...base,focusLongest:1999}],'tempo',4000,[0,0]);
 assert.deepEqual(marked(row(equal,'Longest work gap')),[false,false]);
 assert.deepEqual(marked(row(equal,'Work headwind estimate')),[false,false]);
});
test('Phase 2: hill ascent density, easy no-work, multiple intervals, one/empty routes and unknown weather',()=>{
 const hill=comparisonRows([base,{...base,focusGain:48}],'hill',4000);
 assert.deepEqual(row(hill,'Work ascent / km').cells.map(c=>c.value),['22.0 m/km','24.0 m/km']);
 assert.deepEqual(marked(row(hill,'Work ascent / km')),[false,true]);
 const easy={...base,phases:[{...phases[0],to:4000}],focusGain:64,focusMetres:4000,focusSignals:3};
 const rows=comparisonRows([easy,{...easy,gain:72,signals:1}],'easy',4000,[0,null]);
 assert.deepEqual(marked(row(rows,'Ascent / km')),[true,false]);
 assert.deepEqual(row(rows,'Route headwind estimate').cells.map(c=>c.value),['0.0 km/h','—']);
 assert.deepEqual(marked(row(rows,'Route headwind estimate')),[false,false]);
 assert(!row(comparisonRows([easy],'tempo',4000),'Work-phase signals'));
 const multi={...base,phases:[{...phases[0],kind:'work'},phases[1],phases[2]]};
 assert(row(comparisonRows([multi],'tempo',4000),'Work gaps (sum)'));
 assert(comparisonRows([base],'hill',4000).every(r=>r.cells.every(c=>!c.emphasized)));
 assert.deepEqual(comparisonRows([],'tempo',4000),[]);
});
test('Phase 2: inspection uses distance boundaries, cyclic elevation interpolation and moving time',()=>{
 assert.deepEqual(inspectDistance(base,0),{distance:0,phaseIndex:0,elapsed:0,elevation:30});
 assert.deepEqual(inspectDistance(base,1000),{distance:1000,phaseIndex:1,elapsed:6,elevation:40});
 assert.deepEqual(inspectDistance(base,1500),{distance:1500,phaseIndex:1,elapsed:8.5,elevation:50});
 assert.deepEqual(inspectDistance(base,3000),{distance:3000,phaseIndex:2,elapsed:16,elevation:50});
 assert.deepEqual(inspectDistance(base,3500),{distance:3500,phaseIndex:2,elapsed:19,elevation:40});
 assert.deepEqual(inspectDistance(base,4000),{distance:4000,phaseIndex:2,elapsed:22,elevation:30});
 assert.deepEqual(inspectDistance(base,99999),inspectDistance(base,4000));
 assert.deepEqual(inspectDistance(base,-10),inspectDistance(base,0));
 assert.equal(inspectDistance(base,null),null);
 assert.equal(inspectDistance({...base,elevation:[]},500).elevation,null);
 assert.equal(inspectDistance(null,0),null);
 assert.deepEqual(phasePresentation(phases[1]),{range:'1.00–3.00 km',distance:'2.00 km',minutes:'10.0 min',pace:'5:00 /km',ascent:'44 m',signals:'0'});
});
