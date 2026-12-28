"""Phase 2.2 layout acceptance: actual viewport geometry and existing
local route selection/inspection. No model credentials or external calls.
Requires a running local site and Chrome/Chromium.
"""
import argparse,os,json
from pathlib import Path
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--origin",default="http://127.0.0.1:8080")
p.add_argument("--chromium-path",default=os.getenv("CHROMIUM_PATH"))
p.add_argument("--screenshots",type=Path,help="Optional local visual review folder")
a=p.parse_args()
if a.screenshots:a.screenshots.mkdir(parents=True,exist_ok=True)

def check(value,message):
    if not value:raise AssertionError(message)
def wait_routes(page):
    page.wait_for_selector(".route",timeout=60000)
    page.wait_for_function("!document.querySelector('#generate').disabled")
def bounds(page):
    return page.evaluate("""()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect().toJSON();
      return {viewport:{w:innerWidth,h:innerHeight,docW:document.documentElement.scrollWidth},
        header:rect('.site-header'),intro:rect('#productIntro'),toolbar:rect('.controls'),context:rect('#run-context'),main:rect('#mapWorkspace'),surface:rect('#runSurface'),
        map:rect('.map.panel'),canvas:rect('#map'),rail:rect('#routeSidebar'),workout:rect('#route-detail'),comparison:rect('#comparisonPanel'),
        fields:[...document.querySelector('.planner-fields').children].map(e=>e.getBoundingClientRect().toJSON()),
        cards:[...document.querySelectorAll('.route')].map(e=>e.getBoundingClientRect().toJSON())};
    }""")
def close(a,b,tolerance=3):
    return abs(a-b)<=tolerance
def validate_layout(page,w,h,initial=True):
    b=bounds(page)
    check(b["viewport"]["docW"]<=w, "Page horizontal overflow")
    check(b["canvas"]["height"]>=285 and b["canvas"]["width"]>=250,"Map too small")
    check(close(b["toolbar"]["x"],b["main"]["x"]) and close(b["toolbar"]["width"],b["main"]["width"]),"Toolbar not full width")
    check(0<=b["intro"]["top"]-b["header"]["bottom"]<=32,"Intro not beneath header")
    check(0<=b["toolbar"]["top"]-b["intro"]["bottom"]<=24,"Toolbar not directly beneath intro")
    check(0<=b["context"]["top"]-b["toolbar"]["bottom"]<=24,"Context not directly beneath toolbar")
    check(0<=b["main"]["top"]-b["context"]["bottom"]<=24,"Map row not directly beneath context")
    check(close(b["context"]["x"],b["toolbar"]["x"]) and close(b["context"]["width"],b["toolbar"]["width"]),"Context not full width")
    if w>980:
        check(close(b["map"]["top"],b["rail"]["top"]),"Map and route rail not top-aligned")
        check(close(b["map"]["bottom"],b["rail"]["bottom"]),"Map and rail not aligned at bottom")
        check(b["rail"]["left"]>=b["map"]["right"] and b["rail"]["left"]-b["map"]["right"]<=24,"Candidate routes not to the right")
        check(b["map"]["width"]>b["rail"]["width"],"Map is not the primary surface")
        check(all(c["x"]>=b["rail"]["x"] and c["right"]<=b["rail"]["right"]+1 for c in b["cards"]),"Card extends outside rail")
        check(all(b["cards"][i]["bottom"]<=b["cards"][i+1]["top"]+1 for i in range(len(b["cards"])-1)),"Cards not vertically stacked")
        if w>=1280 and h>=800 and initial:
            check(max(card["bottom"] for card in b["cards"])-b["main"]["top"]<=h-b["header"]["height"]-8,"Candidate cards below map workspace viewport")
    else:
        check(b["rail"]["top"]>=b["map"]["bottom"] and close(b["rail"]["x"],b["map"]["x"]),"Narrow layout not stacked")
    check(0<=b["workout"]["top"]-max(b["map"]["bottom"],b["rail"]["bottom"])<=3,"Workout detail not fused with map row")
    check(close(b["surface"]["top"],b["main"]["top"]) and close(b["surface"]["bottom"],b["workout"]["bottom"]),"Map and workout are not one surface")
    check(close(b["workout"]["width"],b["main"]["width"]) and close(b["workout"]["x"],b["main"]["x"]),"Workout not full width")
    check(b["comparison"]["top"]>=b["workout"]["bottom"],"Comparison inserted before workout")
    if w>1050:
        check(all(close(f["top"],b["fields"][0]["top"]) for f in b["fields"][:5]),"Desktop toolbar fields not in one row")
        # Action is intentionally aligned to the labeled control, not field top.
        check(b["fields"][5]["top"]<b["fields"][0]["bottom"],"Generate action moved to another row")
    return b

