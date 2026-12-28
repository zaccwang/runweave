"""UI V2 Phase 1 browser smoke test; requires local RunWeave served + Chrome.
No model key, live weather, or authorized peer call. Synthetic activity fixture only.
"""
import argparse, os, time, json
from pathlib import Path
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--origin", default="http://127.0.0.1:8080")
p.add_argument("--chromium-path", default=os.getenv("CHROMIUM_PATH"))
p.add_argument("--screenshots", type=Path, help="Optional local visual evidence directory")
a=p.parse_args()
origin=a.origin.rstrip("/")
if a.screenshots: a.screenshots.mkdir(parents=True,exist_ok=True)

def need(cond,message):
    if not cond: raise AssertionError(message)

def wait_routes(page):
    page.wait_for_selector(".route",timeout=60000)
    page.wait_for_function("!document.querySelector('#generate').disabled")

def shot(page,name):
    if a.screenshots: page.screenshot(path=a.screenshots/name)

def bounds(page):
    return page.evaluate("""()=>({
      width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,
      map:document.querySelector('#map').getBoundingClientRect().toJSON(),
      generate:document.querySelector('#generate').getBoundingClientRect().toJSON(),
      context:document.querySelector('#run-context').getBoundingClientRect().toJSON(),
      planner:document.querySelector('#planner').getBoundingClientRect().toJSON(),
      toolbar:document.querySelector('.controls').getBoundingClientRect().toJSON()
    })""")

def assert_sample(page):
    page.wait_for_function("!document.querySelector('#tryExample').disabled")
    page.locator("#tryExample").click()
    wait_routes(page)
    page.wait_for_function("document.querySelector('#weatherRange').value==='tomorrow' && document.querySelector('.window-card')")
    data=page.evaluate("""async()=>{const app=await import('./app.mjs');const ctx=await import('./context-ui.mjs');return {plan:app.getPublicPlan(),weather:ctx.getWeatherContext()}}""")
    plan,weather=data["plan"],data["weather"]
    need(plan["regionId"]=="bellevue" and plan["mode"]=="tempo" and plan["budget"]==45,"Wrong sample planner")
    need(len(plan["phases"])==3 and [x["minutes"] for x in plan["phases"]]==[10,20,10],"Wrong sample phases")
    need(plan["routes"] and all(6.65<=x["km"]<=7.37 for x in plan["routes"]),"Unexpected example loop distances")
    need(weather["ok"] and weather["illustrative"] and weather["regionId"]=="bellevue","Sample weather not explicit")
    need("Illustrative forecast" in page.locator("#weatherStatus").inner_text(),"Weather source label missing")
    need("Top match" in page.locator(".route").first.inner_text(),"Engine rank missing")
    need("Selected" in page.locator(".route").first.inner_text(),"Selected route label missing")
    need("Work headwind estimate" in page.locator("#comparisonTable").text_content(),"Sample route headwind missing from full comparison")
    need(page.locator("#routeTarget").is_visible(),"Shared workout target missing")

