# Reusable region feasibility toolbox

This is the standalone toolset used to qualify the New York and Boston
study-region packs. Their approved complete packed databases are in
`../region-packs/`, with benchmark evidence in `../docs/evidence/`.
This folder is for **experimentation**, not a Pages deploy directory.
Raw downloads, experimental packs and benchmark outputs are Git-ignored.

## 1. Windows / PowerShell quick start

Extract the archive under D:\kaggle\runweave\ (or any working directory).
Use the existing local Python venv that worked for V10, OSMnx and Playwright,
or create a dedicated environment. Install only missing dependencies with:

```powershell
cd region-feasibility-tools
python -m pip install -r requirements.txt
node --version
```

Node.js 22+ and installed Google Chrome are expected; Chrome was already used
for the V10 real-model test. Python 3.10+ is supported. The script opens a
separate headless Chrome context and only talks to a loopback HTTP server.
No Otari key or model request is needed.

### New York — do these stages in order

```powershell
python tools/download_region.py new-york --dry-run
python tools/download_region.py new-york
python tools/pack_graph.py new-york
node tests/benchmark.mjs new-york
python tests/browser-benchmark.py new-york
python tools/report.py new-york
python tools/build_catalog.py
```

Do not proceed to the next stage if the current stage errors. In particular if
the Node benchmark fails spatial feasibility, send the results rather than
changing the origin grid/distance suite to make it pass. You can still run the
browser benchmark for diagnosis if you want. Download time depends on Overpass
availability and the DEM service; do not repeatedly retry a busy server.
The download uses only fixed study-area coordinates, never GPS or user history.

Review the end of pack output (node/edge/byte counts, origin counts, DEM
sampling and provenance) and report summary. Full machine-readable outputs
are under `results/`; review and sanitize before publishing.

### Recovery / own data

- The downloader caches completed files in `raw/new-york` and the OSMnx cache.
  Re-run the same command after an ordinary failure to reuse successful inputs.
- To fetch only a missing DEM: `python tools/download_region.py new-york --only dem`.
  For only the graph, use `--only graph`. Do not use --refresh unless you
  intentionally need a new snapshot.
- The packer also accepts a local unprojected, unsimplified walking GraphML
  and complete one-band float GeoTIFF whose elevation units are meters:
  `python tools/pack_graph.py new-york --graph path/to/graph.graphml --dem path/to/terrain.tif`.
  This marks provenance unverified unless the source hashes match the download
  receipt; never claim third-party data permission or DEM quality from a hash.
- If inputs have changed, explicitly rebuild the experimental pack with
  `--overwrite` and rerun both benchmarks. Bellevue cannot be overwritten by
  the packer. Report generation rejects mismatched graph hashes.
- If Chrome launch fails, use `python tests/browser-benchmark.py new-york --chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`.
  Or open the manual harness by running `python -m http.server 8082 --bind 127.0.0.1`
  from the project root and visiting `http://127.0.0.1:8082/browser/benchmark.html`.
  The automated Python test saves the JSON; the manual harness displays it.
- If real data contains missing elevation at a retained node, the pack fails
  rather than silently replacing it with zero. Supply a more complete numeric
  DEM. A nearest-cell fallback is allowed only when bilinear interpolation is
  missing but the nearest actual DEM pixel is valid, and count is printed.

## 2. Experiment design

Fixed initial New York study bbox (W,S,E,N):
`[-74.005, 40.748, -73.930, 40.820]`. This covers a bounded Central Park /
nearby Manhattan area, not the whole city. Approx. 6.3 km by 8.0 km rectangle
before clipping land/walkable paths. No live closures or traffic inferred.

OSMnx walks only; unsimplified nodes; discard outside-bbox nodes and excluded
highways/access tags, require reciprocal edges, keep the largest connected
component; conservative shared edge length for reciprocal pairs. Coordinates
are local meters using latitude-scaled longitude; actual route length is
summed from OSM edge lengths. Terrain sample: requested approximately 10 m
numeric USGS DEM, bilinear with strict nodata handling. Source resolution and
vertical datum may vary; elevation is approximate, especially on bridges /
tunnels. Recorded OSM signals and access tags can be missing.

