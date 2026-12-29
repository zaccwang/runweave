"""Opt-in REAL provider acceptance test, run by the owner after V11 deployment.
Uses an ephemeral Chrome context. Model requests may cost Otari credits.
No key, full prompt, private history, response text, or browser trace is written to disk.
Set CHROMIUM_PATH only if Chrome is not installed in the standard location.
"""
import argparse,getpass,os,sys,json,re,time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--run-origin',default='https://runweave-zac.pages.dev')
parser.add_argument('--route-origin',default='https://routeweave-zac.pages.dev')
a=parser.parse_args()
def safe_origin(value):
 u=urlsplit(value.rstrip('/'))
 if u.scheme not in ('https','http') or not u.netloc or u.path or u.query or u.fragment or u.username or u.password or (u.scheme=='http' and u.hostname not in ('127.0.0.1','localhost','::1')):
  parser.error('Use a bare HTTPS origin (HTTP loopback only).')
 return f'{u.scheme}://{u.netloc}'
A=safe_origin(a.run_origin);B=safe_origin(a.route_origin)
if A==B:parser.error('Two independent origins required.')
print('Real Otari acceptance test:',A,'→',B)
print('Fixed public test workouts only; configure a spending-limited key privately. Four to five turns may incur provider charges.')
key=os.getenv('CONFORMANCE_OTARI_API_KEY') or getpass.getpass('Otari API key (hidden): ')
if not key.strip():sys.exit('No key; not tested.')
success=[];stage='launch'
def check(ok,msg):
 if not ok:raise AssertionError(msg)
def rows(page):
 return page.evaluate("async()=> (await import('./trace-store.mjs')).traceRows()")
def wait_answer(page):
 page.wait_for_function("document.querySelector('#traceEvents').textContent.includes('LLM explanation') || document.querySelector('#traceEvents').textContent.includes('answer error')",timeout=100000)
 # Direct tool/agent trace verifies whether the answer actually used the expected grounded result.
 check('real LLM' in page.locator('.ns-llmbadge').inner_text(),'No verified real-LLM indicator.')
def new_turn(page,prompt):
 page.locator('#ns-newchat').click()
 if page.locator('#traceClear').is_enabled():
  if not page.locator('#execution-trace').evaluate('el=>el.open'):page.locator('#execution-trace > summary').click()
  page.locator('#traceClear').click()
 page.locator('#ns-input').fill(prompt);page.locator('#ns-send').click()
def get_route(page,origin,region):
 rs=[r for r in rows(page) if r.get('action')=='generate_loops' and r.get('status')=='received' and r.get('origin')==origin]
 check(len(rs)>0,'Missing successful grounded route receipt from requested origin.')
 result=rs[-1].get('result',{})
 check(result.get('regionId')==region,'Wrong route region.')
 check(result.get('checks',{}).get('status')=='pass' and result.get('routeCount')==3,'Unexpected route result or checks.')
 check(result.get('normalized',{}).get('targetKm')==5.25,'Incorrect target distance.')
 check(result['normalized']['phases'][0]['paceSeconds']==400 and result['normalized']['budgetMinutes']==35,'Incorrect pace/budget.')
 check(all(abs(x['km']*400/60-x['minutes'])<.02 for x in result['routes']),'Route distance/time inconsistency.')
 return result
