"""V3.2 static release gate. No model, weather, bridge execution, auth or writes to public sites."""
import argparse
import hashlib
import json
import re
import shutil
import ssl
import subprocess
import sys
import tempfile
from email.parser import BytesHeaderParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, HTTPRedirectHandler, build_opener
from urllib.error import HTTPError, URLError

ROOT = Path(__file__).resolve().parents[1]
REGIONS = ("bellevue", "new-york", "boston")
COMMON = (
    "index.html", "styles.css", "app.mjs", "site.js", "site-actions.js",
    "engine.mjs", "worker.mjs", "region-loader.mjs", "regions.mjs",
    "route-contract.mjs", "route-service.mjs", "agent-manifest.json",
    "agent-mcp.json", "links.json", ".well-known/nsdeploy.json",
    ".well-known/nsdeploy-agent.json", "bridge/action-bridge.html",
    "bridge/agent-manifest.json", "bridge/bridge-actions.js",
    "runtime/index.js", "runtime/action-bridge.js", "runtime/action-transport.js",
    "runtime/sandbox-worker.js", "LICENSE.txt", "NOTICE.txt", "THIRD_PARTY.md",
    "data/index.html", "data/regions.json", "data/LICENSE.md",
)
EXTRA = {
    "runweave": ("assistant-loader.mjs", "peer-config.mjs", "peer.mjs",
                 "context-ui.mjs", "context-contract.mjs", "weather.mjs",
                 "trace-panel.mjs", "trace-store.mjs", "product-demo.mjs",
                 "demo-data.mjs", "demo-model.mjs", "ui-presentation.mjs"),
    "routeweave": ("callers.mjs", "public-gate.mjs", "developer.html", "assistant-loader.mjs", "portal.css", "portal.mjs", "portal-model.mjs", "preview.html", "trace-panel.mjs", "trace-store.mjs"),
}
PUBLIC_CORS = {"agent-manifest.json", "agent-mcp.json", "links.json",
               ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json"}
JS_MIME = {"text/javascript", "application/javascript", "text/ecmascript", "application/ecmascript"}

def need(ok, message):
    if not ok:
        raise ValueError(message)

def origin(value, allow_loopback=False):
    u = urlsplit(value)
    need(u.hostname and not u.username and not u.password and not u.query and not u.fragment and u.path in ("", "/"),
         "Use a bare origin, not a URL path or credentials.")
    need(u.scheme == "https" or (allow_loopback and u.scheme == "http" and u.hostname in ("127.0.0.1", "localhost", "::1")),
         "Use HTTPS for public release (HTTP only with --allow-loopback for local tests).")
    return f"{u.scheme}://{u.netloc}"

def js_const(path, name):
    match = re.fullmatch(rf"\s*export const {name}\s*=\s*(.+?);\s*", path.read_text(encoding="utf-8"), re.S)
    need(match, f"Cannot read {path.name} as the expected constant.")
    return json.loads(match.group(1))

def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))

def check_config(root, run, route):
    need(urlsplit(run).hostname != urlsplit(route).hostname, "Separate hostnames required for key isolation.")
    a, b = root/"runweave", root/"routeweave"
    need(js_const(a/"peer-config.mjs", "ROUTE_ORIGIN") == route, "RunWeave peer origin is wrong. Run build_config.py for the requested origins.")
    need(js_const(b/"callers.mjs", "CALLERS") == [run], "RouteWeave caller allowlist is wrong. Run build_config.py for the requested origins.")
    for site, directory, peers in (("runweave", a, [route]), ("routeweave", b, [])):
        manifest = load_json(directory/"agent-manifest.json")
        need(manifest.get("allowed_peers") == peers, f"{site}: manifest peer allowlist mismatch.")
        entry = manifest["networks"][0]
        need(entry["name"] == site and entry["front_man"] == site+"_guide" and entry["hocon"] == "./"+site+".network.json", f"{site}: wrong network entry.")
        need(manifest.get("deployment", {}).get("mode") == "static", f"{site}: not static deployment.")
        need(manifest.get("actions", {}).get("bridge") == "./bridge/action-bridge.html", f"{site}: wrong Action Bridge path.")
    network = load_json(a/"runweave.network.json")
    peer = route+"/routeweave"
    guide = next(t for t in network["tools"] if t["name"] == "runweave_guide")
    need(peer in guide["tools"] and network.get("link_labels", {}).get(peer) == "RouteWeave", "RunWeave compiled network has wrong RouteWeave link.")
    for directory, version, ui in ((a, "V11.1", "V3.1.1"), (b, "V11", "V3.2")):
        need(re.search(rf'id="buildVersion"[^>]*>{re.escape(version)} · UI {re.escape(ui)}</(?:p|span)>', (directory/"index.html").read_text(encoding="utf-8")), f"{directory.name}: expected UI {ui} footer marker.")
        need((directory/"assistant-loader.mjs").is_file(), f"{directory.name}: missing deferred assistant source.")
    need('id="buildVersion">V11 · UI V3.2</p>' in (b/"preview.html").read_text(encoding="utf-8"), "RouteWeave: expected UI V3.2 local preview.")
    # Generated, public graph copies must equal the canonical approved copies.
    for region in REGIONS:
        prefix = Path("data") if region == "bellevue" else Path("data")/region
        for name in ("graph.bin", "graph.json", "SOURCES.md"):
            expected = (root/"region-packs"/region/name).read_bytes()
            for site in (a, b):
                need((site/prefix/name).read_bytes() == expected, f"{site.name}/{prefix/name}: differs from canonical pack. Run sync_regions.py.")
    need((a/"data/regions.json").read_bytes() == (b/"data/regions.json").read_bytes(), "Public region catalogs differ.")

