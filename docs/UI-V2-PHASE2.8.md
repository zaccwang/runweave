# UI V2 – Phase 2.8: route completion and optional agent hub

Apply over the Phase 2.7 repository root. Version V11.1 · UI V2.2.8.
This phase closes the main UI flow and makes existing agentic-web
capabilities discoverable without adding multiplayer or new agent actions.

## Selected route workflow

- After candidate cards, show the two selected-route actions together:
  **Inspect workout** (anchor to the existing synchronized phase/elevation
  inspector) and **Export GPX** (the original local download). The export
  button was moved, not duplicated. Accessible labels and export tooltip
  follow the actual selection (Route A/B/C).
- The action group is hidden, and export disabled, whenever no valid
  result is available (loading, invalid plan, genuine empty result, error).
  It returns as soon as actual routes are ready. Inspect workout uses a
  native anchor with sticky-header clearance and a focusable destination.
- The GPX filename includes the selected route letter, e.g.
  runweave-bellevue-route-b.gpx. Geometry, original creator and license/
  source attribution are unchanged. All GPX files remain local.
- The Phase 2.6 hero, Phase 2.7 context area, map/candidate arrangement,
  full-width workout inspector and measured comparison remain intact.

## Optional agent tools

One clearly labeled surface immediately follows the collapsed full comparison.
It contains:

1. **Independent route comparison**: RouteWeave direct action, existing
   status and consent review, no AI key. The status remains visible.
2. **Ask RunWeave**: the existing optional model-provider assistant, all
   four original runtime slots and the original privacy warning preserved.
3. **Execution trace**: actual per-tab event count and expandable receipts;
   the existing export redactions and clear controls remain unchanged.

The peer action spans the first row. The two other tools are collapsed
and side by side on wide screens, stacked on phones. Opening a disclosure
gives it the full available width. The Agent nav goes to this hub rather
than forcing AI chat open; direct #assistant and #execution-trace links
still open the respective disclosures. Native Details and anchor behavior
are retained. The How RunWeave works disclosure stays below them.

The native peer consent dialog is responsive, has real accessible names
and a keyboard-focusable scrolling exact payload. Destination and the
fact that the graph node identifies the chosen origin remain explicit.
The two native decisions Keep local and Allow once are unchanged; Keep
local has autofocus. No approval bypass, automatic peer request or new
data field. No model/provider/agent contract, runtime, bridge or route
engine change. The only trace presentation changes are a correctly
pluralized event count and a clearer honest empty receipt explanation:
ordinary local route planning does not create a peer/AI receipt.

## Validation

- 60/60 Node tests PASS: 57 retained/adapted + 3 Phase 2.8 tests.
  The real-worker DOM/canvas integration exports two actual different
  closed loop GPX files (selected names, valid point closure, original
  attribution), checks action visibility and selected labels, opens
  the actual independent request consent handler, refuses it with
  no request/plan change, observes the real decline event and actual
  trace render, and checks trace clear. Prior weather, private history,
  map, route, sample, and recovery tests pass.
- Public-assets preflight PASS (168 deployed files; retained runtime
  inventory); public preview fixture regenerates unchanged. Compared
  with Phase 2.7: production edits confined to index.html, styles.css,
  app.mjs (rendering labels/actions and GPX filename only), trace-panel.mjs
  (presentation only). Canonical graph, worker, algorithm, contexts,
  model runtime, public contract and bridge byte-identical.
- Browser script syntax PASS. Browser launch attempted but Chromium
  binary unavailable here. **Real Chrome visual geometry, anchor
  placement, downloads, consent layout and responsive agent expansion
  remain pending owner local visual acceptance.** No rendered screenshot
  claimed. The new script covers 1440,1280,1024,768,390,320px widths,
  actual selected GPX downloads, inspector scroll, render geometry,
  grouped tools, exact consent review/refusal, trace, assistant mount,
  invalid state/recovery, no authorized peer or live forecast call.

Intentional UI decisions: choose route completion and optional agent tools as
Phase 2.8; move the existing export action below the candidates, which can
add a small bottom row to the rail; change GPX filenames and the Agent nav
target. No large change to Phase 2.7 context or homepage. No new functionality
that requires provider credentials.

## Apply and test

Extract over the Phase 2.7 repository root.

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
python tests/ui-phase28-browser.py --screenshots ui-phase28-screenshots
python tests/ui-phase27-browser.py
python tests/ui-phase24-browser.py
python tests/ui-phase21-browser.py
```

If Chrome is not auto-detected, add `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`.
Review route rail actions, anchor positioning, selected filename, agent
hub and consent at desktop and narrow widths. Screenshot files are local
review artifacts only.

## GitHub after local acceptance

```powershell
git add runweave/index.html runweave/styles.css runweave/app.mjs runweave/trace-panel.mjs
git add tests/ui-phase1-dom.test.mjs tests/ui-phase21-browser.py tests/ui-phase22.test.mjs tests/ui-phase23.test.mjs tests/ui-phase26.test.mjs tests/ui-phase28.test.mjs tests/ui-phase28-browser.py docs/UI-V2-PHASE2.8.md
git diff --cached --stat
git commit -m "refactor(ui): unify route actions and optional agent tools (Phase 2.8)"
git tag -a ui-v2-phase2.8 -m "RunWeave UI V2 Phase 2.8"
git push origin main
git push origin ui-v2-phase2.8
```

Use the actual branch name if not main. A push may trigger Cloudflare Pages
deployment. Keep the Phase 2.7 tag for rollback. No commit, push or deploy
performed in this task.
