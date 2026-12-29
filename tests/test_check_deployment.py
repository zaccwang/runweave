"""No-network regression for the V3.1 release gate."""
import unittest
from unittest.mock import patch
from subprocess import CompletedProcess
from pathlib import Path
from urllib.request import Request
from tools import check_deployment as gate

ROOT = Path(__file__).resolve().parents[1]

class DeploymentGateTest(unittest.TestCase):
    def test_local_preflight_and_prod_origin_mismatch(self):
        # The committed source is intentionally configured for local testing.
        # After an owner production build these constants instead reflect HTTPS.
        run = gate.js_const(ROOT/"routeweave/callers.mjs", "CALLERS")[0]
        route = gate.js_const(ROOT/"runweave/peer-config.mjs", "ROUTE_ORIGIN")
        gate.check_config(ROOT, run, route)
        with self.assertRaisesRegex(ValueError, "peer origin is wrong"):
            gate.check_config(ROOT, run, "https://other.invalid")

    def test_public_https_and_loopback_boundary(self):
        self.assertEqual(gate.origin("https://runweave-zac.pages.dev/"), "https://runweave-zac.pages.dev")
        with self.assertRaises(ValueError):
            gate.origin("http://localhost:8080")
        self.assertEqual(gate.origin("http://localhost:8080", True), "http://localhost:8080")
        for a in ("https://example.com/path", "https://example.com/?test=1", "https://example.com/#abc"):
            with self.assertRaises(ValueError):
                gate.origin(a)

    def test_same_origin_redirect(self):
        redirect = gate.SameOriginRedirect()
        req = Request("https://routeweave-zac.pages.dev/bridge/action-bridge.html")
        allowed = redirect.redirect_request(req, None, 302, "", {}, "https://routeweave-zac.pages.dev/bridge/action-bridge")
        self.assertEqual(allowed.full_url, "https://routeweave-zac.pages.dev/bridge/action-bridge")
        with self.assertRaisesRegex(ValueError, "cross-origin"):
            redirect.redirect_request(req, None, 302, "", {}, "https://other.invalid/")

    def test_public_inventory_includes_every_pack_and_both_bridge_parts(self):
        for site in ("runweave", "routeweave"):
            paths = gate.asset_paths(site)
            self.assertIn("bridge/action-bridge.html", paths)
            self.assertIn("bridge/bridge-actions.js", paths)
            self.assertIn("runtime/sandbox-worker.js", paths)
            self.assertIn("assistant-loader.mjs", paths)
            if site == "routeweave":
                for name in ("portal.css", "portal.mjs", "portal-model.mjs", "preview.html", "trace-panel.mjs", "trace-store.mjs"):
                    self.assertIn(name, paths)
            self.assertIn("data/graph.bin", paths)
            for region in ("new-york", "boston"):
                self.assertIn(f"data/{region}/graph.bin", paths)
                self.assertIn(f"data/{region}/graph.json", paths)
                self.assertIn(f"data/{region}/SOURCES.md", paths)
            self.assertEqual(len(gate.snapshot(ROOT, site)), len(paths))

    def test_verify_rejects_stale_bytes_even_with_http_200(self):
        data = b"expected"
        items = {"index.html":(len(data), gate.digest(data))}
        errors = gate.verify("runweave", "https://example.invalid", items, lambda url, size:(b"old-site", {}))
        self.assertEqual(len(errors), 1)
        self.assertIn("Bytes/hash differ", errors[0])

    def test_verify_requires_cors_and_javascript_mime(self):
        data = b"{}"
        items = {"agent-manifest.json":(len(data), gate.digest(data))}
        fetch = lambda url, size:(data, {"Content-Type":"application/json"})
        self.assertIn("wildcard CORS", gate.verify("runweave", "https://example.invalid", items, fetch)[0])
        fetch = lambda url, size:(data, {"Access-Control-Allow-Origin":"*", "Content-Type":"application/json"})
        self.assertEqual(gate.verify("runweave", "https://example.invalid", items, fetch), [])
        with self.assertRaisesRegex(ValueError,"JavaScript MIME"):
            gate.check_headers("runweave", "site.js", {"Content-Type":"text/html"})

    def test_worker_csp_and_bridge_framing(self):
        good = {"Content-Type":"text/javascript", "Content-Security-Policy":"default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"}
        gate.check_headers("runweave", "runtime/sandbox-worker.js", good)
        with self.assertRaisesRegex(ValueError,"CSP"):
            gate.check_headers("runweave", "runtime/sandbox-worker.js", {"Content-Type":"text/javascript"})
        for headers in ({"X-Frame-Options":"SAMEORIGIN"}, {"Content-Security-Policy":"frame-ancestors 'self'"}):
            with self.assertRaises(ValueError):
                gate.check_headers("routeweave", "bridge/action-bridge.html", headers)
        gate.check_headers("routeweave", "bridge/action-bridge.html", {})

    def test_curl_uses_final_header_block_and_binary_body(self):
        payload = b"\x00\xff\r\nDATA"
        def fake_run(cmd, **kwargs):
            self.assertEqual(cmd[1], "--disable")
            self.assertIn("--no-insecure", cmd)
            self.assertNotIn("--insecure", cmd)
            self.assertNotIn("--location", cmd)
            self.assertIn("=https", cmd)
            self.assertFalse(kwargs.get("shell", False))
            Path(cmd[cmd.index("--output")+1]).write_bytes(payload)
            Path(cmd[cmd.index("--dump-header")+1]).write_bytes(
                b"HTTP/1.1 200 Connection established\r\n\r\n"
                b"HTTP/2 200\r\nContent-Type: application/octet-stream\r\n"
                b"Access-Control-Allow-Origin: *\r\n\r\n")
            return CompletedProcess(cmd, 0, b"200", b"")
        with patch.object(gate.shutil, "which", return_value="curl"), patch.object(gate.subprocess, "run", side_effect=fake_run):
            got, headers = gate.fetch_curl("https://example.invalid/data/graph.bin", len(payload))
        self.assertEqual(got, payload)
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "*")

    def test_curl_checks_redirect_before_second_request(self):
        def fake_run(cmd, **kwargs):
            Path(cmd[cmd.index("--output")+1]).write_bytes(b"")
            Path(cmd[cmd.index("--dump-header")+1]).write_bytes(
                b"HTTP/2 302\r\nLocation: https://other.invalid/file\r\n\r\n")
            return CompletedProcess(cmd, 0, b"302", b"")
        with patch.object(gate.shutil, "which", return_value="curl"), patch.object(gate.subprocess, "run", side_effect=fake_run) as run:
            with self.assertRaisesRegex(ValueError, "cross-origin"):
                gate.fetch_curl("https://example.invalid/file", 1)
            self.assertEqual(run.call_count, 1)

    def test_curl_follows_same_origin_pretty_url(self):
        urls = []
        def fake_run(cmd, **kwargs):
            urls.append(cmd[cmd.index("--url")+1])
            if len(urls) == 1:
                response, code, data = b"HTTP/2 301\r\nLocation: /bridge/action-bridge\r\n\r\n", b"301", b""
            else:
                response, code, data = b"HTTP/2 200\r\nContent-Type: text/html\r\n\r\n", b"200", b"OK"
            Path(cmd[cmd.index("--output")+1]).write_bytes(data)
            Path(cmd[cmd.index("--dump-header")+1]).write_bytes(response)
            return CompletedProcess(cmd, 0, code, b"")
        with patch.object(gate.shutil, "which", return_value="curl"), patch.object(gate.subprocess, "run", side_effect=fake_run):
            self.assertEqual(gate.fetch_curl("https://example.invalid/bridge/action-bridge.html", 2)[0], b"OK")
        self.assertEqual(urls, ["https://example.invalid/bridge/action-bridge.html", "https://example.invalid/bridge/action-bridge"])

    def test_curl_certificate_error_fails_closed(self):
        with patch.object(gate.shutil, "which", return_value="curl"), patch.object(gate.subprocess, "run", return_value=CompletedProcess([], 60, b"000", b"expired")):
            with self.assertRaisesRegex(gate.TLSCertificateError, "certificate verification failed"):
                gate.fetch_curl("https://example.invalid/file", 10)

    def test_tls_error_stops_inventory_without_false_pass(self):
        calls = []
        def rejected(url, size):
            calls.append(url)
            raise gate.TLSCertificateError("Certificate rejected")
        with self.assertRaises(gate.TLSCertificateError):
            gate.verify("runweave", "https://example.invalid",
                        {"index.html": (2, gate.digest(b"OK")), "site.js": (2, gate.digest(b"OK"))},
                        rejected)
        self.assertEqual(len(calls), 1)

if __name__ == "__main__":
    unittest.main()
