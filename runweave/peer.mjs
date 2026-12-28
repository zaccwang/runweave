import {addTrace} from './trace-store.mjs';
import {ActionBridgeClient} from './runtime/action-transport.js';
import {ROUTE_ORIGIN} from './peer-config.mjs';
export async function remoteSolve(req){
 const requestId=crypto.randomUUID(),args={...req,detail:'geometry'},started=performance.now();
 const client=new ActionBridgeClient(ROUTE_ORIGIN+'/bridge/action-bridge.html','RouteWeave');
 const stop=setTimeout(()=>client.dispose(),20000);
 try{
  await client.connect();
  const catalog=await client.request('catalog');
  if(!catalog.some(a=>a.name==='generate_map_loops'&&a.effect==='read'))throw Error('Peer has not authorized this origin.');
  const out=await client.request('execute',{name:'generate_map_loops',args,requestId,slyData:{}});
  if(!out.ok){addTrace({kind:'action',channel:'Direct action bridge',origin:ROUTE_ORIGIN,action:'generate_map_loops',status:'refused',args,requestId,privateMap:true,result:out});throw Error(out.reason||'Peer refused request.');}
  addTrace({kind:'action',channel:'Direct action bridge',origin:ROUTE_ORIGIN,action:'generate_map_loops',status:'received',args,requestId,privateMap:true,result:out.summary,elapsedMs:Math.round(performance.now()-started)});
  return out;
 }catch(e){addTrace({kind:'transport',channel:'Direct action bridge',origin:ROUTE_ORIGIN,status:'error',privateMap:true,requestId,elapsedMs:Math.round(performance.now()-started)});throw e;}finally{clearTimeout(stop);client.dispose();}
}
