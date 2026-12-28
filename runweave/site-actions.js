// Adapted for RunWeave / RouteWeave from the Apache-2.0 agentic-web website template; see NOTICE.
import {getPublicPlan} from './app.mjs';
import {getWeatherContext} from './context-ui.mjs';
import {contextSnapshot} from './context-contract.mjs';
import {definitions} from './route-service.mjs';
import {ROUTE_ORIGIN} from './peer-config.mjs';
const noArgs={type:'object',properties:{},additionalProperties:false};
export function capability(){
 return {regions:['bellevue','new-york','boston'],peerPage:ROUTE_ORIGIN+'/',features:['Weather window comparison','Local GPX/CSV history (not available to agents)','Workout-aware closed loops','Internal Workout Context Agent','Public partner route summaries'],limitations:['No live traffic or closures','No medical readiness prediction','No access to personal activity history or exact start through AI tools']};
}
export function registerActions(actions){
 actions.register({name:'get_capabilities',effect:'read',description:'Read site capabilities, limits and partner page link.',inputSchema:noArgs,execute:capability});
 actions.register({name:'get_workout_context',effect:'read',description:'Read a structured local snapshot of user-entered workout phases, time budget and already selected weather window and selected public region. No history, coordinates, origin, route geometry, activity statistics or API keys. No new external fetch.',inputSchema:noArgs,execute:()=>contextSnapshot(getPublicPlan(),getWeatherContext())});
 for(const d of definitions())actions.register(d);
}
