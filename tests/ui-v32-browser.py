"""V3.2 RouteWeave service portal acceptance against local or hosted origin.
Uses actual public action handlers and graphs, no model/provider/peer calls.
"""
import argparse
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--origin",default="http://localhost:8081")
p.add_argument("--chromium-path",default=os.getenv("CHROMIUM_PATH"))
p.add_argument("--screenshots",type=Path)
a=p.parse_args()
if a.screenshots:a.screenshots.mkdir(parents=True,exist_ok=True)
own=urlsplit(a.origin).netloc

def need(ok,message):
    if not ok:raise AssertionError(message)

def state(page,value):
    page.wait_for_selector(f'#playground[data-state="{value}"]',state='attached',timeout=60000)

def response(page):
    return json.loads(page.locator("#responseJSON").inner_text())

def no_overflow(page,w):
    need(page.evaluate("document.documentElement.scrollWidth")<=w,"Page horizontal overflow")
    need(page.evaluate("""()=>[...document.querySelectorAll('.service-hero,.playground-console,.request-pane,.response-pane,.region-card-grid,.connection-grid')].every(e=>e.scrollWidth<=e.clientWidth+1)"""),"Portal block overflow")

def shot(page,name,selector=None):
    if a.screenshots:
        if selector:page.locator(selector).screenshot(path=a.screenshots/name)
        else:page.screenshot(path=a.screenshots/name,full_page=True)

