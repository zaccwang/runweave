"""Real third-origin ActionBridgeClient (no LLM). Start the three local sites first."""
from playwright.sync_api import sync_playwright
import os,json
A='http://127.0.0.1:8080'; B='http://localhost:8081'; C='http://127.0.0.1:8082'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page();page.goto(C)
 result=page.evaluate("""async B=>{
 const {ActionBridgeClient}=await import('./runtime/action-transport.js');
 const client=new ActionBridgeClient(B+'/bridge/action-bridge.html','RouteWeave public test');
 await client.connect();
 const catalog=(await client.request('catalog')).map(x=>x.name);
 const invoke=(name,args)=>client.request('execute',{name,args,requestId:crypto.randomUUID(),slyData:{}});
 const coverage=await invoke('get_coverage',{});
 const req={mode:'easy',publicStartId:12,budget:35,phases:[{kind:'easy',minutes:35,pace:'6:40'}]};
 let denied;
 try{denied=await invoke('generate_map_loops',{mode:'easy',start:69918,budget:35,phases:[{name:'Phase 1',kind:'easy',minutes:35,pace:6+2/3}],detail:'geometry'});}catch(e){denied={ok:false,error:e.message};}
 let invalid;
 try{invalid=await invoke('generate_loops',{...req,start:69918});}catch(e){invalid={ok:false,error:e.message};}
 const loops=await invoke('generate_loops',req);
 let limited=null;for(let i=0;i<6;i++){const x=await invoke('generate_loops',req);if(x.code==='RATE_LIMIT'){limited=x;break;}}
 client.dispose();
 return {catalog,coverage,denied,invalid,loops,limited};
 }""",B)
 print('Third origin catalog:',result['catalog'])
 assert set(result['catalog'])=={'get_coverage','generate_loops'}
 assert result['coverage']['nodes']==114804
 assert not result['denied'].get('ok') and not result['invalid'].get('ok')
 r=result['loops'];assert r['ok'] and r['routeCount']==3 and r['targetKm']==5.25
 assert not any(x in json.dumps(r) for x in ['"nodes"','"geometry"','"start"','"cumulative"','"elevation"'])
 assert result['limited']['code']=='RATE_LIMIT'
 print('Public third-origin call, real route summary, private geometry denial, invalid input denial, per-frame rate limit PASS')
 # RunWeave private context action cannot be discovered by another site.
 other=page.evaluate("""async A=>{const {ActionBridgeClient}=await import('./runtime/action-transport.js');const c=new ActionBridgeClient(A+'/bridge/action-bridge.html','RunWeave');await c.connect();const names=(await c.request('catalog')).map(x=>x.name);c.dispose();return names;}""",A)
 assert other==['get_capabilities'],other
 print('RunWeave third-origin catalog is capabilities only; context unavailable PASS')
 b.close()
