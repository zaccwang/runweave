# F1 — submission conformance compatibility hotfix

**Hosted RunWeave Stage 1 passed. For the follow-up RouteWeave discovery issue, use [F1.1](F1-ROUTEWEAVE-CONFORMANCE.md).**

Base: the owner-accepted, hosted RunWeave UI V3.1.1 and RouteWeave UI V3.2.
The owner's final static check matched all 100 selected hosted assets
(51 RunWeave + 49 RouteWeave). The official Stage 1 checker at
`9211d76cf2d532b027127bc1aca3ef78b112964b` passed the published-file checks and
the Otari credential precheck, but failed RunWeave P1. It selected the direct
route-comparison action, confirmed the peer request, and sent no model request.
P2–P6, RouteWeave Stage 1, the partner check, and real Otari regression remain
unverified for this release.

The official [chat discovery specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/conformance/how_it_works.md#how-the-check-finds-the-chat)
describes setup/assistant launchers and explicit control marks. Both sites now
offer a genuine visible Assistant setup button in the top navigation. It opens the
existing assistant and retains the `#assistant` fragment through the key-save
reload. The loaded reference runtime's actual key, apply, chat-input and send
controls receive the documented `data-agent-check` values. RunWeave's direct
peer action is labelled “Compare with RouteWeave” to distinguish it from chat.
This is not a test-only route; every visitor gets the same UI and runtime.
Cold pages remain key-free and do not load the runtime until opened. No
manifest, network, model routing, credential storage, peer consent, site
action, public API, runtime inventory, or region data changes. No new UI
version number: this is a narrowly scoped compatibility hotfix.

## Local source verification

Extract this incremental archive over the local accepted V3.2 source repo, not
the old detached deploy folder. Keep both origins and local config unchanged.
Use the existing venv. Run these checks, stopping on any failure.

```powershell
Set-Location 'D:\kaggle\runweave\RunWeave-GitHub'
python tools/sync_regions.py
node --test tests/*.test.mjs
python -m unittest discover -s tests -p test_check_deployment.py
python tools/audit_release.py --public-assets
python tools/check_deployment.py preflight --allow-loopback --run-origin http://127.0.0.1:8080 --route-origin http://localhost:8081
.\serve.bat
```

Once the local servers are ready:

```powershell
python tests/ui-final-conformance-browser.py
python tests/ui-v311-browser.py
python tests/ui-v32-browser.py
python tests/ui-v3-browser.py
```

The new browser test uses a known synthetic credential only with an intercepted
model and actual public coverage handler. It does not exercise the official
checker, live providers, or peer calls. The development workspace lacks a
Chromium binary, so owner local browser acceptance is required.

## Git and deploy

Stage only the specific updated files; review and audit the staged tree before
commit. If V3.2 source changes remain uncommitted, commit and audit that baseline
separately rather than silently skipping them.

```powershell
git status --short
git add -- .github/workflows/ci.yml DEPLOY.md README.md docs/F1-CONFORMANCE.md docs/VALIDATION.md runweave/index.html runweave/styles.css runweave/site.js runweave/assistant-loader.mjs routeweave/index.html routeweave/portal.css routeweave/site.js routeweave/assistant-loader.mjs tests/README.md tests/ui-final-conformance.test.mjs tests/ui-final-conformance-browser.py tools/audit_release.py
if ($LASTEXITCODE -ne 0) { throw 'Staging failed' }
python tools/audit_release.py --staged
if ($LASTEXITCODE -ne 0) { throw 'Audit failed' }
git diff --cached --stat
git commit -m "F1: expose optional AI setup for Stage 1 discovery"
if ($LASTEXITCODE -ne 0) { throw 'Commit failed' }
git push origin main
```

Build a NEW detached worktree, retaining the prior V3.2 deployment directory and
Pages deployment IDs for rollback. Reuse the same pinned runtime build checkout,
not the new official *checker* checkout. If the new directory already exists,
choose a different path. Both sites changed, so both existing Pages projects
need to be deployed. Do not deploy the repo root or commit production config.

```powershell
$Official = 'D:\kaggle\runweave\RunWeave-V9\agentic-web'
$RunOrigin = 'https://runweave-zac.pages.dev'
$RouteOrigin = 'https://routeweave-zac.pages.dev'
$ReleaseDir = 'D:\kaggle\runweave\RunWeave-F1-Deploy'
git worktree add --detach $ReleaseDir HEAD
if ($LASTEXITCODE -ne 0) { throw 'Worktree creation failed' }
Set-Location $ReleaseDir
python tools/audit_release.py --official-repo $Official
if ($LASTEXITCODE -ne 0) { throw 'Upstream audit failed' }
python tools/build_config.py --official-repo $Official --run-origin $RunOrigin --route-origin $RouteOrigin
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
python tools/audit_release.py --public-assets
if ($LASTEXITCODE -ne 0) { throw 'Public audit failed' }
python tools/check_deployment.py preflight --run-origin $RunOrigin --route-origin $RouteOrigin
if ($LASTEXITCODE -ne 0) { throw 'Preflight failed' }
npx wrangler pages deploy runweave --project-name runweave-zac --branch main
if ($LASTEXITCODE -ne 0) { throw 'RunWeave deploy failed' }
npx wrangler pages deploy routeweave --project-name routeweave-zac --branch main
if ($LASTEXITCODE -ne 0) { throw 'RouteWeave deploy failed' }
python tools/check_deployment.py public --run-origin $RunOrigin --route-origin $RouteOrigin --transport curl
if ($LASTEXITCODE -ne 0) { throw 'Hosted assets mismatch' }
python tests/ui-final-conformance-browser.py --run-origin $RunOrigin --route-origin $RouteOrigin
if ($LASTEXITCODE -ne 0) { throw 'Hosted F1 browser acceptance failed' }
```

## Official final acceptance

Use the owner's existing latest checker checkout. Test the actual root pages
(no fragment or alternate URL, no key in URL, no disabled checks). Stop on
failure. Do not mark the release accepted until all gates pass.

```powershell
$Checker = 'D:\kaggle\runweave\agentic-web-final-check'
git -C $Checker rev-parse HEAD
$secret = Read-Host "Otari API key" -AsSecureString
try {
    $env:CONFORMANCE_OTARI_API_KEY = [System.Net.NetworkCredential]::new("", $secret).Password
    node "$Checker/conformance/check_site.mjs" "$RunOrigin/"
    if ($LASTEXITCODE -ne 0) { throw 'RunWeave Stage 1 failed' }
    node "$Checker/conformance/check_site.mjs" "$RouteOrigin/"
    if ($LASTEXITCODE -ne 0) { throw 'RouteWeave Stage 1 failed' }
    node "$Checker/skills/agentify-website/scripts/check_partner.mjs" "$RouteOrigin/routeweave" --origin $RunOrigin
    if ($LASTEXITCODE -ne 0) { throw 'Partner check failed' }
    python tests/real-otari.py --run-origin $RunOrigin --route-origin $RouteOrigin
    if ($LASTEXITCODE -ne 0) { throw 'Real Otari regression incomplete' }
} finally {
    Remove-Item Env:CONFORMANCE_OTARI_API_KEY -ErrorAction SilentlyContinue
    Remove-Variable secret -ErrorAction SilentlyContinue
}
```

If P1 still fails, capture the redacted check result, which page control it
pressed, and (if useful) a redacted screenshot of the actual UI. Do not paste
the key, a network log, browser profile, or private activity data. No claim of
Stage 1 success is made by this patch.