try:
 with sync_playwright() as p:
  kwargs={'headless':False,'args':['--disable-dev-shm-usage']}
  if os.getenv('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
  else:kwargs['channel']='chrome'
  browser=p.chromium.launch(**kwargs)
  page=browser.new_page();req=[];page.on('request',lambda r:req.append(f'{urlsplit(r.url).scheme}://{urlsplit(r.url).netloc}'))
  try:
   stage='V11 page and provider setup'
   page.goto(A);check('V11' in page.locator('#buildVersion').text_content(),'This is not V11. Deploy V11 first.')
   page.locator('#assistant > summary').click()
   page.wait_for_selector('#ns-key',timeout=30000);page.locator('#ns-key').fill(key)
   with page.expect_navigation(wait_until='domcontentloaded',timeout=45000):page.locator('#ns-apply').click()
   if not page.locator('#assistant').evaluate('el=>el.open'):page.locator('#assistant > summary').click()
   page.wait_for_selector('#ns-input',timeout=30000);page.wait_for_selector('.route',timeout=30000)
   stage='missing weather internal specialist'
   st=len(req);new_turn(page,'Ask the Workout Context Agent to explain my current workout and whether weather is loaded.')
   wait_answer(page);r=rows(page)
   check(any(x.get('agent')=='workout_context' and x.get('status')=='completed' for x in r),'Expected internal Agent did not complete.')
   context=[x['result'] for x in r if x.get('action')=='get_workout_context' and x.get('result',{}).get('schema')=='runweave.workout-context.v1']
   check(context and context[-1]['weather']['status']=='missing','Missing weather was not preserved.')
   check(B not in req[st:],'Unexpected remote call for local context.')
   success.append(stage);print('PASS:',stage)
   stage='sample weather internal specialist'
   page.locator('#regionSelect').select_option('boston')
   page.wait_for_selector('.route',timeout=60000)
   page.locator('#demoWeather').click()
   page.locator('#weatherRange').select_option('tomorrow')
   page.wait_for_function("document.querySelector('#weatherStatus').textContent.includes('Illustrative')")
   st=len(req);new_turn(page,'Ask the Workout Context Agent to explain my planned workout and the selected weather window. State whether the weather is illustrative.')
   wait_answer(page);r=rows(page)
   check(any(x.get('agent')=='workout_context' and x.get('status')=='completed' for x in r),'Expected internal Agent did not complete.')
   context=[x['result'] for x in r if x.get('action')=='get_workout_context' and x.get('result',{}).get('schema')=='runweave.workout-context.v1']
   check(context and context[-1]['weather']['status']=='illustrative' and context[-1]['workout']['plannedMovingMinutes']==40,'Sample or plan mismatch.')
   check(context[-1]['regionId']=='boston' and 'Boston' in page.locator('#contextCard').inner_text(),'Wrong context region/card.')
   check(B not in req[st:],'Unexpected remote call for local context.')
   success.append(stage);print('PASS:',stage)
   prompt='Ask RouteWeave for a 35-minute easy loop in Boston at public start ID 12, pace 6:40/km.'
   stage='approved public cross-site handoff'
   st=len(req);new_turn(page,prompt)
   card=page.locator('.ns-consent').last;card.wait_for(timeout=60000)
   text=card.inner_text();check('12' in text and '35' in text and '6:40' in text and 'boston' in text.lower(),'Handoff does not preserve explicit public parameters; not approved.')
   check(B not in req[st:],'Peer contacted before consent.')
   card.get_by_role('button',name='Allow',exact=True).click()
   wait_answer(page);result=get_route(page,B,'boston');check(B in req[st:],'No network request to peer.')
   success.append(stage);print('PASS:',stage,'target',result['targetKm'],'km; routes',result['routeCount'])
   stage='declined handoff'
   st=len(req);new_turn(page,prompt)
   card=page.locator('.ns-consent').last;card.wait_for(timeout=60000);card.get_by_role('button',name='Decline',exact=True).click()
   wait_answer(page);check(B not in req[st:],'Peer was contacted after denial.');check(any(x.get('status')=='declined' for x in rows(page)),'No decline event.')
   success.append(stage);print('PASS:',stage)
   stage='local explicit route without specialist or peer'
   st=len(req);new_turn(page,'Use only this site\'s own route generator, not RouteWeave. Find a 35-minute easy loop in New York at public start ID 13, pace 6:40/km.')
   wait_answer(page);get_route(page,A,'new-york');r=rows(page)
   check(B not in req[st:] and not any(x.get('agent')=='workout_context' for x in r),'Simple route unnecessarily called another agent.')
   success.append(stage);print('PASS:',stage)
  finally:
   browser.close()
except Exception as e:
 # Avoid exception strings or browser snapshots which may contain the supplied key.
 print('FAIL/INCONCLUSIVE:',stage,'—',type(e).__name__)
 if isinstance(e,AssertionError):print(str(e))
 print('Completed:',', '.join(success) or 'none')
 sys.exit(1)
finally:
 key=None
print('REAL OTARI REGRESSION PASS:',len(success),'of 5 cases. Repeat any failed case manually; live weather still needs a normal-browser check.')
