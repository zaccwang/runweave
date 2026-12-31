"""Local preflight. Scans staged blobs or deployment directories, never prints secret values.
Heuristic only: not a complete secret scanner, licence clearance or authorization to publish.
"""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
SITES = ("runweave", "routeweave")
REGIONS = {
    "bellevue": ("dfe9e58ac7ea9da48a014a17a732ced448a4f30cc7ccee0d0aa9f7bf36d69d69", 5260828),
    "new-york": ("847497568643bab15b59105136afc04cbe319668875c391edd332d6b8709bc4d", 2873052),
    "boston": ("2557826260e547aa4e2ef9ee26d050f999893dd3289bbdf9aa005379245b1f2f", 5369168),
}
PIN = "a5efcf59148eebb7f37a97874532f9f6d03637df"
PATTERNS = {
    "provider-key-shape": re.compile(r"\b(?:otk_[A-Za-z0-9_-]{20,}|sk-or-v1-[A-Za-z0-9_-]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16})\b"),
    "private-key-block": re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"),
    "embedded-basic-auth": re.compile(r"https?://[^/\s@:'\"<>]+:[^/\s@'\"<>]+@[^\s/'\"<>]+"),
    "bearer-literal": re.compile(r"\bBearer +[A-Za-z0-9_.-]{32,}"),
    "password-or-secret-literal": re.compile(r'''(?i)(?:client_secret|api_key|password|access_token)\s*[:=]\s*['"][A-Za-z0-9_.-]{24,}['"]'''),
}
FAKE = "otk_scripted_v11_no_real_key_12345678901234567890"
errors = []

def error(msg):
    errors.append(msg)

def sha(b):
    return hashlib.sha256(b).hexdigest()

def git(*args, cwd=ROOT):
    return subprocess.check_output(["git", "-C", str(cwd), *args], stderr=subprocess.DEVNULL)

def is_graph(path):
    if path in [f"region-packs/{r}/graph.bin" for r in REGIONS]:
        return path.split("/")[1]
    for s in SITES:
        if path == f"{s}/data/graph.bin":
            return "bellevue"
        for r in ("new-york", "boston"):
            if path == f"{s}/data/{r}/graph.bin":
                return r
    return None

def inspect(path, data, mode):
    p = PurePosixPath(path)
    name = p.name.lower()
    if (any(x.lower() in {".git", ".venv", "venv", "node_modules", ".wrangler", "__pycache__", "private", "activities", "raw", "packs", "results", ".idea", ".vscode"} for x in p.parts)
        or name.startswith(".env") or name == "agent-runner.bundle.js"
        or p.suffix.lower() in {".gpx",".fit",".tcx",".graphml",".tif",".tiff",".npz",".zip",".har",".jsonl",".log",".pem",".key",".p12",".sqlite",".db",".pyc"}
        or name.startswith("real-otari-results")):
        error(f"Blocked private/raw/generated path: {path}")
        return
    if mode == "staged" and any(path.startswith(s+"/data/") or path in {s+"/regions.mjs",s+"/LICENSE.txt",s+"/NOTICE.txt",s+"/THIRD_PARTY.md"} for s in SITES):
        error(f"Generated deploy copy staged: {path}")
        return
    if p.suffix.lower()==".csv" and path!="runweave/history-template.csv":
        error(f"Review CSV before adding: {path}")
        return
    region=is_graph(path)
    if region:
        expected,size=REGIONS[region]
        if len(data)!=size or sha(data)!=expected:
            error(f"Unexpected graph bytes: {path}")
        return
    if p.suffix.lower()==".bin":
        error(f"Unknown binary file: {path}")
        return
    try:
        text=data.decode("utf-8")
    except UnicodeDecodeError:
        error(f"Non-text file requires separate review: {path}")
        return
    if "\0" in text:
        error(f"Binary content in text: {path}")
        return
    # The single known placeholder is only permitted in the named scripted browser tests
    # and this script documenting it. Do not exempt arbitrary strings labelled "test".
    if path in {"tests/v11-browser.py","tests/ui-final-conformance-browser.py","tools/audit_release.py"}:
        text=text.replace(FAKE,"[known synthetic test credential]")
    # Patterns are defined as strings in this script; scan the other files.
    if path=="tools/audit_release.py":
        return
    for label,pattern in PATTERNS.items():
        for match in pattern.finditer(text):
            error(f"Potential {label}: {path}:{text.count(chr(10),0,match.start())+1}")

def normalize_newlines(data):
    """Only allow CRLF/LF byte differences; no whitespace or code substitutions."""
    return data.replace(b"\r\n", b"\n")