Origin grid: 6 columns x 5 rows, fixed inset 18% of bbox; snap up to 350 m to a
retained node, reject distant and duplicate cells with recorded reasons. All
remaining cells tested at 3, 5, 8, 10 km, 6:00/km, Tempo. No post hoc origin
selection. Minimum 19 distinct starts (76 cases). If fewer, investigate
coverage; don't claim the smaller sample meets the predeclared gate.

Each route is independently checked for closure, legal graph edge adjacency,
distance within ±5%, repeated edge distance ≤10%, overlap ≤70%, moving-time
arithmetic and budget, phase coverage, finite elevation gain. These tests
verify algorithmic consistency, not suitability or real-world safety.

## 3. Predeclared qualification gates

- >=76 cases; ≥90% return at least one route; ≥85% return all three.
- Graph preferred <=8 MB (decimal); hard limit <=25 MiB (26,214,400 bytes).
- Browser Worker compute P95 <=500 ms. Node P95 is **not** a browser result.
- Matching graph SHA-256 and consistent Node/browser route counts and lengths.
- Matching source receipts (unless explicitly reviewed local provenance).
- Local browser fetch and verification/initialization timing reported separately.
  Local HTTP cold-load time does not prove public CDN or phone performance.

Node outputs `PENDING_BROWSER` when the spatial gates pass. Browser output
`PASS_FEASIBILITY` means browser performance/spatial targets pass.
The combined report is authoritative, with possible `REVIEW_SOURCE_PROVENANCE`,
`REVIEW_PERFORMANCE_OR_SIZE`, or `FAIL_SPATIAL_OR_CONSISTENCY`. Refuse to treat
a missing benchmark or synthetic test as region approval.

## 4. Reusing existing approved packs instead of downloading

From this folder, copy any approved pack into packs/<region>. Example:

```powershell
New-Item -ItemType Directory -Force packs/bellevue
Copy-Item ../region-packs/bellevue/* packs/bellevue/
node tests/benchmark.mjs bellevue
python tests/browser-benchmark.py bellevue
```

Historical baseline and NYC/Boston qualification: ../docs/VALIDATION.md.
For fresh new snapshots, follow section 1, verify receipt hashes and report,
then explicitly review changes before adding to canonical ../region-packs.
The main sync script pins approved hashes; don't replace published assets
with experimental ones. A new download is not guaranteed to reproduce the
same historical OSM or DEM snapshots.

```powershell
python tests/test_packer.py
node --test tests/benchmark-core.test.mjs
```

These structural tests use synthetic inputs. No external API or browser
performance claim follows from them.

## 5. Output structure

```text
packs/<region>/graph.bin, graph.json, SOURCES.md
raw/                             local downloads; never commit blindly
results/                         experimental tests and qualification
```

## 6. Sources and licenses

Code under the supplied Apache-2.0 license. Existing and new OSM-derived
routing databases are under ODbL 1.0; retain attribution and sources.
- © OpenStreetMap contributors: https://www.openstreetmap.org/copyright
- OSMnx 2.x API: https://osmnx.readthedocs.io/en/stable/user-reference.html
- USGS 3DEP bare-earth DEM service:
  https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer
- ArcGIS numeric export parameters:
  https://developers.arcgis.com/rest/services-reference/export-image.htm
- Cloudflare Pages asset limit:
  https://developers.cloudflare.com/pages/platform/limits/
- Bellevue source dates and original transformation: ../region-packs/bellevue/SOURCES.md
- Original V10 source packer is retained in tools/pack_graph_v10_reference.py
  only for historical Bellevue reproduction; do not run it on new regions.

The downloader records source request, retrieved time and hashes, not
individual acquired DEM tile dates. Derived database redistribution and
attribution remain subject to its data license. Do not redistribute an
unverified local input. No proprietary map or commercial routing service.
