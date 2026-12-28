"""Phase 2.7 local Chrome acceptance: compact context, forecast and history workflow."""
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
def ready(page):
    page.wait_for_selector('#routeState[data-state="results"]',timeout=60000)
def plan(page):
    return page.evaluate("async()=> (await import('./app.mjs')).getPublicPlan()")
def weather(page):
    return page.evaluate("async()=> (await import('./context-ui.mjs')).getWeatherContext()")
def shot(page,name):
    if a.screenshots:page.locator("#run-context").screenshot(path=a.screenshots/name)
def geometry(page,w):
    b=page.evaluate("""()=>{const r=s=>document.querySelector(s).getBoundingClientRect().toJSON();
      return {width:document.documentElement.scrollWidth,toolbar:r('.controls'),ctx:r('#run-context'),
      weather:r('#weatherPanel'),history:r('#historyPanel'),heading:r('.weather-toolbar .cardtop'),
      actions:r('.weather-toolbar .context-actions'),range:r('.weather-range'),surface:r('#runSurface'),
      row:r('#mapWorkspace'),workout:r('#route-detail'),historyOpen:document.querySelector('#historyPanel').open,
      cards:[...document.querySelectorAll('.window-card:not([hidden])')].map(e=>e.getBoundingClientRect().toJSON()),
      overflow:[...document.querySelectorAll('#weatherPanel,.weather-toolbar,.weather-range,.window-card:not([hidden]),.window-metrics,#historyPanel')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)};}""")
    need(b["width"]<=w and not b["overflow"],"Context or page horizontal overflow: "+str(b["overflow"]))
    need(0<=b["ctx"]["top"]-b["toolbar"]["bottom"]<=24,"Context not directly beneath workout")
    need(0<=b["surface"]["top"]-b["ctx"]["bottom"]<=24,"Map not directly after context")
    need(abs(b["ctx"]["left"]-b["toolbar"]["left"])<=2 and abs(b["ctx"]["width"]-b["toolbar"]["width"])<=2,"Context not full width")
    need(abs(b["workout"]["top"]-b["row"]["bottom"])<=2,"Map/workout fusion lost")
    if w>1100 and not b["historyOpen"]:
        need(b["history"]["left"]>=b["weather"]["right"] and abs(b["history"]["top"]-b["weather"]["top"])<=2,"History not compact at right")
    else:
        need(b["history"]["top"]>=b["weather"]["bottom"],"History does not stack below weather")
    if w>900:
        need(b["actions"]["left"]>=b["heading"]["right"] and b["range"]["left"]>=b["actions"]["right"],"Weather controls not horizontal")
    if w<=560:
        need(b["range"]["top"]>=b["actions"]["bottom"] and b["actions"]["top"]>=b["heading"]["bottom"],"Mobile weather controls overlap")
    return b

