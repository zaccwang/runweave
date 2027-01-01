# Final F1 / F1.1 acceptance evidence

**Owner-reported acceptance date: December 31, 2026 (Pacific time).**

This report summarizes the entrant's supplied terminal outputs for the two
publicly deployed websites. It is not a copy of private browser/network logs.
No model credential or actual private activity input is reproduced. The
official checks were run by the owner with the organizer-supplied checker;
they are not an independent test executed by this documentation build or
a decision by the judging panel.

- RunWeave: https://runweave-zac.pages.dev/ — V11.1 / UI V3.1.1 with F1.
- RouteWeave: https://routeweave-zac.pages.dev/ — V11 / UI V3.2 with F1.1.
- Runtime: retained official native runtime; actual real-provider model
  reported by the checker: `alibaba/qwen3.8-flash` at `api.otari.ai`.
- Source commit of the owner's final F1.1 worktree was not printed in the
  supplied final transcript. Exact selected published assets were verified
  by the release gate using the built worktree. The following inventory
  digests are not Git commit hashes.

## 1. Hosted asset integrity

The owner's final command used `tools/check_deployment.py public` with
the `curl` transport (TLS certificate verification enabled). It compared
the full bytes/hashes and applicable headers of 100 selected release assets,
checked expected origins, version, network links and canonical region data.

| Site | Selected assets passed | Bytes |
|---|---:|---:|
| RunWeave | 51 / 51 | 13,940,636 |
| RouteWeave | 49 / 49 | 13,757,729 |

Reported inventory SHA-256 digests:

```text
runweave    bc3203f495ffe46300586d7e2f637dbf548868dc4e00d5dc128ab7e7d0f8c7aa
routeweave  da722fa82888150484d8574ed443c1c9ddd3a113dcbdf6aaf870778cffbb63db
```

The RunWeave digest was identical to that in the preceding F1 deployment
for which its official Stage 1 passed. The F1.1 portal change affected only
RouteWeave site assets. These inventory hashes cover the selected gate
assets, not every possible deployed file or a cryptographic identity for
an entire repository; the source-repository and runtime audits are separate.

## 2. Official Stage 1 — both normal public roots PASS

The owner cloned the latest organizer checker on December 31, reporting
checkout `9211d76cf2d532b027127bc1aca3ef78b112964b` (the subsequent
checks used the same checkout path; a fresh revision ID was not printed in
the final run). The
[official checker](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance)
reported both actual public roots as PASS. It exercised scripted model turns
to validate tool use and made a separate real model request to confirm
provider acceptance.

| Check | RunWeave | RouteWeave | Scope |
|---|---|---|---|
| S1–S2, M1–M5, L1, N1–N12, F1, R1 | PASS | PASS | Published site and network checks; R1 is reference runtime information |
| P1 page.runs | PASS (8 scripted requests) | PASS (5 scripted requests) | Actual published agent network made model-shaped requests and ran tools |
| P2 page.model | PASS (real HTTP 200) | PASS (real HTTP 200) | Each checked model request accepted by real Otari |
| P3 page.grounded | PASS | PASS | `website_get_capabilities` / `website_get_coverage` actually called and returned result, respectively |
| P4 page.asks | INFO — N/A | INFO — N/A | No callable irreversible actions; not a test of write operations |
| P5 page.partner | PASS | PASS | RunWeave requested consent; automated refusal prevented peer contact. RouteWeave has no outgoing peer |
| P6 page.key | PASS | PASS | Synthetic test key reached only the model router |

Final result on each site: PASS (files and page meet Stage 1 criteria).
The Stage 1 synthetic `generate_loops` request used arbitrary parameters
(including an invalid sample pace string); this does not establish route
quality. The real valid public-input scenarios below demonstrate actual
successful route computation.

The report noted that its RunWeave scripted turns did not reach
`workout_context`; this was informational, not a P3 failure. The real-model
internal-agent cases separately exercised that specialist. The RouteWeave
one-agent INFO states Stage 1 accepts one agent; RunWeave has two internal
agents.

## 3. Official partner check

Partner network: https://routeweave-zac.pages.dev/routeweave

Caller origin: https://runweave-zac.pages.dev

Result: OK — the partner can be called from RunWeave. The checker resolved
the manifest, network, links, Action Bridge, runtime bridge module, bridge
manifest and bridge action module. The Action Bridge HTML address redirects
to a Cloudflare pretty URL; the partner checker noted that the official
runtime follows this redirect, and finished OK.

