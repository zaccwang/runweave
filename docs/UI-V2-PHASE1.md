# RunWeave V11.1 — UI V2, Phase 1 (2026-12-28)

This incremental patch is **for the RunWeave-GitHub V11.1 packaging baseline**, including the existing licensing and release audit updates. It is not a new routing engine or a multiplayer feature.

## Implemented
- Compact forest/lime product introduction and navigation; the live, phase-colored offline graph and primary planning action now appear before optional context. No mock map or marketing screenshot is used in the page.
- Reordered running area, start, preset, time, target and generate controls; editable workout phases remain available (initially collapsed on narrow viewports). Coverage size/nodes and route constraints remain in an accessible disclosure.
- Single **Try a sample run** action sets the public Bellevue demo start, existing Tempo preset and 45-minute availability; loads explicitly illustrative Tomorrow forecast. It recomputes actual loops through the existing worker, leaves personal activity imports and caps untouched, and does not request real weather, connect a model, or invoke RouteWeave. The button intentionally replaces the current region/workout and current forecast.
- Range labels and dates remain on the chosen region's timezone. Normal Today empty-window behavior remains unchanged.
- Route cards show mode-relevant measured metrics, shared workout target, rank explanation, top engine match versus user selection, and GPX export. Estimated headwind only appears with a selected forecast; choose-lowest action moves beside comparison. Route results are not re-ranked by presentation.
- Normal wheel scroll no longer zooms the map; Ctrl/Command + wheel zooms. Mouse drag, click-to-set-start, fit, reset, zoom buttons and keyboard controls preserved. On narrow/coarse-pointer viewports, opt into Touch pan; otherwise vertical touch gestures can scroll the page.
- Existing weather/history panels appear below the map and route results; no unloaded history falsely presented as measured zero activities. Independent peer action moved nearer the comparison, with existing consent/trace unchanged. A short accurate How it works section connects planner and Agent sections.
- Original green identity retained, with a more assertive forest hero and restrained lime accent. No third-party visual design assets, fonts, or extra network dependencies.

## Changes
- `runweave/index.html`, `styles.css`, `app.mjs`, `context-ui.mjs`
- `runweave/ui-presentation.mjs` (new, presentation only)
- `tests/ui-phase1.test.mjs`, `tests/ui-phase1-dom.test.mjs`, `tests/ui-phase1-browser.py` (new)
- This note

All original HTML IDs remain. Verified byte equality against the staged baseline for engine, worker, region packs, weather/history calculations, route/peer contracts, manifests, site/runtime files and the entire RouteWeave site. No runtime changes, no deployment or Git commit. Keep your original V11.1 archive/branch for rollback.

## Apply and run
Extract the patch into the root of your existing RunWeave-GitHub repository (the directory that contains both `runweave/` and `routeweave/`), preserving paths and accepting replacement of the four modified RunWeave files. Do not apply onto a bare V10 or older V11 package; it expects the latest GitHub packaging/attribution files.

```powershell
cd <your-RunWeave-GitHub-root>
python tools/sync_regions.py
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
.\serve.bat
```
With local ports 8080 and 8081 running, open http://127.0.0.1:8080. In a second PowerShell window:

```powershell
python tests/ui-phase1-browser.py --screenshots ui-phase1-screenshots
python tests/v11-browser.py
```

Use `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"` if needed (or set CHROMIUM_PATH). Screenshot directory is optional local visual evidence; do not publish or commit screenshots without review. The Phase 1 browser smoke test inspects the 1366×900 desktop and 390×844 / 768×1024 viewports, real sample workflow, focus/selection, no outbound sample, and scroll interaction. The existing V11 browser regression additionally checks the real two-origin bridge and uses a simulated provider for one context test. No real model credentials needed.

## Evidence / limits
- Existing deterministic core tests: 30/30 passed. Added static and presentation tests: 3/3 passed. Added actual app/control integration test using a DOM/Canvas shim and actual Node worker transport: 1/1 passed (region switch + real computed sample routes, illustrative context, synthetic import retained, focus state, wheel handler). This shim does not validate physical rendering, scroll position, or real touch/keyboard/browser APIs.
- Release public-assets preflight passed, including retained runtime inventory. It is not an official conformance or complete security audit.
- Attempted Phase 1 actual-browser smoke test; Chromium launcher existed, but the underlying executable was missing in this workspace. **Real visual, responsive, touch, and browser regression acceptance remain pending on owner's Chrome.** Do not deploy until those checks pass and the first-run visual layout has been reviewed. Run existing deployment checks per DEPLOY.md afterward.
- Phase 2 still includes richer phase/elevation visual design, alternative forecast presentation, detailed human-readable consent, receipt improvements, refined agent/runtime presentation, and distinct RouteWeave/developer page styling. No unsupported new capabilities claimed.
