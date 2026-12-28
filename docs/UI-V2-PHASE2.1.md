# RunWeave V11.1 — UI V2 Phase 2.1: Visual Simplification (2026-12-28)

Incremental patch for the Phase 2 GitHub source. Header: `V11.1 · UI V2.2.1`.
Single-runner planner; no new routing, provider, agent, or collaboration feature.

## Changes

- Planner: concise hero and status; editable workout phases collapsed on every
  viewport, with an explicit phase-count summary. Coverage constraints, graph
  size, and exact start coordinates remain available. The bounded-coverage
  label and map-selected start indication stay visible. Fit-to-budget appears
  when planned minutes exceed the available duration. Errors stay visible.
- Cards show exactly four measured values: distance and estimated moving time,
  plus two mode-specific metrics (Tempo work signals and gap; Hill focus
  ascent density and signals; Easy total signals and ascent density).
  Multiple work intervals use the existing sum-of-gaps meaning. Actual engine
  rank, current selection, outline previews, and GPX export unchanged.
- Full comparison is a native collapsed disclosure. All previously available
  columns, measured metrics, target difference, compute evidence, ranking
  explanation, overlap, repeat, and estimated headwind remain available.
  Selecting another candidate or weather window preserves the open state;
  invalidating/regenerating the result closes it. No reranking.
- One colored, distance-proportional-as-space-allows interactive phase strip
  replaces static strip plus always-expanded metric cards. For short phases or
  many phases, minimum touch-target width is preserved with horizontal strip
  scrolling rather than page overflow. Every phase remains keyboard
  accessible. Detail (range, entered pace, mapped signals, estimated ascent)
  only appears after choosing a segment or inspecting distance. The map,
  profile, distance slider, reset, and phase/cursor semantics remain unchanged.
- One weather window visible by default, with compact local-time label, source
  (live or illustrative), apparent temperature, max rain probability, max
  gust, daylight, and severe-code warning if relevant. Other start windows
  expand with a real button; collapsing keeps the currently chosen window
  visible even if it isn't the first-ranked one. Same-date same-timezone
  endpoints avoid repeated date/zone; midnight and DST labels remain
  unambiguous. Retrieval time, clothing guidance, methods, and limitations
  are in one disclosure. Attribution links remain visible near the map and
  weather; no added external resources.
- History, How RunWeave works, AI assistant, raw execution trace,
  and detailed data/license/limitations are native collapsed disclosures.
  Navigation and hash links open their target details. The direct RouteWeave
  entry stays visible and concise. Consent dialog is unchanged. The AI
  privacy notice remains visible before interaction when its panel is open.
  Research-preview warning remains visible at the bottom.
- Readability via fewer repeated labels, larger quick-metric numbers, spacing
  and hierarchy rather than shrinking body copy.

## Verification

- 40/40 Node tests: 37 existing tests (including the extended existing
  real-worker + DOM/Canvas shim) and three new Phase 2.1 focused tests.
  Original tests expecting headwind in every card now verify that headwind
  remains in the expanded comparison; existing browser scripts explicitly
  open disclosures to exercise the preserved features. Real Otari script
  updated for navigation only; not run, no API key or actual agent call.
- Static default-visible HTML text count from exact Phase 2 patch: **622 →
  264 words (-57.6%)**. This is the reproducible count from
  `ui-phase21-density.py`: exclude scripts/head/dialog/hidden elements and
  closed-details bodies except summaries. It is not a count of runtime
  rendered text, CSS visibility, or screen area. The dedicated browser test
  prints rendered words for both initial and sample views; optionally
  compare to a separately served Phase 2 via `--baseline-origin`.
- Release preflight passed (165 deploy files); peer/runtime/engine/weather
  algorithm/region packs/RouteWeave bytes unchanged; previous HTML IDs retained.
- Browser test syntax checked; actual launch attempted, but underlying
  Chromium binary missing in this workspace. No real browser screenshot
  or responsive verification here. Real browser layout, keyboard/touch,
  AI mount after disclosure, and bridge acceptance are still owner-side
  checks before push. No deployment or Git commit made.

## Apply and test locally

Extract this patch over the root of the **Phase 2** project (the directory
with `runweave/`, `routeweave/`, and `tests/`).

```powershell
git status
python tools/sync_regions.py
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
.\serve.bat
```

In a separate console after both sites start:

```powershell
python tests/ui-phase1-browser.py
python tests/ui-phase2-browser.py
python tests/ui-phase21-browser.py --screenshots ui-phase21-screenshots
python tests/v11-browser.py
```

UI browser scripts support `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`.
Use `--baseline-origin http://127.0.0.1:8082` if serving an unchanged Phase 2
copy separately with `node tools/serve_site.mjs <phase2-runweave-folder> --port 8082`.
That option is for word-count comparison only. Do not publish screenshots
without review. The original V11 regression uses a scripted provider for
one test and the actual two-origin local bridge; real Otari is separate.

## After local acceptance, update GitHub

```powershell
git add runweave/index.html runweave/styles.css runweave/app.mjs runweave/context-ui.mjs runweave/ui-presentation.mjs
git add tests/ui-phase1-dom.test.mjs tests/ui-phase1-browser.py tests/ui-phase2-browser.py tests/v11-browser.py tests/real-otari.py
git add tests/ui-phase21.test.mjs tests/ui-phase21-browser.py tests/ui-phase21-density.py docs/UI-V2-PHASE2.1.md
git diff --cached --stat
git commit -m "refactor(ui): simplify default planner and route presentation (Phase 2.1)"
git tag -a ui-v2-phase2.1 -m "RunWeave UI V2 Phase 2.1"
git push origin main
git push origin ui-v2-phase2.1
```

Replace main with the actual branch if needed. A connected Cloudflare Pages
project may automatically deploy on push. Keep previous Phase 2 revision/tag.
