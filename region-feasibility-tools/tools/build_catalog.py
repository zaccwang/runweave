"""One canonical, hash-checked experimental pack catalog. Does NOT deploy.
Run after benchmarks. Do not mistake presence in catalog for validated coverage.
"""
from common import ROOT,sha,write_json
from report import report
import json
def main():
    entries=[]
    for region in ["bellevue","new-york","boston"]:
        d=ROOT/"packs"/region
        if not (d/"graph.bin").exists():continue
        meta=json.loads((d/"graph.json").read_text(encoding="utf-8"))
        r=report(region)
        entries.append({"regionId":region,"regionName":meta.get("regionName","Bellevue, WA"),"timezone":meta.get("timezone","America/Los_Angeles"),
                        "weatherGrid":meta.get("weatherGrid",{"latitude":47.60,"longitude":-122.20}),
                        "graphVersion":meta.get("graphVersion","bellevue-2026-12-27-v5"),"graphSHA256":r["graphSHA256"],
                        "metadataSHA256":sha(d/"graph.json"),"bytes":meta["bytes"],"nodes":meta["nodeCount"],"edges":meta["edgeCount"],
                        "metadataPath":region+"/graph.json","graphPath":region+"/graph.bin","feasibility":r["decision"],
                        "coverage":"Bounded static study region only; see graph.json","publicStarts":len(meta["testOrigins"])})
    write_json(ROOT/"packs"/"regions.json",{"schema":"runweave.region-catalog.experimental.v1","regions":entries,
                  "status":"experimental_not_for_deploy"})
    print("EXPERIMENTAL catalog. Hash-checked but not for V10 deployment.")
    for e in entries:print(e["regionId"],e["bytes"],e["feasibility"])
if __name__=="__main__":main()
