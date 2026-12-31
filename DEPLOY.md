# Source-release local acceptance and deployment (PowerShell)

**Current release candidate: follow [F1 conformance](docs/F1-CONFORMANCE.md) on top of the [V3.2 RouteWeave service portal](docs/UI-V3.2.md).**
It keeps the public build in a separate worktree and adds byte/hash and
header checks against the actual deployed origins. The instructions below
are historical source-release context and manual live-weather verification.
Keep the prior live V11.1 folder intact for rollback. Previous owner-run integrated
browser, official public Stage 1 and real Otari tests passed; see docs/VALIDATION.md.
This source-release changes attribution and packaging and needs new regression.

## 1. Local browser regression (no real API key)
Extract the clean source archive to D:\kaggle\runweave\RunWeave-GitHub. Use existing venv and Chrome.
Stop previous local servers on 8080/8081 if still running.

```powershell
cd D:\kaggle\runweave\RunWeave-GitHub
python tools/sync_regions.py
node --test tests/*.test.mjs
.\serve.bat
# in the original PowerShell (once both sites load):
python tests/v11-browser.py
```

If Playwright is not installed: `python -m pip install playwright`.
The test launches Chrome independently and includes intentionally scripted
wrong model prose, actual tools, and actual cross-origin direct bridge.
No real provider credits consumed. If any test fails, stop and report output.

## 2. Build using the official pinned checkout
Reuse both existing Pages projects; do NOT create new projects. Use the official
checkout you used for V10 (update path if required, previously pinned revision
a5efcf59148eebb7f37a97874532f9f6d03637df).

```powershell
$Official = 'D:\kaggle\runweave\RunWeave-V9\agentic-web'
$RunOrigin = 'https://runweave-zac.pages.dev'
$RouteOrigin = 'https://routeweave-zac.pages.dev'
git -C $Official rev-parse HEAD
python tools/audit_release.py --official-repo $Official
python tools/build_config.py --official-repo $Official --run-origin $RunOrigin --route-origin $RouteOrigin
python tools/audit_release.py --public-assets
```

Build script resynchronizes the canonical data packs and notices before invoking official
generator. Stop on failure. Do not deploy locally configured files. Do not restore
the unused optional bundle or upload the repo root. Confirm the upstream NOTICE
review and owner publication rights before public deployment.
Then deploy partner first:
```powershell
npx wrangler pages deploy routeweave --project-name routeweave-zac --branch main
npx wrangler pages deploy runweave --project-name runweave-zac --branch main
```

## 3. Post-deployment checks
```powershell
python tests/v11-browser.py --run-origin $RunOrigin --route-origin $RouteOrigin
$secret = Read-Host "Otari API key" -AsSecureString
$env:CONFORMANCE_OTARI_API_KEY = [System.Net.NetworkCredential]::new("", $secret).Password
python tests/real-otari.py
node "$Official/conformance/check_site.mjs" "$RunOrigin/"
node "$Official/conformance/check_site.mjs" "$RouteOrigin/"
Remove-Item Env:CONFORMANCE_OTARI_API_KEY
Remove-Variable secret
```

The V11 real test checks Boston internal weather sample card, Boston peer
approval/denial, New York local public summary and legacy initial missing
weather. Uses spending-limited visitor key in ephemeral browser. Do not paste
keys into logs or chat. Official peer checker:
```powershell
node "$Official/skills/agentify-website/scripts/check_partner.mjs" "$RouteOrigin/routeweave" --origin $RunOrigin
```

Manual live-weather acceptance: use normal browser, select New York or Boston,
approve live weather and observe city-grid source + EST/EDT date/time. Switch
back to Bellevue and confirm city window and prior route reset, reload
forecast and compare actual PST/PDT. Ask Context Agent after a live window,
verify authoritative card's fetchedAt/window matches exact tool snapshot.
Weather service may be unavailable; explicit missing state or sample, never
treat sample as live forecast. Check both sites on mobile viewport; export
actual GPX and trace if desired. Test a no-key direct bridge decline and peer
unavailable fallback. Real mobile/public cold-load time and field route
validation are not verified by local benchmarks. If any problem, keep V11.1
rollback (deploy the prior known working site folders).

Check each public site at /data/ to verify all three binaries, graph.json and source notices
are freely downloadable and matching the catalog. Check code licence, map/GPX
attribution and Open-Meteo attribution near weather.
