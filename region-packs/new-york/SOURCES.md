# New York · Central Park and nearby Manhattan — map and elevation sources

Road database © OpenStreetMap contributors: https://www.openstreetmap.org/copyright
The complete derived database (graph.bin + graph.json) is distributed under ODbL 1.0:
https://opendatacommons.org/licenses/odbl/1-0/

- Walking network from OpenStreetMap via OSMnx 2.2.0 / Overpass, retrieved 2026-12-28T02:30:30.058931+00:00 (UTC).
- GraphML input SHA-256: `28b1720d3348721e449ea955c3fccf8b482e6a6fa07283c42a4f44c4a52dc6b7`.
- Terrain: U.S. Geological Survey (USGS), 3D Elevation Program (3DEP),
  https://www.usgs.gov/3d-elevation-program/; dynamic DEM from
  https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer,
  retrieved 2026-12-28T02:30:40.261930+00:00 (UTC).
- DEM input SHA-256: `cc419786a7bac8ce81e9c298cb6dc86f5c0370afe8266dce358fb8ea810f60d0`.
- Derived database SHA-256: `847497568643bab15b59105136afc04cbe319668875c391edd332d6b8709bc4d`.
- Bounds and complete acquisition receipts, packing statistics, binary schema and
  public sample start IDs: graph.json. Receipt hashes were verified at packing
  by the owner; the raw acquisitions have not been independently re-downloaded.
- Pack and benchmark scripts: region-feasibility-tools/ in the source repository.
  A later download may differ from the historical snapshot. Raw files are not
  needed to read this complete derived database. See the separate data licence.

No live closures, traffic, or field verification. Elevations are approximate.
