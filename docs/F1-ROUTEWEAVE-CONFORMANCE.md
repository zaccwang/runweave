# F1.1 — RouteWeave portal chat discovery

Baseline: the owner's actual first F1 hosted acceptance matched 100/100
selected public assets, and the explicit setup/BYOK browser regression passed
both sites. The latest official Stage 1 reported **PASS for RunWeave**,
including P1, P2 (real Otari HTTP 200), P3, P5 (peer refusal respected) and P6.
P4 was informational (no irreversible actions). RouteWeave passed all static
checks but P1 failed: no model request after the check typed a message.
P2–P6 for RouteWeave, official partner check and final end-to-end real Otari
regression were not reached.

Do not change RunWeave; its hosted Stage 1 passed. RouteWeave differs because
its cold service playground exposed a JSON textarea, a candidate message field
under the published [Stage 1 discovery heuristic](https://github.com/cognizant-ai-labs/agentic-web/blob/main/conformance/how_it_works.md#how-the-check-finds-the-chat).
The logs did not identify the selected DOM field, so this is a supported
diagnosis, not a proven checker trace. The explicit F1 setup path worked in
the owner's browser regression but does not eliminate another candidate
before the assistant loads.

The portal now shows the same JSON example as a read-only, noneditable
preview. The action and region selectors, Execute action, result and trace
work without opening an editor. Edit JSON creates the existing raw editor on
demand; Done editing removes it and preserves the draft; malformed JSON,
private arguments, and the public contract remain strictly validated. Neither
the optional assistant nor the raw JSON editor is mounted on a cold root.
The direct model-backed assistant is still loaded only by visitor intent.
The same UI is used for every visitor, with no special test response,
automatic key injection, or weakened consent. No network, manifest, runtime,
action handler, graph, RunWeave asset or UI version number changes.

## Gate A: local before any further deployment

Extract this incremental patch over the accepted F1 source repository, NOT the
old deployment worktree. Stop prior local servers and restart the usual
local servers so both local origins use the new files.

```powershell
Set-Location 'D:\kaggle\runweave\RunWeave-GitHub'
python tools/sync_regions.py
node --test tests/*.test.mjs
python -m unittest discover -s tests -p test_check_deployment.py
python tools/audit_release.py --public-assets
python tools/check_deployment.py preflight --allow-loopback --run-origin http://127.0.0.1:8080 --route-origin http://localhost:8081
.\serve.bat
```

Once both servers are serving, use another PowerShell with the venv.

```powershell
python tests/ui-v32-browser.py --origin http://localhost:8081
if ($LASTEXITCODE -ne 0) { throw 'RouteWeave portal regression failed' }
python tests/ui-final-conformance-browser.py
if ($LASTEXITCODE -ne 0) { throw 'F1 browser regression failed' }
```

**Run the actual official checker against the new unmodified root on localhost
before committing or deploying the patch.** The official checker documents
its local-site and scripted-only modes; do not use them as final judging
evidence. No real key is needed in this diagnostic. Show Chrome so the
actual selected UI element can be observed if the diagnosis is incomplete.

```powershell
$Checker = 'D:\kaggle\runweave\agentic-web-final-check'
node "$Checker/conformance/check_site.mjs" "http://localhost:8081/" --local-site --scripted-only --show-browser
if ($LASTEXITCODE -ne 0) { throw 'Local official checker failed; do not deploy' }
```

Require P1 and P3 PASS and a successful scripted result (the real P2 is
intentionally skipped). If P1 still fails, do not deploy another speculative
fix: record whether the checker reaches Assistant setup, actual API Key field,
save/reload, and real chat input. Share the redacted report and, if useful, a
redacted screenshot of the selected control. No credentials, HAR, browser
profile or personal data. The development workspace lacks Chromium; the
actual official local run must be performed in the owner's Chrome.

## Gate B: commit only after the local official check succeeds

The patch does not change RunWeave or its accepted deployment. Preserve the
owner's F1 commit and the screenshot exclusions. Check the staged file list.

```powershell
git status --short
git add -- docs/F1-ROUTEWEAVE-CONFORMANCE.md docs/F1-CONFORMANCE.md docs/VALIDATION.md routeweave/index.html routeweave/portal.css routeweave/portal.mjs tests/ui-v32.test.mjs tests/ui-v32-browser.py tests/ui-final-conformance-browser.py
if ($LASTEXITCODE -ne 0) { throw 'Staging failed' }
python tools/audit_release.py --staged
if ($LASTEXITCODE -ne 0) { throw 'Audit failed' }
git diff --cached --stat
git commit -m "F1.1: separate RouteWeave JSON editing from assistant discovery"
if ($LASTEXITCODE -ne 0) { throw 'Commit failed' }
git push origin main
if ($LASTEXITCODE -ne 0) { throw 'Push failed' }
```

If the new commit needs a different worktree name, choose one. Keep the F1
deployment worktree and prior Cloudflare deployment IDs for rollback.
Reuse the pinned earlier official runtime build checkout, not the new checker.

```powershell
$Official = 'D:\kaggle\runweave\RunWeave-V9\agentic-web'
$RunOrigin = 'https://runweave-zac.pages.dev'
$RouteOrigin = 'https://routeweave-zac.pages.dev'
$ReleaseDir = 'D:\kaggle\runweave\RunWeave-F11-Deploy'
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
npx wrangler pages deploy routeweave --project-name routeweave-zac --branch main
if ($LASTEXITCODE -ne 0) { throw 'RouteWeave deploy failed' }
python tools/check_deployment.py public --run-origin $RunOrigin --route-origin $RouteOrigin --transport curl
if ($LASTEXITCODE -ne 0) { throw 'Hosted assets mismatch' }
python tests/ui-v32-browser.py --origin $RouteOrigin
if ($LASTEXITCODE -ne 0) { throw 'Hosted RouteWeave portal failed' }
python tests/ui-final-conformance-browser.py --run-origin $RunOrigin --route-origin $RouteOrigin
if ($LASTEXITCODE -ne 0) { throw 'Hosted F1 browser failed' }
```

Do not redeploy RunWeave if its bytes match the accepted build. The prior
RunWeave official check is still valid for its unchanged public files.

## Gate C: actual final public checks (not scripted-only)

After the hosted hash verification, check RouteWeave at its normal public
root, then finish the partner check and actual integrated Otari regression.
Do not use the local/diagnostic flags or a fragment here.

```powershell
$Checker = 'D:\kaggle\runweave\agentic-web-final-check'
$secret = Read-Host "Otari API key" -AsSecureString
try {
    $env:CONFORMANCE_OTARI_API_KEY = [System.Net.NetworkCredential]::new("", $secret).Password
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

RunWeave's earlier Stage 1 PASS covers the exact unchanged deployed files,
but the owner can rerun it for a single consolidated submission record.
No F1.1 official checker PASS is claimed until the owner observes it.
