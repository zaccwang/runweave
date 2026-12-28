// Each public bridge instance is a browser frame, not an authenticated server.
// Bounds resource use in that frame; reload/new frames can reset it.
export const PUBLIC_LIMITS=Object.freeze({callsPerMinute:6,windowMs:60000,concurrent:1});
export function createPublicGate({clock=()=>performance.now(),limit=PUBLIC_LIMITS.callsPerMinute,windowMs=PUBLIC_LIMITS.windowMs}={}){
 let active=false,attempts=[];
 return async function run(task){
  const t=clock();attempts=attempts.filter(x=>t-x<windowMs);
  if(active)return {ok:false,code:'BUSY',reason:'One public route computation is already running in this frame.'};
  if(attempts.length>=limit)return {ok:false,code:'RATE_LIMIT',reason:'Public route computation limit for this frame reached. Wait before retrying.',retryAfterMs:Math.max(1,Math.ceil(windowMs-(t-attempts[0])))};
  active=true;attempts.push(t);
  try{return await task();}finally{active=false;}
 };
}