with sync_playwright() as pw:
    opts={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path:opts["executable_path"]=a.chromium_path
    else:opts["channel"]="chrome"
    browser=pw.chromium.launch(**opts)
    try:
        for w,h in [(1440,900),(1280,800),(1024,768),(768,1024),(390,844),(320,700)]:
            page=browser.new_page(viewport={"width":w,"height":h},is_mobile=w<=760,has_touch=w<=760,device_scale_factor=1,reduced_motion="reduce")
            errors=[];requests=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:requests.append(r.url))
            page.goto(a.origin.rstrip("/"));ready(page)
            b=geometry(page,w)
            need(not b["historyOpen"] and not b["cards"] and not page.locator(".weather-windows-row").is_visible(),"Initial context has empty forecast space or expanded history")
            if w>=1280:need(b["ctx"]["height"]<=150,"Empty desktop context takes excessive height")
            shot(page,f"phase27-{w}-initial.png")
            # No actual external weather call. Decline consent and verify unchanged state.
            dialogs=[]
            def decline(dialog):
                dialogs.append(dialog.message);dialog.dismiss()
            page.once("dialog",decline);page.locator("#liveWeather").click()
            need(dialogs and "No route start or activity data" in dialogs[0],"Live consent not shown")
            need(not weather(page)["ok"],"Declined forecast changed context")
            before=plan(page)
            page.locator("#weatherRange").select_option("tomorrow")
            page.locator("#demoWeather").click()
            page.wait_for_selector(".window-card.chosen");ready(page)
            need(weather(page)["ok"] and weather(page)["illustrative"],"Illustrative sample weather missing")
            need("Illustrative forecast" in page.locator("#weatherStatus").inner_text() and "Illustrative forecast" in page.locator("#routeWeather").inner_text(),"Forecast source not visible/synced")
            b=geometry(page,w)
            need(len(b["cards"])==1,"Default weather selection displays multiple cards")
            if w>=1280:need(b["ctx"]["height"]<=250 and b["cards"][0]["height"]<=105,"Selected weather strip too tall")
            shot(page,f"phase27-{w}-selected.png")
            if page.locator(".window-card").count()>1:
                old=weather(page)["window"]["start"]
                page.locator("#weatherToggle").click()
                b=geometry(page,w)
                need(len(b["cards"])==page.locator(".window-card").count() and len(b["cards"])>1,"Forecast alternatives hidden")
                if w>=1024:need(b["cards"][1]["left"]>=b["cards"][0]["right"],"Desktop cards not horizontal")
                if w<=560:need(b["cards"][1]["top"]>=b["cards"][0]["bottom"],"Mobile cards not stacked")
                shot(page,f"phase27-{w}-alternatives.png")
                page.locator(".window-card").nth(1).click()
                need(weather(page)["window"]["start"]!=old,"Selection did not change")
                page.locator("#weatherToggle").click()
                need(page.locator(".window-card:visible").count()==1 and page.locator(".window-card.chosen").is_visible(),"Collapsed state lost selection")
            need(plan(page)==before,"Weather context changed route inputs or computed candidates")
            # Existing history anchor must open the relocated disclosure and preserve imports.
            page.locator("a[href='#historyPanel']").click()
            need(page.locator("#historyPanel").evaluate("e=>e.open"),"History link did not open")
            page.locator("#historyFiles").set_input_files({"name":"synthetic.csv","mimeType":"text/csv","buffer":b"date,distance_km,duration_min,rpe\n2026-12-26,5.0,32,4\n"})
            page.wait_for_function("document.querySelector('#historyStatus').textContent.includes('Your imported activities')")
            imported=page.locator("#historyStatus").inner_text()
            geometry(page,w)
            page.locator("#historyPanel summary").first.click()
            geometry(page,w)
            if w in (1280,390):
                page.locator("#regionSelect").select_option("new-york");ready(page)
                need(not weather(page)["ok"] and page.locator(".window-card").count()==0 and not page.locator("#weatherToggle").is_visible(),"Old city weather survived region switch")
                need("New York" in page.locator("#weatherStatus").inner_text(),"New region not in status")
                need(page.locator("#historyStatus").text_content()==imported,"Region switch changed private activity history")
                geometry(page,w)
            page.locator("#tryExample").click();page.wait_for_selector("#exampleNotice");ready(page)
            need(weather(page)["illustrative"] and weather(page)["regionId"]=="bellevue","Guided sample no longer works")
            need(page.locator("#historyStatus").text_content()==imported,"Sample changed private history")
            need(not errors,"Page errors: "+str(errors))
            need(all(u.startswith(a.origin.rstrip("/")+"/") or u.startswith(("blob:","data:")) for u in requests),"External request occurred")
            print(f"PASS {w}x{h}: context order, compact forecast, alternatives, consent, history and sample",flush=True)
            page.close()
        print("UI V2 PHASE 2.7 BROWSER PASS",flush=True)
    finally:browser.close()
