# RunWeave V11.1 — UI V2, Phase 2 (2026-12-28)

Incremental patch on top of the accepted UI V2 Phase 1. The header reads
`V11.1 · UI V2.2`. The app is still a single-runner route planner.

## Implemented

- Compact route cards retain the actual engine Top match and current selection,
  map previews, moving time, distance and optional headwind. Full metrics now
  sit in one side-by-side table. The selected column is visually distinct.
- Mode-aware comparison uses actual worker metrics: Tempo focuses on mapped
  work signals and longest work gap (sum for multiple work phases); Hill shows
  focus ascent density (m/km) and signals; Easy shows total ascent density and
  signals. Distance versus target, estimated ascent, moving time, repeated
  edges and max shared route are shown without invented grades or scores.
  Green cells identify individual metric leaders at displayed precision; ties
  share emphasis only if values differ elsewhere in that row. Unknown, single
  candidate, and entirely equal rows are neutral. The table never reorders,
  filters, or recalculates the engine's route ranking.
- Workout explorer: distance-proportional strip, numbered phase cards with
  actual distance intervals, estimated moving time, entered pace, mapped
  signals and estimated ascent. Phase 1 starts at the loop origin; later
  phase starts are numbered on the selected map and elevation plot.
- Selecting a phase moves the distance inspector to its midpoint. The range
  input (keyboard or pointer) scrubs the selected loop from start to finish,
  highlights its active phase on the map/profile, and shows distance,
  estimated elapsed moving time and interpolated smoothed display elevation.
  The marker is a local inspection cursor, not current GPS position. It does
  not set the route origin, change pace, or call a worker or agent. Clear with
  Show whole loop. Route changes, workout edits, empty results, and region
  switches reset the cursor. Changing the weather keeps it when the same
  route remains selected. No invented elevation or safety score.
- Forecast window cards separate estimated apparent temperature, max rain
  probability, max gust and daylight. Severe-code text is visible, selected
  start window explicit. The route comparison labels the selected window
  and source (live versus illustrative) next to estimated headwind. Weather
  window selection, ranking, fetch/consent, clothes guidance and city timezone
  semantics are unchanged. Unknown forecast has no headwind row.
- Same Phase 1 palette, map and planner-first layout; compact mobile table
  with wrapping labels and responsive phase cards. No additional assets,
  fonts, dependencies or network destinations.

## Apply

Extract over the **Phase 1** GitHub repo root (contains `runweave/`,
`routeweave/`, `tests/`). Do not apply onto a pre-Phase-1 release.

```powershell
git status
python tools/sync_regions.py
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
.\serve.bat
```

In a second console after local server startup:

```powershell
python tests/ui-phase1-browser.py
python tests/ui-phase2-browser.py --screenshots ui-phase2-screenshots
python tests/v11-browser.py
```

If needed pass `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`
to the UI smoke scripts. Screenshots are optional local review artifacts; do not commit
them without review. Browser tests cover desktop, 390px, 320px and tablet
widths; keyboard phase selection, slider endpoints, map/profile canvas
changes, actual metric values, weather source, selection/reset logic and
horizontal overflow. No model key or real forecast required for these two UI
smoke scripts. The original V11 browser regression checks the bridge.

After visual acceptance, inspect the exact staged files and commit:

```powershell
git add runweave/index.html runweave/styles.css runweave/app.mjs runweave/context-ui.mjs runweave/ui-presentation.mjs
git add tests/ui-phase1-dom.test.mjs tests/ui-phase2.test.mjs tests/ui-phase2-browser.py docs/UI-V2-PHASE2.md
git diff --cached --stat
git commit -m "feat(ui): add route comparison and workout inspection (Phase 2)"
git tag -a ui-v2-phase2 -m "RunWeave UI V2 Phase 2"
git push origin main
git push origin ui-v2-phase2
```

Use the actual branch instead of main if needed. A connected Pages project
may redeploy on push. Keep Phase 1 tag/commit for rollback.

## Verification and limitations

- 37/37 Node tests passed: all 34 tests from Phase 1 (the existing actual
  worker/DOM integration test is extended with Phase 2), plus three focused
  Phase 2 tests (comparison including zero/unknown/ties, modes and multiple
  phases, interpolation and boundary semantics).
- The worker integration check uses actual regional graph/worker computation
  and app/context modules with a DOM/Canvas shim. It exercises Bellevue,
  New York and Boston, sample weather, selected inspection, changing
  selection/forecast, invalidation and history preservation with synthetic
  activities. It verifies no external fetch; it is not a rendering test.
- Release preflight checks 165 deploy assets and retained runtime inventory.
- All prior HTML IDs retain their names; new IDs only added. The routing
  engine, graph packs, worker, weather/history algorithms, runtime, bridge,
  contracts, manifests and entire RouteWeave site remain byte-identical to
  the staged original baseline.
- Real browser script was syntax-checked and launched, but the local
  Chromium wrapper lacks its underlying executable. No actual browser
  visuals or responsive screenshots were produced in this execution.
  Desktop/mobile rendering and browser bridge tests remain owner-side
  acceptance gates. No Git commit, push or live deployment was performed.
