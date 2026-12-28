"""Run the same scenarios in a real Chrome Web Worker over local HTTP.
No provider, external requests or site deployment.
"""
import argparse, functools, http.server, json, os, pathlib, sys, threading
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        super().end_headers()
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,".mjs":"text/javascript",".bin":"application/octet-stream"}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("region",choices=["bellevue","new-york","boston"])
    p.add_argument("--headed",action="store_true");p.add_argument("--chromium-path",default=os.environ.get("CHROMIUM_PATH"))
    a=p.parse_args()
    if not (ROOT/"packs"/a.region/"graph.bin").is_file():sys.exit("Missing region pack; run downloader and packer first.")
    server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(QuietHandler,directory=str(ROOT)))
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    try:
        with sync_playwright() as p:
            kw={"headless":not a.headed}
            if a.chromium_path:kw["executable_path"]=a.chromium_path
            else:kw["channel"]="chrome"
            browser=p.chromium.launch(**kw)
            page=browser.new_page();page.set_default_timeout(610000)
            page.goto(f"http://127.0.0.1:{server.server_port}/browser/benchmark.html")
            page.wait_for_function("typeof window.runRegion==='function'")
            result=page.evaluate("(region)=>window.runRegion(region)",a.region)
            browser.close()
        output=ROOT/"results"/(a.region+"-browser.json");output.parent.mkdir(exist_ok=True)
        output.write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
        print(json.dumps({k:v for k,v in result.items() if k!="rows"},indent=2))
        print("Saved",output)
        return 0 if result["qualification"]=="PASS_FEASIBILITY" else 2
    finally:
        server.shutdown();server.server_close()
if __name__=="__main__":
    try:sys.exit(main())
    except Exception as e:sys.exit("BROWSER BENCHMARK FAILED: "+str(e))
