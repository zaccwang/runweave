# RunWeave + RouteWeave

**A workout-aware running planner, powered by a reusable route specialist on the open agentic web.**

A runner has 35 minutes, a target pace and a workout in mind — but which
loop fits? RunWeave computes actual routes around those constraints.
RouteWeave exposes that deterministic capability to other compatible agents.

[**Try RunWeave**](https://runweave-zac.pages.dev/) ·
[**Explore RouteWeave**](https://routeweave-zac.pages.dev/) ·
[Developer API](https://routeweave-zac.pages.dev/developer.html) ·
[Judge walkthrough](docs/JUDGE-GUIDE.md)

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).
Core planning needs **no account, model key or routing API key**.

| 3 regional study areas | 2/2 public Stage 1 checks | 5/5 real-model scenarios |
| :---: | :---: | :---: |
| 289,713 graph nodes across the packs | Both public roots passed | Internal, peer and local execution |

[Owner-run acceptance evidence, dated December 31, 2026.](docs/evidence/F1-FINAL-ACCEPTANCE.md)

## Try it in 90 seconds — no key required

1. **Plan.** On [RunWeave](https://runweave-zac.pages.dev/), select
   **Try a sample run** for a real Bellevue workout with illustrative weather.
   Choose a computed loop, inspect its phases/elevation and export GPX.
2. **Compare.** Above the loop list, select **Compare with RouteWeave** and
   review the actual destination and parameters. **Keep local** declines;
   local routes remain available. For a public/sample start, **Allow once**
   requests peer geometry. Open **Execution trace** to inspect what happened.
3. **Explore the service.** Open [RouteWeave](https://routeweave-zac.pages.dev/),
   execute an example in its **Interactive playground**, inspect actual JSON
   and validation. **Edit JSON** lets you change the request.

These steps run real application code, without an LLM.

## Why two agentic websites?

| RunWeave — runner experience | RouteWeave — reusable specialist |
|---|---|
| Workout, weather windows, map, elevation and GPX | Action catalog, editable JSON playground and developer guide |
| Concierge + Workout Context Agent | Route-computation specialist |
| User-entered workout and optional tab-local history | Public region/start ID and workout parameters |

Two independently hosted sites share deterministic routing capability, not
private state. The optional model decides which tools to call; **the worker,
not the model, computes geometry and route metrics**.

```mermaid
flowchart TD
    runner["Runner"] --> planner["RunWeave planner"]
    planner --> local["Local route worker"]
    planner -->|"Optional BYOK"| guide["RunWeave Guide"]
    guide --> ctx["Workout Context Agent"]
    guide -->|"Approved public handoff"| peer["RouteWeave specialist"]
    planner -->|"Approved direct comparison, no key"| bridge["RouteWeave Action Bridge"]
    peer -->|"Public actions"| bridge
    bridge --> remote["Independent route worker"]
    local --> results["Computed results and trace"]
    remote --> results
```

In a model-backed handoff, the caller browser runs the peer's published
network and reaches grounded actions in the peer origin through the Action
Bridge. No custom central agent server. The direct no-model map comparison
is a separate, origin-scoped geometry action.

[Detailed architecture and approval/decline sequences](docs/ARCHITECTURE.md)

## Try a real agent handoff

On RunWeave, open **Assistant setup**, privately connect your own model
provider key (BYOK), then try:

> Ask RouteWeave for a 35-minute easy loop in Boston at public start ID 12, pace 6:40/km.

In the final real Otari test, approval produced a peer receipt with a
5.25 km target and three validated loops; refusal contacted no partner.
Public summaries omit route geometry. Exact context and route figures
come from verified tool receipts, not model prose.

[Judge prompts and walkthrough](docs/JUDGE-GUIDE.md)

## Grounded and reusable

- **Validated routes:** up to three candidates; closed loop, ±5% target
  distance, time budget, ≤10% repeated distance and ≤70% pairwise overlap
  checks. Zero feasible candidates is a legitimate result.
- **Public discovery:** RouteWeave's
  [manifest](https://routeweave-zac.pages.dev/agent-manifest.json),
  [network](https://routeweave-zac.pages.dev/routeweave.network.json)
  and [developer API](https://routeweave-zac.pages.dev/developer.html)
  expose coverage and route-summary actions via the official Action Bridge,
  not a server REST endpoint.
- **Open data:** three complete derived ODbL Region Packs, public
  [catalog/downloads](https://routeweave-zac.pages.dev/data/) and
  [pack-building tools](region-feasibility-tools/README.md) support reuse
  by other developers.

[Public action contract](PUBLIC-API.md)

## Verified deployment

| Check | Result |
|---|---|
| Hosted integrity and applicable headers | 100/100 selected assets (51 + 49) |
| Official Stage 1, including real model request | Both public sites PASS |
| Official partner checker | RouteWeave callable from RunWeave |
| Real Otari end-to-end regression | 5/5 fixed scenarios PASS |
| Hosted browser regression | RouteWeave at five widths; assistant setup on both sites at desktop/mobile |

The owner ran these checks on the public deployment. Stage 1 uses scripted
turns and one separate real request; the integrated 5/5 test uses real Otari.
This is not judge approval, independent certification or field validation.

[Final acceptance report](docs/evidence/F1-FINAL-ACCEPTANCE.md) ·
[Historical benchmarks and limitations](docs/VALIDATION.md)

## Run locally

Node.js 22+, Python 3.10+; no npm dependencies required for native app
and deterministic tests.

```sh
python tools/sync_regions.py
node --test tests/*.test.mjs
python -m unittest discover -s tests -p test_check_deployment.py
```

Run `serve.bat` on Windows, or in separate terminals:

```sh
node tools/serve_site.mjs routeweave --port 8081 --open-as localhost
node tools/serve_site.mjs runweave --port 8080 --open-as 127.0.0.1
```

Visit http://127.0.0.1:8080 and http://localhost:8081. Separate hostnames
isolate origin-scoped settings and test the real Action Bridge.

[Deploy and reproduce acceptance](DEPLOY.md) · [Tests](tests/README.md) ·
[Region Pack tooling](region-feasibility-tools/README.md)

## Responsible boundaries

Coverage is limited to areas around Bellevue, Central Park (New York)
and the Charles River (Boston/Cambridge). Moving times exclude delays;
maps, elevations and forecasts can be incomplete or stale. No live
traffic/closure feed, navigation or injury prediction. Results are **not
safety guarantees**.

Imported activity history stays in the RunWeave tab and is unavailable to
agents. An approved direct map request may disclose a selected graph node;
the intended model handoff uses public route inputs. Your chosen model
provider receives chat/tool content; the weather provider receives city-grid
request data. Review consent and avoid sensitive inputs.
[Security and privacy](SECURITY.md).

## Licence and attribution

[Apache-2.0 application code](LICENSE) ·
[ODbL 1.0 road databases](region-packs/LICENSE.md), © OpenStreetMap contributors ·
USGS 3DEP terrain · Open-Meteo weather (CC BY 4.0, separate hosted API terms).

[Data sources and licences](DATA-LICENSE.md) · [NOTICE](NOTICE) ·
[Third-party runtime](THIRD_PARTY.md) · [Contributing](CONTRIBUTING.md).

Independent project; provider names identify sources, not endorsement.
