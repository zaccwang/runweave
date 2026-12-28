"""Phase 2.5 real-browser acceptance, against the local RunWeave server."""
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
def stage(page,i):
    page.wait_for_selector(f'#demoSlot[data-stage="{i}"]',timeout=15000)
def state(page,playing,running):
    page.wait_for_selector(f'#demoSlot[data-playing="{str(playing).lower()}"][data-running="{str(running).lower()}"]',timeout=10000)
def snapshot(page):
    return page.evaluate("async()=>JSON.stringify((await import('./app.mjs')).getPublicPlan())")
def canvas(page):
    return page.locator("#demoMap").evaluate("c=>c.toDataURL()")
def shot(page,name):
    if a.screenshots:page.locator("#demoSlot").screenshot(path=a.screenshots/name)

with sync_playwright() as pw:
    kw={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path:kw["executable_path"]=a.chromium_path
    else:kw["channel"]="chrome"
    browser=pw.chromium.launch(**kw)
    try:
        for w,h in [(1440,900),(1280,800),(1024,768),(768,1024),(390,844),(320,700)]:
            auto=w==1440
            page=browser.new_page(viewport={"width":w,"height":h},is_mobile=w<761,has_touch=w<761,device_scale_factor=1,reduced_motion="no-preference" if auto else "reduce")
            errors=[];requests=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:requests.append(r.url))
            page.goto(a.origin.rstrip("/"),wait_until="domcontentloaded")
            page.wait_for_selector("#demoSlot")
            if auto:
                state(page,True,True);stage(page,1);stage(page,2);stage(page,0)
                page.locator("#demoPlay").click();state(page,False,False)
            else:
                stage(page,2);state(page,False,False)
            page.wait_for_selector('#routeState[data-state="results"]',timeout=60000)
            before=snapshot(page)
            for i in range(3):
                page.locator(f'[data-demo-stage="{i}"]').click()
                stage(page,i);state(page,False,False)
                need(page.locator(f'[data-demo-stage="{i}"]').get_attribute("aria-pressed")=="true","Stage button not selected")
                need(page.locator(["#demoPlan","#demoCompare","#demoInspect"][i]).is_visible(),"Wrong demo panel")
                need(page.evaluate("document.documentElement.scrollWidth")<=w,"Horizontal overflow")
                b=page.evaluate("""()=>{const r=s=>document.querySelector(s).getBoundingClientRect().toJSON();return {intro:r('#productIntro'),demo:r('#demoSlot'),map:r('#demoMap'),planner:r('#planner')}}""")
                need(b["demo"]["top"]>=b["intro"]["top"] and b["demo"]["bottom"]<=b["intro"]["bottom"]+1,"Demo outside hero")
                need(b["map"]["width"]>100 and b["map"]["height"]>80,"Map too small")
                need(b["planner"]["top"]>=b["intro"]["bottom"]-1,"Planner overlaps hero")
                if i==0:
                    need("7.01 km" in page.locator("#demoTarget").inner_text(),"Wrong target")
                    need(page.locator(".demo-plan-phase").count()==3,"Missing plan phases")
                    initial=canvas(page)
                if i==1:
                    need(page.locator(".demo-candidate").count()==3,"Missing routes")
                    need(canvas(page)!=initial,"Route traces did not render")
                    compared=canvas(page)
                if i==2:
                    need(page.locator(".demo-phase-segment").count()==3,"Missing phase segments")
                    need(page.locator("#demoElevation").is_visible(),"Missing elevation")
                    need(canvas(page)!=compared,"Inspection did not render")
                shot(page,f"phase25-{w}-stage{i}.png")
            need(snapshot(page)==before,"Demo changed user's plan")
            page.locator("#demoPlay").click();state(page,True,True)
            page.locator(".intro-planner-link").click()
            page.locator("#route-detail").scroll_into_view_if_needed()
            state(page,True,False)
            need(snapshot(page)==before,"Scrolling changed plan")
            page.locator("#demoSlot").scroll_into_view_if_needed()
            state(page,True,True)
            page.locator("#demoPlay").click();state(page,False,False)
            if auto:
                page.locator("#budget").fill("50")
                need(snapshot(page)!=before,"Planner edit did not apply")
                page.locator('[data-demo-stage="0"]').click()
                need("7.01 km" in page.locator("#demoTarget").inner_text(),"Planner changed public fixture")
            need(not errors,"Page errors: "+str(errors))
            need(all(u.startswith(a.origin.rstrip("/")+"/") or u.startswith(("blob:","data:")) for u in requests),"Unexpected network request")
            print(f"PASS {w}x{h}: real canvas, stages, accessibility, planner isolation and viewport pause",flush=True)
            page.close()
        print("UI V2 PHASE 2.5 BROWSER PASS",flush=True)
    finally:browser.close()
