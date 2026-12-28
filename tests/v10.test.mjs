import test from 'node:test';import assert from 'node:assert/strict';
import {contextSnapshot} from '../runweave/context-contract.mjs';
import {validatePublicRequest} from '../routeweave/route-contract.mjs';
import {solvePublic} from '../routeweave/route-service.mjs';
import {createPublicGate} from '../routeweave/public-gate.mjs';
import {clearTrace,addTrace,exportTrace,traceRows} from '../runweave/trace-store.mjs';
const now=Date.parse('2026-12-27T23:00:00Z'),start=now/1000+3600;
const plan={ok:true,mode:'tempo',budget:45,targetKm:7.00952,phases:[{kind:'easy',minutes:10,pace:6.25,private:'PRIVATE_SENTINEL'},{kind:'work',minutes:20,pace:5.25},{kind:'easy',minutes:10,pace:6.25}],history:'PRIVATE_SENTINEL',routeSource:'PRIVATE_SENTINEL',routes:['PRIVATE_SENTINEL'],start:69918};
const weather={ok:true,illustrative:false,fetchedAt:new Date(now-30000).toISOString(),clothing:'A removable warm layer.',window:{start,end:start+2700,label:'Sun 4:00 PM – Sun 4:45 PM',apparent:4,warm:5,rain:12,gust:8,daylight:true,severe:false,score:6,coords:'PRIVATE_SENTINEL'},raw:'PRIVATE_SENTINEL'};
const args={mode:'easy',publicStartId:12,budget:35,phases:[{kind:'easy',minutes:35,pace:'6:40'}]};
test('allowlisted context preserves exact phase/time fields and excludes private inputs',()=>{
 const x=contextSnapshot(plan,weather,now),j=JSON.stringify(x);
 assert.equal(x.workout.plannedMovingMinutes,40);assert.equal(x.workout.budgetMinutes,45);assert.equal(x.workout.targetKm,7.01);
 assert.deepEqual(x.workout.phases.map(p=>p.pace),['6:15','5:15','6:15']);assert.equal(x.weather.status,'forecast');
 assert(!j.includes('PRIVATE_SENTINEL'));assert(!j.includes('69918'));assert(!('routes' in x.workout));
});
test('unknown, sample, stale and invalid plans are distinguished',()=>{
 assert.equal(contextSnapshot({ok:false},{ok:false},now).workout.status,'needs_input');
 assert.equal(contextSnapshot(plan,{ok:false},now).weather.status,'missing');
 assert.equal(contextSnapshot(plan,{...weather,illustrative:true},now).weather.status,'illustrative');
 const stale=contextSnapshot(plan,weather,now+4*3600000).weather;
 assert.equal(stale.status,'stale');assert(!('clothing' in stale));
});
test('public route validation rejects raw starts, arbitrary parameters, oversized plans, invalid pace and nonnumeric budget before graph IO',async()=>{
 assert.equal(validatePublicRequest(args).plan.target,5250);
 for(const v of [
  {...args,start:69918},{...args,detail:'geometry'},{...args,publicStartId:69918},
  {...args,budget:'35'},{...args,budget:481},{...args,phases:Array(9).fill(args.phases[0])},
  {...args,phases:[{...args.phases[0],pace:'6:60'}]},{...args,phases:[{...args.phases[0],name:'PRIVATE_SENTINEL'}]},
  {...args,budget:20},{...args,budget:180,phases:[{kind:'easy',minutes:180,pace:'2:00'}]}
 ]){
  assert.throws(()=>validatePublicRequest(v));
  const refused=await solvePublic(v);assert.equal(refused.code,'INVALID_REQUEST');
 }
});
test('gate bounds concurrency and requests; time window releases and task errors free the lock',async()=>{
 let t=0;const gate=createPublicGate({clock:()=>t,limit:2,windowMs:100});
 let finish;const first=gate(()=>new Promise(r=>finish=r));assert.equal((await gate(()=>1)).code,'BUSY');finish({ok:true});await first;
 assert.equal(await gate(()=>2),2);assert.equal((await gate(()=>3)).code,'RATE_LIMIT');
 t=101;await assert.rejects(gate(()=>{throw Error('worker failure');}));
 assert.equal(await gate(()=>4),4);
});
test('context receipt stays in tab and only call metadata exports',()=>{
 clearTrace();addTrace({kind:'agent',agent:'workout_context',status:'completed',elapsedMs:321});
 addTrace({kind:'action',action:'get_workout_context',status:'received',result:{ok:true,weather:{private:'PRIVATE_SENTINEL'}}});
 const x=exportTrace();assert.equal(x.version,'runweave-v11');assert.equal(x.events[0].agent,'workout_context');assert(!('result'in x.events[1]));assert(JSON.stringify(traceRows()).includes('PRIVATE_SENTINEL'));assert(!JSON.stringify(x).includes('PRIVATE_SENTINEL'));
});
