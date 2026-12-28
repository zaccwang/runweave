"""Phase 2.1 browser acceptance. Run against local RunWeave, no external
forecast, AI key or authorized peer request. Optional separate Phase 2 local
origin for rendered-word comparison.
"""
import argparse,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--origin",default="http://127.0.0.1:8080")
p.add_argument("--baseline-origin",help="Optional separately served Phase 2 for comparison")
p.add_argument("--chromium-path",default=os.getenv("CHROMIUM_PATH"))
p.add_argument("--screenshots",type=Path)
a=p.parse_args()
if a.screenshots:a.screenshots.mkdir(parents=True,exist_ok=True)

def check(ok,message):
    if not ok:raise AssertionError(message)
def wait_routes(page):
    page.wait_for_selector(".route",timeout=60000)
    page.wait_for_function("!document.querySelector('#generate').disabled")
def word_count(page):
    # innerText excludes display:none and closed-details bodies in Chrome.
    # Measure the entire visible document regardless of vertical scroll.
    return len(re.findall(r"\b[\w]+(?:[-’'][\w]+)*\b",page.locator("main").inner_text()))
def shot(page,name):
    if a.screenshots:page.screenshot(path=a.screenshots/name,full_page=True)
def assert_no_page_overflow(page,w):
    check(page.evaluate("document.documentElement.scrollWidth")<=w,"Horizontal overflow at "+str(w))
def open_summary(page,id):
    page.locator("#"+id+" > summary").click()
def sample(page):
    page.locator("#tryExample").click()
    wait_routes(page)
    page.wait_for_selector(".window-card.chosen")