def asset_paths(site):
    paths = set(COMMON + EXTRA[site] + (site+".network.json",))
    for region in REGIONS:
        prefix = "data/" if region == "bellevue" else f"data/{region}/"
        paths.update(prefix+name for name in ("graph.bin", "graph.json", "SOURCES.md"))
    return sorted(paths)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def snapshot(root, site):
    items = {}
    for name in asset_paths(site):
        data = (root/site/name).read_bytes()
        need(bool(data), f"{site}/{name}: empty local asset.")
        items[name] = (len(data), digest(data))
    return items

def summary_hash(items):
    return digest(json.dumps(items, sort_keys=True, separators=(",", ":")).encode())

class SameOriginRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        old, new = urlsplit(req.full_url), urlsplit(newurl)
        need((old.scheme, old.netloc) == (new.scheme, new.netloc), "Unexpected cross-origin redirect.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

class TLSCertificateError(ValueError):
    """A transport rejected the certificate; stop the release check."""

def https_redirect(old, location):
    need(bool(location), "Redirect missing Location header.")
    new = urljoin(old, location)
    a, b = urlsplit(old), urlsplit(new)
    need(a.scheme == b.scheme == "https" and a.netloc == b.netloc and not b.username and not b.password,
         "Unexpected cross-origin or non-HTTPS redirect.")
    return new

def fetch(url, expected_size):
    # Never send credentials or cookies. Read at most expected bytes + 1 to
    # identify an unexpected fallback HTML or oversized response safely.
    request = Request(url, headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache",
                                    "User-Agent": "RunWeave-release-check/3.1"})
    try:
        with build_opener(SameOriginRedirect()).open(request, timeout=45) as response:
            need(response.status == 200, "Expected HTTP 200.")
            need(response.headers.get("Content-Encoding", "identity").lower() == "identity", "Expected uncompressed response for byte comparison.")
            return response.read(expected_size+1), response.headers
    except URLError as exc:
        if isinstance(exc.reason, ssl.SSLCertVerificationError):
            raise TLSCertificateError("Python TLS certificate verification failed: "
                                      + str(exc.reason.verify_message)
                                      + ". Check certificate trust or explicitly use --transport curl.") from None
        raise

def curl_headers(raw, expected_status):
    # A proxy CONNECT or informational response may precede the actual HTTP
    # response. Select the last status-bearing block, never the first.
    final = None
    for block in re.split(rb"\r?\n\r?\n", raw.strip()):
        match = re.match(rb"HTTP/[^ \r\n]+ +([0-9]{3})[^\r\n]*\r?\n(.*)", block+b"\n", re.S)
        if match:
            final = (int(match.group(1)), BytesHeaderParser().parsebytes(match.group(2)))
    need(final is not None and final[0] == expected_status, "curl HTTP status/header mismatch.")
    return final[1]

def fetch_curl(url, expected_size):
    """Use installed curl with its normal CA trust; never bypass TLS verification."""
    need(urlsplit(url).scheme == "https", "curl transport requires HTTPS.")
    exe = shutil.which("curl.exe" if sys.platform == "win32" else "curl")
    need(exe is not None, "curl executable not found.")
    with tempfile.TemporaryDirectory(prefix="runweave-release-") as directory:
        body, header = Path(directory)/"body", Path(directory)/"headers"
        for _ in range(6):
            # --disable first ignores curlrc (including insecure or redirect flags).
            # Do not use --location; validate every redirect before requesting it.
            cmd = [exe, "--disable", "--no-insecure", "--proto", "=https",
                   "--silent", "--show-error", "--connect-timeout", "10",
                   "--max-time", "45", "--max-filesize", str(max(expected_size+1, 65536)),
                   "--header", "Accept-Encoding: identity", "--header", "Cache-Control: no-cache",
                   "--user-agent", "RunWeave-release-check/3.1",
                   "--dump-header", str(header), "--output", str(body),
                   "--write-out", "%{http_code}", "--url", url]
            body.unlink(missing_ok=True)
            header.unlink(missing_ok=True)
            try:
                result = subprocess.run(cmd, capture_output=True, timeout=50, check=False)
            except subprocess.TimeoutExpired:
                raise TimeoutError("curl request timed out.") from None
            if result.returncode in (51, 60, 77):
                raise TLSCertificateError(f"curl TLS certificate verification failed (exit {result.returncode}); do not disable certificate verification.")
            need(result.returncode == 0, f"curl transport failed (exit {result.returncode}).")
            code = result.stdout.strip()
            need(re.fullmatch(rb"[0-9]{3}", code) is not None, "curl returned invalid HTTP status.")
            status = int(code)
            headers = curl_headers(header.read_bytes(), status)
            if status in (301, 302, 303, 307, 308):
                url = https_redirect(url, headers.get("Location"))
                continue
            need(status == 200, f"HTTP {status}; expected HTTP 200.")
            need(headers.get("Content-Encoding", "identity").lower() == "identity", "Expected uncompressed response for byte comparison.")
            with body.open("rb") as f:
                return f.read(expected_size+1), headers
        raise ValueError("Too many same-origin redirects.")

