"""Actual Chrome UI + official Action Bridge, no API key; requires served V11 local sites.
Only the optional context test uses a scripted model API. No personal data.
"""
import argparse, json, os, sys, xml.etree.ElementTree as ET
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--run-origin',default='http://127.0.0.1:8080');parser.add_argument('--route-origin',default='http://localhost:8081');parser.add_argument('--chromium-path',default=os.getenv('CHROMIUM_PATH'));a=parser.parse_args()
A=a.run_origin.rstrip('/');B=a.route_origin.rstrip('/')
def need(cond,msg):
    if not cond:raise AssertionError(msg)
def wait_routes(page):
    page.wait_for_selector('.route',timeout=60000)
def rows(page):
    return page.evaluate("async()=> (await import('./trace-store.mjs')).traceRows()")
def select(page,region):
    page.locator('#regionSelect').select_option(region)
    wait_routes(page)
    need(page.locator('#regionSelect').input_value()==region,'Region selector mismatch')
def test_gpx(page,region):
    with page.expect_download() as d:page.locator('#download').click()
    root=ET.parse(d.value.path())
    first=root.find('.//{http://www.topografix.com/GPX/1/1}trkpt')
    lat,lon=float(first.attrib['lat']),float(first.attrib['lon'])
    bounds={'bellevue':(47.55,47.68,-122.29,-122.11),'new-york':(40.748,40.820,-74.005,-73.930),'boston':(42.331,42.389,-71.145,-71.040)}[region]
    need(bounds[0]<=lat<=bounds[1] and bounds[2]<=lon<=bounds[3],f'Wrong GPX coordinates for {region}')
    print('PASS: GPX coordinates',region,round(lat,4),round(lon,4),flush=True)
