# V3.2 — RouteWeave Agent Service Portal

Base: owner-accepted V3.1.1 including V3.1 TLS transport hotfix. RunWeave is
unchanged at V11.1 · UI V3.1.1. RouteWeave product remains V11; its UI is V3.2.
The Open Agentic Web network, published origins, action/manifest contracts,
caller allowlist, Action Bridge, official runtime, routing engine and all
canonical graph packs remain unchanged.

## What changed

RouteWeave's homepage is now a service portal, not a second consumer planner.

- Service-first navy visual identity, real published region/node/public-start
  totals, direct discovery links, two public action cards and integration guide.
- Editable JSON playground, prefilled region-specific examples, explicit
  execute control, real response JSON, copy, and summary drawn only from the
  actual result. Empty, running, refused and failed states are distinct.
- **Local execution:** the playground calls the existing public definitions'
  executors (get_coverage and generate_loops) and applies an independent local
  six-per-minute, one-in-flight gate to compute calls. This is not a cross-site
  invocation, REST endpoint or official bridge receipt. External websites still
  use the unchanged official Action Bridge with visitor consent and its own
  per-frame rate guard. Coverage loads metadata only; no routing graph/worker or
  AI provider on a cold portal.
- RouteCompute outputs are validated by the original public contract, including
  distance, moving time, budget, repeat/overlap constraints and closed loop. Showing zero
  feasible routes is distinct from an execution error. Public route summaries
  do not include geometry. Malformed free text is never saved in the trace.
- All old map/elevation/GPX functionality is preserved at `preview.html`:
  successful public route requests link to a strictly validated public-input
  fragment; the viewer computes independently, not from the public response.
  Arbitrary node IDs, geometry requests and extra fields are rejected. The
  published graph is fetched only when the user explicitly opens the map or runs
  a route action. GPX filename now uses RouteWeave branding.
- Region data cards link directly to canonical database, metadata and source
  notices. Integration links use the actual configured origin. Assistant and
  trace remain accessible, now both opt-in disclosures; assistant deep link
  and ignored-key hygiene are preserved.

The patch does not create another routing algorithm and does not change
RunWeave's user experience. In the same graph, identical inputs may yield
the same routes. The map preview is an independent reproduction, not a
field safety guarantee or newly authorized remote geometry.

## 1. Local verification (original source checkout)

Extract the incremental patch over the accepted V3.1.1 repository. Stop old
local servers before restarting. Use your existing activated Python venv.
```powershell
Set-Location 'D:\kaggle\runweave\RunWeave-GitHub'
python tools/sync_regions.py
node --test tests/*.test.mjs
python -m unittest discover -s tests -p test_check_deployment.py
node tools/build_product_demo.mjs --check
python tools/audit_release.py --public-assets
python tools/check_deployment.py preflight --allow-loopback --run-origin http://127.0.0.1:8080 --route-origin http://localhost:8081
.\serve.bat
```
When both servers are ready:
```powershell
python tests/ui-v32-browser.py
python tests/ui-v311-browser.py
python tests/ui-v3-browser.py
python tests/ui-phase28-browser.py
python tests/v11-browser.py
```
Optional screenshots: `python tests/ui-v32-browser.py --screenshots D:\kaggle\runweave\v32-screenshots`.
Check the portal at http://localhost:8081/ and map preview at
http://localhost:8081/preview.html. RunWeave at http://127.0.0.1:8080/ should
remain exactly as before. On the portal: try coverage for another region,
execute the route example, inspect actual JSON and trace, open the local
preview, export GPX, edit a request, and try malformed/invalid arguments.
Test assistant disclosure and route retry separately. The new browser test
covers five viewport widths and the actual map preview/GPX at desktop/mobile.
It is enabled in CI. Browser execution in the development workspace was blocked
by the missing Chromium executable; owner Chrome acceptance is required.

## 2. GitHub commit (after local acceptance)

Stage only the incremental files. The exact list is below. Keep private
inputs, keys and production deployment-generated files out of the repository.
```powershell
git status --short
git diff --stat
git add -- .github/workflows/ci.yml DEPLOY.md README.md docs/UI-V3.1.1.md docs/UI-V3.2.md docs/VALIDATION.md routeweave/app.mjs routeweave/developer.html routeweave/index.html routeweave/portal-model.mjs routeweave/portal.css routeweave/portal.mjs routeweave/preview.html routeweave/styles.css routeweave/trace-panel.mjs tests/README.md tests/test_check_deployment.py tests/ui-v311-browser.py tests/ui-v311.test.mjs tests/ui-v32-browser.py tests/ui-v32.test.mjs tools/check_deployment.py
python tools/audit_release.py --staged
git diff --cached --stat
git commit -m "V3.2: redesign RouteWeave as an agent service portal"
git push origin main
```
Use your actual branch if not main.

## 3. Build/deploy in a new detached worktree

Record prior successful Pages deployment IDs for rollback. Reuse the pinned
official checkout as before; do not change the organizer PR or deployed origins.
Run every command successfully before proceeding.
```powershell
$Official = 'D:\kaggle\runweave\RunWeave-V9\agentic-web'
$RunOrigin = 'https://runweave-zac.pages.dev'
$RouteOrigin = 'https://routeweave-zac.pages.dev'
$ReleaseDir = 'D:\kaggle\runweave\RunWeave-V32-Deploy'
git worktree add --detach $ReleaseDir HEAD
Set-Location $ReleaseDir
python tools/audit_release.py --official-repo $Official
python tools/build_config.py --official-repo $Official --run-origin $RunOrigin --route-origin $RouteOrigin
python tools/audit_release.py --public-assets
python tools/check_deployment.py preflight --run-origin $RunOrigin --route-origin $RouteOrigin
```
Confirm official revision a5efcf59148eebb7f37a97874532f9f6d03637df.
Inventory: 51 RunWeave and 49 RouteWeave selected assets. Deploy the
RouteWeave project only (RunWeave code was not changed). Do not deploy the
repository root:
```powershell
npx wrangler pages deploy routeweave --project-name routeweave-zac --branch main
if ($LASTEXITCODE -ne 0) { throw 'RouteWeave deployment failed' }
```
If RunWeave V3.1.1 was only locally accepted and has not actually been deployed,
publish the already-accepted RunWeave build from this same worktree as well;
otherwise no RunWeave deployment is needed.

## 4. Hosted acceptance from the same built worktree

Use the V3.1 secure curl transport for Windows TLS compatibility; it checks
certificates, full file hashes, applicable headers and both sites.
```powershell
python tools/check_deployment.py public --run-origin $RunOrigin --route-origin $RouteOrigin --transport curl
python tests/ui-v32-browser.py --origin $RouteOrigin
python tests/ui-v311-browser.py --run-origin $RunOrigin --route-origin $RouteOrigin
python tests/ui-v3-browser.py --origin $RunOrigin
python tests/ui-phase28-browser.py --origin $RunOrigin
python tests/v11-browser.py --run-origin $RunOrigin --route-origin $RouteOrigin
```
The official Stage 1/partner and real model checks remain separate. See the
opt-in section of [V3.1 release guide](UI-V3.1.md). Keep keys solely in the owner
terminal, never in source or shared logs. Do not accept a release with failed
verification. Don't commit the detached worktree production changes.
