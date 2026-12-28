# Data licence and attribution

The Apache-2.0 licence for application code does not apply to the following data.

## OpenStreetMap-derived routing databases — ODbL 1.0

© OpenStreetMap contributors. Source: https://www.openstreetmap.org/copyright
Database licence: https://opendatacommons.org/licenses/odbl/1-0/
Attribution guidance: https://osmfoundation.org/wiki/Licence/Attribution_Guidelines

The complete derived databases consist of `graph.bin` **together with**
`graph.json` (binary schema, coordinates, metadata and public test origins),
for each of Bellevue, New York and Boston. The OSM-derived database is
distributed under ODbL 1.0. The canonical files and per-pack SOURCES.md
in `region-packs/` are the source of truth. The published site's `data/`
page offers every complete pack as a free machine-readable download, with no
account or key. Database license notices accompany all packs. The metadata
specifies the binary layout and coordinates; the Apache-2.0 reader and packer
are available separately. Do not restrict downstream ODbL rights.

The data was filtered to selected walking/access tags and a reciprocal
connected graph, reduced to a compact adjacency layout, and enriched with
estimated bare-earth elevations. The individual region receipts and hashes
provide source information and snapshot boundaries. The code and its own
documentation are not relicensed under ODbL merely because they read the
database. A redistributed database or produced work must keep the applicable
licence and attribution. No proprietary map tiles are included.

## USGS terrain

Elevation data: U.S. Geological Survey (USGS), 3D Elevation Program (3DEP),
https://www.usgs.gov/3d-elevation-program/ — USGS 3DEP products are provided
without use restrictions; proper credit is retained. See
https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits
and each pack's SOURCES.md and source receipt. USGS data were sampled onto the
routing nodes; elevations at bridges and tunnels may differ. This is not an
endorsement by USGS.

The Bellevue raw GraphML and terrain files are not included. Pack metadata
records the owner-supplied GraphML hash and original USGS source. NYC and
Boston carry recorded acquisition receipts and source hashes. None of the
historical raw inputs was re-downloaded for this audit.

## Open-Meteo forecast data

Weather data: Open-Meteo, https://open-meteo.com/ —
https://creativecommons.org/licenses/by/4.0/ (CC BY 4.0).
See provider data licence https://open-meteo.com/en/license and hosted API
terms https://open-meteo.com/en/terms.
RunWeave transforms hourly forecasts into candidate windows, penalty
estimates, and clothing suggestions. These transformations are ours; they
are not official Open-Meteo ratings or safety assurances. Local sample
forecast is synthetic and clearly labeled.

`tests/open-meteo-response.json` is an unchanged archived Bellevue city-grid
API response used for regression, not current weather or personal GPS.
Its forecast reference date is 2026-12-27; the exact recorded query time was
not preserved as a field in the JSON. The fixture is distributed under CC BY
4.0, separate from code. See `tests/README.md`.

The hosted free API has **separate non-commercial use terms and call limits**.
This is a free personal research/hackathon preview, not an advertisement,
subscription or paid routing service. Confirm intended contest/demo use with
the provider if its terms are unclear, particularly in prize/promotional or
future commercial contexts. Do not assume the CC BY data licence authorizes
all uses of the free hosted API. Sample and offline routes need no live API.
Keep appropriate attribution even if switching providers or hosting plans.