with sync_playwright() as p:
    kw={'headless':True,'args':['--disable-dev-shm-usage']}
    if a.chromium_path:kw['executable_path']=a.chromium_path
    else:kw['channel']='chrome'
    b=p.chromium.launch(**kw)
    page=b.new_page(accept_downloads=True,viewport={'width':1440,'height':1000})
    req=[];errors=[]
    page.on('request',lambda r:req.append(r.url))
    page.on('pageerror',lambda e:errors.append(str(e)))
    try:
        page.goto(A);need('V11' in page.locator('#buildVersion').text_content(),'Expected V11, not deployed V10')
        wait_routes(page)
        need(not any('/data/new-york/graph.bin' in u or '/data/boston/graph.bin' in u for u in req),'Preloaded unselected city')
        test_gpx(page,'bellevue')
        page.locator('#demoWeather').click()
        need(page.locator('#weatherRange').input_value()=='today','Expected Today as default')
        def day_check(which):
            actual=page.evaluate("""async which=>{const {forecastDates}=await import('./weather.mjs');const r=document.querySelector('#regionSelect').value;return {date:forecastDates(Date.now(),r)[which],cards:[...document.querySelectorAll('.window-card')].map(e=>({date:e.dataset.localDate,start:Number(e.dataset.startEpoch)})),now:Date.now()/1000};}""",which)
            need(all(w['date']==actual['date'] and w['start']>=actual['now'] for w in actual['cards']),'Wrong local forecast start date')
            return len(actual['cards'])
        if not day_check('today'):need('no complete remaining forecast window' in page.locator('#weatherStatus').inner_text(),'Missing same-day empty state')
        page.locator('#weatherRange').select_option('tomorrow')
        need(day_check('tomorrow')>0,'Tomorrow sample weather missing')
        page.locator('#weatherRange').select_option('next48')
        need(page.locator('.window-card').count()>0,'48-hour sample weather missing')
        page.locator('#weatherRange').select_option('today')
        day_check('today')
        print('PASS: explicit Today/Tomorrow/Next 48h date filtering',flush=True)
        select(page,'new-york')
        need(page.locator('.window-card').count()==0 and 'New York' in page.locator('#weatherStatus').inner_text(),'Old weather survived city switch')
        need(not any('/data/boston/graph.bin' in u for u in req),'Preloaded Boston')
        test_gpx(page,'new-york')
        page.locator('[data-mode=easy]').click();page.locator('#generate').click();wait_routes(page)
        before=len(req);page.locator('#peerGenerate').click()
        payload=json.loads(page.locator('#peerPayload').inner_text())
        need(payload['regionId']=='new-york' and payload['graphVersion'].startswith('new-york-'),'Consent region/version missing')
        page.get_by_role('button',name='Keep local').click()
        page.wait_for_function("document.querySelector('#peerStatus').textContent.includes('Declined')")
        need(not any(u.startswith(B) for u in req[before:]),'Peer contacted after refusal')
        print('PASS: selected region and consent refusal',flush=True)
        page.locator('#peerGenerate').click();page.get_by_role('button',name='Allow once').click()
        page.wait_for_function("/Received|Falling back/.test(document.querySelector('#peerStatus').textContent)",timeout=45000)
        need('Received' in page.locator('#peerStatus').inner_text(),'Direct geometry call did not complete: '+page.locator('#peerStatus').inner_text())
        latest=[x for x in rows(page) if x.get('action')=='generate_map_loops' and x.get('status')=='received'][-1]
        need(latest['result']['regionId']=='new-york' and latest['result']['graphVersion']==payload['graphVersion'],'Geometry region/version incorrect')
        test_gpx(page,'new-york');print('PASS: real two-origin bridge geometry',flush=True)
        select(page,'boston');test_gpx(page,'boston')
        page.locator('#demoWeather').click();page.locator('#weatherRange').select_option('tomorrow')
        need(day_check('tomorrow')>0,'Boston tomorrow forecast missing')
        need('EST' in page.locator('.window-card').first.inner_text() or 'EDT' in page.locator('.window-card').first.inner_text(),'Boston time zone not displayed')
        page.set_viewport_size({'width':390,'height':844});need(page.locator('#regionSelect').is_visible(),'Mobile region selector missing')
        need(not errors,'Page errors: '+str(errors));print('PASS: Boston weather timezone & mobile selector',flush=True)
        # Actual bridge through official browser ActionBridgeClient. Public data only.
        public=page.evaluate("""async B=>{const {ActionBridgeClient}=await import('./runtime/action-transport.js');const c=new ActionBridgeClient(B+'/bridge/action-bridge.html','RouteWeave');await c.connect();
        try{const invoke=(name,args)=>c.request('execute',{name,args,requestId:crypto.randomUUID(),slyData:{}});const results=[];
        for(const [regionId,publicStartId] of [['boston',12],['new-york',13],['bellevue',12]]){
          const cover=await invoke('get_coverage',{regionId});const result=await invoke('generate_loops',{regionId,publicStartId,mode:'easy',budget:35,phases:[{kind:'easy',minutes:35,pace:'6:40'}]});results.push({cover,result});}
        const invalid=await invoke('generate_loops',{regionId:'new-york',publicStartId:12,mode:'easy',budget:35,phases:[{kind:'easy',minutes:35,pace:'6:40'}]});
        return {results,invalid};}finally{c.dispose();}}""",B)
        for expected,row in zip(['boston','new-york','bellevue'],public['results']):
            need(row['cover']['regionId']==expected and row['result']['regionId']==expected and row['result']['routeCount']==3,'Public regional route mismatch')
        need(not public['invalid']['ok'],'Invalid NY ID should reject')
        print('PASS: public three-city action calls and cross-region ID rejection',flush=True)
        # Snapshot from real internal tool, scripted incorrect model explanation only.
        seen=[]
        def provider(route):
            if route.request.method=='OPTIONS':route.fulfill(status=204,headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, GET, OPTIONS','access-control-allow-headers':'*'});return
            if not route.request.url.endswith('/chat/completions'):route.fulfill(status=200,json={'data':[{'id':'alibaba/qwen3.8-flash'}]},headers={'access-control-allow-origin':'*'});return
            data=route.request.post_data_json;tools=[x['function']['name'] for x in data.get('tools',[])];msgs=data['messages'];count=sum(m['role']=='tool' for m in msgs)
            if count==0:
                name,args=('workout_context',{'request':'Read actual context'}) if 'workout_context' in tools else ('website_get_workout_context',{})
                delta={'tool_calls':[{'index':0,'id':'v11_'+name,'type':'function','function':{'name':name,'arguments':json.dumps(args)}}]};finish='tool_calls'
            else:
                if 'website_get_workout_context' in tools:seen.append(json.loads(msgs[-1]['content'])['result'])
                delta={'content':'INTENTIONALLY_WRONG_MODEL: February 6 2099, 999 km.'};finish='stop'
            route.fulfill(status=200,body='data: '+json.dumps({'model':'alibaba/qwen3.8-flash','choices':[{'delta':delta,'finish_reason':finish}]})+'\n\ndata: [DONE]\n\n',headers={'content-type':'text/event-stream','access-control-allow-origin':'*'})
        page.route('https://api.otari.ai/**',provider)
        page.set_viewport_size({'width':1440,'height':1000})
        page.locator('#assistant > summary').click()
        page.wait_for_selector('#ns-key',timeout=30000)
        page.locator('#ns-key').fill('otk_scripted_v11_no_real_key_12345678901234567890')
        with page.expect_navigation(wait_until='domcontentloaded'):page.locator('#ns-apply').click()
        wait_routes(page);select(page,'boston');page.locator('#demoWeather').click();page.locator('#weatherRange').select_option('tomorrow')
        if not page.locator('#assistant').evaluate('el=>el.open'):page.locator('#assistant > summary').click()
        page.locator('#ns-input').fill('Ask the Workout Context Agent to explain the selected workout and weather.');page.locator('#ns-send').click()
        page.wait_for_function("document.querySelector('#ns-msgs').textContent.includes('INTENTIONALLY_WRONG_MODEL')",timeout=60000)
        need(len(seen)==1 and seen[0]['regionId']=='boston','Missing actual internal tool data')
        card=page.locator('#contextCard');need(card.is_visible() and seen[0]['weather']['window']['label'] in card.inner_text(),'Card missing exact weather window')
        need('2099' not in card.inner_text() and '999 km' not in card.inner_text(),'Model text contaminated card')
        select(page,'bellevue');need(not card.is_visible(),'Prior region context card did not clear')
        need(not errors,'Page errors: '+str(errors));print('PASS: actual internal agent + authoritative context card under scripted wrong model + invalidation',flush=True)
        print('V11 BROWSER REGRESSION PASS (model simulated; real Otari still separate).')
    finally:b.close()
