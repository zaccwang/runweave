"""Offline synthetic unit tests, NOT New York geospatial validation."""
import json, os, sys, tempfile, unittest
from pathlib import Path
import numpy as np
from lxml import etree
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/"tools"))
from common import get_spec,sha
from download_region import dem_parameters
from pack_graph import parse_graph,prepare,interpolate,terrain_grid,project
from scipy.spatial import cKDTree

def graph_fixture(path):
    # OSMnx-like GraphML, fabricated coordinates and edges for structural tests only.
    spec=get_spec("new-york");w,s,e,n=spec["bbox"]
    ns="http://graphml.graphdrawing.org/xmlns";tag=lambda x:"{"+ns+"}"+x
    root=etree.Element(tag("graphml"),nsmap={None:ns})
    for name in ["x","y","highway","crossing","crossing:signals","length","foot","access","service","surface","name"]:
        etree.SubElement(root,tag("key"),id=name,attrib={"for":"all","attr.name":name,"attr.type":"string"})
    G=etree.SubElement(root,tag("graph"),edgedefault="directed")
    def data(el,**kwargs):
        for k,v in kwargs.items():etree.SubElement(el,tag("data"),key=k).text=str(v)
    points=[]
    for j,y in enumerate(np.linspace(s+.0008,n-.0008,17)):
        for i,x in enumerate(np.linspace(w+.0008,e-.0008,17)):
            idx=j*17+i;points.append((x,y));node=etree.SubElement(G,tag("node"),id=str(idx))
            data(node,x=x,y=y,highway="traffic_signals" if idx==0 else "crossing")
    # Additional isolated pair; should not enter largest connected component.
    for idx,x in [(1000,w+.0001),(1001,w+.0002)]:
        node=etree.SubElement(G,tag("node"),id=str(idx));data(node,x=x,y=s+.0001)
    xy,_=project(np.asarray(points),spec["center"])
    def add(u,v,length,**kwargs):
        edge=etree.SubElement(G,tag("edge"),source=str(u),target=str(v));data(edge,length=length,**kwargs)
    for j in range(17):
        for i in range(17):
            u=j*17+i
            for v in ([u+1] if i<16 else [])+([u+17] if j<16 else []):
                length=np.linalg.norm(xy[v]-xy[u])
                add(u,v,length,highway="residential");add(v,u,length,highway="residential")
    add(1000,1001,10,highway="residential");add(1001,1000,10,highway="residential")
    add(0,288,25,highway="residential",foot="no");add(288,0,25,highway="residential",foot="no")
    add(0,2,25,highway="residential") # not reciprocal
    etree.ElementTree(root).write(str(path),encoding="UTF-8",xml_declaration=True)

def make_dem(path,invalid=False):
    spec=get_spec("new-york");w,s,e,n=spec["bbox"]; w-=.001;e+=.001;s-=.001;n+=.001
    # Affine plane: bilinear samples have known analytical value.
    width=100;height=100;dx=(e-w)/width;dy=(n-s)/height
    rows,cols=np.indices((height,width));arr=(10+rows*.5+cols*.25).astype("float32")
    if invalid:arr[:]=-9999
    try:
        import rasterio
    except ImportError:rasterio=None
    if rasterio:
        from rasterio.transform import from_origin
        with rasterio.open(path,"w",driver="GTiff",width=width,height=height,count=1,dtype="float32",crs="EPSG:4326",transform=from_origin(w,n,dx,dy),nodata=-9999) as ds:ds.write(arr,1)
    else:
        from osgeo import gdal,osr
        ds=gdal.GetDriverByName("GTiff").Create(str(path),width,height,1,gdal.GDT_Float32)
        ds.SetGeoTransform((w,dx,0,n,0,-dy))
        crs=osr.SpatialReference();crs.ImportFromEPSG(4326);ds.SetProjection(crs.ExportToWkt())
        band=ds.GetRasterBand(1);band.SetNoDataValue(-9999);band.WriteArray(arr);ds.FlushCache();ds=None
    return w,n,dx,dy

class TestPacker(unittest.TestCase):
    def test_bbox_dem_request(self):
        q=dem_parameters(get_spec("new-york"));self.assertEqual(q["pixelType"],"F32")
        width,height=map(int,q["size"].split(","));self.assertTrue(500<width<1000 and 500<height<1000)
    def test_interp_pixel_centers(self):
        values=np.array([[10.,20.],[30.,40.]])
        result,_=interpolate(values,[1.],[1.],{})
        self.assertAlmostEqual(result[0],25)
    def test_nodata_fails(self):
        with self.assertRaisesRegex(ValueError,"DEM missing"):
            interpolate(np.full((2,2),np.nan),[1.],[1.],{})
    def test_real_geotiff_reader_and_pack(self):
        with tempfile.TemporaryDirectory() as d:
            d=Path(d);graph=d/"fixture.graphml";dem=d/"fixture.tif";graph_fixture(graph);w,n,dx,dy=make_dem(dem)
            z,info=terrain_grid(dem,np.array([[w+dx*10,n-dy*20]]))
            self.assertAlmostEqual(z[0],10+19.5*.5+9.5*.25,places=4)
            spec=get_spec("new-york")
            xy,sig,edges,tags,stats=parse_graph(graph,spec["bbox"])
            self.assertNotIn((0,288),edges)
            self.assertEqual(stats["rawNodes"],291)
            out=d/"pack";meta=prepare("new-york",spec,graph,dem,out)
            self.assertEqual(meta["nodeCount"],289)
            self.assertEqual(meta["edgeCount"],1088)
            self.assertEqual(meta["signalCount"],1)
            self.assertEqual(meta["bytes"],20*289+12*1088+4)
            self.assertEqual(meta["graphSHA256"],sha(out/"graph.bin"))
            self.assertFalse(meta["downloadReceiptVerified"])
            self.assertGreaterEqual(len(meta["testOrigins"]),19)
            self.assertEqual(len({x["node"] for x in meta["testOrigins"]}),len(meta["testOrigins"]))
            second=prepare("new-york",spec,graph,dem,d/"pack2")
            self.assertEqual(meta["graphSHA256"],second["graphSHA256"])
            invalid=d/"nodata.tif";make_dem(invalid,True)
            with self.assertRaisesRegex(ValueError,"DEM missing"):
                prepare("new-york",spec,graph,invalid,d/"invalid")
            self.assertFalse((d/"invalid"/"graph.bin").exists())
            print("Synthetic pack:",meta["nodeCount"],"nodes;",meta["edgeCount"],"edges;",len(meta["testOrigins"]),"distinct origin cells; DEM backend",info["backend"])

if __name__=="__main__":unittest.main(verbosity=2)
