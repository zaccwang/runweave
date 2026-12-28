"""Phase 2.8 real Chrome acceptance: selected route actions, optional agent hub and explicit consent."""
import argparse,os
import json
from pathlib import Path
from xml.etree import ElementTree
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--origin",default="http://127.0.0.1:8080")
p.add_argument("--chromium-path",default=os.getenv("CHROMIUM_PATH"))
p.add_argument("--screenshots",type=Path)
a=p.parse_args()
if a.screenshots:a.screenshots.mkdir(parents=True,exist_ok=True)
def need(ok,msg):
    if not ok:raise AssertionError(msg)
def ready(page):
    page.wait_for_selector(
        '#routeState[data-state="results"]',
        state="attached",
        timeout=60000
    )
    page.locator("#routes .route").first.wait_for(
        state="visible",
        timeout=10000
    )
def plan(page):
    return page.evaluate("async()=> (await import('./app.mjs')).getPublicPlan()")
def trace(page):
    return page.evaluate("async()=> (await import('./trace-store.mjs')).traceRows()")
def shot(page,name,selector=None):
    if a.screenshots:
        if selector:page.locator(selector).screenshot(path=a.screenshots/name)
        else:page.screenshot(path=a.screenshots/name)
def geometry(page,w):
    b=page.evaluate("""()=>{const r=s=>document.querySelector(s).getBoundingClientRect().toJSON();
     return {width:document.documentElement.scrollWidth,actions:r('#routeActions'),inspect:r('#inspectWorkout'),download:r('#download'),
     cards:[...document.querySelectorAll('.route')].map(e=>e.getBoundingClientRect().toJSON()),map:r('#mapWorkspace'),
     workout:r('#route-detail'),tools:r('#agentTools'),peer:r('#peer-compare'),assistant:r('#assistant'),execution:r('#execution-trace'),
     assistantOpen:document.querySelector('#assistant').open,traceOpen:document.querySelector('#execution-trace').open,
     overflow:[...document.querySelectorAll('#routeActions,#agentTools,#peer-compare,#assistant,#execution-trace')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.id)};}""")
    need(b["width"]<=w and not b["overflow"],"Page or tool overflow: "+str(b["overflow"]))
    need(b["actions"]["top"]>=max(c["bottom"] for c in b["cards"])-1,"Route actions not after candidate cards")
    need(b["inspect"]["right"]<=b["download"]["left"]+1,"Route actions overlap")
    need(abs(b["workout"]["top"]-b["map"]["bottom"])<=2,"Workout not fused to map")
    need(b["tools"]["top"]>=b["workout"]["bottom"] and b["peer"]["top"]>=b["tools"]["top"],"Agent tools overlap primary planner")
    if w>760 and not b["assistantOpen"] and not b["traceOpen"]:
        need(b["assistant"]["top"]>=b["peer"]["bottom"] and b["execution"]["left"]>=b["assistant"]["right"],"Collapsed tools not side by side")
    else:
        need(b["assistant"]["top"]>=b["peer"]["bottom"] and b["execution"]["top"]>=b["assistant"]["bottom"],"Opened or mobile tools should stack")
        need(abs(b["assistant"]["width"]-b["peer"]["width"])<=2,"Assistant does not take full width")
    return b
def download_gpx(page,letter):
    with page.expect_download() as d:
        page.locator("#download").click()
    item=d.value
    need(item.suggested_filename==f"runweave-bellevue-route-{letter}.gpx","Wrong selected-route filename")
    xml=Path(item.path()).read_text(encoding="utf-8")
    points=ElementTree.fromstring(xml).findall(".//{http://www.topografix.com/GPX/1/1}trkpt")
    need(len(points)>2 and points[0].attrib==points[-1].attrib,"Exported route is not a closed loop")
    need("OpenStreetMap contributors" in xml,"GPX attribution missing")
    return xml

