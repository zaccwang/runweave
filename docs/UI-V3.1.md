# V3.1 — production release and acceptance

Historical release; for the current UI candidate, use [V3.1.1](UI-V3.1.1.md). The V3.1 TLS transport fix remains in the new release.

This is a release-gate patch for the accepted V11.1 · UI V3.0 product,
not a new UI or algorithm version. Both existing Pages projects are reused.
The core planner, public action contracts, weather, privacy/consent, graph
packs and upstream runtime are unchanged.

## Evidence available before deployment

The owner ran all three V3.0 Chrome browser scripts successfully on the
local two-origin deployment after correcting the results-state selector:

| viewport | local route-ready | open assistant |
|---|---:|---:|
| 1440×900 | 454.9 ms | 184.5 ms |
| 390×844 | 399.7 ms | 90.5 ms |

Both showed 0 cold optional startup requests and 1 assistant entry request.
The six-width Phase 2.8 browser test and V11 browser integration passed,
including real local two-origin geometry and all three cities; the model
was scripted. These are owner-provided local diagnostic timings, not
controlled performance improvements, public measurements or real phone
benchmarks. No real model pass is implied.

2026-12-28: public browser opened both known HTTPS origins. RunWeave still
displayed its pre-UI-redesign V11.1 header and layout; RouteWeave displayed
V11. This is an observed pre-deployment baseline, not a failed V3.1 rollout.

## New gate

- Synchronizes the owner-confirmed test fix: route state is a hidden status
  element on success, so wait for attachment and a visible route card.
  The V3 script labels public-vs-local diagnostic timings correctly.
- `tools/check_deployment.py preflight` rejects wrong origins, wrong peer
  and caller allowlists, compiled network link mismatch, stale UI, and
  missing/mismatched graph copies. It prints a digest for each selected
  asset inventory in the exact build directory.
- `tools/check_deployment.py public` compares 93 selected public assets
  against the same intended build by byte length and SHA-256. It checks
  wildcard CORS on public discovery/data assets, JavaScript/JSON MIME,
  sandbox worker CSP and the absence of restrictive framing on the bridge.
  It follows same-origin redirects only. The six full public graph copies
  account for approximately 27 MB; this is a one-off owner validation,
  not a first-page load. No provider or forecast requests.
- Seven no-network Python gate tests run in deterministic CI; existing
  Chrome CI remains local and does not consume real model credits.

Development checks: 65/65 Node tests, 7/7 Python gate tests, local-origin
preflight, the wrong-origin rejection, Region Pack sync, demo fixture,
169-file public asset audit, Python syntax all passed. The real public
asset gate, official build, CI and owner-operated new deployment are
not executed in this environment. The current scratch checkout has no
configured GitHub remote or official CLI checkout/session for publication.

## 1. Commit the source patch locally

Open the existing source repository (the one that passed local tests).
Extract only the files in this patch over the V3.0 repository.

```powershell
git status --short
python tools/sync_regions.py
node --test tests/*.test.mjs
python -m unittest discover -s tests -p test_check_deployment.py
python tools/check_deployment.py preflight --allow-loopback --run-origin http://127.0.0.1:8080 --route-origin http://localhost:8081
python tools/audit_release.py --public-assets
git add .github/workflows/ci.yml DEPLOY.md README.md docs/UI-V3.1.md docs/VALIDATION.md tests/ui-v3-browser.py tests/ui-phase28-browser.py tests/test_check_deployment.py tools/check_deployment.py
python tools/audit_release.py --staged
git commit -m "V3.1: production release and verification gate"
git push
```

Stop if any command fails. Confirm GitHub Actions passes for the intended
commit before deploying. If the V3.0 commit has not yet been made, stage
its intended source files too, review the diff and run the same checks.
Do not include generated data, credentials or private evidence. Record
the current successful Cloudflare production deployment IDs on both
projects for rollback before continuing.

## 2. Build in a separate Git worktree, not the source repository

Use the working activated Python environment and existing pinned official
agentic-web repository (path from earlier releases; adjust if needed).
The worktree path must not exist. Local servers can keep using the source
checkout with its loopback origins. The new worktree will contain the
same committed V3.0 UI and V3.1 gate.

```powershell
$Official = 'D:\kaggle\runweave\RunWeave-V9\agentic-web'
$RunOrigin = 'https://runweave-zac.pages.dev'
$RouteOrigin = 'https://routeweave-zac.pages.dev'
$ReleaseDir = 'D:\kaggle\runweave\RunWeave-V31-Deploy'

git worktree add --detach $ReleaseDir HEAD
if ($LASTEXITCODE -ne 0) { throw 'Worktree creation failed' }
Set-Location $ReleaseDir

git -C $Official rev-parse HEAD
python tools/audit_release.py --official-repo $Official
if ($LASTEXITCODE -ne 0) { throw 'Official runtime audit failed' }
python tools/build_config.py --official-repo $Official --run-origin $RunOrigin --route-origin $RouteOrigin
if ($LASTEXITCODE -ne 0) { throw 'Public config build failed' }
python tools/audit_release.py --public-assets
if ($LASTEXITCODE -ne 0) { throw 'Asset audit failed' }
python tools/check_deployment.py preflight --run-origin $RunOrigin --route-origin $RouteOrigin
if ($LASTEXITCODE -ne 0) { throw 'Wrong or incomplete release build' }
```

Confirm runtime audit is for pinned a5efcf59148eebb7f37a97874532f9f6d03637df.
Do not substitute an unreviewed runtime. Save the two printed inventory
SHA256s to compare after publication. Do not commit the production origin
configuration from the detached worktree back to the source branch.

## 3. Publish the two existing Pages projects (owner, existing Wrangler login)

