# UI V2 – Phase 2.5: Dynamic product walkthrough

Apply over the Phase 2.4 repository root (V11.1 single-run planner).
This is a separate, read-only product demonstration, not a new planning mode.

## User experience

- The forest-green hero pairs the existing product promise and sample CTA
  with a light, original product preview. The real planner remains below,
  with the Phase 2.4 connected map/candidate/workout workspace intact.
- The preview loops every 14 seconds: plan (0–3 s), three candidate routes
  drawn progressively (3–7.5 s), and selected-route phase inspection
  (7.5–14 s). The last step synchronizes actual route-distance position,
  phase colors and estimated elevation. It is time-compressed, not live
  location, GPS, real-time pace or a weather forecast.
- Pause/Play and three native keyboard-operable stage buttons: choosing a
  stage pauses and shows its representative static view. When outside the
  viewport or the document is hidden, no animation frames are scheduled.
  Reduced-motion users see a static sample inspection by default; playback
  requires an explicit Play action.
- The bigger hero is intentional. The planner may no longer be entirely
  within the first page viewport; “Plan my own run” jumps directly to it.
  The desktop candidate-visibility regression now measures from the
  planner rather than from the top of the landing page. The narrow mobile
  layout puts the CTA above the preview and stacks the preview map/panel.
- The demo has no backend, map tiles, API calls, extra Worker, private
  history, persistence, or references to the active planner state.
  The existing sample CTA remains the way to try an actual interactive run.

## Data and implementation

The fixed public Bellevue example is generated offline with the existing
V11 route engine, canonical region pack and public start ID 12. The
workout is 10 min warm-up at 6:15/km, 20 min tempo at 5:15/km and
10 min cool-down at 6:15/km, with a 45-minute budget and approximately
7.01 km target. The three actual computed loops are about 7.010, 7.010
and 7.007 km respectively; estimated gains are about 139, 126 and 145 m.
The bundled paths, distance boundaries and estimated terrain are derived
from those actual results rather than hand-drawn routes or arbitrary data.
The cropped road graph is static, in the original data license, and is
not a complete map. OpenStreetMap/ODbL and USGS attribution is visible.

- `tools/build_product_demo.mjs`: rebuild or verify the generated fixture
  from canonical graph/metadata and engine (includes source SHA-256 hashes).
- `runweave/demo-data.mjs`: deterministic 65,548-byte uncompressed fixture.
- `runweave/demo-model.mjs`: pure animation timeline and visibility-aware
  frame scheduler.
- `runweave/product-demo.mjs`: independent canvas/DOM renderer, cached
  road background, native controls, and existing pure distance inspection.
- `runweave/index.html`, `runweave/styles.css`: responsive hero.
- `DATA-LICENSE.md`: derived demo attribution; run sync_regions.py to
  regenerate ignored deployment data license copies.

## Verified and pending

- Fixture regeneration: PASS (three real closed loops).
- Node suite: 53/53 PASS (previous 48 retained/adapted + five new,
  including actual module mount with DOM/canvas test doubles).
- Public asset preflight: PASS, 168 deploy files, retained runtime inventory.
- Verified backend/route engine/worker/graph/agent/runtime and previous
  planner application sources unchanged from the Phase 2.4 baseline.
- Browser script syntax: PASS. Real Chromium launch attempted but the
  executable is missing in this environment. Therefore **actual browser
  visuals, desktop/mobile geometry, keyboard focus and canvas output
  require local Chrome acceptance**. No screenshots rendered here.
  The script covers 1440, 1280, 1024, 768, 390, and 320px widths, automatic
  progression, static stage selection, canvas change, responsive layout,
  reduced motion, pause/resume, no external request, planner isolation.

## Apply and validate

Extract the patch over the Phase 2.4 GitHub repository root, not into
a nested patch directory.

```powershell
git status
python tools/sync_regions.py
node tools/build_product_demo.mjs --check
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
.\serve.bat
```

In another PowerShell window:

```powershell
python tests/ui-phase25-browser.py --screenshots ui-phase25-screenshots
python tests/ui-phase24-browser.py
python tests/ui-phase23-browser.py
python tests/ui-phase22-browser.py
```

If Chrome is not auto-detected, add `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`.
Manually check the hero readability at browser zoom, route curves and
phase chart, step focus and pause button, mobile stacking, and planner
anchor. Screenshots are local review artifacts, not production assets.

## GitHub

After local visual acceptance:

```powershell
git add DATA-LICENSE.md runweave/index.html runweave/styles.css runweave/demo-data.mjs runweave/demo-model.mjs runweave/product-demo.mjs tools/build_product_demo.mjs
git add tests/ui-phase22-browser.py tests/ui-phase23-browser.py tests/ui-phase23.test.mjs tests/ui-phase24-browser.py tests/ui-phase24.test.mjs tests/ui-phase25.test.mjs tests/ui-phase25-dom.test.mjs tests/ui-phase25-browser.py docs/UI-V2-PHASE2.5.md
git diff --cached --stat
git commit -m "feat(ui): add isolated animated product walkthrough (Phase 2.5)"
git tag -a ui-v2-phase2.5 -m "RunWeave UI V2 Phase 2.5"
git push origin main
git push origin ui-v2-phase2.5
```

Use the actual development branch if not main. A push may trigger
Cloudflare Pages deployment; retain the Phase 2.4 tag for rollback.
No commit, push, or deployment was performed during patch creation.
