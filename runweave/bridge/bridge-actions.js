// Adapted for RunWeave / RouteWeave from the Apache-2.0 agentic-web website template; see NOTICE.
import {ROUTE_ORIGIN} from '../peer-config.mjs';
export function registerActions(actions){
 actions.register({name:'get_capabilities',effect:'read',availability:'bridge',callerOrigins:['*'],description:'Read public RunWeave features and limits only; no access to visitor data.',inputSchema:{type:'object',properties:{},additionalProperties:false},execute:()=>({region:'Bellevue, WA',peerPage:ROUTE_ORIGIN+'/',features:['Weather windows','Local GPX/CSV history','Workout-aware loops'],limitations:['No live traffic or closures','No medical readiness or personal data access']})});
}