with sync_playwright() as pw:
    options={"headless":True,"args":["--disable-dev-shm-usage"]}
    options.update({"executable_path":a.chromium_path} if a.chromium_path else {"channel":"chrome"})
    browser=pw.chromium.launch(**options)
    try:
        for w,h in [(1440,900),(1024,768),(768,1024),(390,844),(320,700)]:
            page=browser.new_page(viewport={"width":w,"height":h},is_mobile=w<=760,has_touch=w<=760,device_scale_factor=1,reduced_motion="reduce",accept_downloads=True)
            paths=[];outside=[];errors=[]
            def track(r):
                u=urlsplit(r.url)
                if u.scheme in ("http","https"):
                    (paths if u.netloc==own else outside).append(u.path if u.netloc==own else r.url)
            page.on("request",track);page.on("pageerror",lambda e: errors.append(str(e)))
            page.route("**/*",lambda r:r.continue_() if urlsplit(r.request.url).netloc==own else r.abort())
            page.goto(a.origin)
            page.wait_for_selector('#assistant[data-assistant-state="idle"]',state="attached")
            page.wait_for_function("document.querySelector('#serviceRegionCount').textContent==='3'")
            need("V3.2" in page.locator("#buildVersion").text_content(),"Wrong specialist build")
            need(page.locator("#map").count()==0 and page.locator("#regionCards article").count()==3,"Portal still resembles planner or missing data cards")
            need(not any(x.endswith(("/graph.bin","/runtime/index.js","/app.mjs")) for x in paths),"Eager graph, model or planner request")
            need(page.locator("#responseJSON").inner_text()=="No response yet.","Fake initial response")
            need(page.locator("#requestJSON").count()==0 and page.locator("#requestPreview").is_visible(),"Cold JSON editor looks like a chat input")
            need(page.locator("textarea, [contenteditable=true]").count()==0,"Cold portal has a free-text box")
            no_overflow(page,w);shot(page,f"portal-{w}-cold.png")
            # Coverage card loads an actual executable example; graph bytes remain unloaded.
            page.locator('button[data-action="get_coverage"]').click()
            page.locator("#exampleRegion").select_option("new-york")
            page.locator("#executeAction").click();state(page,"success")
            coverage=response(page)
            need(coverage["ok"] and coverage["regionId"]=="new-york" and any(s["id"]==13 for s in coverage["publicStarts"]),"Incorrect real coverage")
            need(not any(x.endswith("/graph.bin") for x in paths),"Coverage loaded graph geometry")
            page.locator("#editRequest").click()
            page.locator("#requestJSON").fill('{"regionId":"boston"}')
            page.locator("#editRequest").click()
            need(page.locator("#requestJSON").count()==0 and json.loads(page.locator("#requestPreview").inner_text())=={"regionId":"boston"},"Valid draft not preserved")
            page.locator("#executeAction").click();state(page,"success")
            need(response(page)["regionId"]=="boston","Execution ignored edited draft")
            need(not any(x.endswith("/graph.bin") for x in paths),"Edited coverage loaded graph geometry")
            # Real route result with the existing public contract, not a model or stub.
            page.locator('button[data-action="generate_loops"]').click()
            args=json.loads(page.locator("#requestPreview").inner_text())
            need(args["regionId"]=="new-york" and args["publicStartId"]==13,"Selected-region example mismatch")
            page.locator("#executeAction").click();state(page,"success")
            result=response(page)
            need(result["ok"] and result["regionId"]=="new-york" and result["targetKm"]==5.25,"Incorrect route response")
            need(result["routeCount"]==3 and result["checks"]["status"]=="pass","Missing validated loops")
            need(all("nodes" not in r and "geometry" not in r for r in result["routes"]),"Public geometry leaked")
            need(page.locator("#previewRequest").is_visible(),"Missing local map validation")
            need(page.locator("#responseSummary tbody tr").count()==result["routeCount"],"Summary table differs from receipt")
            need(not any(x.endswith("/runtime/index.js") for x in paths),"Playground eagerly loaded assistant")
            no_overflow(page,w);shot(page,f"portal-{w}-response.png","#playground")
            href=page.locator("#previewRequest").get_attribute("href")
            page.locator('.portal-section-heading a[href="#execution-trace"]').click()
            need(page.locator("#execution-trace").evaluate("e=>e.open"),"Trace deep link failed")
            trace=page.evaluate("async()=> (await import('./trace-store.mjs')).traceRows()")
            need(trace[-1]["action"]=="generate_loops" and trace[-1]["channel"]=="Local API playground" and trace[-1]["result"]==result,"Incorrect trace source/result")
            # Edits must invalidate old displayed results before next execution.
            page.locator("#editRequest").click()
            need(page.locator("#requestJSON").is_visible() and page.locator("#editRequest").get_attribute("aria-expanded")=="true","Explicit editor did not open")
            need(json.loads(page.locator("#requestJSON").input_value())==args,"Editor did not preserve the sample")
            page.locator("#requestJSON").fill("{")
            need(not page.locator("#previewRequest").is_visible() and page.locator("#copyResponse").is_disabled(),"Stale response after edit")
            page.locator("#editRequest").click()
            need(page.locator("#requestJSON").count()==0 and page.locator("#requestPreview").inner_text()=="{","Closing editor lost draft or left editor mounted")
            page.locator("#executeAction").click();state(page,"invalid")
            page.locator("#editRequest").click()
            need(page.locator("#requestJSON").input_value()=="{","Reopening editor lost draft")
            page.locator("#requestJSON").fill(json.dumps({**args,"detail":"geometry","private":"SECRET_SENTINEL"}))
            page.locator("#executeAction").click();state(page,"refused")
            need(response(page)["code"]=="INVALID_REQUEST","Private geometry request not refused")
            need("SECRET_SENTINEL" not in json.dumps(page.evaluate("async()=> (await import('./trace-store.mjs')).exportTrace()")),"Invalid free text leaked into export")
            if w in (1440,390):
                # Separate viewer receives only canonical public inputs, and independently computes real geometry.
                page.goto(a.origin.rstrip("/")+"/"+href.removeprefix("./"))
                page.locator("#routes .route").first.wait_for(state="visible",timeout=60000)
                need(page.locator("#regionSelect").input_value()=="new-york","Map viewer region mismatch")
                need("Public start ID 13" in page.locator("#origin option:checked").inner_text(),"Map viewer public start mismatch")
                need(page.locator("#budget").input_value()=="35","Map viewer budget mismatch")
                need(page.get_by_label("Phase 1 pace min:sec").input_value()=="6:40","Map viewer pace mismatch")
                need("recomputing independently" in page.locator("#previewInputNotice").inner_text().lower(),"Independent preview not explained")
                need(not page.locator("#retryRegion").is_visible(),"Unexpected map Retry")
                with page.expect_download() as download:page.locator("#download").click()
                xml=ElementTree.parse(download.value.path())
                pts=xml.findall(".//{http://www.topografix.com/GPX/1/1}trkpt")
                need(len(pts)>2 and pts[0].attrib==pts[-1].attrib,"Map preview GPX not a closed loop")
                shot(page,f"preview-{w}.png")
            need(not outside and not errors,f"Unexpected external request or page error: {outside}, {errors}")
            print(f"PASS {w}x{h}: cold portal, metadata-only coverage, real summary, trace, invalid recovery" + (", linked local map and GPX" if w in (1440,390) else ""),flush=True)
            page.close()
        print("UI V3.2 BROWSER ACCEPTANCE PASS (actual handlers; no provider or peer calls).",flush=True)
    finally:browser.close()
