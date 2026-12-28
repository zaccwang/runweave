"""Local Phase 2 smoke test: real map/profile drawing and responsive layout.
No credentials, external request or authorized peer call. Requires Playwright
and Chrome/Chromium plus local RunWeave. Optional screenshots remain local.
"""
import argparse, os
from pathlib import Path
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--origin",default="http://127.0.0.1:8080")
p.add_argument("--chromium-path",default=os.getenv("CHROMIUM_PATH"))
p.add_argument("--screenshots",type=Path)
a=p.parse_args()
if a.screenshots:a.screenshots.mkdir(parents=True,exist_ok=True)

def check(condition,message):
    if not condition:raise AssertionError(message)

def wait_routes(page):
    page.wait_for_selector(".route",timeout=60000)
    page.wait_for_function("!document.querySelector('#generate').disabled")

def shot(page,name,selector=None):
    if a.screenshots:
        if selector:page.locator(selector).screenshot(path=a.screenshots/name)
        else:page.screenshot(path=a.screenshots/name)

def plan(page):
    return page.evaluate("async()=> (await import('./app.mjs')).getPublicPlan()")

def canvas(page,id):
    return page.locator("#"+id).evaluate("el=>el.toDataURL()")

def no_overflow(page,w):
    check(page.evaluate("document.documentElement.scrollWidth")<=w,f"Page overflows {w}px")
    check(page.locator("#comparisonTable").evaluate("el=>el.scrollWidth<=el.clientWidth"),"Comparison table overflows its panel")

with sync_playwright() as pw:
    args={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path:args["executable_path"]=a.chromium_path
    else:args["channel"]="chrome"
    browser=pw.chromium.launch(**args)
    try:
        for w,h in [(1366,900),(390,844),(320,700),(768,1024)]:
            page=browser.new_page(viewport={"width":w,"height":h},has_touch=w<761,is_mobile=w<761,device_scale_factor=1)
            errors=[];requests=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:requests.append(r.url))
            page.goto(a.origin.rstrip("/"));wait_routes(page)
            check(page.locator("#comparisonPanel").is_visible(),"Comparison missing before forecast")
            check(not page.locator("#comparisonTable").is_visible(),"Comparison should start collapsed")
            check(not page.locator("#routeWeather").is_visible(),"No forecast but weather context displayed")
            page.locator("#tryExample").click();wait_routes(page)
            page.wait_for_selector(".window-card.chosen")
            check("Illustrative forecast" in page.locator("#routeWeather").inner_text(),"Sample source absent near metrics")
            check(not page.locator("#comparisonTable").is_visible(),"Sample should not auto-expand comparison")
            page.locator("#comparisonPanel > summary").click()
            check(page.locator("#comparisonTable thead th").count()==4,"Missing route columns")
            original=plan(page)
            signals=page.locator("#comparisonTable tbody tr").filter(has_text="Work-phase signals").first.locator("td").all_inner_texts()
            check([int(x) for x in signals]==[r["workSignals"] for r in original["routes"]],"Table differs from worker result")
            no_overflow(page,w)
            shot(page,f"comparison-{w}.png","#comparisonPanel")
            phase=page.locator(".phase-choice").nth(1)
            before_map,before_profile=canvas(page,"map"),canvas(page,"elevation")
            phase.focus();page.keyboard.press("Enter")
            check(phase.get_attribute("aria-pressed")=="true","Keyboard phase selection failed")
            check("Phase 2 · Tempo" in page.locator("#mapInspection").inner_text(),"Map phase label mismatch")
            check("Phase 2 · Tempo" in page.locator("#inspectionSummary").inner_text(),"Inspector mismatch")
            check(canvas(page,"map")!=before_map,"Map pixels did not change")
            check(canvas(page,"elevation")!=before_profile,"Elevation pixels did not change")
            check(plan(page)==original,"Inspection modified workout or engine route list")
            shot(page,f"inspection-{w}.png","#route-detail")
            shot(page,f"map-phase-{w}.png",".map.panel")
            slider=page.locator("#routePosition");slider.focus();page.keyboard.press("End")
            check("Phase 3 · Cool-down" in page.locator("#inspectionSummary").inner_text(),"Finish phase mismatch")
            check("phase 3" in slider.get_attribute("aria-valuetext"),"Accessible slider missing phase")
            if page.locator(".window-card").count()>1:
                page.locator("#weatherToggle").click()
                page.locator(".window-card").nth(1).click()
                check(page.locator(".window-card.chosen").count()==1,"Multiple selected forecast cards")
                check("Phase 3 · Cool-down" in page.locator("#inspectionSummary").inner_text(),"Weather selection reset route inspection")
                check(plan(page)==original,"Weather selection reranked or modified route list")
            shot(page,f"weather-{w}.png",".context-card:first-child")
            page.locator("#clearInspection").click()
            check(not page.locator("#mapInspection").is_visible(),"Clear did not restore whole loop")
            page.locator(".phase-choice").first.click()
            page.locator(".route").nth(1).click()
            check(not page.locator("#mapInspection").is_visible(),"Inspection persisted across route switch")
            check(page.locator("#comparisonTable thead th.selected-column").inner_text()=="Route B","Selected comparison column mismatch")
            check("Top match" in page.locator(".route").first.inner_text(),"Selection changed engine rank")
            page.locator(".phase-choice").first.click()
            page.locator("[data-mode=hill]").click()
            check(not page.locator("#comparisonPanel").is_visible() and not page.locator("#phaseExplorer").is_visible(),"Stale UI after plan change")
            page.locator("#generate").click();wait_routes(page)
            check("Work ascent / km" in page.locator("#comparisonTable").text_content(),"Hill objective not shown")
            page.locator("#regionSelect").select_option("boston");wait_routes(page)
            check(not page.locator("#routeWeather").is_visible() and not page.locator("#mapInspection").is_visible(),"Stale weather or cursor after region switch")
            check("headwind estimate" not in page.locator("#comparisonTable").text_content(),"Old weather metrics survived")
            no_overflow(page,w)
            check(not any("api.open-meteo.com" in url or "/bridge/action-bridge.html" in url for url in requests),"Unexpected external weather/peer request")
            check(not errors,"Page errors: "+str(errors))
            print(f"PASS {w}x{h}: measured comparison, canvas synchronization, keyboard, weather source, invalidation, overflow",flush=True)
            page.close()
        print("UI V2 PHASE 2 BROWSER PASS",flush=True)
    finally:browser.close()
