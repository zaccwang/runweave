# RouteWeave V11 — public Agentic Web actions

Three bounded study areas: bellevue, new-york, boston. Catalog:
`data/regions.json` (public source paths, hashes, size, version, zone, public
IDs, covered area). `get_coverage({regionId:"new-york"})` returns the selected
graph's valid public starts and lists available regions; it fetches metadata
only. Old empty inputs default to Bellevue. Public IDs are scoped to region.

Example request `generate_loops`:
```json
{"regionId":"new-york","mode":"easy","publicStartId":13,"budget":35,"phases":[{"kind":"easy","minutes":35,"pace":"6:40"}]}
```
Use an official Runtime ActionBridgeClient (see routeweave/developer.html).
The user approves contacting peer; origin and exact handoff are displayed.
Returns actual validated summary with regionId, graphVersion, normalized
workout, target, routeCount, routes and checks. Coverage and successful route
receipts also include dataAttribution (OSM copyright, ODbL URL, USGS and
complete database/metadata download URLs). Retain these notices when rendering
results in third-party applications. Public caller cannot get
private geometry or access RunWeave's personal history. Legacy omitted regionId
means Bellevue only; unknown regions and mismatched IDs refused before graph
fetch. Public call guard is per-frame, one in progress and six attempts/minute;
not global/server quota.

`generate_map_loops`: allowed only for configured RunWeave origin. Required
regionId, graphVersion, mode, start (graph node), budget, phases, detail.
User consent must explicitly reveal exact region/node. Graph version mismatch
refused. Browser loads only requested graph. No personal history, address,
exact weather point or provider key is transferred in the direct map bridge.
No live conditions, navigation/safe routing guarantee. Estimated moving time
excludes delays; no medical advice. Graph data public under ODbL.
