# RunWeave V11.1 — UI V2 Phase 2.4: first-use experience and shared route workspace (2026-12-28)

Incremental patch on the accepted Phase 2.3 repository. Header reads
`V11.1 · UI V2.2.4`. This phase intentionally separates the product
introduction from the working planner and fuses the map, route selection
and workout into one continuous surface.

## Design and behavior

- **Independent intro.** Keep the sticky site navigation. A compact,
  original RunWeave forest-green product intro below it states the core
  value with one headline, one short sentence and the existing guided
  sample CTA. The planner starts below the intro with a concise heading
  and the existing horizontal input toolbar. The sample still uses real
  local Bellevue routing and explicitly illustrative weather, without
  replacing imported history or calling a peer/provider.
- **Future demo mount.** The intro owns an empty `#demoSlot` that is
  deliberately hidden and has no allocated visible space. Future work
  can mount an independently rendered dynamic demo there, with two-column
  desktop/stacked mobile treatment. No animation, placeholder map, fake
  route result or new dependency is introduced in Phase 2.4.
- **One route workspace.** `#runSurface` contains the existing map plus
  candidate rail row and the full-width Workout on the route below it.
  Shared outer border, internal dividers, no card gap or extra shadow.
  Keep Phase 2.3 focus-map overlay, common-scale mini-maps, chart-to-map
  inspection, GPX, and the collapsed full comparison immediately after
  this surface. Responsive map -> rail -> workout order is retained.
- **First-use states.** The default area still automatically loads and
  generates actual routes. The candidate panel now distinguishes region
  loading, search in progress (only actual worker search-pass completion,
  no guessed percent), input validation, ready-to-generate, genuine
  zero-result, interrupted search, and unavailable region. Explicit
  recovery controls call the existing Generate or Retry actions, or take
  the user to the settings. No fake skeleton candidates or stale result
  controls. Empty workout remains compact; no-route details and GPX are
  disabled/hidden. Reduced-motion preference disables the spinner.
- **Error recovery.** Region/worker failure clears stale results, disables
  dependent actions and exposes retry. Search failure allows regeneration.
  Invalid plans disable both local and independent generation. Worker
  epoch/request-ID guards remain active; no constraint or rank changes.
  An explicit pending peer call keeps an existing local selection visible,
  and has its own waiting state when no result is present.
- Preserve all previous IDs and backend, engine, worker, region packs,
  weather/history, runtime, bridge, consent and contracts. No multiplayer
  or additional feature scope, no new traffic or assets.

## Validation

- 48/48 Node tests: previous 45 retained/adapted to the intentional shared
  surface/intro restructure and 3 new Phase 2.4 tests. Expanded real-worker
  DOM/Canvas integration checks loading, real intercepted local graph
  fetch failure/retry, invalid budget, ready/generate, injected progress
  and search error, injected zero-route response, actual worker recovery,
  sample, private history and previous map/phase interactions. Injected
  failure/empty responses are controlled UI fixtures, not claimed real
  regional searches. Real generation still runs the existing worker.
- Release public-assets preflight passed (165 deploy files). Phase 2.3
  patch verified against the source baseline; no non-UI production source
  modifications.
- Real-browser tests updated for the new layout; new Phase 2.4 test covers
  1440, 1280, 1024, 768, 390, and 320px viewports, map/workout fusion,
  intro separation, all three cards on common desktop first viewports,
  no empty demo gap, first use, validation, local HTTP failure/retry,
  sample and synchronized workout. Syntax checked; launch attempted but
  the Chromium executable is missing in this environment. **Actual visual
  geometry, first-viewport placement and mobile/browser acceptance remain
  pending in the owner's Chrome.** No screenshot claimed. No Git commit,
  push, deployment or dynamic demo produced.

## Apply and test

Extract over the Phase 2.3 GitHub repository root.

```powershell
git status
python tools/sync_regions.py
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
.\serve.bat
```

In another PowerShell window:

```powershell
python tests/ui-phase24-browser.py --screenshots ui-phase24-screenshots
python tests/ui-phase23-browser.py
python tests/ui-phase22-browser.py
python tests/ui-phase21-browser.py
python tests/ui-phase2-browser.py
python tests/ui-phase1-browser.py
python tests/v11-browser.py
```

The UI scripts accept `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`.
The visual check should confirm the intro remains compact, the work area
is continuous, the three candidates are accessible in normal desktop
viewports, and error recovery and mobile stacking are understandable.
Screenshots are local review artifacts, not production assets.

## GitHub

After local visual acceptance:

```powershell
git add runweave/index.html runweave/styles.css runweave/app.mjs runweave/ui-presentation.mjs
git add tests/ui-phase1-dom.test.mjs tests/ui-phase22.test.mjs tests/ui-phase22-browser.py tests/ui-phase23.test.mjs tests/ui-phase24.test.mjs tests/ui-phase24-browser.py docs/UI-V2-PHASE2.4.md
git diff --cached --stat
git commit -m "refactor(ui): unify route workspace and improve first-use states (Phase 2.4)"
git tag -a ui-v2-phase2.4 -m "RunWeave UI V2 Phase 2.4"
git push origin main
git push origin ui-v2-phase2.4
```

Use the actual development branch if not main. A push may trigger
Cloudflare Pages deployment; retain Phase 2.3 tag for rollback.
