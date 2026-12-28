# V3.0 — Hackathon readiness: deferred assistant and release regression

Apply this patch over UI Phase 2.8. Product version stays V11.1; the UI
revision is now V3.0. No multiplayer, route algorithm, graph pack, model
runtime, public contract, consent rule, or RouteWeave deployment change.

## What changes

- Local planner still starts its chosen region immediately. The optional
  assistant used to request its full runtime, network and site actions at
  first page load. It now activates when Ask RunWeave is opened, including
  a direct #assistant anchor. Agent hub navigation alone does not activate it.
- Startup is single-flight; expanding/collapsing does not reset conversation
  state or start another copy. Accessible status and aria-busy communicate
  loading. Failed boot leaves the planner usable; reload is the clean retry,
  rather than possibly duplicating partially mounted runtime UI.
- The existing URL-key removal runs eagerly despite deferral. A URL key is
  not a supported configuration source; never put real credentials in URLs.
- Existing direct peer transport and trace panel stay available before AI boot.
  Explicit consent, actual receipts, BYOK handling after opening, regional data,
  GPX and authoritative workout context are retained. Local graph data and
  the hero fixture are unchanged. No claimed total payload or speed reduction
  until measured in a real browser.

## Release quality gate

The proposed .github/workflows/ci.yml adds a separate Chromium job on
push/PR. It installs pinned Playwright (1.62.0), uses distinct local origins
and runs:
1. ui-v3-browser.py: desktop/phone initial request audit, sample, route
   inspection, no-key consent/trace, assistant one-time startup, initial
   deep link, URL hygiene and failed runtime recovery.
2. ui-phase28-browser.py: six viewport widths, GPX content, geometry,
   consent, trace and invalid/recovery workflow.
3. v11-browser.py: actual local two-origin Action Bridge, public three-city
   calls and authoritative workout context using a scripted provider.

No real key, live forecast or public deployment is needed by CI. Real
model testing and public Stage 1 conformance remain separate. CI will
consume runner time and install Chromium/dependencies; this workflow has
not yet run on GitHub. The deterministic job also checks hero fixture drift.

## Verification in development environment

- 65/65 Node tests passed (60 retained/adapted + 5 V3 loader/URL/entry tests).
- Verified demo fixture (65,548 bytes) unchanged; all three canonical
  Region Packs verified and deploy copies synced.
- Public-assets preflight passed (169 deployed files, retained runtime
  inventory verified). A separate temporary Git index scanned all 244
  intended source files successfully without changing the real index.
- Python browser script syntax checked. Browser launch attempted but
  the Chromium executable behind the local wrapper is absent.
  Therefore real browser execution, measured cold-load/assistant timing,
  actual rendered visual QA, public tests and GitHub Actions remain pending.
  No provider, live weather or peer service was called during this development run.

The README and DEMO.md now describe the current UI and consent-driven
judge demo. V3.0 deliberately focuses on reliability/first-load behavior
rather than a new interface or adding agent functionality.

## Owner checks before release

Extract the patch into the Phase 2.8 repository root. In PowerShell:

```powershell
python tools/sync_regions.py
node tools/build_product_demo.mjs --check
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
.\serve.bat
```

In another terminal with Chrome installed:

```powershell
python -m pip install playwright==1.62.0
python tests/ui-v3-browser.py
python tests/ui-phase28-browser.py
python tests/v11-browser.py
```

Use --chromium-path if Chrome is not in the normal location. Confirm the
fresh-home planner loads, sample CTA, local GPX and consent trace work before
AI boot, then the assistant opens once and still accepts a key when needed.
Inspect desktop and phone UI manually; only show genuine verified receipts
in the hackathon recording. Then stage only the patch/source changes, run
python tools/audit_release.py --staged, commit, push, and inspect GitHub
Actions. Rerun the public deployment checks when the intended deployment
is updated. No push or deployment was made on the owner's behalf.

Next proposed steps: V3.1 public URL/Agentic Web validation after CI/local
acceptance; V3.2 final demo and submission evidence. These are proposals,
not completed releases.
