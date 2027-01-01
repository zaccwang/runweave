# RunWeave / RouteWeave architecture

[Back to the project](../README.md) · [Judge walkthrough](JUDGE-GUIDE.md) ·
[Public action API](../PUBLIC-API.md) · [Final acceptance](evidence/F1-FINAL-ACCEPTANCE.md)

## System topology

The project is a single-runner planning application plus a reusable public
route specialist. Both are static HTTPS sites, with independent origins.
There is no custom central routing server, central agent backend or
multi-runner collaboration feature. The official native browser runtime
runs published networks, while deterministic workers compute routes.

```mermaid
flowchart TB
    visitor["Visitor browser"]
    router["Chosen model router — BYOK"]
    weather["Open-Meteo — city-grid forecast"]
    subgraph RW["RunWeave origin · runner-facing app"]
        direction TB
        planner["Workout planner · map · GPX"]
        private["Tab-local activity history"]
        concierge["runweave_guide"]
        ctx["workout_context"]
        contextTool["get_workout_context · verified context"]
        localTool["Local route actions"]
        localWorker["Local Web Worker"]
        consent["Destination and consent"]
        planner --> localWorker
        planner --> private
        planner --> concierge
        concierge --> ctx
        ctx --> contextTool
        planner --> contextTool
        concierge --> localTool
        localTool --> localWorker
        concierge --> consent
        planner --> consent
    end
    subgraph RT["RouteWeave origin · independent specialist"]
        direction TB
        manifest["Published manifest and agent network"]
        standalone["Service portal · optional assistant"]
        bridge["Action Bridge · scoped frame"]
        publicActions["Read-only public actions"]
        geometry["Origin-scoped map action"]
        remoteWorker["Independent Web Worker"]
        standalone --> publicActions
        bridge --> publicActions
        bridge --> geometry
        publicActions --> remoteWorker
        geometry --> remoteWorker
    end
    visitor --> planner
    visitor --> standalone
    planner -->|"Opt-in city-grid request"| weather
    concierge -->|"Model messages and tool results"| router
    standalone -->|"Optional model requests"| router
    consent -->|"Approved peer discovery"| manifest
    consent -->|"Approved direct map call"| bridge
    manifest -->|"Peer definition used by caller runtime"| bridge
    packs["Three canonical Region Packs — ODbL"] --> localWorker
    packs --> remoteWorker
```

The two origin groupings describe the published sites and their code/data
boundaries, not server processes. A model-backed peer invocation loads and
runs the published RouteWeave network in the calling visitor's browser using
the visitor's model configuration. The peer's actual website actions run
in a RouteWeave-origin frame using the official Action Bridge. RouteWeave
also has a standalone portal and optional assistant UI; a caller does not
need to open that UI.

The optional assistant runtime is lazy-loaded at visitor intent, while
the no-key planner and playground use deterministic code. Only selected
route graph data is loaded; the region loader checks hashes and versions.
The two independently published sites share the algorithm and graph catalog,
not a shared running worker or private state.

## Roles, actions and claims

| Role | Responsibilities | Explicit boundaries |
|---|---|---|
| RunWeave Guide (`runweave_guide`) | Orchestrate user questions; interpret relevant site facts; generate local public route summaries; hand off explicit public route requests | No invented numeric route results, no automatic access to imported history |
| Workout Context Agent (`workout_context`) | Read and explain current planned workout, budget and selected city weather using `get_workout_context` | Read only; no partner calls, no route computation, no exact start/history |
| RouteWeave specialist (`routeweave_guide`) | Ground public route requests in coverage, then compute validated loop summaries | Bounded regions; read-only actions, public starts only, no outgoing peer |
| Local deterministic workers | Compute up to three loop candidates and phase-related metrics, validate the request and results | May return zero; no model-generated geometry or real-world safety guarantee |

Primary network: two internal agents. Specialist network: one agent. The
owner-run official Stage 1 report accepted both networks; the RouteWeave
single-agent INFO is preserved in the [evidence](evidence/F1-FINAL-ACCEPTANCE.md).
This is not a claim that each site independently satisfies requirements beyond
the checker.

## Agent-to-agent path — visitor's model, public summary

The tested prompt was a 35-minute easy loop in Boston at public start ID
12 and pace 6:40/km, whose target is 5.25 km. The runtime obtains permission
before contacting RouteWeave. The model never computes the route geometry
itself; actual tool receipts provide the summary and numeric evidence.

```mermaid
sequenceDiagram
    actor U as Runner
    participant RW as RunWeave runtime
    participant L as BYOK model router
    participant P as RouteWeave network and bridge
    participant W as RouteWeave worker
    U->>RW: Request public-start route comparison
    RW->>L: Guide prompt and tool definitions
    L-->>RW: Request peer handoff
    RW-->>U: Show destination and proposed handoff
    alt Visitor declines
        U->>RW: Decline
        RW-->>RW: Record consent refusal
        RW-->>U: Offer local planning; no peer request
    else Visitor approves
        U->>RW: Allow
        RW->>P: Resolve published network and connect
        RW->>L: Run peer network with visitor model
        L-->>RW: Request grounded public actions
        RW->>P: get_coverage and generate_loops
        P->>W: Validate and compute public request
        W-->>P: Computed summary and validation
        P-->>RW: Actual action receipt
        RW->>L: Ground final response in tool result
        RW-->>U: Answer and execution trace
    end
```

