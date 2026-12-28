# RunWeave V11.1 — UI V2 Phase 2.3: focus, compare, inspect (2026-12-28)

Incremental patch on the accepted Phase 2.2 repository. Header reads
`V11.1 · UI V2.2.3`. Preserve the horizontal planning toolbar, map-side
candidate rail, full-width workout, and collapsed technical comparison.

## Design changes

- **Focus map:** selected route only by default; softer road graph, strong
  white route casing, blue easy and green work phases, actual mapped-signal
  and phase-start pins. The heading follows Route A/B/C selection. The new
  Show alternatives toggle reveals the other routes as muted dashed paths,
  matching a conditional legend entry. Fit view fits the currently visible
  routes. Selecting a card or changing the overlay re-fits only an automatic
  fit view; explicit zoom, pan and region-reset views retain their viewport.
  Overlay preference resets on a new plan, generation or peer result.
  No pretend map tiles, invented road geometry, or additional network.
- **Comparable cards:** stronger distance typography, compact moving time,
  a quiet Top match label and explicit selected state. Stable card border
  dimensions avoid changing size on selection. Two existing mode-specific
  objectives remain visible. The mini-maps use a single extent across all
  candidates, preserve their relative footprint and shared start, and show
  the same phase colors. The exact measured route rankings and values remain
  the same. No fabricated "fit score" or safety indicator.
- **Workout:** numbered light-tint phase controls show moving minutes and
  planned pace in a readable wrapping grid. Their equal-ish layout is a
  navigation control, not a distance chart. The chart itself includes a
  proportional numbered color band, phase-shaded estimated terrain and the
  shared distance axis. Tiny phase segments remain accurate; their labels
  appear in the controls even when too narrow to label on the chart.
  Click or tap the plot/band to inspect that route distance. The existing
  keyboard-accessible range slider, phase buttons, map highlight, exact
  phase details, and Clear inspection stay synchronized. Outside-plot
  clicks are ignored. No interception of touch scrolling.
- Keep all Phase 2.2 inputs/disclosures, weather, history, GPX export, agent
  receipts, consent, regional data, and standalone RouteWeave unchanged.
  No new collaboration or multiplayer capability. No new network,
  packages or assets.

## Validation

- 45/45 Node tests passed. New tests validate common bounds, distance-axis
  transform and controls; the expanded real-worker DOM/Canvas shim checks
  actual alternative path draws, shared thumbnail start position, phase
  band widths from actual plan, plot click -> map/slider, no-op axis
  margins, and preservation of manual zoom and public plan. Existing
  regional/weather/history/privacy and comparison tests remain intact.
- Release public-assets preflight passed (165 deploy files). The Phase 2.2
  delivered ZIP was checked byte-for-byte against the working baseline.
  Existing source files outside the four UI source modules and one
  extended test are unchanged; all prior input and disclosure IDs retained.
- Added a real Chrome test for 1440, 1280, 1024, 768, 390, and 320px widths,
  including layout, first-screen candidate access, map layer toggle,
  manual zoom, chart/slider synchronization, keyboard selection, no
  overflow, changed plan invalidation, no external traffic, and optional
  local screenshots. It was syntax-checked and launch attempted. The
  environment's Chromium wrapper points to a missing actual executable;
  **the real-browser test and visual/mobile acceptance remain pending**.
  No screenshot is presented as an actual rendering. No commit, push or
  deployment was performed here.

## Apply and test

Extract the patch over the Phase 2.2 GitHub repo root.

```powershell
git status
python tools/sync_regions.py
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
.\serve.bat
```

In another PowerShell window:

```powershell
python tests/ui-phase23-browser.py --screenshots ui-phase23-screenshots
python tests/ui-phase22-browser.py
python tests/ui-phase21-browser.py
python tests/ui-phase2-browser.py
python tests/ui-phase1-browser.py
python tests/v11-browser.py
```

The UI scripts accept `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`.
Check the actual map focus, route card legibility and fit in your viewport,
phase-band/terrain alignment, chart click or touch, and mobile wrapping.
Screenshots are local review artifacts, not production assets.

## GitHub

After local visual acceptance:

```powershell
git add runweave/index.html runweave/styles.css runweave/app.mjs runweave/ui-presentation.mjs
git add tests/ui-phase1-dom.test.mjs tests/ui-phase23.test.mjs tests/ui-phase23-browser.py docs/UI-V2-PHASE2.3.md
git diff --cached --stat
git commit -m "refactor(ui): focus route map and align workout profile (Phase 2.3)"
git tag -a ui-v2-phase2.3 -m "RunWeave UI V2 Phase 2.3"
git push origin main
git push origin ui-v2-phase2.3
```

Use the actual branch instead of main if different. Push may trigger
Cloudflare Pages deployment; retain the Phase 2.2 tag for rollback.