with sync_playwright() as pw:
    kw={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path: kw["executable_path"]=a.chromium_path
    else: kw["channel"]="chrome"
    browser=pw.chromium.launch(**kw)
    try:
        desktop=browser.new_page(viewport={"width":1366,"height":900})
        errors=[];requests=[]
        desktop.on("pageerror",lambda e:errors.append(str(e)))
        desktop.on("request",lambda r:requests.append(r.url))
        desktop.goto(origin);wait_routes(desktop)
        b=bounds(desktop);print("Desktop bounds:",json.dumps(b),flush=True)
        need(b["documentWidth"]<=b["width"],"Desktop horizontal overflow")
        need(b["map"]["top"]-b["planner"]["top"]<650 and b["generate"]["bottom"]-b["planner"]["top"]<=900,"Map or Generate below desktop planner viewport")
        need(b["toolbar"]["bottom"]<=b["context"]["top"] and b["context"]["bottom"]<=b["map"]["top"],"Context not directly between the workout and core map")
        shot(desktop,"ui-v2-desktop.png")
        # Explicit public fixture, not any personal activity file.
        desktop.locator("#historyPanel summary").first.click()
        desktop.locator("#historyFiles").set_input_files({"name":"synthetic.csv","mimeType":"text/csv","buffer":b"date,distance_km,duration_min,rpe\n2026-12-26,5.0,32,4\n"})
        desktop.wait_for_function("document.querySelector('#historyStatus').textContent.includes('Your imported activities')")
        history=desktop.locator("#historyStatus").inner_text()
        desktop.locator("#regionSelect").select_option("new-york");wait_routes(desktop)
        desktop.locator("[data-mode=easy]").click();desktop.locator("#generate").click();wait_routes(desktop)
        before=len(requests);assert_sample(desktop)
        need(desktop.locator("#historyStatus").inner_text()==history,"Sample replaced existing activity import")
        need(not any("api.open-meteo.com" in u or "/bridge/action-bridge.html" in u for u in requests[before:]),"Sample invoked live forecast or a peer bridge")
        shot(desktop,"ui-v2-sample.png")
        second=desktop.locator(".route").nth(1)
        second.focus();desktop.keyboard.press("Enter")
        need(desktop.locator(".route").nth(1).get_attribute("aria-pressed")=="true","Keyboard route selection failed")
        need(desktop.evaluate("document.activeElement===document.querySelector('.route.active')"),"Focus lost after route selection")
        need("ROUTE B" in desktop.locator("#selectedBadge").inner_text(),"Selected detail not updated")
        # Normal vertical wheel scrolls the page, not the map.
        desktop.locator("#map").scroll_into_view_if_needed()
        rect=desktop.locator("#map").bounding_box()
        desktop.mouse.move(rect["x"]+rect["width"]/2,rect["y"]+rect["height"]/2)
        old=desktop.evaluate("({y:scrollY,scale:document.querySelector('#scale').style.width+'|'+document.querySelector('#scale').textContent})")
        desktop.mouse.wheel(0,250)
        desktop.wait_for_function("old=>scrollY>old",arg=old["y"])
        new=desktop.evaluate("document.querySelector('#scale').style.width+'|'+document.querySelector('#scale').textContent")
        need(new==old["scale"],"Normal page scroll also changed map zoom")
        need(not errors,"Desktop JS errors: "+str(errors));print("PASS desktop map-first layout, guided demo, history preservation, route selection/focus, wheel behavior",flush=True)
        for w,h in [(390,844),(768,1024)]:
            mobile=browser.new_page(viewport={"width":w,"height":h},has_touch=True,is_mobile=w<760,device_scale_factor=1)
            errs=[];mobile.on("pageerror",lambda e:errs.append(str(e)))
            mobile.goto(origin);wait_routes(mobile)
            b=bounds(mobile);print("Viewport",w,h,json.dumps(b),flush=True)
            need(b["documentWidth"]<=w,"Horizontal overflow at "+str(w))
            if w<760:
                need(not mobile.locator("#phaseEditor").evaluate("el=>el.open"),"Mobile advanced phases should initially be collapsed")
                mobile.locator("#phaseEditor summary").click()
                need(mobile.locator("#phases input").first.is_visible(),"Phase editor inaccessible")
                mobile.locator("#phaseEditor summary").click()
                mobile.locator("#panMap").click()
                need(mobile.locator("#panMap").get_attribute("aria-pressed")=="true","Touch pan toggle not active")
                need(mobile.locator("#map").evaluate("el=>getComputedStyle(el).touchAction")=="none","Touch pan CSS missing")
                mobile.locator("#panMap").click()
                need(mobile.locator("#map").evaluate("el=>getComputedStyle(el).touchAction")=="pan-y","Page scroll not restored")
            assert_sample(mobile)
            need(bounds(mobile)["documentWidth"]<=w,"Horizontal overflow after example at "+str(w))
            need(not errs,"Viewport JS errors: "+str(errs))
            shot(mobile,f"ui-v2-{w}.png")
            mobile.close()
        print("UI V2 PHASE 1 BROWSER PASS (local, no real provider/live weather/peer call).",flush=True)
    finally:
        browser.close()
