"""Root-page setup discovery, actual BYOK UI and grounded chat using an intercepted model.
No real key, live provider or cross-origin peer request. Official Stage 1 is separate.
"""
import argparse
import json
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--run-origin", default="http://127.0.0.1:8080")
parser.add_argument("--route-origin", default="http://localhost:8081")
parser.add_argument("--chromium-path", default=os.getenv("CHROMIUM_PATH"))
args = parser.parse_args()

def need(ok, message):
    if not ok:
        raise AssertionError(message)

def control(page, mark):
    return page.locator(f'[data-agent-check="{mark}"]')

with sync_playwright() as pw:
    opts = {"headless": True, "args": ["--disable-dev-shm-usage"]}
    opts.update({"executable_path": args.chromium_path} if args.chromium_path else {"channel": "chrome"})
    browser = pw.chromium.launch(**opts)
    try:
        for label, origin in [("RunWeave", args.run_origin), ("RouteWeave", args.route_origin)]:
            for w, h in [(1440, 900), (320, 700)]:
                page = browser.new_page(viewport={"width": w, "height": h},
                                        is_mobile=w <= 760, has_touch=w <= 760)
                own = urlsplit(origin).netloc
                paths, provider_calls, tool_results, unexpected, errors = [], [], [], [], []
                page.on("request", lambda r: paths.append(urlsplit(r.url).path))
                page.on("pageerror", lambda e: errors.append(str(e)))
                def intercept(route):
                    u = urlsplit(route.request.url)
                    if u.netloc == own:
                        return route.continue_()
                    if u.netloc != "api.otari.ai":
                        unexpected.append(u.netloc)
                        return route.abort()
                    headers = {"access-control-allow-origin": "*",
                               "access-control-allow-methods": "POST, GET, OPTIONS",
                               "access-control-allow-headers": "*"}
                    if route.request.method == "OPTIONS":
                        return route.fulfill(status=204, headers=headers)
                    if not u.path.endswith("/chat/completions"):
                        return route.fulfill(status=200, json={"data": [{"id": "alibaba/qwen3.8-flash"}]}, headers=headers)
                    body = route.request.post_data_json
                    provider_calls.append(True)
                    messages = body["messages"]
                    results = [m for m in messages if m["role"] == "tool"]
                    if not results:
                        names = [t["function"]["name"] for t in body.get("tools", [])]
                        need("website_get_coverage" in names, "Missing actual coverage tool")
                        delta = {"tool_calls": [{"index": 0, "id": "f1-coverage", "type": "function",
                                 "function": {"name": "website_get_coverage", "arguments": '{"regionId":"bellevue"}'}}]}
                        finish = "tool_calls"
                    else:
                        tool_results.extend(results)
                        delta, finish = {"content": "F1 scripted coverage turn completed."}, "stop"
                    payload = {"model": "alibaba/qwen3.8-flash", "choices": [{"delta": delta, "finish_reason": finish}]}
                    return route.fulfill(status=200, body="data: "+json.dumps(payload)+"\n\ndata: [DONE]\n\n",
                                         headers={**headers, "content-type": "text/event-stream"})
                page.route("**/*", intercept)
                page.goto(origin.rstrip("/") + "/", wait_until="domcontentloaded")
                page.wait_for_selector('#assistant[data-assistant-state="idle"]', state="attached")
                need(not page.locator("#assistant").evaluate("e=>e.open"), "Cold assistant opened")
                need(not any(p.endswith("/runtime/index.js") for p in paths), "Cold runtime import")
                need(not provider_calls and control(page, "key").count() == 0, "Cold provider UI")
                if label == "RouteWeave":
                    need(page.locator("textarea, [contenteditable=true]").count() == 0,
                         "A cold playground editor competes with assistant discovery")
                launch = page.get_by_role("button", name="AI assistant setup")
                need(launch.is_visible(), "Setup button hidden")
                launch.click()
                page.wait_for_selector('#assistant[data-assistant-state="ready"]', state="attached", timeout=30000)
                need(page.url.endswith("#assistant"), "Setup fragment missing")
                need(launch.get_attribute("aria-expanded") == "true", "Incorrect assistant expanded state")
                for mark in ("key", "key-save", "input", "send"):
                    need(control(page, mark).count() == 1, f"Missing/duplicate actual {mark} mark")
                need(not provider_calls, "Model called without input")
                control(page, "key").fill("otk_scripted_v11_no_real_key_12345678901234567890")
                with page.expect_navigation(wait_until="domcontentloaded", timeout=45000):
                    control(page, "key-save").click()
                page.wait_for_selector('#assistant[data-assistant-state="ready"]', state="attached", timeout=30000)
                need(page.url.endswith("#assistant") and page.locator("#assistant").evaluate("e=>e.open"),
                     "Key-save reload lost assistant")
                control(page, "input").fill("What public starts do you cover in Bellevue?")
                control(page, "send").click()
                page.wait_for_function("document.querySelector('#ns-msgs').textContent.includes('F1 scripted coverage turn completed.')",
                                       timeout=60000)
                need(len(provider_calls) >= 2 and tool_results, "No grounded tool round trip")
                result = json.loads(tool_results[-1]["content"])["result"]
                need(result.get("ok") and result.get("regionId") == "bellevue" and result.get("publicStarts"),
                     "No successful actual Bellevue coverage receipt")
                need(page.locator("#peerConsent[open]").count() == 0, "Wrong direct peer consent triggered")
                need(not unexpected and not errors, f"Unexpected traffic/errors: {unexpected} {errors}")
                need(page.evaluate("document.documentElement.scrollWidth<=innerWidth"), "Horizontal overflow")
                page.close()
                print(f"PASS {label} {w}x{h}: cold root, setup, BYOK reload, marked chat, real coverage handler (scripted model)", flush=True)
        print("F1 BROWSER ACCEPTANCE PASS (scripted provider; official Stage 1 and real Otari still separate).")
    finally:
        browser.close()
