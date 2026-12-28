"""Region-independent offline CSR graph packer; V10 engine binary format.
Run from any directory; Bellevue baseline is immutable. Real inputs only.
"""
import argparse, json, math, os, sys, tempfile
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
from lxml import etree
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
from common import get_spec, source_paths, pack_path, sha, now, write_json

NODE_TAGS={"highway","crossing","crossing:signals","x","y"}
EXCLUDED_HIGHWAY={"motorway","motorway_link","trunk","trunk_link","steps","construction","proposed","abandoned","raceway","bus_guideway"}
EXCLUDED_ACCESS={"no","private","customers"}
EXCLUDED_FOOT={"no","private","customers"}
EXCLUDED_SERVICE={"driveway","parking_aisle","private"}
PATHS={"footway","path","pedestrian","bridleway","track","corridor"}
MAJOR={"primary","secondary","tertiary","primary_link","secondary_link","tertiary_link"}

def parse_graph(path, bbox):
    """Unprojected unsimplified GraphML, discard nodes outside exact bbox."""
    w,s,e,n=bbox
    keys={}; ids={}; points=[]; signals=[]; edges={}; tags={}; raw_nodes=0; raw_edges=0
    exclusions=Counter()
    for _,el in etree.iterparse(str(path),events=("end",),tag=("{*}key","{*}node","{*}edge"),resolve_entities=False,no_network=True):
        t=etree.QName(el.tag).localname
        if t=="key":
            keys[el.get("id")]=el.get("attr.name")
        else:
            d={keys.get(q.get("key")):q.text for q in el if etree.QName(q.tag).localname=="data"}
            if t=="node":
                raw_nodes+=1
                lon,lat=float(d["x"]),float(d["y"])
                if not (w<=lon<=e and s<=lat<=n):
                    exclusions["nodes_outside_bbox"]+=1
                else:
                    ids[el.get("id")]=len(points)
                    points.append([lon,lat])
                    signals.append(int(d.get("highway")=="traffic_signals" or d.get("crossing")=="traffic_signals" or d.get("crossing:signals")=="yes"))
            else:
                raw_edges+=1
                u,v=ids.get(el.get("source")),ids.get(el.get("target"))
                h=d.get("highway")
                if u is None or v is None:exclusions["edges_outside_bbox"]+=1
                elif h is None or h in EXCLUDED_HIGHWAY or d.get("access") in EXCLUDED_ACCESS or d.get("foot") in EXCLUDED_FOOT or d.get("service") in EXCLUDED_SERVICE:
                    exclusions["access_filtered"]+=1
                else:
                    try: length=float(d["length"])
                    except (TypeError,ValueError,KeyError): length=math.nan
                    if u==v or not math.isfinite(length) or length<=0:
                        exclusions["bad_or_self_edge"]+=1
                    elif (u,v) not in edges or length<edges[u,v]:
                        edges[u,v]=length;tags[u,v]=(h,d.get("name"),d.get("surface"))
        el.clear()
        while el.getprevious() is not None:del el.getparent()[0]
    if len(points)<2 or not edges:raise ValueError("Source has no usable walking graph. Expected unprojected, unsimplified OSMnx GraphML.")
    return np.asarray(points), np.asarray(signals,dtype="<u4"), edges,tags, {"rawNodes":raw_nodes,"rawEdges":raw_edges,"insideNodes":len(points),"eligibleDirectedEdges":len(edges),"excluded":dict(exclusions)}

def project(points,center):
    # Same local equirectangular representation as V10, parameterized by latitude.
    # Distances used by routing are OSMnx's supplied edge lengths, not this XY approximation.
    scale=np.array([111320*math.cos(math.radians(center[1])),111320.])
    return (points-np.asarray(center))*scale,scale