No personal history or private map start is exposed as an agent tool.
The intended public handoff uses a public region/start ID and explicit
workout parameters. The consent card shows the proposed handoff; users must
review it and avoid typing sensitive information. The user key authorizes
calls to the model router, not the peer origin. The official P6 tests
verified the synthetic key reached only the model router.

## No-model direct map comparison and fallback

The route-rail button **Compare with RouteWeave** is a different path. It
does not invoke the model or remotely run a natural-language assistant.
It uses a scope-restricted action that returns geometry for the RunWeave map.

```mermaid
sequenceDiagram
    actor U as Runner
    participant UI as RunWeave planner
    participant Local as RunWeave worker
    participant B as RouteWeave bridge
    participant Remote as RouteWeave worker
    U->>UI: Compare with RouteWeave
    UI-->>U: Show origin and selected region/node, graph version, workout
    alt Keep local
        U->>UI: Decline
        UI-->>U: Existing local routes remain available
    else Allow once
        U->>UI: Approve exact request
        UI->>B: generate_map_loops with geometry detail
        B->>Remote: Check caller, version and constraints
        Remote-->>B: Validated map result
        alt Compatible result
            B-->>UI: Geometry and summary
            UI-->>U: Render peer result and trace
        else Failure, timeout or incompatible result
            B-->>UI: Error or invalid response
            UI->>Local: Fall back to local computation
            Local-->>UI: Local result
            UI-->>U: Show local source and fallback trace
        end
    end
```

The peer geometry response is restricted to the configured RunWeave caller
origin. Other compatible callers can access `get_coverage` and
`generate_loops` for public summaries. This is an API scope restriction,
not secrecy for the openly licensed graph database. The public compute limit
is per frame, not a global abuse-prevention guarantee.

## Grounding and numerical validation

Each request is normalized from explicit durations and pace values. The
engine finds loops on the selected graph; the result-contract code checks:

- Same origin node at start and finish.
- Up to three candidates; zero valid candidates is an explicit outcome.
- Distance within ±5% of the target and duration/pace consistency.
- Estimated moving time within the requested budget.
- At most 10% repeated distance and 70% pairwise overlap.
- Valid values, graph region/version, and attribution on public receipts.

The verified context card displays actual tool data, not numbers reconstructed
from model text. Results expose computed length, ascent estimate, mapped signals,
phase measures and normalization. The model's text can still be wrong; inspect
the tool receipt for precise figures. No real-world route quality, traffic or
safe navigation guarantee is inferred from passing graph validation.

## Data and trust boundaries

| Data | Where it goes |
|---|---|
| Uploaded GPX/CSV history and personal activity statistics | Remains in the RunWeave tab; not exposed through agent actions |
| User-entered workout and selected city weather | Allowlisted context tool; may be included in chosen-model messages |
| Public start ID and workout parameters | Intended model-backed RouteWeave handoff after consent |
| Selected graph start node, graph version and workout | Separate direct geometry consent; RouteWeave bridge receives these inputs |
| Forecast request | Fixed regional grid location and request options go to Open-Meteo after opt-in |
| Visitor API key | Browser BYOK configuration and chosen model router; not a direct peer action argument |
| Execution trace | Tab-local; portable export excludes private map start, context snapshots, chat/handoff text and route geometry |

The model provider receives messages and tool results and may retain content
according to its own terms. The weather provider receives ordinary network
metadata. No comprehensive privacy or security audit is claimed. See
[security and privacy](../SECURITY.md).

## Region packs and provenance

Each `graph.json` describes binary offsets, arrays and coordinate transforms.
The reusable packer builds a reciprocal connected walking-access graph,
samples USGS terrain and writes compact offsets/neighbors. The supplied
canonical packs are the complete derived ODbL databases and can be loaded
without raw-input downloads. Recreating the exact historical Bellevue pack
requires its original raw owner-supplied files (not included); see its notice.
Other packs have their documented source paths.

| Study area | Nodes | Directed edges | Graph binary size |
|---|---:|---:|---:|
| Bellevue | 114,804 | 247,062 | 5.26 MB |
| New York / Central Park vicinity | 59,362 | 140,484 | 2.87 MB |
| Boston/Cambridge / Charles River vicinity | 115,547 | 254,852 | 5.37 MB |

One canonical copy of each complete database lives under
[`region-packs/`](../region-packs/). The sync tool reconstructs deploy copies
and public source notices on both origins. Historical feasibility/compute
metrics are documented in [validation](VALIDATION.md); they are not a
controlled cross-region performance comparison or field validation.

[Region Pack builder](../region-feasibility-tools/README.md) ·
[Data licences](../DATA-LICENSE.md) ·
[RouteWeave public catalog](https://routeweave-zac.pages.dev/data/regions.json)