def audit_upstream(upstream):
    """Check committed Git objects at the pinned revision, not Windows worktree bytes."""
    revision=git("rev-parse","HEAD",cwd=upstream).decode().strip()
    print("Upstream revision:", revision)
    if revision!=PIN:
        error("Official revision mismatch; review before publishing.")
        return

    expected={}
    for line in (ROOT/"docs/runtime-files.sha256").read_text(encoding="utf-8").splitlines():
        digest,rel=line.split("  ",1)
        expected[rel]=digest
    local={}
    for rel,h in expected.items():
        copies=[]
        for site in SITES:
            p=ROOT/site/"runtime"/rel
            if not p.is_file():
                error(f"Missing retained runtime file: {site}/runtime/{rel}")
                continue
            data=p.read_bytes()
            if sha(data)!=h:
                error(f"Retained runtime hash mismatch: {site}/runtime/{rel}")
            copies.append(data)
        if len(copies)==len(SITES):
            local[rel]=copies[0]
    if errors:
        return

    # Discover every committed candidate, including differently named folders.
    # Reading Git blobs avoids autocrlf and excludes uncommitted local changes.
    tree={}
    for entry in git("ls-tree","-r","-z",revision,cwd=upstream).split(b"\0"):
        if not entry:
            continue
        header,raw=entry.split(b"\t",1)
        mode,kind,oid=header.decode("ascii").split()
        if kind=="blob" and mode in {"100644","100755"}:
            tree[raw.decode("utf-8")]=oid

    def join(prefix,rel):
        return prefix+"/"+rel if prefix else rel

    candidates=[]
    for path in tree:
        if path=="index.js" or path.endswith("/index.js"):
            prefix=path.rsplit("/",1)[0] if "/" in path else ""
            present=sum(join(prefix,rel) in tree for rel in expected)
            # Allow incomplete candidates to be diagnosed. Avoid unrelated index.js.
            if present>=3 and any(join(prefix,r) in tree for r in ("engine.js","kernel.js","LICENSE.txt")):
                candidates.append((prefix,present))

    print("Retained runtime files:",len(expected))
    print("Candidate runtime directories in committed tree:",len(candidates))
    if not candidates:
        error("No plausible runtime directory found in the committed tree. Check upstream source or generated/runtime provenance.")
        return

    cache={}
    def blob(path):
        oid=tree[path]
        if oid not in cache:
            cache[oid]=git("cat-file","blob",oid,cwd=upstream)
        return cache[oid]

    results=[]
    for prefix,present in candidates:
        exact=[];newline=[];different=[];missing=[]
        for rel,h in expected.items():
            path=join(prefix,rel)
            if path not in tree:
                missing.append(rel)
                continue
            upstream_data=blob(path)
            if sha(upstream_data)==h:
                exact.append(rel)
            elif normalize_newlines(upstream_data)==normalize_newlines(local[rel]):
                newline.append(rel)
            else:
                different.append((rel,sha(upstream_data)[:12],h[:12]))
        results.append((prefix,exact,newline,different,missing))
    results.sort(key=lambda x:(-len(x[1])-len(x[2]),-len(x[1]),len(x[4]),x[0]))
    matches=[r for r in results if not r[3] and not r[4]]
    if matches:
        for prefix,exact,newline,different,missing in matches:
            print(f"Matched committed runtime: {prefix or '.'} ({len(exact)} byte-exact, {len(newline)} CRLF/LF-only)")
            for rel in newline:
                print("  Line-ending-only:",rel)
        print("All retained runtime files match the pinned Git tree (allowing only CRLF/LF differences).")
        # NOTICE scope: root and all ancestors of any matching directory.
        # Report actual committed notices, not copied or untracked worktree files.
        ancestors={""}
        for prefix,*_ in matches:
            parts=PurePosixPath(prefix).parts
            ancestors.update("/".join(parts[:i]) for i in range(1,len(parts)+1))
        notices=[path for path in tree if (path.rsplit("/",1)[0] if "/" in path else "") in ancestors and PurePosixPath(path).name.lower().startswith("notice")]
        if notices:
            for n in sorted(notices):
                print("Review/retain committed upstream NOTICE:",n)
        else:
            print("No NOTICE-named files found at matching runtime directory or its committed ancestors.")
    else:
        for prefix,exact,newline,different,missing in results[:3]:
            print(f"Closest candidate: {prefix or '.'} — {len(exact)} exact, {len(newline)} CRLF/LF-only, {len(different)} content differences, {len(missing)} missing")
            for rel,a,b in different:
                print(f"  CONTENT DIFFERENCE: {rel} (upstream {a}, retained {b})")
            for rel in missing:
                print(f"  MISSING: {rel}")
        error("No complete content match at the pinned revision. Review the listed files and provenance; do not bypass the check.")

    # Confirm the separate top-level licence retained from the official checkout.
    license_path=next((p for p in ("LICENSE","LICENSE.txt","LICENSE.md") if p in tree),None)
    if license_path:
        actual=(ROOT/"LICENSE-agentic-web").read_bytes()
        if normalize_newlines(blob(license_path))==normalize_newlines(actual):
            print("Retained official top-level licence matches committed",license_path)
        else:
            error(f"Retained official top-level licence differs from committed {license_path}; review licence text.")
    else:
        error("No recognized top-level licence found in committed upstream tree; review manually.")
    print("This command does not adjudicate upstream template modifications, notices, or licence ownership.")


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    group=ap.add_mutually_exclusive_group(required=True)
    group.add_argument("--staged",action="store_true",help="scan actual Git index, including previously tracked files")
    group.add_argument("--public-assets",action="store_true",help="scan both fully generated deploy folders")
    group.add_argument("--official-repo",type=Path,help="verify native runtime against owner's pinned upstream checkout")
    a=ap.parse_args()
    if a.official_repo:
        try:
            audit_upstream(a.official_repo.resolve())
        except (subprocess.CalledProcessError, OSError, UnicodeError, ValueError) as exc:
            error(f"Could not complete upstream Git comparison ({type(exc).__name__}); check checkout path and Git objects.")
    else:
        mode="staged" if a.staged else "public-assets"
        if a.staged:
            paths=[p.decode("utf-8") for p in git("ls-files","-z").split(b"\0") if p]
            # Read the index bytes rather than working-tree copies (the actual proposed commit).
            def read(path):
                return git("show",":"+path)
        else:
            paths=[]
            for site in SITES:
                for f in (ROOT/site).rglob("*"):
                    if f.is_symlink():
                        error(f"Symlink in deploy folder: {f.relative_to(ROOT)}")
                    if f.is_file():
                        paths.append(f.relative_to(ROOT).as_posix())
            def read(path):
                return (ROOT/path).read_bytes()
        if a.staged:
            for line in git("ls-files","-s","-z").split(b"\0"):
                if line and line.split(b" ",1)[0] in {b"120000",b"160000"}:
                    error("Symlink/submodule in Git index; review manually.")
        pathset=set(paths)
        for p in paths:
            inspect(p,read(p),mode)
        # Detect omissions, not just suspicious additions.
        if a.staged:
            for filename in ("LICENSE","NOTICE","LICENSE-agentic-web","DATA-LICENSE.md","THIRD_PARTY.md","region-packs/LICENSE.md","docs/runtime-files.sha256","README.md"):
                if filename not in pathset:
                    error(f"Missing required repository file: {filename}")
            for r in REGIONS:
                for name in ("graph.bin","graph.json","SOURCES.md"):
                    p=f"region-packs/{r}/{name}"
                    if p not in pathset:
                        error(f"Missing canonical data: {p}")
        if a.staged and "docs/runtime-files.sha256" not in pathset:
            print("REVIEW REQUIRED: staged runtime manifest is missing. Finish git add before retrying.")
            raise SystemExit(1)
        expected_runtime={}
        for line in (read("docs/runtime-files.sha256").decode("utf-8") if a.staged else (ROOT/"docs/runtime-files.sha256").read_text()).splitlines():
            digest,rel=line.split("  ",1);expected_runtime[rel]=digest
        for s in SITES:
            actual={p.removeprefix(s+"/runtime/") for p in pathset if p.startswith(s+"/runtime/")}
            if actual!=set(expected_runtime):
                error(f"Native runtime file inventory mismatch: {s}")
            for rel,h in expected_runtime.items():
                p=f"{s}/runtime/{rel}"
                if p in pathset and sha(read(p))!=h:
                    error(f"Native runtime content mismatch: {p}")
            if a.public_assets:
                for name in ("LICENSE.txt","NOTICE.txt","THIRD_PARTY.md","data/LICENSE.md","data/index.html","data/regions.json"):
                    if f"{s}/{name}" not in pathset:
                        error(f"Missing public notice/download: {s}/{name}")
                catalog=json.loads(read(f"{s}/data/regions.json"))
                page=read(f"{s}/data/index.html").decode()
                for r in catalog["regions"]:
                    expected,size=REGIONS[r["id"]]
                    for item in ("binary","meta","sources"):
                        p=f"{s}/{r[item]}"
                        if p not in pathset:
                            error(f"Missing download: {p}")
                        elif r[item].removeprefix("data/") not in page:
                            error(f"Missing data page link: {p}")
                    if r["graphSHA256"]!=expected or r["bytes"]!=size or sha(read(f"{s}/{r['meta']}"))!=r["metaSHA256"]:
                        error(f"Catalog hash/size mismatch: {s} {r['id']}")
                if {r["id"] for r in catalog["regions"]}!=set(REGIONS):
                    error(f"Missing or extra regions: {s}")
        print(f"Scanned {len(paths)} {'staged/tracked files' if a.staged else 'deploy files'}; verified retained runtime inventory.")
    if errors:
        print("REVIEW REQUIRED:",len(errors),"finding(s)")
        for e in errors:
            print("-",e)
        raise SystemExit(1)
    print("PASS — release preflight. Not legal approval or a complete security audit.")

if __name__=="__main__":
    main()
