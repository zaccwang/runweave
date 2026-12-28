"""Phase 2.3: live map focus, candidate card geometry and terrain/phase sync.
Run against the local site in real Chrome. No model key or external forecast.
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

def need(ok,msg):
    if not ok:raise AssertionError(msg)
def plan(page):
    return page.evaluate("async()=> (await import('./app.mjs')).getPublicPlan()")
def scale(page):
    return page.locator("#scale").evaluate("el=>el.style.width+'|'+el.textContent")
def press(page,on):
    need(page.locator("#showAlternatives").get_attribute("aria-pressed")==str(on).lower(),"Wrong overlay state")
    need(page.locator("#alternativeLegend").is_visible()==on,"Legend does not match displayed layer")
def shot(page,name,selector=None):
    if a.screenshots:
        if selector:page.locator(selector).screenshot(path=a.screenshots/name)
        else:page.screenshot(path=a.screenshots/name)

with sync_playwright() as pw:
    args={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path:args["executable_path"]=a.chromium_path
    else:args["channel"]="chrome"
    browser=pw.chromium.launch(**args)
    try:
        for w,h in [(1440,900),(1280,800),(1024,768),(768,1024),(390,844),(320,700)]:
            page=browser.new_page(viewport={"width":w,"height":h},has_touch=w<761,is_mobile=w<761,device_scale_factor=1)
            errors=[];requests=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:requests.append(r.url))
            page.goto(a.origin.rstrip("/"))
            page.wait_for_selector(".route",timeout=60000)
            page.wait_for_function("!document.querySelector('#generate').disabled")
            original=plan(page)
            need(len(original["routes"])==3,"Missing baseline candidates")
            press(page,False)
            need(page.locator("#mapTitle").inner_text()=="Route A","Map title not synced")
            need(page.evaluate("document.documentElement.scrollWidth")<=w,"Initial horizontal overflow")
            need(page.locator(".route .quick-metric").count()==6,"Quick metrics lost")
            cards=page.locator(".route").evaluate_all("es=>es.map(e=>e.getBoundingClientRect().toJSON())")
            if w>=1280 and h>=800:
                map_row=page.locator("#mapWorkspace").bounding_box();header=page.locator(".site-header").bounding_box()
                need(max(c["bottom"] for c in cards)-map_row["y"]<=h-header["height"]-8,"Three candidate cards do not fit in map workspace viewport")
            # Check text actually fits the card and compact phase controls,
            # including the smallest supported viewport.
            need(page.evaluate("""()=> [...document.querySelectorAll('.route,.quick-metric,.phase-choice,.phasebar')].every(e=>e.scrollWidth<=e.clientWidth+1)"""),"Card or phase content clipped")
            need(page.locator("#route-detail").evaluate("e=>e.previousElementSibling.id==='mapWorkspace'"),"Workout no longer directly follows map")
            shot(page,f"phase23-initial-{w}.png")
            default_canvas=page.locator("#map").evaluate("c=>c.toDataURL()")
            page.locator("#showAlternatives").click();press(page,True)
            need(page.locator("#map").evaluate("c=>c.toDataURL()")!=default_canvas,"Map overlay not redrawn")
            shot(page,f"phase23-overlay-{w}.png",".map.panel")
            # User-driven zoom must survive layer and card selection.
            page.locator("#plus").click();manual=scale(page)
            page.locator("#showAlternatives").click();press(page,False)
            need(scale(page)==manual,"Layer toggle reset manual zoom")
            page.locator(".route").nth(1).focus();page.keyboard.press("Enter")
            need(scale(page)==manual,"Route switch reset manual zoom")
            need(page.locator("#mapTitle").inner_text()=="Route B","Route card/map mismatch")
            need(page.locator("#selectedBadge").inner_text()=="ROUTE B","Workout not synced to selected route")
            page.locator("#fit").click()
            need(plan(page)==original,"Map UI changed plan/rank")
            # Click the real plotted distance axis rather than guessing a
            # phase's x-position from label widths. Exact midpoint -> 500.
            chart=page.locator("#elevation")
            chart.scroll_into_view_if_needed()
            dims=chart.evaluate("e=>({w:e.clientWidth,h:e.clientHeight})")
            chart.click(position={"x":40+(dims["w"]-55)/2,"y":40})
            seek_value=page.locator("#routePosition").input_value()
            need(abs(int(seek_value)-500)<=3,"Chart seek and slider diverged")
            need("Phase 2 · Tempo" in page.locator("#mapInspection").inner_text(),"Chart did not highlight work phase on map")
            need(page.locator(".phase-choice").nth(1).get_attribute("aria-pressed")=="true","Chart did not highlight corresponding phase control")
            chart.click(position={"x":10,"y":40})
            need(page.locator("#routePosition").input_value()==seek_value,"Axis margin incorrectly seeks")
            shot(page,f"phase23-workout-{w}.png","#route-detail")
            # Slider remains keyboard-operable; route finish belongs to final phase.
            page.locator("#routePosition").focus();page.keyboard.press("End")
            need(page.locator("#routePosition").input_value()=="1000","Keyboard slider failed")
            need("Phase 3 · Cool-down" in page.locator("#mapInspection").inner_text(),"End phase mismatch")
            page.locator("#clearInspection").click()
            need(not page.locator("#mapInspection").is_visible(),"Clear inspection failed")
            need(plan(page)==original,"Chart inspection changed plan")
            page.locator("#comparisonLink").click()
            need(page.locator("#comparisonTable").is_visible(),"Full metrics unavailable")
            page.locator("#comparisonPanel > summary").click()
            page.locator("#showAlternatives").click();press(page,True)
            page.locator("[data-mode=easy]").click()
            need(page.locator("#showAlternatives").is_disabled(),"Overlay available without routes")
            press(page,False)
            need(not page.locator("#phaseExplorer").is_visible(),"Stale workout after edit")
            page.locator("#generate").click();page.wait_for_selector(".route",timeout=60000)
            press(page,False)
            need(page.locator(".phase-choice").count()==1,"Easy workout phases not reflected")
            need(page.evaluate("document.documentElement.scrollWidth")<=w,"Final horizontal overflow")
            need(not errors,"Page errors: "+str(errors))
            need(not any("api.open-meteo.com" in u or "/bridge/action-bridge.html" in u for u in requests),"Unexpected external request")
            print(f"PASS {w}x{h}: compact cards, map layers, manual view, phase plot, keyboard seek and invalidation",flush=True)
            page.close()
        print("UI V2 PHASE 2.3 BROWSER PASS",flush=True)
    finally:browser.close()
