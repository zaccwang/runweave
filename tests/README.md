# Tests

```sh
python tools/sync_regions.py
node --test tests/*.test.mjs
```

No external API calls or model keys are necessary. The public history-template.csv
contains illustrative example entries, not an imported user activity file. The worker transport test
runs the real route worker via Node worker_threads.

`open-meteo-response.json`: historical city-level Bellevue weather API
response, forecast reference date 2026-12-27, retained as provided and not a
personal activity record. © attribution: Open-Meteo,
https://open-meteo.com/ — CC BY 4.0 https://creativecommons.org/licenses/by/4.0/.
Regression transformations are in the tests and weather module. Not a live
forecast. See DATA-LICENSE.md.

With both local origins serving and Playwright installed:
- `python tests/ui-final-conformance-browser.py`: both root pages, desktop and 320px, explicit AI setup, official control marks, key-save reload and a real coverage action with an intercepted synthetic model. No real key/provider/peer traffic.
- `python tests/ui-v32-browser.py`: RouteWeave service portal at five viewport widths, cold-load resource checks, real public coverage and route actions, raw response and trace, invalid request handling and separately computed local geometry/GPX. Use `--screenshots <private directory>` if desired.
- `python tests/ui-v311-browser.py`: both sites, 1440/390/320 px, in-rail peer consent and trace, compact forecast empty state, specialist cold/one-time/deep-link boot and actual region retry failure/recovery. No real provider or forecast calls.
- `python tests/ui-v3-browser.py`: desktop/mobile cold-load request assertions,
  real sample workflow, consent and trace before assistant boot, one-time
  assistant boot, deep link, URL-key hygiene and injected boot failure.
  Out-of-origin requests are blocked and cause failure. Reported route-ready
  times are diagnostics for a fresh local instrumented browser, not a
  public-page performance benchmark.
- `python tests/ui-phase28-browser.py`: actual six-width geometry, selected
  GPX export, route inspection, consent, trace, assistant and invalid recovery.
  Optional `--screenshots <private directory>` for local visual inspection.
- `python tests/v11-browser.py` uses the
real Chrome UI and Action Bridge with a scripted provider for one specialist
test. Use Chrome, Playwright and `--chromium-path` (or CHROMIUM_PATH) if required.
The CI workflow installs pinned Playwright, Chromium, and runs these six
scripts. None requires a real provider key or live forecast.
`python tests/real-otari.py` is opt-in on deployed URLs, uses your own limited
key, never writes it to a file, and may incur charges.

Optional third-origin test: temporarily copy runweave/runtime into
tests/third-origin/runtime, serve this directory on 127.0.0.1:8082 and run
tests/public-bridge.py with CHROMIUM_PATH set to your Chrome executable.
Remove the runtime copy afterwards; it is ignored by Git.

For historical region evidence see docs/VALIDATION.md. Do not commit raw
browser logs, real-model conversations, authentication data or activity files.
