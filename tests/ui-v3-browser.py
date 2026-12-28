"""V3 cold-load and no-key planner acceptance. Fresh contexts; no real provider calls."""
import argparse
import json
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--origin", default="http://127.0.0.1:8080")
parser.add_argument("--chromium-path", default=os.getenv("CHROMIUM_PATH"))
args = parser.parse_args()
origin = args.origin.rstrip("/")
own = urlsplit(origin).netloc
scope = "local" if urlsplit(origin).hostname in ("localhost", "127.0.0.1", "::1") else "public"
boot_assets = ("/runtime/index.js", "/site-actions.js", "/runweave.network.json", "/agent-manifest.json")

def need(condition, message):
    if not condition:
        raise AssertionError(message)

def fresh(browser, width=1440, height=900):
    page = browser.new_page(viewport={"width": width, "height": height},
                            is_mobile=width <= 760, has_touch=width <= 760,
                            device_scale_factor=1, reduced_motion="reduce")
    paths, external, errors = [], [], []
    def request(r):
        url = urlsplit(r.url)
        if url.scheme in ("http", "https"):
            if url.netloc == own:
                paths.append(url.path)
            else:
                external.append(url.netloc)
    page.on("request", request)
    page.on("pageerror", lambda e: errors.append(str(e)))
    # Never let this acceptance script send traffic to a real provider or peer.
    page.route("**/*", lambda r: r.continue_() if urlsplit(r.request.url).netloc == own else r.abort())
    return page, paths, external, errors

def state(page, value, timeout=30000):
    page.wait_for_selector(f'#assistant[data-assistant-state="{value}"]', state="attached", timeout=timeout)

def ready(page):
    page.wait_for_selector('#routeState[data-state="results"]', state="attached", timeout=60000)
    page.locator("#routes .route").first.wait_for(state="visible", timeout=10000)

def boot_requests(paths):
    return [p for p in paths if p.endswith(boot_assets)]

def verify_idle(page, paths):
    state(page, "idle")
    need(not page.locator("#assistant").evaluate("e=>e.open"), "AI assistant opened without visitor action")
    need(not boot_requests(paths), "Optional boot assets requested before opening: " + str(boot_requests(paths)))
    need(page.locator("#ns-key").count() == 0, "Provider UI mounted on the local path")

def verify_no_outbound(external, errors):
    need(not external, "Unexpected outgoing request (blocked): " + str(external))
    need(not errors, "Uncaught page errors: " + str(errors))

with sync_playwright() as pw:
    options = {"headless": True, "args": ["--disable-dev-shm-usage"]}
    if args.chromium_path:
        options["executable_path"] = args.chromium_path
    else:
        options["channel"] = "chrome"
    browser = pw.chromium.launch(**options)
    try:
        for width, height in [(1440, 900), (390, 844)]:
            page, paths, external, errors = fresh(browser, width, height)
            page.goto(origin + "/", wait_until="domcontentloaded")
            ready(page)
            cold_ms = round(page.evaluate("performance.now()"), 1)
            verify_idle(page, paths)
            need(sum(p.endswith("/graph.bin") for p in paths) == 1, "Expected only one initial graph binary")
            need(not any("/data/new-york/" in p or "/data/boston/" in p for p in paths), "Unselected regions loaded")
            page.locator("#tryExample").click()
            page.wait_for_selector("#exampleNotice")
            ready(page)
            need("Illustrative forecast" in page.locator("#routeWeather").inner_text(), "No-key sample missing weather")
            page.locator(".route").nth(1).click()
            need(page.locator("#download").get_attribute("aria-label") == "Export Route B as GPX", "Selection did not update export")
            page.locator("#inspectWorkout").click()
            page.wait_for_function("location.hash==='#route-detail'")
            need(page.locator("#selectedBadge").inner_text() == "ROUTE B", "Selection lost during inspection")
            page.locator(".site-nav a[href='#agentTools']").click()
            verify_idle(page, paths)
            page.locator("#peerGenerate").click()
            page.wait_for_selector("#peerConsent[open]")
            page.get_by_role("button", name="Keep local").click()
            page.wait_for_function("document.querySelector('#peerStatus').textContent.includes('Declined. No peer request')")
            page.locator("#peer-compare a[href='#execution-trace']").click()
            need("Consent decision" in page.locator("#traceEvents").inner_text(), "Trace must work before AI boot")
            page.locator("#traceHeading").click()
            verify_idle(page, paths)
            need(page.evaluate("document.documentElement.scrollWidth<=innerWidth"), "Planner overflows viewport")
            start_ms = page.evaluate("performance.now()")
            page.locator("#assistant-heading").click()
            state(page, "ready")
            page.wait_for_selector("#ns-key")
            assistant_ms = round(page.evaluate("performance.now()") - start_ms, 1)
            need(page.locator("#agent-app").get_attribute("aria-busy") == "false", "Assistant remains busy")
            need(sum(p.endswith("/runtime/index.js") for p in paths) == 1, "Expected one actual runtime request")
            page.locator("#assistant-heading").click()
            page.locator("#assistant-heading").click()
            state(page, "ready")
            need(sum(p.endswith("/runtime/index.js") for p in paths) == 1, "Repeated runtime request")
            verify_no_outbound(external, errors)
            print(json.dumps({"viewport": f"{width}x{height}", f"{scope}_cold_routes_ms": cold_ms,
                              f"{scope}_open_assistant_ms": assistant_ms, "cold_optional_boot_requests": 0,
                              "assistant_entry_requests": 1, "status": "PASS"}), flush=True)
            page.close()
        # An initial URL fragment still opens the actual assistant without a user toggle.
        page, paths, external, errors = fresh(browser)
        page.goto(origin + "/?key=illustrative-ignored#assistant", wait_until="domcontentloaded")
        state(page, "ready")
        page.wait_for_selector("#ns-key")
        need(page.evaluate("location.search==='' && location.hash==='#assistant'"), "Ignored URL key or deep link regression")
        verify_no_outbound(external, errors)
        page.close()
        # Simulate a broken assistant release asset, not a failed planner.
        page, paths, external, errors = fresh(browser)
        page.route("**/runtime/index.js", lambda r: r.fulfill(status=503, body="Unavailable"))
        page.goto(origin + "/", wait_until="domcontentloaded")
        ready(page); verify_idle(page, paths)
        page.locator("#assistant-heading").click()
        state(page, "failed")
        need("continue planning locally" in page.locator("#assistant-status").inner_text(), "No recovery guidance")
        need(page.locator("#agent-app").get_attribute("aria-busy") == "false", "Busy state did not clear")
        page.locator("#assistant-heading").click()
        page.locator("#assistant-heading").click()
        state(page, "failed")
        need(sum(p.endswith("/runtime/index.js") for p in paths) == 1, "Partial mount restarted")
        page.locator("#assistant-heading").click()
        page.locator("#generate").click(); ready(page)
        need(not page.locator("#download").is_disabled(), "Assistant failure broke route planning")
        verify_no_outbound(external, errors)
        page.close()
        print(f"UI V3.0 browser acceptance PASS ({scope}, no real provider or forecast calls).", flush=True)
    finally:
        browser.close()