## 4. Real Otari integrated regression — 5/5

The owner's opt-in `tests/real-otari.py` drove the actual public RunWeave
page with a private authorized Otari key and the actual RouteWeave peer.
It checked actual execution traces and observed network origins rather
than treating plausible model prose as proof.

| Scenario | Verified outcome |
|---|---|
| Missing weather internal specialist | Completed internal agent; tool receipt preserved missing-weather status; no peer call |
| Sample weather internal specialist | Completed internal agent; illustrative Boston context, 40 moving minutes and verified context card; no peer call |
| Approved public cross-site handoff | User consent before peer contact; Boston public start ID 12, 35 minutes at 6:40/km; peer receipt with 5.25 km target and 3 candidates |
| Declined handoff | Decline event; peer origin not contacted |
| Explicit local route | New York public start ID 13, 35 minutes at 6:40/km; local route receipt without unnecessary peer or context-agent invocation |

All five passed. The successful valid route receipt asserted indicated
validation status, region, target, pace/budget, route count and
distance/moving-time arithmetic. This is a small, fixed set of tested
scenarios, not a statistical model accuracy claim or a live forecast test.

## 5. Hosted browser and source regression

Final owner-reported hosted checks:

- `tests/ui-v32-browser.py --origin https://routeweave-zac.pages.dev`:
  five viewports (1440×900, 1024×768, 768×1024, 390×844, 320×700).
  Cold portal, metadata-only coverage, actual route action summaries,
  trace, malformed/invalid-input recovery passed. Linked local independent
  map and GPX passed at 1440 and 390 widths.
- `tests/ui-final-conformance-browser.py`: both sites at 1440×900 and
  320×700. Idle assistant, setup, BYOK reload, actual marked chat and real
  coverage handler using a scripted provider passed. No real provider
  request is asserted by this test.

F1.1 development workspace verification before owner deployment:
74/74 Node tests, 12/12 Python deployment tests, region sync, 100 selected
asset local preflight, 174-file public audit, 262-file staged-content audit
and original demo fixture check passed. Browser execution in that workspace
was unavailable; the owner ran Chrome on the deployment separately.
The source audits are checks for known inventory and patterns, not a
complete security/legal audit.

## 6. Reproduce on the exact built worktree

Use the current official [Stage 1 repository](https://github.com/cognizant-ai-labs/agentic-web)
checkout according to its documentation. Keep local source configured for
localhost; first build a separate production worktree for the documented
origins (see [deployment](../../DEPLOY.md)). A privately obtained real key,
kept out of command history/files/recordings, is required for the real
provider checks. Those requests may incur provider charges.

PowerShell example for the built worktree:

```powershell
$RunOrigin = 'https://runweave-zac.pages.dev'
$RouteOrigin = 'https://routeweave-zac.pages.dev'
python tools/check_deployment.py public --run-origin $RunOrigin --route-origin $RouteOrigin --transport curl
python tests/ui-v32-browser.py --origin $RouteOrigin
python tests/ui-final-conformance-browser.py --run-origin $RunOrigin --route-origin $RouteOrigin
```

With a local copy of the official checker and a private BYOK credential in
the process environment per [F1.1 instructions](../F1-ROUTEWEAVE-CONFORMANCE.md):

```powershell
node "$Checker/conformance/check_site.mjs" "$RunOrigin/"
node "$Checker/conformance/check_site.mjs" "$RouteOrigin/"
node "$Checker/skills/agentify-website/scripts/check_partner.mjs" "$RouteOrigin/routeweave" --origin $RunOrigin
python tests/real-otari.py --run-origin $RunOrigin --route-origin $RouteOrigin
```

A public judging run must use the actual root URLs, not a local URL or
scripted-only shortcut. Stop on failures and re-evaluate the changed
deployment. Never publish key values, raw transcripts or private traces.

## 7. Scope and remaining nonblocking checks

Live weather is not included in the real-model regression; confirm it
manually in a normal browser before the submission video and label the
illustrative sample clearly. All geometry, traffic-signal and elevation
results are based on bounded snapshots, not field validation. Model outputs
can vary; use tool receipts to verify actual execution. The official checker
result is the observed conformance result, not an award, organizer approval
of the repository pull request, or guarantee of future judging outcomes.

[Historical benchmark reports and limitations](../VALIDATION.md) ·
[Architecture](../ARCHITECTURE.md) · [Data licensing](../../DATA-LICENSE.md)
