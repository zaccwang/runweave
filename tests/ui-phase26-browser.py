"""Phase 2.6 real-browser hero geometry + sample handoff acceptance (local only)."""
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
def top(page):
    page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
    page.wait_for_function("window.scrollY<2")
def handoff(page,focused=False):
    # No supplementary scrolling: verify the CTA itself placed the planner.
    page.wait_for_function("""()=>{const h=document.querySelector('.site-header').getBoundingClientRect(),
        p=document.querySelector('#planner').getBoundingClientRect();
        return window.scrollY>0&&p.top>=h.bottom-2&&p.top<=h.bottom+50;}""",timeout=10000)
    if focused:
        need(page.evaluate("document.activeElement.id==='planner'"),"Sample did not focus the real planner")
def geometry(page,w,h):
    # Test the title, CTA and actual dynamic canvas, not a mock/placeholder.
    b=page.evaluate("""()=>{const r=s=>document.querySelector(s).getBoundingClientRect().toJSON();
      const h=document.querySelector('#hero-title');return {width:document.documentElement.scrollWidth,
       header:r('.site-header'),hero:r('#productIntro'),title:r('#hero-title'),lineHeight:parseFloat(getComputedStyle(h).lineHeight),
       copy:r('.intro-copy'),action:r('.intro-actions'),button:r('#tryExample'),demo:r('#demoSlot'),
       map:r('#demoMap'),explain:r('.demo-explain'),planner:r('#planner'),panel:[...document.querySelectorAll('.demo-stage-panel:not([hidden])')].map(e=>({height:e.clientHeight,scroll:e.scrollHeight,width:e.clientWidth,scrollWidth:e.scrollWidth}))};}""")
    need(b["width"]<=w,"Horizontal page overflow")
    need(b["header"]["bottom"]<=b["hero"]["top"]+1,"Hero overlaps nav")
    need(b["copy"]["bottom"]<=b["action"]["top"]+1 and b["action"]["bottom"]<=b["demo"]["top"]+1,"Title, actions and demo are not stacked")
    need(b["button"]["top"]>=b["header"]["bottom"] and b["button"]["bottom"]<=h,"Sample CTA is below first viewport")
    need(b["demo"]["bottom"]<=b["hero"]["bottom"] and b["hero"]["bottom"]<=b["planner"]["top"]+1,"Hero overlaps workspace")
    need(all(p["scroll"]<=p["height"]+1 and p["scrollWidth"]<=p["width"]+1 for p in b["panel"]),"Demo text or chart clipped")
    if w>=1024:
        need(b["title"]["height"]<=b["lineHeight"]*1.1,"Desktop headline unexpectedly wraps")
    if w>=1280:
        need(b["demo"]["width"]>=1000 and b["map"]["height"]>=285,"Desktop demo has not enlarged")
        need(b["hero"]["height"]<=740,"Desktop hero excessively tall")
    if w>620:
        need(b["explain"]["left"]>=b["map"]["right"] and abs(b["explain"]["top"]-b["map"]["top"])<=3,"Demo panels not side by side")
        need(b["map"]["height"]>=230,"Desktop/tablet demo too short")
    else:
        need(b["explain"]["top"]>=b["map"]["bottom"],"Mobile demo not stacked")
        need(b["map"]["height"]>=178,"Mobile map too small")
    return b

with sync_playwright() as pw:
    kw={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path:kw["executable_path"]=a.chromium_path
    else:kw["channel"]="chrome"
    browser=pw.chromium.launch(**kw)
    try:
        for w,h in [(1440,900),(1280,800),(1024,768),(768,1024),(390,844),(320,700)]:
            reduced=w!=1440
            page=browser.new_page(viewport={"width":w,"height":h},is_mobile=w<=760,has_touch=w<=760,device_scale_factor=1,reduced_motion="reduce" if reduced else "no-preference")
            errors=[];requests=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:requests.append(r.url))
            page.goto(a.origin.rstrip("/"),wait_until="domcontentloaded")
            page.wait_for_selector("#demoSlot")
            ready(page)
            for i in range(3):
                page.locator(f'[data-demo-stage="{i}"]').click()
                page.wait_for_selector(f'#demoSlot[data-stage="{i}"][data-playing="false"]')
                top(page)
                b=geometry(page,w,h)
                if a.screenshots:
                    page.screenshot(path=a.screenshots/f"phase26-{w}-stage{i}.png")
            print(f'{w}x{h}: hero={round(b["hero"]["height"])}px, demo={round(b["demo"]["width"])}×{round(b["demo"]["height"])}px, map={round(b["map"]["width"])}×{round(b["map"]["height"])}px',flush=True)
            # Put the real planner in a different state, then return to landing.
            page.locator("#budget").fill("50")
            need(plan(page)["budget"]==50,"Setup budget edit failed")
            top(page)
            # Verify autoplay is stopped by the actual sample handoff, not manual scroll.
            page.locator("#demoPlay").click()
            top(page)
            page.wait_for_selector('#demoSlot[data-running="true"]')
            page.locator("#tryExample").click()
            handoff(page,focused=True)
            page.wait_for_selector("#exampleNotice")
            ready(page)
            page.wait_for_selector('#demoSlot[data-playing="true"][data-running="false"]')
            current=plan(page)
            need(current["regionId"]=="bellevue" and current["budget"]==45 and current["mode"]=="tempo","Sample did not load real workout")
            need(len(current["routes"])>0 and "Illustrative forecast" in page.locator("#routeWeather").inner_text(),"Sample route/weather missing")
            if a.screenshots:page.screenshot(path=a.screenshots/f"phase26-{w}-sample.png")
            # Secondary action is pure navigation: it must not reset the user's plan.
            page.locator("#budget").fill("55")
            before=plan(page)
            top(page)
            page.locator(".intro-planner-link").click()
            handoff(page)
            need(plan(page)==before,"Plan my own run reset the workout")
            need(not errors,"Page errors: "+str(errors))
            need(all(u.startswith(a.origin.rstrip("/")+"/") or u.startswith(("blob:","data:")) for u in requests),"Unexpected external network request")
            print(f"PASS {w}x{h}: enlarged hero, three stages and sample CTA scroll/focus/real data",flush=True)
            page.close()
        print("UI V2 PHASE 2.6 BROWSER PASS",flush=True)
    finally:browser.close()
