// Adapted for RunWeave / RouteWeave from the Apache-2.0 agentic-web website template; see NOTICE.
import {definitions} from './route-service.mjs';
export function registerActions(actions){for(const d of definitions())actions.register(d);}
