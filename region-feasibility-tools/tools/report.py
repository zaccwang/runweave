"""Cross-check Node and browser results against the current region pack.
This is a feasibility gate, not worldwide or field-verified routing approval.
"""
import argparse,json,sys
from common import ROOT,pack_path,sha,write_json
BASELINE_SHA="dfe9e58ac7ea9da48a014a17a732ced448a4f30cc7ccee0d0aa9f7bf36d69d69"

def report(region):
    path=pack_path(region);meta=json.loads((path/"graph.json").read_text(encoding="utf-8"));digest=sha(path/"graph.bin")
    if digest!=(BASELINE_SHA if region=="bellevue" else meta["graphSHA256"]):
        raise ValueError("Current graph hash mismatch")
    node,br=[ROOT/"results"/(region+"-"+kind+".json") for kind in ["node","browser"]]
    values=[]
    for f,expected in [(node,"node"),(br,"browser-worker")]:
        if not f.is_file():
            values.append(None);continue
        v=json.loads(f.read_text(encoding="utf-8"))
        if v.get("graphSHA256")!=digest or v.get("regionId")!=region or v.get("environment")!=expected:
            raise ValueError(f"Stale or mismatched benchmark: {f}. Rerun against current pack.")
        values.append(v)
    n,b=values
    match=None
    if n and b:
        def rows(v):return {(r["id"],r["km"]):r for r in v["rows"]}
        nr,br=rows(n),rows(b)
        match=(nr.keys()==br.keys() and len(nr)==n["cases"] and len(br)==b["cases"]
               and all(nr[k]["count"]==br[k]["count"] and len(nr[k]["routes"])==len(br[k]["routes"])
                       and all(abs(x["km"]-y["km"])<1e-6 for x,y in zip(nr[k]["routes"],br[k]["routes"])) for k in nr))
    provenance=region=="bellevue" or bool(meta.get("downloadReceiptVerified"))
    if not n or not b:state="PENDING_NODE_OR_BROWSER"
    elif n["spatialStatus"]!="PASS" or b["spatialStatus"]!="PASS" or not match:state="FAIL_SPATIAL_OR_CONSISTENCY"
    elif b["qualification"]!="PASS_FEASIBILITY":state="REVIEW_PERFORMANCE_OR_SIZE"
    elif not provenance:state="REVIEW_SOURCE_PROVENANCE"
    else:state="PASS_FEASIBILITY"
    result={"regionId":region,"graphSHA256":digest,"nodes":meta["nodeCount"],"edges":meta["edgeCount"],"graphMB":round(meta["bytes"]/1e6,3),
            "origins":len(meta["testOrigins"]),"sourceReceiptVerifiedOrBaseline":provenance,
            "node":{k:n[k] for k in ["cases","atLeastOne","allThree","oneRatePercent","threeRatePercent","computeP95Ms","spatialStatus"]} if n else None,
            "browser":{k:b[k] for k in ["cases","atLeastOne","allThree","oneRatePercent","threeRatePercent","computeP95Ms","fetchMs","coldWorkerReadyMs","qualification"]} if b else None,
            "nodeBrowserRouteResultsMatch":match,"decision":state,
            "limitations":"Local static graph; no live traffic, closure data or real-world verification. Local HTTP fetch latency is not public cold-load latency."}
    write_json(ROOT/"results"/(region+"-feasibility.json"),result)
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("region",choices=["bellevue","new-york","boston"])
    a=p.parse_args();r=report(a.region);print(json.dumps(r,indent=2))
    return 0 if r["decision"]=="PASS_FEASIBILITY" else 2
if __name__=="__main__":
    try:sys.exit(main())
    except Exception as e:sys.exit("REPORT FAILED: "+str(e))
