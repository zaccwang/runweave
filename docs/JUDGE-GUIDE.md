# Judge walkthrough

[RunWeave — live planner](https://runweave-zac.pages.dev/) ·
[RouteWeave — live specialist](https://routeweave-zac.pages.dev/) ·
[Developer API](https://routeweave-zac.pages.dev/developer.html) ·
[Final acceptance](evidence/F1-FINAL-ACCEPTANCE.md)

## What to look for

Traditional route choices and workout constraints are different problems:
a runner's available time, pace and phase structure should determine a
target distance and a useful loop. RunWeave combines those decisions in a
single-runner workflow with map inspection and optional context. RouteWeave
makes the underlying deterministic route capability available to compatible
agentic websites, not just this product.

The product keeps three distinct execution paths visible:

| Path | Model key? | Actual computation |
|---|---|---|
| RunWeave local planner | No | Local Web Worker |
| Direct RunWeave–RouteWeave comparison | No | Peer Action Bridge, separately approved geometry action |
| Agent-backed delegation | Visitor BYOK | Model selects tools; local or peer actions compute actual data |

## A. No-key product walkthrough (about 60–90 seconds)

Use a fresh tab. The animated hero is an illustrative, fixed product example,
not a live model result.

1. **Open the planner.** Select **Try a sample run** on
   [RunWeave](https://runweave-zac.pages.dev/). The sample selects Bellevue
   and illustrative weather. Inspect the workout's moving time and target
   distance, choose one candidate, inspect workout phases/elevation on the
   route and optionally export GPX. The worker really computes routes.
2. **Check the options.** Change the time budget or region and regenerate.
   Note that coverage is bounded and candidates can be unavailable.
3. **Check direct authorization.** Click **Compare with RouteWeave** above
   the loop choices. Inspect the destination and the displayed parameters.
   Click **Keep local** and observe the actual declined status, with local
   routes retained. Open **Execution trace**. If using a public/sample
   start and willing to disclose the shown inputs, repeat and choose
   **Allow once** to request geometry from the configured peer.
4. **Inspect the service.** Open
   [RouteWeave](https://routeweave-zac.pages.dev/). Try coverage for a
   region, then execute the default generate-loops example. Read the
   actual JSON result and validation scope. **Edit JSON** allows a custom
   request; **Done editing** retains its draft. Successful route results
   can link to the independent local map preview. This portal doesn't
   call an LLM or remote agent when executing the playground action.

The direct map call in step 3 requires no model key. It is intentionally
distinct from the model-backed peer handoff below.

## B. Optional real-agent walkthrough (visitor BYOK)

Use a key you own and are authorized to use. Do not show it on a recording
or share it with the repository. Model requests may incur provider charges.
Setup is optional for the no-key product, required for real AI chat.

Open **Assistant setup** on RunWeave, configure your model privately, and
wait for the assistant to reconnect. The reference runtime handles BYOK.
Start a fresh chat for each independent experiment.

| Test | Prompt / action | Evidence to inspect |
|---|---|---|
| Internal specialist | Ask the Workout Context Agent to explain my current workout and whether weather is loaded. | `workout_context` completed; actual context tool; missing weather stays missing |
| Illustrative weather | Select a sample forecast and ask the Workout Context Agent to explain my planned workout and selected weather window. | Verified context card is marked illustrative; model may explain but card supplies exact figures |
| Public peer route | Ask RouteWeave for a 35-minute easy loop in Boston at public start ID 12, pace 6:40/km. | Consent names RouteWeave; after approval, actual RouteWeave-origin receipt. Verified target 5.25 km; latest real run returned 3 candidates |
| Refused peer route | Start new chat, repeat the previous request and Decline. | Declined consent; no peer network request in the tested path |
| Explicit local execution | Use only this site's own route generator, not RouteWeave. Find a 35-minute easy loop in New York at public start ID 13, pace 6:40/km. | Local-origin tool result; no unnecessary context-agent or peer handoff in the verified case |

The exact wording and number of model calls can vary. When a model response
is inconsistent or tool execution fails, trust the verified action/context
receipts; do not claim an unexecuted step succeeded. Real peer confirmation
uses the assistant's **Allow**/**Decline** controls, distinct from the map
comparison's **Allow once**/**Keep local** controls.

## C. Explore the specialist contract

RouteWeave's public network identifier:

```text
https://routeweave-zac.pages.dev/routeweave
```

- [Agent manifest](https://routeweave-zac.pages.dev/agent-manifest.json)
- [Network definition](https://routeweave-zac.pages.dev/routeweave.network.json)
- [Action API implementation guide](https://routeweave-zac.pages.dev/developer.html)
- [Region catalog and complete data](https://routeweave-zac.pages.dev/data/)
- [Source-level public action contract](../PUBLIC-API.md)

Use `get_coverage` for available regions and public start IDs, then
`generate_loops` for a validated public summary. Example in the playground:

```json
{
  "regionId": "boston",
  "mode": "easy",
  "publicStartId": 12,
  "budget": 35,
  "phases": [
    { "kind": "easy", "minutes": 35, "pace": "6:40" }
  ]
}
```

This is a real, documented public input (the real-provider acceptance case),
not a canned response. The worker may refuse an invalid input or return no
feasible loop; no invented candidate is substituted. Other callers should
retain graph version and attribution on results. The public API is an
official browser Action Bridge, not an invented REST endpoint.

## D. How this addresses the challenge

The [official rules](https://cognizant-agenticweb.devpost.com/rules)
describe a pass/fail conformance round and four equally weighted follow-up
criteria. These materials map to them without claiming a judge's score.

| Criterion | Demonstrated evidence |
|---|---|
| Technological implementation | Two independently deployed HTTPS networks, browser-native official runtime, local/peer grounded actions, consent and actual tool receipts |
| Design | Keyless runner-facing map and workout workflow, separately designed specialist portal, responsive acceptance, explicit source labels |
| Potential impact | Specific runner need: fit a workout into limited time; reusable public RouteWeave actions, full region packs and pack-building documentation for other developers |
| Quality of idea | Optional model orchestration over deterministic routing, select local vs independent public specialist, verify rather than trust generated numbers |

No adoption metrics, clinical benefit, field safety or performance advantage
over competing products is asserted. The provided evidence is a working
research/hackathon preview with bounded study-area data.

## E. Verify the published build

[Final acceptance evidence](evidence/F1-FINAL-ACCEPTANCE.md) distinguishes
owner-run official Stage 1, real provider regression, browser tests and
static integrity checks. [Architecture](ARCHITECTURE.md), [test instructions](../tests/README.md)
and [data licenses](../DATA-LICENSE.md) explain how it works and what each
test actually supports.