This updates the actual production URLs. Partner first, primary second.
Do not create new Pages projects or upload the repository root.

```powershell
npx wrangler pages deploy routeweave --project-name routeweave-zac --branch main
if ($LASTEXITCODE -ne 0) { throw 'RouteWeave deployment failed; stop' }
npx wrangler pages deploy runweave --project-name runweave-zac --branch main
if ($LASTEXITCODE -ne 0) { throw 'RunWeave deployment failed; stop' }
```

Keep the worktree and generated assets until validation finishes. After
deployment, the RunWeave header should show V11.1 · UI V3.0: the 3.1
number describes acceptance, not production UI code. RouteWeave still
shows V11. The public URLs should be the known production origins rather
than random preview deployment hosts.

## 4. Immediately after publish: no-key hosted tests

Run from the same built worktree; no rebuild between deploy and hash check.
These scripts require Chrome and Playwright. The first check downloads
selected public assets (not rate/performance benchmarking).
Stop if any acceptance test fails and inspect the output.

```powershell
python tools/check_deployment.py public --run-origin $RunOrigin --route-origin $RouteOrigin
if ($LASTEXITCODE -ne 0) { throw 'Public asset mismatch' }
python tests/ui-v3-browser.py --origin $RunOrigin
if ($LASTEXITCODE -ne 0) { throw 'Hosted V3 browser checks failed' }
python tests/ui-phase28-browser.py --origin $RunOrigin
if ($LASTEXITCODE -ne 0) { throw 'Hosted visual regression failed' }
python tests/v11-browser.py --run-origin $RunOrigin --route-origin $RouteOrigin
if ($LASTEXITCODE -ne 0) { throw 'Hosted direct bridge regression failed' }
```

Public timing logs are fresh browser diagnostic observations, not a
distribution or SLA. Repeat if measuring performance; record client and
network context. The final browser script uses a synthetic provider
rather than sending a real key. Do not save or share private inputs,
a browser HAR, chat output, or secrets.

## 5. Official checks, and explicit opt-in for real Otari

Official Stage 1 and real customer-provider checks are separate from
the no-key browser test; these may require a key and consume credits.
Keep credentials in the owner's terminal only. Prefer a spending-limited
key. Never paste it in chat or commit it. See original DEPLOY.md for
manual live weather acceptance (explicit consent). For official checks
and the real model regression:

```powershell
$secret = Read-Host "Otari API key" -AsSecureString
try {
    $env:CONFORMANCE_OTARI_API_KEY = [System.Net.NetworkCredential]::new("", $secret).Password
    node "$Official/conformance/check_site.mjs" "$RunOrigin/"
    if ($LASTEXITCODE -ne 0) { throw 'RunWeave Stage 1 failed' }
    node "$Official/conformance/check_site.mjs" "$RouteOrigin/"
    if ($LASTEXITCODE -ne 0) { throw 'RouteWeave Stage 1 failed' }
    node "$Official/skills/agentify-website/scripts/check_partner.mjs" "$RouteOrigin/routeweave" --origin $RunOrigin
    if ($LASTEXITCODE -ne 0) { throw 'Partner check failed' }
    python tests/real-otari.py --run-origin $RunOrigin --route-origin $RouteOrigin
    if ($LASTEXITCODE -ne 0) { throw 'Real Otari regression incomplete' }
} finally {
    Remove-Item Env:CONFORMANCE_OTARI_API_KEY -ErrorAction SilentlyContinue
    Remove-Variable secret -ErrorAction SilentlyContinue
}
```

Do not assume historical Stage 1 PASS applies to the new release. Report
actual current official results, partner check, real Otari 5 cases, and
manual live-weather status separately. If a provider fails, local route
functionality should remain usable; do not claim real model acceptance.

## 6. Production release evidence / rollback

Record intended source commit, actual production deployment IDs,
two asset inventory hashes, public no-key browser outputs and exact
official check statuses. Do not publish full logs containing sensitive
data. On any release-blocking issue, stop; restore the prior successful
production deployments using the existing Cloudflare dashboard, then
verify both origins. Keep two known-good project deployments available.
Only after the hosted checks pass should the new demo be recorded.

## 7. Windows TLS transport hotfix

Owner production test on 2026-12-28: the intended two local production
inventories were constructed successfully, but urllib rejected the TLS
certificate chain as expired for every public asset. Windows curl.exe
successfully returned HTTP 200 for RunWeave's manifest with wildcard
CORS and application/json. The precise certificate in the failing
Python chain has not been identified.

The check now supports an explicit alternate HTTPS transport using the
installed curl executable:

```powershell
python tools/check_deployment.py public --run-origin $RunOrigin --route-origin $RouteOrigin --transport curl
```

This explicitly asks curl to perform normal certificate validation,
ignores curlrc, uses HTTPS only, follows only checked same-origin
redirects and compares the full expected byte length/hash and all
existing response headers. No insecure mode, real provider request or
deployment change is involved. Certificate errors stop the scan
rather than repeating the same failure 93 times. The underlying
Python trust-chain difference may still need a separate diagnosis.

Extract the hotfix in the already-built detached deployment worktree
and also in the source repository so the correction persists in CI.
The patch contains only tools/check_deployment.py, tests/test_check_deployment.py,
and this document; there is no change to any published site asset.
Run the Python unit suite and public check from the unchanged deployment
worktree. Commit/push the hotfix files from the original source checkout
only, not the generated production-config worktree. The updated suite
has 12 no-network tests. An additional actual curl loopback HTTPS check
rejected an untrusted certificate and fetched binary bytes and final
headers with an explicitly trusted temporary test certificate. Windows
and actual public verification with curl remain owner-run checks.
