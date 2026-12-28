"""Real Chrome acceptance for Phase 2.4. Serve local RunWeave first.
Verifies the separate intro, continuous map/workout panel, first-use states
and recovery. No model key, peer invocation, or real forecast request.
"""
import argparse,os
from pathlib import Path
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--origin",default="http://127.0.0.1:8080")
p.add_argument("--chromium-path",default=os.getenv("CHROMIUM_PATH"))
p.add_argument("--screenshots",type=Path)
a=p.parse_args()
if a.screenshots:a.screenshots.mkdir(parents=True,exist_ok=True)

def need(ok,msg):
    if not ok:raise AssertionError(msg)
def wait_state(page,kind):
    page.wait_for_function("kind=>document.querySelector('#routeState')?.dataset.state===kind",arg=kind,timeout=60000)
def routes(page):
    wait_state(page,"results");page.wait_for_selector(".route",timeout=60000)
def shot(page,name,selector=None):
    if a.screenshots:
        if selector:page.locator(selector).screenshot(path=a.screenshots/name)
        else:page.screenshot(path=a.screenshots/name)

with sync_playwright() as pw:
    kw={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path:kw["executable_path"]=a.chromium_path
    else:kw["channel"]="chrome"
    browser=pw.chromium.launch(**kw)
    try:
        for w,h in [(1440,900),(1280,800),(1024,768),(768,1024),(390,844),(320,700)]:
            page=browser.new_page(viewport={"width":w,"height":h},is_mobile=w<761,has_touch=w<761,device_scale_factor=1,reduced_motion="reduce")
            errors=[];req=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:req.append(r.url))
            # Delay only the initial local graph metadata fetch, so the true
            # loading state can be observed before any route computation.
            page.add_init_script("""(()=>{const fetch0=window.fetch.bind(window);
              window.fetch=async (...args)=>{
                if(String(args[0]).endsWith('/data/graph.json'))await new Promise(r=>setTimeout(r,850));
                return fetch0(...args);
              };
            })()""")
            page.goto(a.origin.rstrip("/"),wait_until="commit")
            page.wait_for_selector('#routeState[data-state="loading"]',timeout=10000)
            need(page.locator("#download").is_disabled(),"Export available before routes")
            need(not page.locator("#phaseExplorer").is_visible(),"Workout shown before routes")
            routes(page)
            b=page.evaluate("""()=>{const r=s=>document.querySelector(s).getBoundingClientRect().toJSON();
             return {w:document.documentElement.scrollWidth,header:r('.site-header'),intro:r('#productIntro'),toolbar:r('.controls'),context:r('#run-context'),
              surface:r('#runSurface'),row:r('#mapWorkspace'),map:r('.map.panel'),rail:r('#routeSidebar'),workout:r('#route-detail'),
              cards:[...document.querySelectorAll('.route')].map(e=>e.getBoundingClientRect().toJSON())};
            }""")
            need(b["w"]<=w,"Page horizontal overflow")
            need(b["intro"]["top"]>=b["header"]["bottom"],"Intro overlaps header")
            need(b["toolbar"]["top"]>=b["intro"]["bottom"],"Intro overlaps planner")
            need(0<=b["context"]["top"]-b["toolbar"]["bottom"]<=24 and 0<=b["surface"]["top"]-b["context"]["bottom"]<=24,"Context not between workout and route workspace")
            need(b["intro"]["height"]<=(740 if w>760 else 700 if w>620 else 850),"Intro creates excessive height")
            need(page.locator("#demoSlot").is_visible(),"Product demo did not load")
            need(abs(b["workout"]["top"]-b["row"]["bottom"])<=2,"Workout not fused to map row")
            need(abs(b["surface"]["bottom"]-b["workout"]["bottom"])<=2,"Workout outside shared surface")
            need(abs(b["surface"]["x"]+1-b["workout"]["x"])<=2,"Workout not full width")
            if w>980:
                need(b["rail"]["left"]>=b["map"]["right"]-1 and abs(b["rail"]["top"]-b["map"]["top"])<=2,"Map and rail not adjacent")
                if w>=1280 and h>=800:need(max(c["bottom"] for c in b["cards"])-b["row"]["top"]<=h-b["header"]["height"]-8,"Cards below map workspace viewport")
            else:
                need(b["rail"]["top"]>=b["map"]["bottom"]-1,"Rail doesn't stack after map")
            shot(page,f"phase24-initial-{w}.png")
            shot(page,f"phase24-workspace-{w}.png","#runSurface")
            # Invalid budget and local recovery; show correct state with no stale map/GPX.
            page.locator("#budget").fill("20")
            wait_state(page,"invalid")
            need(page.locator("#generate").is_disabled() and page.locator("#peerGenerate").is_disabled(),"Invalid request still enabled")
            need(page.locator("#fitBudget").is_visible(),"Budget recovery not present")
            need(not page.locator("#routes").is_visible() and not page.locator("#detailLimits").is_visible(),"Stale result after edit")
            shot(page,f"phase24-invalid-{w}.png","#routeSidebar")
            page.locator("#routeStateAction").click()
            need(page.evaluate("document.activeElement.id==='budget'"),"Review didn't focus budget")
            page.locator("#budget").fill("45")
            wait_state(page,"ready")
            page.locator("#routeStateAction").click();routes(page)
            # Simulate a real HTTP failure for one locally served graph.
            if w in (1280,390):
                pattern="**/data/new-york/graph.json"
                page.route(pattern,lambda r:r.fulfill(status=503,body="Synthetic local test failure"))
                page.locator("#regionSelect").select_option("new-york")
                wait_state(page,"region-error")
                need(page.locator("#retryRegion").is_visible(),"Region retry missing")
                need(page.locator("#routeStateAction").inner_text()=="Retry area","Wrong recovery")
                need(page.locator("#generate").is_disabled() and not page.locator("#phaseExplorer").is_visible(),"Stale controls after local load failure")
                shot(page,f"phase24-area-error-{w}.png","#routeSidebar")
                page.unroute(pattern)
                page.locator("#routeStateAction").click();routes(page)
                need(page.locator("#regionSelect").input_value()=="new-york","Retry changed area")
                need(not page.locator("#retryRegion").is_visible(),"Retry remains after successful reload")
            page.locator("#tryExample").click();routes(page)
            page.wait_for_selector(".window-card.chosen")
            need(page.locator("#regionSelect").input_value()=="bellevue","Guided example didn't select Bellevue")
            need("Illustrative forecast" in page.locator("#routeWeather").inner_text(),"Sample provenance missing")
            need(page.locator("#exampleNotice").is_visible(),"Sample notice missing")
            page.locator(".route").nth(1).click()
            need(page.locator("#selectedBadge").inner_text()=="ROUTE B","Integrated workout not synchronized")
            page.locator(".phase-choice").nth(1).click()
            need("Phase 2 · Tempo" in page.locator("#mapInspection").inner_text(),"Map phase inspection lost")
            page.locator("#clearInspection").click()
            need(page.evaluate("document.documentElement.scrollWidth")<=w,"Final page overflow")
            need(not errors,"Page errors: "+str(errors))
            need(not any("api.open-meteo.com" in u or "/bridge/action-bridge.html" in u for u in req),"Unexpected external request")
            print(f"PASS {w}x{h}: intro, shared surface, first-use/recovery, guided sample and workout sync",flush=True)
            page.close()
        print("UI V2 PHASE 2.4 BROWSER PASS",flush=True)
    finally:browser.close()
