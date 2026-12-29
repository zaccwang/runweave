# V3.1.1 — final UI polish candidate

Historical owner-accepted release. For the current RouteWeave-only redesign, see [V3.2](UI-V3.2.md). RunWeave remains V3.1.1.

Base: owner-accepted V3.1 production release, including TLS hotfix.
This is an incremental patch, not a new product version or a new agent.
No route engine, graph pack, weather calculation, action schema, agent network,
upstream runtime or consent payload changes. V3.2 is not part of this release.

## UI changes

- RunWeave: move the one existing independent RouteWeave request into the
  route rail above the candidate cards. Current route source remains the
  actual worker/bridge source; the peer status and trace link are adjacent.
  Consent, decline and local fallback remain unchanged. A new workout or local
  generation no longer displays a stale peer receipt.
- Keep the agreed horizontal workout/context flow above the map. Weather still
  supports selected local start day, live consent, sample and full method/source
  disclosure, but the default state is a compact prompt rather than a warning.
  Private history stays collapsed. Avoid moving these controls below the map.
- RouteWeave identifies itself as a public specialist node with direct Developer
  API and network JSON links. It keeps the functional no-key planner, exposes
  public summaries, and restricts geometry to authorized callers.
  Optional assistant uses the same single-flight lazy loader as RunWeave;
  an explicit opening or assistant deep link triggers boot.
- Both headers omit internal release labels; footer records
  RunWeave V11.1 · UI V3.1.1 and RouteWeave V11 · UI V3.1.1.
  Retry is explicitly hidden until a true region failure.
- Existing provider data warnings, source/limitations, precise consent and
  trace privacy stay accessible. This is not a safety or legal review.

## 1. Local acceptance from original source checkout

Close any stale servers before restarting. Extract the incremental patch over
the V3.1 + TLS-hotfix source checkout (not the detached production worktree).
Use the existing activated venv.

```powershell
Set-Location 'D:\kaggle\runweave\RunWeave-GitHub'
python tools/sync_regions.py
node --test tests/*.test.mjs
python -m unittest discover -s tests -p test_check_deployment.py
node tools/build_product_demo.mjs --check
python tools/audit_release.py --public-assets
python tools/check_deployment.py preflight --allow-loopback --run-origin http://127.0.0.1:8080 --route-origin http://localhost:8081
.\serve.bat
# After both servers are ready:
python tests/ui-v311-browser.py
python tests/ui-v3-browser.py
python tests/ui-phase28-browser.py
python tests/v11-browser.py
```

Stop at any failure. Inspect RunWeave on desktop and phone: route action above
the candidate loops; decline leaves local results, allow sends the existing
payload once; trace links expand the real receipts. Weather and history remain
before the map, workout detail directly below it. Check RouteWeave shows
node identity and developer links, no initial Connecting assistant, no Retry
unless region load fails. Footer version markers should match both sites.
The four browser scripts are also run by CI. Browser tests here were written
and syntax-checked, but cannot run in the build environment because Chromium
is missing its executable. Owner Chrome acceptance is required.

## 2. Commit and push the source only

Review the changed files first. Stage just the patch files (not any personal
data, keys or generated production configuration).
```powershell
git status --short
git diff --stat
git add .github/workflows/ci.yml DEPLOY.md README.md docs/UI-V3.1.md docs/UI-V3.1.1.md docs/VALIDATION.md routeweave/assistant-loader.mjs routeweave/index.html routeweave/site.js routeweave/styles.css runweave/app.mjs runweave/context-ui.mjs runweave/index.html runweave/styles.css tests/README.md tests/real-otari.py tests/test_check_deployment.py tests/ui-phase22.test.mjs tests/ui-phase23.test.mjs tests/ui-phase26.test.mjs tests/ui-phase27.test.mjs tests/ui-phase28-browser.py tests/ui-phase28.test.mjs tests/ui-v3.test.mjs tests/ui-v311-browser.py tests/ui-v311.test.mjs tests/v11-browser.py tools/check_deployment.py
python tools/audit_release.py --staged
git diff --cached --stat
git commit -m "V3.1.1: surface peer comparison and clarify specialist UX"
git push origin main
```
Use your actual source branch if not main. Do not change the organizer PR's
existing production links. Keep prior successful deployments for rollback.

## 3. Build and publish both existing sites

Do not deploy before local acceptance. Reuse the official pinned checkout and
existing Pages projects. Create a fresh worktree (path must not exist).
Every command must succeed before proceeding.
```powershell
$Official = 'D:\kaggle\runweave\RunWeave-V9\agentic-web'
$RunOrigin = 'https://runweave-zac.pages.dev'
$RouteOrigin = 'https://routeweave-zac.pages.dev'
$ReleaseDir = 'D:\kaggle\runweave\RunWeave-V311-Deploy'
git worktree add --detach $ReleaseDir HEAD
Set-Location $ReleaseDir
python tools/audit_release.py --official-repo $Official
python tools/build_config.py --official-repo $Official --run-origin $RunOrigin --route-origin $RouteOrigin
python tools/audit_release.py --public-assets
python tools/check_deployment.py preflight --run-origin $RunOrigin --route-origin $RouteOrigin
```
Confirm pinned upstream revision a5efcf59148eebb7f37a97874532f9f6d03637df.
The checker covers 51 RunWeave + 43 RouteWeave selected assets, including the
new specialist assistant loader. Keep the inventory outputs and worktree.
Publish partner first; don't deploy the repository root.
```powershell
npx wrangler pages deploy routeweave --project-name routeweave-zac --branch main
if ($LASTEXITCODE -ne 0) { throw 'RouteWeave deploy failed' }
npx wrangler pages deploy runweave --project-name runweave-zac --branch main
if ($LASTEXITCODE -ne 0) { throw 'RunWeave deploy failed' }
```

## 4. Hosted acceptance (same built worktree)

The Windows TLS fallback from V3.1 uses normal curl certificate verification,
not insecure mode. Run the public hash check before the functional checks.
```powershell
python tools/check_deployment.py public --run-origin $RunOrigin --route-origin $RouteOrigin --transport curl
python tests/ui-v311-browser.py --run-origin $RunOrigin --route-origin $RouteOrigin
python tests/ui-v3-browser.py --origin $RunOrigin
python tests/ui-phase28-browser.py --origin $RunOrigin
python tests/v11-browser.py --run-origin $RunOrigin --route-origin $RouteOrigin
```
Do not mark the release accepted until every check passes. Official Stage 1,
partner and real provider regression remain separate; use the opt-in section
of [V3.1 release guide](UI-V3.1.md) with the same pinned official checkout,
owner's spending-limited key and actual URLs. No key in source, logs or chat.
Never commit production config changes from the detached worktree.
