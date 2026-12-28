# Publishing RunWeave (owner review required)

This source snapshot contains only the intended release files. Three
canonical binary region packs are included once; generated site copies and
raw GraphML/DEM are reconstructed or kept outside Git.

## 0. Before making public
- Confirm you own or have permission to release all project contributions
  under Apache-2.0, and review any employer's outside-project/open-source
  policy. The presence of a licence file or a contest submission does not
  establish that authority. Do not add proprietary employer code or logs.
- Review README, DATA-LICENSE, NOTICE, THIRD_PARTY and each pack's source
  notice, including the provider's free API non-commercial terms and the
  recorded origin of Bellevue (historical owner-provided snapshot).
- Recheck upstream pinned native runtime and existing NOTICE files:
  `python tools/audit_release.py --official-repo <path-to-agentic-web>`.
  If the exact native runtime is not found or hashes differ, inspect the
  upstream source/notice chain before granting a release. Do not ignore
  discrepancies and do not restore the optional minified bundle unless all
  dependency notices are available.
- Confirm test fixture is the archived city-level Open-Meteo payload and
  no private activity data is present.

## 1. Clean local initial commit

Extract the ZIP to a fresh folder, e.g. D:\kaggle\runweave\RunWeave-GitHub.
Do not initialize Git at D:\kaggle\runweave (which includes historical
archives and private raw tooling). Open PowerShell in the extracted folder:

```powershell
git init -b main
git add .
python tools/audit_release.py --staged
python tools/sync_regions.py
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
git status --short
git diff --cached --stat
```

Review the staged contents, including dot files, and ensure the checks pass.
The audit checks actual staged Git blobs, not just working copies. It is a
heuristic and does not guarantee absence of unknown secrets; use GitHub's
secret scanning where available and manually review. No GitHub or model key
is needed for the deterministic tests.

After owner permissions and provenance are confirmed:
```powershell
git commit -m "Initial open-source RunWeave and RouteWeave release"
```

## 2. GitHub remote

Suggested repository name: runweave. Include both websites in **one** source
repository; their deployed HTTPS origins remain distinct. Prefer a **private**
repository as a temporary review stage. If using GitHub CLI:
```powershell
gh auth login
gh repo create runweave --private --source . --remote origin --push
```

Alternatively create a new empty private repo on GitHub without an initial
README/license/gitignore, then use the repository's displayed remote URL:
```powershell
git remote add origin https://github.com/YOUR-USERNAME/runweave.git
git push -u origin main
```

The empty repository should be new, not an existing unrelated project.
Check Actions -> Deterministic checks. Enable private vulnerability
reporting and secret scanning if available. Review the GitHub README,
license boundaries, history and Actions logs. No key or personal data should
be in the commit/history/logs.

After confirmation, use GitHub Settings -> Danger Zone -> Change repository
visibility to Public. Public means code, history and available workflow logs
may be copied. Do not make it public before permissions and notices are ready.

## 3. Update the existing Cloudflare Pages projects

Use DEPLOY.md from this fresh source folder; no new Pages projects are needed.
After building production configuration, run the public-assets audit, deploy
only routeweave and runweave folders, then repeat the browser and official
conformance tests. The source repo intentionally ships local default
configurations, not owner-specific production overrides.

Do not change the committed local configuration just to publish: use a
separate disposable deploy directory or restore the known local config files
before staging. Do not commit generated copies. GitHub CI runs only no-key
deterministic tests, not live provider tests. Once the public websites and
GitHub repository are verified, add the source repo URL to site footer and
submit to the official community list with the proper source link.
