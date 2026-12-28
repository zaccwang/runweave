# UI V2 – Phase 2.7: unified workout context

Apply over the Phase 2.6 repository root. Version V11.1 · UI V2.2.7.

## Design and interaction

The workflow now has a single setup area, in natural DOM and keyboard order:

1. Independent Phase 2.6 product hero and interactive demo (unchanged).
2. Plan your workout: area, origin, workout, budget, target, Generate.
3. Weather & start time and optional local Running history.
4. The existing shared map, candidate rail and full-width Workout on the route.
5. Comparison, peer comparison, how-it-works, assistant and trace.

The context strip is immediately below the workout toolbar and ahead of
the real map. Weather controls (city-source attribution, Live forecast,
Sample forecast, Start day) share one horizontal row on wide screens.
Status and compact clothing/method/source disclosure are on the next row.
With no forecast, no blank window card or reserved forecast height appears.
The selected forecast defaults to one horizontal card on wide screens:
ranking, time, feels-like/rain/gust metrics, daylight, and any real warning.
Other start times expands to a responsive grid of actual candidate windows,
and collapsing keeps the chosen window. On phones the controls and cards
stack, rather than producing horizontal page scrolling. Existing source
attribution, the illustrative/live distinction, time zone, and limitations
remain visible or available in the source disclosure.

To honor setup-in-one-place, Running history moves from the old lower
context section into this same card. On wide desktop it is a compact
collapsed disclosure on the right; when expanded, it takes the full width
below weather to keep upload, summary, and optional cap controls usable.
At narrower widths it stacks below weather. Existing Context, Weather
and Activity history deep links continue to work. No duplicated controls.

## Functional scope and privacy

The only context logic change is reflecting the existing expanded/collapsed
window state in `#windows[data-expanded]` so layout and visibility agree.
No new APIs, no automatic requests, no changes to forecast ranking,
worker generation, route algorithm, privacy contract, or consent flow.
Live forecast still requires the existing explicit confirmation; only
fixed city grid coordinates and forecast options are sent if authorized.
Sample forecast remains local and illustrative. Changing a forecast window
does not alter the calculated route candidates; the existing explicit
Lowest estimated headwind action is still available. A region switch
clears the prior city's weather. Imported GPX/CSV history remains local
to the tab and unchanged by region or sample changes. Existing weather
and history source/limitation text is retained while redundant back-to-routes
link is removed (the map is now immediately below; Routes nav remains).

## Verified and pending

- 57/57 Node tests PASS: previous 55 retained/adapted plus two new Phase 2.7
  tests. Real-worker DOM/canvas integration checks selected/expanded/collapsed
  states, consent refusal with no network or state change, region invalidation,
  guided sample, imported history, and existing map/workout interactions.
- Public-assets preflight PASS (168 deployed files, retained runtime inventory).
  Deterministic Phase 2.5 demo regenerated unchanged. Source comparison with
  Phase 2.6 confirms the only changed production files are index.html,
  styles.css and context-ui.mjs. All previous HTML IDs remain unique.
- Browser test syntax PASS. Real Chromium launch attempted; executable missing.
  **Actual browser layout, mobile fit and screenshots require local Chrome
  acceptance.** New browser test covers 1440/1280/1024/768/390/320px widths,
  compact empty/selected strips, responsive alternatives, consent decline,
  history, region switch, and sample without external requests.
- Intentional tradeoff: the new context strip increases distance to the map.
  Expanded weather/history can push the map further down. Previous geometry
  checks requiring the map immediately after workout were replaced by checks
  that the map immediately follows context; candidate viewport checks now
  measure from the map workspace. Default strip-height limits and map/rail/
  workout internal geometry checks remain in the relevant browser tests.

## Apply and validate

Extract the patch over the Phase 2.6 GitHub repo root.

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
python tests/ui-phase27-browser.py --screenshots ui-phase27-screenshots
python tests/ui-phase26-browser.py
python tests/ui-phase24-browser.py
python tests/ui-phase23-browser.py
python tests/ui-phase22-browser.py
```

If Chrome is not auto-detected, add `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`.
Check initial compact strip, sample forecast selected card and expanded
alternatives, a declined live request, history upload/deep link, and
320/390px stacking. Screenshots are review artifacts only.

## GitHub update (after local browser acceptance)

```powershell
git add runweave/index.html runweave/styles.css runweave/context-ui.mjs
git add tests/ui-phase1.test.mjs tests/ui-phase1-dom.test.mjs tests/ui-phase1-browser.py tests/ui-phase22.test.mjs tests/ui-phase22-browser.py tests/ui-phase23.test.mjs tests/ui-phase23-browser.py tests/ui-phase24-browser.py tests/ui-phase26.test.mjs tests/ui-phase27.test.mjs tests/ui-phase27-browser.py docs/UI-V2-PHASE2.7.md
git diff --cached --stat
git commit -m "refactor(ui): consolidate weather and local context above routes (Phase 2.7)"
git tag -a ui-v2-phase2.7 -m "RunWeave UI V2 Phase 2.7"
git push origin main
git push origin ui-v2-phase2.7
```

Use the actual branch name if not main. A push may trigger Cloudflare Pages
deployment. Keep the Phase 2.6 tag for rollback. No commit, push or deployment
was performed in this task.
