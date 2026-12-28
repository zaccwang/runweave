# RunWeave V11.1 — UI V2 Phase 2.2: map workspace layout (2026-12-28)

Incremental patch on the Phase 2.1 GitHub source. Header reads
`V11.1 · UI V2.2.2`. Layout iteration only; no new business features.

## Implemented

- Remove the separate large hero and left-side planning column. Put the
  full-width horizontal Plan your workout toolbar directly under the header.
  On wide desktops, one row of running area, start, mode, time budget,
  calculated distance/time, and Generate routes. Retain the short product
  statement and sample button in the toolbar heading. Phase editor and
  constraints remain native collapsed disclosures directly below inputs,
  including all coordinates, graph coverage, time fitting, and statuses.
- Map occupies the main left pane (flexible width), Choose your loop a
  compact vertical right-side rail (300–330px). Each candidate has rank,
  selection, distance, estimated moving time, two objectives, and a small
  outline. All four values remain measured, no re-ranking. Weather source and
  headwind action remain in the rail; GPX export alongside the heading.
- Immediately after the map+rail row, Workout on the route uses the entire
  workspace width, retaining clickable phases, elevation profile, inspection
  cursor, and selected route. Full comparison stays collapsed **after** this
  panel so it does not push the workout below a long table. The rail's Full
  comparison link opens/scrolls to the existing full-width disclosure;
  explicitly hidden while no result is available.
- At widths <=1050px toolbar wraps to multiple rows; at <=980px the map
  and route rail stack, at <=650px mobile cards become a vertical list and
  toolbar controls wrap, <=350px fields use one column. No forced inner rail
  scrolling or clipping. No new images, fonts, dependencies, routes or API.
- Map canvas layout grows with its adjacent rail. On resize, automatic fit
  or region-reset view adapts to its new dimensions, whereas a user-set
  manual zoom/pan/start retains its view. The computation, rank, selected
  route, GPX and consent logic are unchanged; only viewport presentation
  adjusts.

## Acceptance

- 42/42 Node tests: previous 40 (including the extended worker/DOM integration
  test for comparison link and automatic fit versus manual zoom on resize),
  plus two structural Phase 2.2 tests. The actual DOM/Canvas shim runs real
  regional worker computation; it does not prove browser render geometry.
- Release public-assets preflight passed (165 deploy files).
- Previous IDs retained. Phase 2.1 baseline checked against its delivered
  ZIP. Engine, weather/history, Region Packs, runtime, bridge, contracts,
  RouteWeave and remaining staged deployment files unchanged byte-for-byte.
- Default-visible static markup word count 264 -> 254 (3.8% reduction from
  Phase 2.1). Does not include JS-rendered content, viewport clipping or CSS.
- Real-browser test prepared for 1440, 1366, 1280, 1024, 768, 390, and 320px
  viewports. Checks full-width toolbar, wide map/rail alignment, single
  column cards in the rail, initial first-screen visibility for common
  >=1280x800 desktop viewports, immediate full-width workout, full comparison
  link, selection, phase inspection, no horizontal overflow. Actual local
  launch failed before loading page because the underlying Chromium binary
  is missing. **Visual, responsive, all-cards-first-screen, and browser
  bridge acceptance remain pending on owner's Chrome.** No screenshots
  produced here. No Git commit, push or live deployment performed.

## Apply and test

Extract over the Phase 2.1 GitHub repo root (contains runweave/, routeweave/, tests/).

```powershell
git status
python tools/sync_regions.py
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
.\serve.bat
```

In another console:

```powershell
python tests/ui-phase22-browser.py --screenshots ui-phase22-screenshots
python tests/ui-phase21-browser.py
python tests/ui-phase2-browser.py
python tests/ui-phase1-browser.py
python tests/v11-browser.py
```

UI smoke scripts accept `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`.
Manually verify that the three route candidates are accessible beside the
map without scrolling in your usual desktop viewport, Workout immediately
follows the row, and the compact controls wrap naturally on smaller screens.
Screenshots remain local review artifacts.

## GitHub

After local acceptance:

```powershell
git add runweave/index.html runweave/styles.css runweave/app.mjs
git add tests/ui-phase1-dom.test.mjs tests/ui-phase22.test.mjs tests/ui-phase22-browser.py docs/UI-V2-PHASE2.2.md
git diff --cached --stat
git commit -m "refactor(ui): arrange planner toolbar and map-side route rail (Phase 2.2)"
git tag -a ui-v2-phase2.2 -m "RunWeave UI V2 Phase 2.2"
git push origin main
git push origin ui-v2-phase2.2
```

Use the actual development branch if not main. Cloudflare Pages may deploy
automatically on push. Keep the preceding ui-v2-phase2.1 tag for rollback.