with sync_playwright() as pw:
    options={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path:options["executable_path"]=a.chromium_path
    else:options["channel"]="chrome"
    browser=pw.chromium.launch(**options)
    try:
        for w,h in [(1440,900),(1366,900),(1280,800),(1024,768),(768,1024),(390,844),(320,700)]:
            page=browser.new_page(viewport={"width":w,"height":h},is_mobile=w<761,has_touch=w<761,device_scale_factor=1)
            errors=[];req=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:req.append(r.url))
            page.goto(a.origin.rstrip("/"));wait_routes(page)
            b=validate_layout(page,w,h)
            print(f"{w}x{h} initial:",json.dumps({"toolbar":b["toolbar"],"map":b["map"],"rail":b["rail"],"workout":b["workout"],"card_bottom":max(c["bottom"] for c in b["cards"])}),flush=True)
            if a.screenshots:page.screenshot(path=a.screenshots/f"phase22-initial-{w}.png")
            page.locator("#tryExample").click();wait_routes(page)
            page.wait_for_selector(".window-card.chosen")
            check("Illustrative forecast" in page.locator("#routeWeather").inner_text(),"Sample weather source lost")
            page.evaluate("scrollTo(0,0)")
            page.wait_for_timeout(100)
            validate_layout(page,w,h,initial=False)
            if a.screenshots:page.screenshot(path=a.screenshots/f"phase22-sample-{w}.png")
            # The card can be selected in-place without changing the map's origin.
            original=page.evaluate("async()=> (await import('./app.mjs')).getPublicPlan()")
            page.locator(".route").nth(1).click()
            check("ROUTE B" in page.locator("#selectedBadge").inner_text(),"Workout didn't follow selected rail card")
            check(page.locator(".route").nth(1).get_attribute("aria-pressed")=="true","Route selection failed")
            check(original==page.evaluate("async()=> (await import('./app.mjs')).getPublicPlan()"),"Selection changed route plan")
            page.locator("#comparisonLink").click()
            check(page.locator("#comparisonPanel").evaluate("el=>el.open"),"Sidebar comparison link failed")
            check(page.locator("#comparisonTable").is_visible(),"Comparison unavailable")
            check(page.locator("#comparisonTable").evaluate("el=>el.scrollWidth<=el.clientWidth"),"Full table overflows")
            page.locator("#comparisonPanel > summary").click()
            page.locator(".phase-choice").nth(1).click()
            check("Phase 2 · Tempo" in page.locator("#mapInspection").inner_text(),"Phase inspection no longer linked")
            page.locator("#clearInspection").click()
            # Open workout editor and verify the toolbar still has no overflow.
            page.locator("#phaseEditor > summary").click()
            check(page.locator("#phases input").first.is_visible(),"Workout editor missing")
            check(page.evaluate("document.documentElement.scrollWidth")<=w,"Toolbar editor overflow")
            page.locator("#phaseEditor > summary").click()
            check(not errors,"Page errors: "+str(errors))
            check(not any("api.open-meteo.com" in u or "/bridge/action-bridge.html" in u for u in req),"Unexpected external request")
            print(f"PASS {w}x{h}: toolbar, map/rail, workout, comparison link and inspection",flush=True)
            page.close()
        print("UI V2 PHASE 2.2 BROWSER PASS",flush=True)
    finally:browser.close()
