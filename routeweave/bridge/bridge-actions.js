// Adapted for RunWeave / RouteWeave from the Apache-2.0 agentic-web website template; see NOTICE.
import {definitions,mapDefinition} from '../route-service.mjs';
import {CALLERS} from '../callers.mjs';
import {createPublicGate} from '../public-gate.mjs';
const runPublic=createPublicGate();
export function registerActions(actions){
 const scope={availability:'bridge',callerOrigins:['*']};
 for(const d of definitions(scope)){
  if(d.name==='generate_loops'){
   const execute=d.execute;
   actions.register({...d,execute:args=>runPublic(()=>execute(args))});
  }else actions.register(d);
 }
 // Arbitrary origins may read public demo summaries, not request map geometry.
 actions.register(mapDefinition({availability:'bridge',callerOrigins:CALLERS}));
}
