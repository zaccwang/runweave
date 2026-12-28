# Boston / Cambridge · Charles River core — map and elevation sources

Road database © OpenStreetMap contributors: https://www.openstreetmap.org/copyright
The complete derived database (graph.bin + graph.json) is distributed under ODbL 1.0:
https://opendatacommons.org/licenses/odbl/1-0/

- Walking network from OpenStreetMap via OSMnx 2.2.0 / Overpass, retrieved 2026-12-28T03:11:18.880892+00:00 (UTC).
- GraphML input SHA-256: `f99a5f2ce52af1c8ba30e5a49ab9318582ec7d696457219e9203b0fdab68be47`.
- Terrain: U.S. Geological Survey (USGS), 3D Elevation Program (3DEP),
  https://www.usgs.gov/3d-elevation-program/; dynamic DEM from
  https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer,
  retrieved 2026-12-28T03:11:35.700216+00:00 (UTC).
- DEM input SHA-256: `0b6291120ce66e1247bc3bff4d595b77e8ed271f9d682ac9c2f195a2725fc6ad`.
- Derived database SHA-256: `2557826260e547aa4e2ef9ee26d050f999893dd3289bbdf9aa005379245b1f2f`.
- Bounds and complete acquisition receipts, packing statistics, binary schema and
  public sample start IDs: graph.json. Receipt hashes were verified at packing
  by the owner; the raw acquisitions have not been independently re-downloaded.
- Pack and benchmark scripts: region-feasibility-tools/ in the source repository.
  A later download may differ from the historical snapshot. Raw files are not
  needed to read this complete derived database. See the separate data licence.

No live closures, traffic, or field verification. Elevations are approximate.