with sync_playwright() as pw:
    options={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path:options["executable_path"]=a.chromium_path
    else:options["channel"]="chrome"
    browser=pw.chromium.launch(**options)
    try:
        for w,h in [(1440,900),(1280,800),(1024,768),(768,1024),(390,844),(320,700)]:
            page=browser.new_page(viewport={"width":w,"height":h},is_mobile=w<=760,has_touch=w<=760,device_scale_factor=1,reduced_motion="reduce",accept_downloads=True)
            errors=[];requests=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:requests.append(r.url))
            page.goto(a.origin.rstrip("/"),wait_until="domcontentloaded");ready(page)
            initial=plan(page)
            b=geometry(page,w)
            need(not b["assistantOpen"] and not b["traceOpen"],"Optional agents open by default")
            need(page.locator("#routeActions").is_visible() and not page.locator("#download").is_disabled(),"Missing route actions")
            shot(page,f"phase28-{w}-routes.png","#runSurface")
            text_a=download_gpx(page,"a")
            page.locator(".route").nth(1).click()
            need(page.locator("#download").get_attribute("aria-label")=="Export Route B as GPX","Export label stale")
            need(page.locator("#inspectWorkout").get_attribute("aria-label")=="Inspect Route B workout","Inspection label stale")
            need(download_gpx(page,"b")!=text_a,"Selected route export unchanged")
            page.locator("#inspectWorkout").click()
            page.wait_for_function("location.hash==='#route-detail'")
            page.wait_for_function("""()=>{const h=document.querySelector('.site-header').getBoundingClientRect(),t=document.querySelector('#workoutRouteHeading').getBoundingClientRect();return t.top>=h.bottom-2&&t.bottom<=innerHeight;}""")
            need(page.locator("#selectedBadge").inner_text()=="ROUTE B","Workout navigation lost route selection")
            need(plan(page)==initial,"Navigation/export changed the route plan")
            page.locator(".site-nav a[href='#agentTools']").click()
            page.wait_for_function("location.hash==='#agentTools'")
            need(not page.locator("#assistant").evaluate("e=>e.open"),"Agent navigation opened AI chat automatically")
            geometry(page,w)
            shot(page,f"phase28-{w}-agent-hub.png","#agentTools")
            # Direct peer remains explicit. Decline to exercise actual consent and trace without external traffic.
            before=trace(page);req_before=len(requests)
            page.locator("#peerGenerate").click()
            page.wait_for_selector("#peerConsent[open]")
            need("No personal history, weather, or model key is sent" in page.locator("#peerConsentDescription").inner_text(),"Missing privacy notice")
            payload=json.loads(page.locator("#peerPayload").inner_text())
            need(payload["regionId"]=="bellevue" and "history" not in payload and "weather" not in payload,"Inappropriate peer payload")
            need(page.evaluate("""()=>{const d=document.querySelector('#peerConsent'),p=document.querySelector('#peerPayload'),r=d.getBoundingClientRect();
                return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&p.scrollWidth<=p.clientWidth+1;}"""),"Consent layout clipped")
            shot(page,f"phase28-{w}-consent.png","#peerConsent")
            page.get_by_role("button",name="Keep local").click()
            page.wait_for_function("document.querySelector('#peerStatus').textContent.includes('Declined. No peer request')")
            after=trace(page)
            need(len(after)>=len(before) and after[-1]["kind"]=="consent" and after[-1]["status"]=="declined","Declined peer trace missing")
            need(plan(page)==initial,"Declined peer changed route plan")
            need(not any("/bridge/action-bridge.html" in u or "api.open-meteo.com" in u for u in requests[req_before:]),"External bridge/forecast request after decline")
            page.locator("#peer-compare a[href='#execution-trace']").click()
            need(page.locator("#execution-trace").evaluate("e=>e.open"),"Trace deep link failed")
            need("Consent decision" in page.locator("#traceEvents").inner_text(),"Real consent event not rendered")
            geometry(page,w)
            shot(page,f"phase28-{w}-trace.png","#execution-trace")
            page.locator("#traceHeading").click()
            page.locator("#assistant-heading").click()
            page.wait_for_selector('#assistant[data-assistant-state="ready"]',timeout=30000)
            need(page.locator("#assistant").evaluate("e=>e.open") and page.locator("#agent-app").is_visible(),"Assistant mount inaccessible")
            need("chosen model provider" in page.locator(".assistant-note").inner_text(),"Provider warning missing")
            geometry(page,w)
            page.locator("#assistant-heading").click()
            # Invalid workout hides the export/inspection actions, not just stale labels.
            page.locator("#budget").fill("20")
            page.wait_for_selector('#routeState[data-state="invalid"]')
            need(not page.locator("#routeActions").is_visible() and page.locator("#download").is_disabled(),"Stale selected-route actions on invalid workout")
            page.locator("#budget").fill("45")
            page.locator("#generate").click();ready(page)
            need(page.locator("#routeActions").is_visible(),"Actions did not recover")
            need(not errors,"Page errors: "+str(errors))
            need(not any("api.open-meteo.com" in u or "/bridge/action-bridge.html" in u for u in requests),"Unexpected remote action or live forecast")
            print(f"PASS {w}x{h}: selected GPX, inspection, agent hub, consent, trace and invalid recovery",flush=True)
            page.close()
        print("UI V2 PHASE 2.8 BROWSER PASS",flush=True)
    finally:browser.close()
