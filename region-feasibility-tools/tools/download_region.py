"""Download a bounded OSM walking graph and numeric USGS DEM, not live traffic.
Run on the owner's PC. No key or private data. Cache each successful artifact.
"""
import argparse, json, math, os, sys, urllib.parse, urllib.request
from pathlib import Path
from common import ROOT, get_spec, source_paths, now, sha, write_json

DEM_URL = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"

def dem_parameters(spec):
    w,s,e,n = spec["bbox"]
    # Pad the DEM by roughly 100 m, so boundary nodes also sample a valid pixel.
    w-=.0015; e+=.0015; s-=.001; n+=.001
    lon, lat = spec["center"]
    pixel = spec["demPixelMeters"]
    width = math.ceil((e-w)*111320*math.cos(math.radians(lat))/pixel)
    height = math.ceil((n-s)*111320/pixel)
    if max(width,height)>2000:
        raise ValueError("DEM request unexpectedly large")
    return {"bbox": ",".join(f"{x:.7f}" for x in (w,s,e,n)),
            "bboxSR": "4326", "imageSR": "4326", "size": f"{width},{height}",
            "format": "tiff", "pixelType": "F32", "interpolation": "RSP_BilinearInterpolation",
            "adjustAspectRatio": "false", "f": "image"}

def fetch_graph(spec, graph):
    import osmnx as ox
    if int(ox.__version__.split(".")[0]) != 2:
        raise RuntimeError("Use OSMnx 2.x (requirements.txt)")
    ox.settings.use_cache = True
    ox.settings.cache_folder = ROOT / "raw" / "overpass-cache"
    ox.settings.log_console = True
    ox.settings.requests_timeout = 180
    ox.settings.useful_tags_node = list(dict.fromkeys(ox.settings.useful_tags_node+["highway","crossing","crossing:signals"]))
    ox.settings.useful_tags_way = list(dict.fromkeys(ox.settings.useful_tags_way+["highway","name","surface","access","foot","service"]))
    G = ox.graph_from_bbox(tuple(spec["bbox"]), network_type="walk",
                           simplify=False, retain_all=True, truncate_by_edge=False)
    if G.number_of_nodes()<100 or G.number_of_edges()<100:
        raise RuntimeError("Unexpectedly small source graph")
    tmp=graph.with_suffix(".partial.graphml")
    try:
        ox.save_graphml(G, filepath=tmp)
        os.replace(tmp,graph)
    finally:
        tmp.unlink(missing_ok=True)
    return {"provider":"OpenStreetMap via OSMnx / Overpass", "retrievedAt":now(), "osmnx":ox.__version__,
            "nodes":G.number_of_nodes(),"edges":G.number_of_edges(),"endpoint":str(ox.settings.overpass_url),
            "networkType":"walk","simplify":False,"retainAll":True,"bbox":spec["bbox"],"sha256":sha(graph)}

def fetch_dem(spec, dem):
    import rasterio
    params=dem_parameters(spec)
    url=DEM_URL+"?"+urllib.parse.urlencode(params)
    print("USGS DEM request:",params["bbox"],"size",params["size"],flush=True)
    req=urllib.request.Request(url,headers={"User-Agent":"RunWeave-Region-Feasibility/1.0"})
    tmp=dem.with_suffix(".partial.tif")
    try:
        with urllib.request.urlopen(req,timeout=180) as response, open(tmp,"wb") as out:
            total=0
            while True:
                buf=response.read(1024*1024)
                if not buf: break
                total+=len(buf)
                if total>64*1024*1024: raise RuntimeError("DEM reply exceeds 64 MiB; inspect request.")
                out.write(buf)
        with open(tmp,"rb") as f:
            if f.read(4) not in (b"II*\x00", b"MM\x00*", b"II+\x00", b"MM\x00+"):
                raise RuntimeError("USGS reply is not a TIFF; inspect the service or try later.")
        with rasterio.open(tmp) as ds:
            if ds.driver!="GTiff" or ds.count!=1 or ds.crs is None or not ds.dtypes[0].startswith("float"):
                raise RuntimeError("Expected one-band georeferenced floating-point elevation GeoTIFF")
            if not (10<=ds.width<=2000 and 10<=ds.height<=2000):
                raise RuntimeError("Unexpected DEM dimensions")
            description={"rasterWidth":ds.width,"rasterHeight":ds.height,"rasterCRS":str(ds.crs),"pixelType":ds.dtypes[0]}
        os.replace(tmp,dem)
    finally:
        tmp.unlink(missing_ok=True)
    return {"provider":"USGS 3DEP bare-earth DEM dynamic service", "retrievedAt":now(), "endpoint":DEM_URL,
            "request":params,"sha256":sha(dem),**description}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("region", choices=["new-york","boston"])
    p.add_argument("--only",choices=["graph","dem","both"],default="both")
    p.add_argument("--refresh",action="store_true",help="Replace selected cached raw artifact(s) after successful download")
    p.add_argument("--dry-run",action="store_true",help="Print bbox/DEM parameters without network access")
    a=p.parse_args();spec=get_spec(a.region); graph,dem,receipt=source_paths(a.region)
    print(spec["name"],"bbox (W,S,E,N):",spec["bbox"],flush=True)
    if a.dry_run:
        print(json.dumps(dem_parameters(spec),indent=2)); return
    graph.parent.mkdir(parents=True,exist_ok=True)
    rec=json.loads(receipt.read_text(encoding="utf-8")) if receipt.exists() else {"regionId":a.region,"bbox":spec["bbox"]}
    if rec.get("bbox")!=spec["bbox"]:
        if not (a.refresh and a.only=="both"):
            raise RuntimeError("Cached source bbox differs from current spec. Use --refresh --only both or a fresh working directory.")
        rec={"regionId":a.region,"bbox":spec["bbox"]}
    for name,path,fetcher in [("graph",graph,fetch_graph),("dem",dem,fetch_dem)]:
        if a.only not in ("both",name):continue
        if path.exists() and not a.refresh:
            print("Reusing",path,"(use --refresh to replace)",flush=True)
            if rec.get(name,{}).get("sha256")!=sha(path):
                print("WARNING: cached source has no matching download receipt; local/unverified provenance",flush=True)
            continue
        rec[name]=fetcher(spec,path)
        write_json(receipt,rec)
        print("SAVED",path,path.stat().st_size,"bytes",flush=True)
    print("Source receipt:",receipt)

if __name__=="__main__":
    try:main()
    except Exception as e:sys.exit("DOWNLOAD FAILED: "+str(e))
