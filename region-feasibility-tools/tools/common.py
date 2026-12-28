from pathlib import Path
from datetime import datetime, timezone
import hashlib, json, math, os, re

ROOT = Path(__file__).resolve().parent.parent
SPECS = ROOT / "region_specs.json"

def now():
    return datetime.now(timezone.utc).isoformat()

def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def write_json(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, indent=2, ensure_ascii=False, allow_nan=False)+"\n", encoding="utf-8")
    os.replace(tmp, path)

def get_spec(region):
    if not re.fullmatch(r"[a-z0-9-]+", region):
        raise ValueError("Invalid region ID")
    regions = json.loads(SPECS.read_text(encoding="utf-8"))["regions"]
    if region not in regions:
        raise ValueError(f"Unknown experimental region {region}; choices: {', '.join(regions)}")
    spec = regions[region]
    w,s,e,n = spec["bbox"]; lon,lat = spec["center"]
    if not (-180 <= w < lon < e <= 180 and -80 < s < lat < n < 80):
        raise ValueError("Invalid study region bbox/center")
    if (e-w)*111320*math.cos(math.radians(lat))>15000 or (n-s)*111320>15000:
        raise ValueError("This feasibility tool accepts only bounded study regions (≤15 km each axis)")
    return spec

def source_paths(region):
    d = ROOT / "raw" / region
    return d / "walk.graphml", d / "terrain.tif", d / "sources.json"

def pack_path(region):
    return ROOT / "packs" / region
