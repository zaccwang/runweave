"""V3.1.1: both sites, real local route UI, cold specialist assistant and retry.
No peer approval, provider, or live forecast calls (cross-origin requests blocked).
Run against the two deployed origins to check their actual frontend as well.
"""
import argparse
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("--run-origin", default="http://127.0.0.1:8080")
p.add_argument("--route-origin", default="http://localhost:8081")
p.add_argument("--chromium-path", default=os.getenv("CHROMIUM_PATH"))
a = p.parse_args()

def need(ok, message):
    if not ok:
        raise AssertionError(message)

def fresh(browser, origin, w, h):
    page = browser.new_page(viewport={"width": w, "height": h},
        is_mobile=w <= 760, has_touch=w <= 760, device_scale_factor=1, reduced_motion="reduce")
    paths, outside, errors = [], [], []
    own = urlsplit(origin).netloc
    def track(r):
        u = urlsplit(r.url)
        if u.scheme in ("http", "https"):
            (paths if u.netloc == own else outside).append(u.path if u.netloc == own else r.url)
    page.on("request", track)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if urlsplit(r.request.url).netloc == own else r.abort())
    return page, paths, outside, errors

def ready(page):
    page.locator("#routes .route").first.wait_for(state="visible", timeout=60000)
    need(not page.locator("#retryRegion").is_visible(), "Retry visible after successful load")

def assistant_state(page, state):
    page.wait_for_selector(f'#assistant[data-assistant-state="{state}"]', state="attached", timeout=30000)

def count_boot(paths):
    return sum(path.endswith("/runtime/index.js") for path in paths)

def check_page(page, outside, errors, w):
    need(page.evaluate("document.documentElement.scrollWidth") <= w, "Horizontal overflow")
    need(not outside and not errors, f"Unexpected cross-origin traffic or page errors: {outside}, {errors}")

with sync_playwright() as pw:
    opts = {"headless": True, "args": ["--disable-dev-shm-usage"]}
    opts.update({"executable_path": a.chromium_path} if a.chromium_path else {"channel": "chrome"})
    browser = pw.chromium.launch(**opts)
    try:
        for w, h in [(1440, 900), (390, 844), (320, 700)]:
            page, paths, outside, errors = fresh(browser, a.run_origin, w, h)
            page.goto(a.run_origin)
            ready(page)
            need("UI V3.1.1" in page.locator("footer #buildVersion").text_content(), "Wrong RunWeave build")
            need("V11" not in page.locator("header").inner_text(), "Version in header")
            need(page.locator("#routeSidebar #peerGenerate").count() == 1 and page.locator("#agentTools #peerGenerate").count() == 0, "Wrong peer placement")
            need(page.locator("#peer-compare").bounding_box()["y"] < page.locator("#routes").bounding_box()["y"], "Peer entry after candidates")
            need("Local worker" in page.locator("#resultsInfo").inner_text(), "Missing local source")
            need(page.locator("#weatherPanel").get_attribute("data-forecast-state") == "empty", "Cold forecast not empty")
            need("Choose a live or sample" in page.locator("#weatherStatus").inner_text(), "Empty forecast looks like an error")
            need(not page.locator("#weatherPanel details").evaluate("e=>e.open"), "Method disclosure open")
            page.locator("#peerGenerate").click()
            page.wait_for_selector("#peerConsent[open]")
            need("No personal history, weather, or model key is sent" in page.locator("#peerConsentDescription").inner_text(), "Consent privacy missing")
            page.get_by_role("button", name="Keep local").click()
            page.wait_for_function("document.querySelector('#peerStatus').textContent.includes('Declined')")
            need("Local worker" in page.locator("#resultsInfo").inner_text(), "Decline changed source")
            page.locator("#peer-compare a[href='#execution-trace']").click()
            need(page.locator("#execution-trace").evaluate("e=>e.open"), "Trace link failed")
            need(count_boot(paths) == 0, "Peer consent/trace eagerly loaded AI")
            check_page(page, outside, errors, w)
            page.close()

            page, paths, outside, errors = fresh(browser, a.route_origin, w, h)
            page.goto(a.route_origin)
            assistant_state(page, "idle")
            need("UI V3.2" in page.locator("footer #buildVersion").text_content(), "Wrong RouteWeave build")
            need("V11" not in page.locator("header").inner_text(), "Version in header")
            need(page.locator(".portal-header-api[href='./developer.html']").is_visible(), "Missing developer link")
            need(page.locator(".service-spec-links a[href='./routeweave.network.json']").is_visible(), "Missing network link")
            need(not page.locator("#assistant").evaluate("e=>e.open") and count_boot(paths) == 0, "Eager specialist boot")
            page.locator("#assistant-heading").click(); assistant_state(page, "ready")
            need(count_boot(paths) == 1 and page.locator("#agent-app").is_visible(), "Specialist did not boot once")
            page.locator("#assistant-heading").click(); page.locator("#assistant-heading").click()
            assistant_state(page, "ready")
            need(count_boot(paths) == 1, "Specialist boot repeated")
            check_page(page, outside, errors, w)
            page.close()
            print(f"PASS {w}x{h}: route-rail consent, local source, compact weather, specialist lazy boot", flush=True)

        page, paths, outside, errors = fresh(browser, a.route_origin, 1440, 900)
        page.goto(a.route_origin.rstrip("/") + "/?key=ignored-test-value#assistant")
        assistant_state(page, "ready")
        need(page.locator("#assistant").evaluate("e=>e.open") and count_boot(paths) == 1, "Specialist deep link failed")
        need("key=" not in page.url and page.url.endswith("#assistant"), "Ignored URL key not stripped")
        check_page(page, outside, errors, 1440)
        page.close()

        for origin in [a.run_origin, a.route_origin]:
            page, _, outside, errors = fresh(browser, origin, 390, 844)
            pending_visibility = []
            def fail_graph(r):
                pending_visibility.append(page.locator("#retryRegion").is_visible())
                r.fulfill(status=503, body="simulated graph failure")
            page.route("**/data/graph.bin", fail_graph)
            page.goto(origin.rstrip("/") + ("/preview.html" if origin == a.route_origin else "/"))
            page.locator("#retryRegion").wait_for(state="visible", timeout=30000)
            need(pending_visibility and not any(pending_visibility), "Retry visible during initial loading")
            page.unroute("**/data/graph.bin", fail_graph)
            page.locator("#retryRegion").click()
            ready(page)
            check_page(page, outside, errors, 390)
            page.close()
            print(f"PASS graph failure/recovery: {origin}", flush=True)
        print("UI V3.1.1 BROWSER ACCEPTANCE PASS (no real provider or forecast calls).")
    finally:
        browser.close()
