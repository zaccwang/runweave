# Architecture

Two independent static HTTPS origins, no custom routing service or central
agent backend. Both contain the same native official browser runtime and
deterministic engine but maintain independently scoped browser workers.

```mermaid
flowchart LR
  U[Runner] --> R[RunWeave UI]
  R --> W[Local route worker]
  R --> H[Local activity file / budget]
  R -->|consent; fixed city grid| M[Open-Meteo]
  R --> C[Concierge Agent]
  C --> S[Workout Context Agent]
  S --> T[Allowlisted workout and weather tool]
  C -->|consent; public start and workout| A[RouteWeave Agent]
  R -->|separate consent; exact start and graph version| B[RouteWeave Action Bridge]
  A --> B
  B --> Q[Independent route worker]
  P[Canonical ODbL region packs] --> W
  P --> Q
```

The LLM interprets the user prompt, calls tools and summarizes. It does not
invent route geometry. The worker computes and returns candidate closed
loops and validates distance/budget, start/closure, repeat/overlap and
phase arithmetic. Local and peer results carry a region ID and graph version.
A missing peer or refusal falls back locally. The public action supports
only public start IDs, not arbitrary location; the site-to-site geometry
action is scoped to the configured RunWeave origin and separate consent.
This is not an access restriction on the openly distributed data itself.

Private CSV/GPX history, exact starting point and cap are not exposed to AI
context. Direct consented geometry request can reveal the selected graph
node and workout to the partner. Weather requests contain only fixed regional
coordinates and request options; provider receives ordinary network metadata.
The model provider handles chat/tool content and may retain it according to
its terms; users should not type private data. Trace context is tab-only and
omitted from portable trace export. Keys use official BYOK browser settings.

The exact packed graph format is described by each graph.json. The reusable
packer filters OSM walking access, builds a reciprocal largest component,
samples USGS terrain and writes compact offsets/neighbors. `sync_regions.py`
publishes machine-readable source/hash catalog and all complete derived
database downloads. No raw-source download is needed to build/test the app.
