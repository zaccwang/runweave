# Evidence and validation scope

## Latest accepted release — F1 / F1.1 (December 31, 2026)

The [final acceptance report](evidence/F1-FINAL-ACCEPTANCE.md) supersedes the
pending-acceptance statuses in older sections below. The owner reported
100/100 selected hosted assets, hosted browser regression, both normal
public roots passing official Stage 1 with real model requests, an OK
partner check and 5/5 real Otari integrated scenarios. The RunWeave hosted
inventory digest was unchanged between F1 and F1.1. These are owner-run
results, not independent certification, field validation or judging approval.
Live forecast verification is separate.

### Historical regional feasibility (separate local environments)

| Study area | At least one loop | All three | Chrome Worker P95 |
|---|---:|---:|---:|
| Bellevue | 72 / 76 | 71 / 76 | 206.95 ms |
| New York | 101 / 104 | 98 / 104 | 149.5 ms |
| Boston | 120 / 120 | 120 / 120 | 205.3 ms |

These earlier graph/worker measurements are not a controlled cross-region
speed comparison, a public cold-load measurement, or a field study. Raw
historical benchmark receipts are in [evidence/](evidence/).

The following dated sections describe development history. Statements about
tests still pending apply to the specific historical revision in that section,
not the final accepted F1.1 public build.

## Historical owner-run validation
- Bellevue V5 actual Chrome/Node 76 scenarios: 72 at least one route, 71 all
  three routes; browser compute P95 206.95 ms.
  See evidence/bellevue-baseline.md and companion JSON reports.
- New York and Boston owner-run region feasibility, 2026-12-27 local time:
  exact binary hash, source receipt verification, Node/Chrome results and
  qualification decision in evidence/region-feasibility.json.
- V11 local owner-run browser regression passed, including three city GPX
  coordinates, denied consent, actual two-origin geometry, public regional
  actions and browser context card with intentionally incorrect mock prose.
- V11.1 owner-reported public tests (2026-12-27 local time):
  real Otari 5/5 (missing weather, illustrative weather, approved region
  handoff 5.25 km/3 routes, denied handoff, local explicit route); official
  Stage 1 checks PASS on both HTTPS sites; partner checker OK. RouteWeave has
  one specialist agent (official INFO); primary RunWeave has two. The
  Cloudflare pretty-URL redirect was followed by the official runtime.
  The owner provided console output (exact deployed commit not shown); it is summarized rather than publishing
  full raw logs or personal credentials. This evidence predates the
  open-source attribution/packaging revision. It is not independent field
  validation or approval by the challenge organizers.
- V11.1 weather-specific tests: 28 total deterministic tests (includes
  archived actual forecast and DST checks); live weather across three cities
  and updated date-filter browser regression still require confirmation.

## Current source release
Run deterministic tests in a clean checkout after `python tools/sync_regions.py`.
Source-release local results: 30/30 Node checks passed, including two new
attribution/API/download checks. Both staged-index and built-assets audits
passed.
The release audit checks known graph hashes, file types, staged content and
built attribution links, not legal ownership or unknown secret formats.
Re-run browser regression and official conformance after deployment of the
source release. Real Otari requires a privately supplied spending-limited
key, never a file in this repository. Browser checks are not performed by
the no-key CI. All route metrics are calculated on snapshots, not verified
in the field. Local latency is not internet cold-load or mobile latency.


## V3.0 owner-run browser acceptance / V3.1 release gate

2026-12-28 owner-provided local outputs: both 1440×900 and 390×844
passed V3 browser acceptance (454.9/399.7 ms route ready, 184.5/90.5 ms
assistant opening; zero cold optional boot requests, one assistant entry
request). The Phase 2.8 browser suite passed all six widths (1440 to 320),
and the V11 test passed three-city GPX, weather date filters, consent,
actual local two-origin geometry, public route calls and authoritative
context under scripted incorrect model prose. The exact public timings
and real model behavior remain unverified for this UI revision.

Before release, direct browser observation found the RunWeave public site
still showing pre-redesign V11.1. Follow docs/UI-V3.1.md for publication
and verification, not historical Stage 1 claims. The V3.1 gate passes
seven offline Python tests in addition to 65 Node checks and the
169-file deploy directory audit; the new public gate requires the
owner's production build and publication.

## V3.1.1 final UI polish candidate

Workspace base matched V3.1 release and TLS hotfix archives byte for byte.
Node regression: 68/68 passed (includes real worker and DOM workflow).
Python release gate: 12/12 passed. Canonical region sync, demo fixture,
170 public-file audit and 94 selected-asset local preflight passed.
New browser test covers both sites and is enabled in CI; actual browser run
in the build workspace was blocked by a missing Chromium executable.
Owner local/hosted Chrome tests, real provider and production deployment
are not claimed as complete. See docs/UI-V3.1.1.md.

## V3.2 RouteWeave service portal candidate

V3.1.1 base verified against the owner-accepted incremental archive. All
RunWeave site files, graph packs, route engines, public contracts, action
bridges, manifests, network definitions and official runtime remain unchanged.
72/72 Node tests (including a real portal-controller/worker test), 12/12 Python
release tests, canonical region sync, demo fixture, 174-file public audit and
100 selected-asset two-site static preflight passed in the build workspace.
New portal browser acceptance and updated V3.1.1 regression are enabled in CI.
Chromium launch was blocked by the missing binary in this workspace. Owner
Chrome, hosted bytes, actual partner/real-model acceptance remain to be done.

## F1 submission conformance compatibility candidate

The owner reported 100/100 hosted assets passing on the preceding build.
Latest official Stage 1 passed its published-file checks but failed RunWeave
P1: it selected the direct peer action, not the lazy AI UI. The Otari key
precheck passed. P2–P6, RouteWeave Stage 1, partner check and real provider
regression did not run. F1 adds the real setup launcher and official control
marks, preserving the existing runtime and consent. See F1-CONFORMANCE.md.

Development checks: 74/74 Node tests, 12/12 Python release tests, canonical
region sync, 100 selected-asset local preflight, 174-file deploy audit, 261-file
staged-content audit and demo fixture check passed. New scripted-provider
browser test is included in CI; launching Chromium in the build workspace
failed because the executable is missing. Owner browser and actual official
Stage 1 acceptance are pending. No real provider call was attempted here.

## F1.1 RouteWeave discovery follow-up

Owner F1 hosted check: 100/100 byte-verified public assets and scripted
browser acceptance passed. Actual official RunWeave Stage 1 PASS (including
real Otari 200, grounded capabilities, consent refusal and key isolation).
RouteWeave static checks PASS, P1 FAIL, no model request; subsequent checks
not reached. Cold RouteWeave portal's JSON textarea matches the official
generic chat heuristic; actual selection is not logged. F1.1 replaces only
the default JSON editor with a noneditable preview, creating the editor on
explicit user intent. Prior RunWeave site bytes remain unchanged. Local
official scripted-only check is a mandatory gate before deployment; see
F1-ROUTEWEAVE-CONFORMANCE.md.

Development verification: 74/74 Node tests, 12/12 Python deployment tests,
region sync, 100 selected-asset local preflight, 174-file public audit,
262-file staged-content audit and fixed demo fixture passed. The portal DOM
regression checks executable sample preview, valid edit/close, invalid draft
retention, refusal, real handler results and trace. Owner browser and local
official checker are still pending.