def terrain_grid(path,lonlat):
    """Read actual numeric GeoTIFF via rasterio (Windows) or system GDAL (test).
    Returns meter elevation, with strict nodata handling and no fabricated fill.
    """
    try:
        import rasterio
    except ImportError:
        rasterio=None
    if rasterio is not None:
        from rasterio.warp import transform
        with rasterio.open(path) as ds:
            if ds.count!=1 or ds.crs is None or ds.driver!="GTiff" or not ds.dtypes[0].startswith("float"):
                raise ValueError("DEM must be a georeferenced single-band floating-point GeoTIFF (not a hillshade or map tile)")
            values=ds.read(1,masked=True).astype("float64").filled(np.nan)
            tx,ty=transform("EPSG:4326",ds.crs,lonlat[:,0].tolist(),lonlat[:,1].tolist())
            inv=~ds.transform
            col,row=inv*(np.asarray(tx),np.asarray(ty))
            info={"width":ds.width,"height":ds.height,"crs":str(ds.crs),"nodata":str(ds.nodata),"backend":"rasterio"}
        return interpolate(values,row,col,info)
    try:
        from osgeo import gdal,osr
    except ImportError as e:
        raise RuntimeError("Install rasterio: python -m pip install -r requirements.txt") from e
    ds=gdal.Open(str(path))
    if ds is None or ds.RasterCount!=1 or not ds.GetProjection() or ds.GetDriver().ShortName!="GTiff":
        raise ValueError("Invalid numeric GeoTIFF")
    band=ds.GetRasterBand(1)
    if band.DataType not in (gdal.GDT_Float32,gdal.GDT_Float64):raise ValueError("Expected floating-point DEM")
    values=band.ReadAsArray().astype("float64")
    nodata=band.GetNoDataValue()
    if nodata is not None:values[values==nodata]=np.nan
    values[band.GetMaskBand().ReadAsArray()==0]=np.nan
    src=osr.SpatialReference();src.ImportFromEPSG(4326);src.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    dst=osr.SpatialReference();dst.ImportFromWkt(ds.GetProjection());dst.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    coords=np.asarray(osr.CoordinateTransformation(src,dst).TransformPoints(lonlat.tolist()))
    a,b,c,d,e,f=gdal.InvGeoTransform(ds.GetGeoTransform())
    col=a+b*coords[:,0]+c*coords[:,1];row=d+e*coords[:,0]+f*coords[:,1]
    info={"width":ds.RasterXSize,"height":ds.RasterYSize,"crs":dst.GetName(),"nodata":str(nodata),"backend":"GDAL"}
    return interpolate(values,row,col,info)

def interpolate(values,row,col,info):
    # GDAL/rasterio transforms refer to pixel corners; scipy uses center index.
    coords=[np.asarray(row)-.5,np.asarray(col)-.5]
    z=map_coordinates(values,coords,order=1,mode="constant",cval=np.nan,prefilter=False)
    missing=~np.isfinite(z); replaced=0
    if missing.any():
        near=map_coordinates(values,[v[missing] for v in coords],order=0,mode="constant",cval=np.nan,prefilter=False)
        replaced=int(np.isfinite(near).sum()); z[missing]=near
    invalid=~np.isfinite(z)|(z< -120)|(z>5000)
    if invalid.any():raise ValueError(f"DEM missing/implausible elevation at {int(invalid.sum())}/{len(z)} nodes. Supply a complete numeric meter DEM; no zero-fill.")
    return z, {**info,"nearestFallbackCount":replaced,"minimumMeters":float(z.min()),"maximumMeters":float(z.max()),"sampledNodes":len(z)}

def grid_origins(p,lonlat,spec):
    grid=spec["originGrid"]; cols,rows=grid["columns"],grid["rows"]; inset=grid["insetFraction"]
    corners,_=project(np.array([[spec["bbox"][0],spec["bbox"][1]],[spec["bbox"][2],spec["bbox"][3]]]),spec["center"])
    lo,hi=corners; start=lo+inset*(hi-lo); end=hi-inset*(hi-lo)
    tree=cKDTree(p); origins=[]; rejected=[]; chosen=set()
    for j,y in enumerate(np.linspace(start[1],end[1],rows)):
        for i,x in enumerate(np.linspace(start[0],end[0],cols)):
            idx=j*cols+i; dist,node=tree.query((x,y));node=int(node)
            if dist>grid["maximumSnapMeters"] or node in chosen:
                rejected.append({"id":idx,"snapMeters":round(float(dist),2),"reason":"snap_too_far" if dist>grid["maximumSnapMeters"] else "duplicate_node"})
                continue
            chosen.add(node)
            origins.append({"id":idx,"node":node,"lon":float(lonlat[node,0]),"lat":float(lonlat[node,1]),"snapMeters":round(float(dist),2)})
    return origins,rejected

