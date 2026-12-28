"""Build the V5 offline routing graph using the V4 source data.
CLI: python tools/pack_graph.py path/to/bellevue_walk.graphml path/to/terrain.npz
The graph is filtered using V4 access rules and the largest reciprocal component."""
import sys, json, hashlib
from collections import defaultdict, Counter
from pathlib import Path
from lxml import etree
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates

src, terrain = map(Path, sys.argv[1:3])
out = Path(__file__).resolve().parent.parent / 'data'
out.mkdir(exist_ok=True)
keys={}; ids={}; xy=[]; sig=[]; edges={}; info={}
for _,e in etree.iterparse(str(src), events=('end',),tag=('{*}key','{*}node','{*}edge')):
    tag=etree.QName(e.tag).localname
    if tag=='key':
        keys[e.get('id')]=e.get('attr.name')
    else:
        d={keys[t.get('key')]:t.text for t in e if t.get('key') in keys}
        if tag=='node':
            ids[e.get('id')]=len(xy)
            xy.append([float(d['x']),float(d['y'])])
            sig.append(int(d.get('highway')=='traffic_signals' or d.get('crossing')=='traffic_signals' or d.get('crossing:signals')=='yes'))
        else:
            h=d.get('highway')
            if h not in ['motorway','trunk','trunk_link','steps','construction','motorway_link'] and d.get('access') not in ['no','private','customers'] and d.get('foot') not in ['no','private'] and d.get('service') not in ['driveway','parking_aisle']:
                u,v=ids[e.get('source')],ids[e.get('target')]
                length=float(d['length'])
                if u!=v and length>0:
                    edges[u,v]=length
                    info[u,v]=(h,d.get('name'),d.get('surface'))
    e.clear()
xy=np.array(xy)
p=(xy-[-122.203,47.61])*[75000,111200]
pairs=np.array([(u,v) for u,v in edges if (v,u) in edges])
G=csr_matrix(([edges[u,v] for u,v in pairs],pairs.T),shape=(len(p),len(p)))
_,lab=connected_components(G,directed=False)
keep=np.flatnonzero(lab==np.bincount(lab).argmax())
tree=cKDTree(p[keep])
starts=keep[tree.query([(x,y) for y in [-2100,-700,700,2100] for x in [-2800,-1400,0,1400,2800]])[1]]
remap=np.full(len(xy),-1,dtype=np.int32);remap[keep]=np.arange(len(keep))
z=map_coordinates(np.load(terrain)['z'],[(47.67-xy[keep,1])*10800-.5,(xy[keep,0]+122.29)*10800-.5],order=1,mode='constant',cval=np.nan)
assert np.isfinite(z).all() and z.min()>-100
offset=[0]; nbr=[]; length=[]; road=[]; labels=defaultdict(list)
# 0 local/service, 1 paths, 2 major, 3 residential
for old in keep:
    for v in G.indices[G.indptr[old]:G.indptr[old+1]]:
        if remap[v]<0:continue
        u=int(old);v=int(v);k=(min(u,v),max(u,v))
        h,n,surface=info[k]
        cls=1 if h in ['footway','path','pedestrian','bridleway','track','corridor'] else 2 if h in ['primary','secondary','tertiary','primary_link','secondary_link','tertiary_link'] else 3 if h=='residential' else 0
        nbr.append(remap[v]);length.append(edges[k]);road.append(cls)
        if cls==2 and n and u<v: labels[n].append((p[u]+p[v])/2)
    offset.append(len(nbr))
parts={'x':p[keep,0].astype('<f4'),'y':p[keep,1].astype('<f4'),'z':z.astype('<f4'),'signal':np.asarray(sig,dtype='<u4')[keep],'offset':np.array(offset,dtype='<u4'),'neighbor':np.array(nbr,dtype='<u4'),'length':np.array(length,dtype='<f4'),'road':np.array(road,dtype='<u4')}
schema={};pos=0
with open(out/'graph.bin','wb') as f:
    for key,a in parts.items():
        schema[key]={'offset':pos,'length':a.size,'type':str(a.dtype)}
        f.write(a.tobytes());pos+=a.nbytes
test=[dict(id=i,node=int(remap[n]),lon=float(xy[n,0]),lat=float(xy[n,1])) for i,n in enumerate(starts) if n not in starts[:i]]
meta={'version':'V5','nodeCount':len(keep),'edgeCount':len(nbr),'signalCount':int(parts['signal'].sum()),'schema':schema,'bytes':pos,'center':[-122.203,47.61],'scale':[75000,111200],'source':'OpenStreetMap snapshot 2026-12-27','terrain':'USGS 3DEP 1/3 arc-second; retrieved 2026-12-27','sourceSHA256':hashlib.sha256(src.read_bytes()).hexdigest(),'bounds':[float(p[keep,0].min()),float(p[keep,1].min()),float(p[keep,0].max()),float(p[keep,1].max())], 'testOrigins':test, 'labels':[{'name':n,'x':float(np.median(np.array(pts)[:,0])),'y':float(np.median(np.array(pts)[:,1]))} for n,pts in labels.items() if len(pts)>=30]}
(out/'graph.json').write_text(json.dumps(meta,ensure_ascii=False))
print(len(keep),len(nbr),pos,len(test),len(meta['labels']),flush=True)