def check_headers(site, name, headers):
    header = lambda key: (headers.get(key) or "").strip().lower()
    if name in PUBLIC_CORS or name == site+".network.json" or name.startswith("data/"):
        need(header("Access-Control-Allow-Origin") == "*", "Missing public wildcard CORS.")
    if name.endswith((".js", ".mjs")):
        need(header("Content-Type").split(";")[0].strip() in JS_MIME, "Incorrect JavaScript MIME type.")
    if name.endswith(".json"):
        need(header("Content-Type").split(";")[0].strip() == "application/json", "Incorrect JSON MIME type.")
    if name == "runtime/sandbox-worker.js":
        directives = {d.strip() for d in header("Content-Security-Policy").split(";")}
        required = {"default-src 'none'", "script-src blob:", "connect-src 'none'", "worker-src 'none'"}
        need(required <= directives, "Missing sandbox worker CSP directives.")
    if name == "bridge/action-bridge.html":
        need(not header("X-Frame-Options"), "Action Bridge blocked by X-Frame-Options.")
        ancestors = [d.strip() for d in header("Content-Security-Policy").split(";") if d.strip().startswith("frame-ancestors")]
        need(all(d == "frame-ancestors *" for d in ancestors), "Action Bridge has a restrictive frame-ancestors policy.")

def verify(site, target, items, fetcher=fetch):
    failures = []
    for name, (size, expected) in items.items():
        path = "/" if name == "index.html" else "/"+("data/" if name == "data/index.html" else name)
        try:
            data, headers = fetcher(target+path, size)
            need(len(data) == size and digest(data) == expected, "Bytes/hash differ from intended build (old release, wrong asset, or transformed response).")
            check_headers(site, name, headers)
        except TLSCertificateError:
            # A common certificate rejection would otherwise repeat for every asset.
            raise
        except (ValueError, HTTPError, URLError, TimeoutError, OSError) as exc:
            # Do not print response bodies, URLs with parameters or HTTP headers.
            reason = str(exc) if isinstance(exc, ValueError) else f"HTTP {exc.code}" if isinstance(exc, HTTPError) else type(exc).__name__
            failures.append(f"{site}/{name}: {reason}")
    return failures

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("preflight", "public"), help="preflight: built assets only; public: additionally read and compare published assets")
    parser.add_argument("--run-origin", default="https://runweave-zac.pages.dev")
    parser.add_argument("--route-origin", default="https://routeweave-zac.pages.dev")
    parser.add_argument("--allow-loopback", action="store_true", help="Allow local HTTP origins for preflight development tests only")
    parser.add_argument("--transport", choices=("urllib", "curl"), default="urllib", help="HTTPS transport for public mode; both enforce certificate verification")
    args = parser.parse_args()
    try:
        need(not (args.mode == "public" and args.allow_loopback), "Public mode requires HTTPS; loopback is for preflight testing only.")
        run, route = origin(args.run_origin, args.allow_loopback), origin(args.route_origin, args.allow_loopback)
        check_config(ROOT, run, route)
        snapshots = {site:snapshot(ROOT, site) for site in ("runweave", "routeweave")}
        print("PASS: expected origins, UI version, network links, canonical packs and catalogs.", flush=True)
        for site, items in snapshots.items():
            print(f"{site}: {len(items)} selected assets; {sum(v[0] for v in items.values())} bytes; inventory SHA256 {summary_hash(items)}", flush=True)
        if args.mode == "public":
            fetcher = fetch_curl if args.transport == "curl" else fetch
            print(f"HTTPS transport: {args.transport} (certificate verification enabled)", flush=True)
            failures = []
            for site, target in (("runweave", run), ("routeweave", route)):
                errors = verify(site, target, snapshots[site], fetcher)
                failures.extend(errors)
                print(f"{site}: {len(snapshots[site])-len(errors)}/{len(snapshots[site])} public assets and applicable headers PASS", flush=True)
                for error in errors:
                    print("FAIL:", error, flush=True)
            need(not failures, "Public asset verification failed. Do not mark release accepted.")
        print(f"V3.2 {args.mode.upper()} PASS — static checks only; browser, Stage 1 and real model are separate.", flush=True)
    except (ValueError, OSError, KeyError, StopIteration, TypeError) as exc:
        print("FAIL:", str(exc) if isinstance(exc, ValueError) else type(exc).__name__, file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