with sync_playwright() as pw:
    args={"headless":True,"args":["--disable-dev-shm-usage"]}
    if a.chromium_path:args["executable_path"]=a.chromium_path
    else:args["channel"]="chrome"
    browser=pw.chromium.launch(**args)
    try:
        for w,h in [(1366,900),(390,844),(320,700),(768,1024)]:
            page=browser.new_page(viewport={"width":w,"height":h},has_touch=w<761,is_mobile=w<761,device_scale_factor=1)
            errors=[];req=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:req.append(r.url))
            page.goto(a.origin.rstrip("/"));wait_routes(page)
            for id in ["phaseEditor","comparisonPanel","historyPanel","assistant","execution-trace","how-it-works"]:
                check(not page.locator("#"+id).evaluate("el=>el.open"),id+" should default collapsed")
            check(not page.locator("#comparisonTable").is_visible(),"Metrics not actually collapsed")
            check(not page.locator("#agent-app").is_visible(),"Assistant not actually collapsed")
            check(not page.locator("#traceEvents").is_visible(),"Trace not actually collapsed")
            check(page.locator(".route .quick-metric").count()==page.locator(".route").count()*2,"Unexpected quick metric count")
            check(page.locator("#phaseLegend button").count()==3,"Default workout timeline missing phases")
            check(not page.locator("#phaseFocus").is_visible(),"Inspection should be collapsed")
            check(page.locator("#generate").is_visible(),"Primary action missing")
            check(page.locator("#map").is_visible(),"Map missing")
            assert_no_page_overflow(page,w)
            initial_words=word_count(page)
            shot(page,f"phase21-initial-{w}.png")
            sample(page)
            check(page.locator(".window-card:visible").count()==1,"More than one forecast window displayed by default")
            check("Illustrative forecast" in page.locator("#weatherStatus").inner_text(),"Sample source not visible")
            check("Illustrative forecast" in page.locator("#routeWeather").inner_text(),"Route forecast label missing")
            sample_words=word_count(page)
            print(f"{w}x{h}: visible main text words initial={initial_words}, sample={sample_words}",flush=True)
            if a.baseline_origin:
                base=browser.new_page(viewport={"width":w,"height":h},has_touch=w<761,is_mobile=w<761,device_scale_factor=1)
                base.goto(a.baseline_origin.rstrip("/"));wait_routes(base)
                old_initial=word_count(base);sample(base);old_sample=word_count(base);base.close()
                print(f"Phase 2 baseline={old_initial}/{old_sample}; initial reduction {(1-initial_words/old_initial)*100:.1f}%; sample reduction {(1-sample_words/old_sample)*100:.1f}%",flush=True)
            shot(page,f"phase21-sample-{w}.png")
            open_summary(page,"comparisonPanel")
            check(page.locator("#comparisonTable").is_visible(),"Full comparison inaccessible")
            check("Work headwind estimate" in page.locator("#comparisonTable").inner_text(),"Forecast metric lost")
            check(page.locator("#comparisonTable").evaluate("el=>el.scrollWidth<=el.clientWidth"),"Table overflow")
            open_summary(page,"comparisonPanel")
            phase=page.locator(".phase-choice").nth(1)
            phase.focus();page.keyboard.press("Enter")
            check(page.locator("#phaseFocus").is_visible(),"Selected phase detail missing")
            check("Tempo" in page.locator("#phaseFocus").inner_text(),"Wrong inspected phase")
            check("Tempo" in page.locator("#mapInspection").inner_text(),"Map not synchronized")
            page.locator("#clearInspection").click()
            check(not page.locator("#phaseFocus").is_visible(),"Cleared phase detail still visible")
            if page.locator(".window-card").count()>1:
                page.locator("#weatherToggle").click()
                check(page.locator(".window-card:visible").count()==page.locator(".window-card").count(),"Alternatives inaccessible")
                page.locator(".window-card").nth(1).click()
                page.locator("#weatherToggle").click()
                check(page.locator(".window-card:visible").count()==1 and page.locator(".window-card.chosen").is_visible(),"Collapsed alternatives lost selected window")
            open_summary(page,"phaseEditor")
            check(page.locator("#phases input").first.is_visible(),"Workout editor inaccessible")
            open_summary(page,"phaseEditor")
            page.locator("a[href='#historyPanel']").click()
            check(page.locator("#historyPanel").evaluate("el=>el.open"),"History deep link did not open")
            check(page.locator("#historyFiles").is_visible(),"Import inaccessible")
            open_summary(page,"historyPanel")
            page.locator(".site-nav a[href='#agentTools']").click()
            check(page.evaluate("location.hash==='#agentTools'"),"Agent navigation did not reach the tools hub")
            check(not page.locator("#assistant").evaluate("el=>el.open"),"Agent hub forced AI assistant open")
            open_summary(page,"assistant")
            page.wait_for_selector('#assistant[data-assistant-state="ready"]',timeout=30000)
            check(page.locator("#agent-app").is_visible(),"Runtime mount inaccessible")
            check("chosen model provider" in page.locator(".assistant-note").inner_text(),"Model privacy warning missing")
            open_summary(page,"assistant")
            page.locator("#peer-compare a[href='#execution-trace']").click()
            check(page.locator("#execution-trace").evaluate("el=>el.open"),"Trace navigation did not open")
            open_summary(page,"execution-trace")
            # Confirm consent dialog visible without authorizing an external request.
            before=len(req);page.locator("#peerGenerate").click()
            check(page.locator("#peerConsent").is_visible(),"Peer consent missing")
            check("No personal history" in page.locator("#peerConsent").inner_text(),"Consent information missing")
            page.get_by_role("button",name="Keep local").click()
            page.wait_for_function("document.querySelector('#peerStatus').textContent.includes('Declined')")
            check(not any("/bridge/action-bridge.html" in u or "api.open-meteo.com" in u for u in req[before:]),"Network request after refusal")
            assert_no_page_overflow(page,w)
            check(not errors,"Page errors: "+str(errors))
            print(f"PASS {w}x{h}: disclosures, compact metrics, phase, weather, navigation, consent",flush=True)
            page.close()
        print("UI V2 PHASE 2.1 BROWSER PASS",flush=True)
    finally:browser.close()
