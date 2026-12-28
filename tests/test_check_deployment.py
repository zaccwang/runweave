"""No-network regression for the V3.1 release gate."""
import unittest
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

if __name__ == "__main__":
    unittest.main()