def prepare(region,spec,graph,dem,out,record=None,sampler=terrain_grid):
    xy,signals,edges,tags,stats=parse_graph(graph,spec["bbox"])
    p,scale=project(xy,spec["center"])
    # Only reciprocal walking graph edges, symmetric conservative length for each pair.
    pairs=[]; lengths=[]; max_asym=0.
    for u,v in edges:
        if (v,u) in edges:
            pairs.append((u,v)); lengths.append(max(edges[u,v],edges[v,u]))
            max_asym=max(max_asym,abs(edges[u,v]-edges[v,u]))
    if not pairs:raise ValueError("No reciprocal edges")
    a=np.asarray(pairs,dtype=np.int32)
    G=csr_matrix((np.asarray(lengths),(a[:,0],a[:,1])),shape=(len(p),len(p)))
    nc,lab=connected_components(G,directed=False)
    counts=np.bincount(lab);keep=np.flatnonzero(lab==counts.argmax())
    if len(keep)<2:raise ValueError("No connected walking graph")
    remap=np.full(len(p),-1,dtype=np.int32); remap[keep]=np.arange(len(keep))
    # Strictly fail on missing DEM rather than output fake elevation.
    z,dem_info=sampler(dem,xy[keep])
    if z.shape!=(len(keep),) or not np.isfinite(z).all():raise ValueError("Invalid terrain sample")
    starts,rejected=grid_origins(p[keep],xy[keep],spec)
    offset=[0];nbr=[];length=[];road=[];labels=defaultdict(list)
    for u in keep:
        u=int(u)
        for k in range(G.indptr[u],G.indptr[u+1]):
            v=int(G.indices[k])
            if remap[v]<0:continue
            h,name,_=tags[min(u,v),max(u,v)]
            cls=1 if h in PATHS else 2 if h in MAJOR else 3 if h=="residential" else 0
            nbr.append(remap[v]);length.append(G.data[k]);road.append(cls)
            if cls==2 and name and u<v:labels[name].append((p[u]+p[v])/2)
        offset.append(len(nbr))
    parts={"x":p[keep,0].astype("<f4"),"y":p[keep,1].astype("<f4"),"z":z.astype("<f4"),
           "signal":signals[keep].astype("<u4"),"offset":np.array(offset,dtype="<u4"),
           "neighbor":np.array(nbr,dtype="<u4"),"length":np.array(length,dtype="<f4"),"road":np.array(road,dtype="<u4")}
    n=len(keep);m=len(nbr);size=20*n+12*m+4
    if size>25*1024**2:raise ValueError(f"Pack would be {size/1024**2:.2f} MiB (>25 MiB static file limit). Reduce bbox; do not remove valid roads to game the benchmark.")
    out.mkdir(parents=True,exist_ok=True);schema={};pos=0
    tmp=out/"graph.bin.tmp"
    try:
        with tmp.open("wb") as f:
            for key,arr in parts.items():
                schema[key]={"offset":pos,"length":arr.size,"type":str(arr.dtype)};f.write(arr.tobytes());pos+=arr.nbytes
        if pos!=size:raise AssertionError("Unexpected binary size")
        graph_hash=sha(tmp); graph_raw_hash=sha(graph); dem_hash=sha(dem)
        src_receipt=record or {}
        source_ok=(src_receipt.get("bbox")==spec["bbox"] and src_receipt.get("graph",{}).get("sha256")==graph_raw_hash
                    and src_receipt.get("dem",{}).get("sha256")==dem_hash)
        meta={"version":"V11-experiment","regionId":region,"regionName":spec["name"],"timezone":spec["timezone"],
              "weatherGrid":spec["weatherGrid"],"graphVersion":region+"-"+graph_hash[:16],"graphSHA256":graph_hash,
              "nodeCount":n,"edgeCount":m,"signalCount":int(parts["signal"].sum()),"bytes":size,
              "schema":schema,"center":spec["center"],"scale":scale.tolist(),"bbox":spec["bbox"],
              "bounds":[float(p[keep,0].min()),float(p[keep,1].min()),float(p[keep,0].max()),float(p[keep,1].max())],
              "source":"OpenStreetMap contributors (ODbL); local GraphML snapshot","terrain":"USGS 3DEP DEM or explicitly supplied numeric GeoTIFF; ground elevation estimates",
              "sourceSHA256":graph_raw_hash,"demSHA256":dem_hash,"downloadReceiptVerified":source_ok,"sourceReceipts":src_receipt if source_ok else None,
              "testOrigins":starts,"originGrid":spec["originGrid"],"rejectedOrigins":rejected,
              "labels":[{"name":name,"x":float(np.median(np.array(pts)[:,0])),"y":float(np.median(np.array(pts)[:,1]))} for name,pts in sorted(labels.items()) if len(pts)>=30],
              "packStats":{**stats,"reciprocalEdges":len(pairs),"connectedComponents":int(nc),"largestComponentNodes":n,
                           "largestComponentFractionOfInsideNodes":round(n/len(p),4),"maxReciprocalLengthDifferenceMeters":round(max_asym,3),"dem":dem_info},
              "createdAt":now(),"status":"experimental_unvalidated","license":"ODbL 1.0 for OSM-derived graph; see SOURCES.md"}
        os.replace(tmp,out/"graph.bin")
        write_json(out/"graph.json",meta)
        (out/"SOURCES.md").write_text("# Map and elevation sources\n\n"
          "Road graph © OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright\n"
          "Derived routing database graph.bin and graph.json distributed under ODbL 1.0: https://opendatacommons.org/licenses/odbl/1-0/\n"
          "Elevation: USGS 3DEP dynamic bare-earth DEM (or user-supplied float GeoTIFF; verify provenance).\n"
          "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer\n"
          "Exact area, source hashes, acquisition receipts (when verified), and sampling details in graph.json. "
          "Static access and elevation estimates; no live closures, traffic, or safety verification.\n",encoding="utf-8")
        return meta
    finally:
        tmp.unlink(missing_ok=True)

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("region",choices=["new-york","boston"])
    p.add_argument("--graph",type=Path,help="Optional local unprojected unsimplified OSMnx GraphML")
    p.add_argument("--dem",type=Path,help="Optional local complete numeric meter-elevation GeoTIFF")
    p.add_argument("--overwrite",action="store_true",help="Replace existing experimental pack; never Bellevue")
    a=p.parse_args();spec=get_spec(a.region);graph,dem,rec=source_paths(a.region)
    graph=a.graph or graph;dem=a.dem or dem;out=pack_path(a.region)
    if not graph.is_file() or not dem.is_file():raise FileNotFoundError(f"Missing source file(s). Expected {graph} and {dem}; run download_region.py first.")
    if (out/"graph.bin").exists() and not a.overwrite:raise ValueError(f"{out} already exists. Use --overwrite to replace the experimental pack.")
    record=json.loads(rec.read_text(encoding="utf-8")) if rec.is_file() else None
    meta=prepare(a.region,spec,graph,dem,out,record)
    print("PACK READY (not yet benchmarked)")
    print(json.dumps({k:meta[k] for k in ["regionId","graphVersion","nodeCount","edgeCount","signalCount","bytes","downloadReceiptVerified","packStats"]},indent=2))
    print("Public test origins:",len(meta["testOrigins"]),"of",len(meta["testOrigins"])+len(meta["rejectedOrigins"]))
    print("Rejected origin cells:",meta["rejectedOrigins"])
    print("Run: node tests/benchmark.mjs "+a.region)
    if len(meta["testOrigins"])<19:print("WARNING fewer than 19 distinct origins; preflight will not qualify.")
    if meta["bytes"]>8*10**6:print("WARNING pack exceeds 8 MB target; measure cold load and worker performance.")

if __name__=="__main__":
    try:main()
    except Exception as e:sys.exit("PACK FAILED: "+str(e))
