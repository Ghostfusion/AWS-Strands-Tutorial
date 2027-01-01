"""Tests for the serverless lab runner HTTP handler."""

from __future__ import annotations

import importlib.util
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

FUNCTION_PATH = ROOT / "serverless" / "lab_runner" / "main.py"
SPEC = importlib.util.spec_from_file_location("strands_lab_runner_function", FUNCTION_PATH)
assert SPEC and SPEC.loader
lab_runner_function = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(lab_runner_function)


class FakeRequest:
    def __init__(
        self,
        method: str = "POST",
        payload: dict[str, object] | None = None,
        origin: str | None = "https://ghostfusion.github.io",
        ip: str = "198.51.100.10",
    ) -> None:
        self.method = method
        self._payload = payload
        self.headers = {"X-Forwarded-For": ip}
        if origin is not None:
            self.headers["Origin"] = origin

    def get_json(self, silent: bool = False) -> dict[str, object] | None:
        return self._payload


class LabFunctionTests(unittest.TestCase):
    def call(self, request):
        body, status, headers = lab_runner_function.lab_runner(request)
        return status, headers, body

    def test_options_preflight_allows_pages_origin(self):
        body, status, headers = lab_runner_function.lab_runner(FakeRequest(method="OPTIONS"))
        self.assertEqual(status, 204)
        self.assertEqual(body, "")
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "https://ghostfusion.github.io")
        self.assertIn("POST", headers.get("Access-Control-Allow-Methods", ""))
        self.assertIn("Content-Type", headers.get("Access-Control-Allow-Headers", ""))

    def test_disallowed_origin_is_not_reflected(self):
        _, status, headers = lab_runner_function.lab_runner(FakeRequest(method="OPTIONS", origin="https://evil.example"))
        self.assertEqual(status, 204)
        self.assertNotIn("Access-Control-Allow-Origin", headers)

    def test_get_and_bad_payloads_are_rejected(self):
        body, status, _ = lab_runner_function.lab_runner(FakeRequest(method="GET", origin=None, ip="198.51.100.11"))
        self.assertEqual(status, 405)
        self.assertFalse(json.loads(body)["ok"])
        body, status, _ = lab_runner_function.lab_runner(FakeRequest(payload=None, ip="198.51.100.12"))
        self.assertEqual(status, 400)
        self.assertFalse(json.loads(body)["ok"])
        body, status, _ = lab_runner_function.lab_runner(FakeRequest(payload={"lab": "rm -rf"}, ip="198.51.100.13"))
        self.assertEqual(status, 400)
        self.assertIn("Unknown lab", json.loads(body)["error"])

    def test_week1_runs_real_python_lab(self):
        request = FakeRequest(payload={"lab": "week1"}, ip="198.51.100.20")
        status, headers, body = self.call(request)
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "https://ghostfusion.github.io")
        data = json.loads(body)
        self.assertTrue(data["ok"], msg=data.get("stderr"))
        self.assertEqual(data["mode"], "cloud")
        self.assertEqual(data["exit_code"], 0)
        self.assertIn("STOP REASON: end_turn", data["stdout"])
        self.assertIn("TOOLS USED: lookup_order, search_faq", data["stdout"])
        self.assertEqual(data["stderr"], "")

    def test_capstone_runs_with_tmp_scratch_state(self):
        body, status, _ = lab_runner_function.lab_runner(FakeRequest(payload={"lab": "capstone"}, ip="198.51.100.21"))
        self.assertEqual(status, 200)
        data = json.loads(body)
        self.assertTrue(data["ok"], msg=data.get("stderr"))
        self.assertIn("RELEASE GATE: PASS (8/8)", data["stdout"])
        self.assertIn("SESSION RESTORED ON NEW AGENT: 2 messages", data["stdout"])

    def test_rate_limit_returns_429(self):
        ip = "203.0.113.99"
        for _ in range(lab_runner_function.RATE_LIMIT_PER_MINUTE):
            _, status, _ = lab_runner_function.lab_runner(FakeRequest(payload={"lab": "unknown"}, ip=ip))
            self.assertEqual(status, 400)
        body, status, _ = lab_runner_function.lab_runner(FakeRequest(payload={"lab": "week1"}, ip=ip))
        self.assertEqual(status, 429)
        self.assertIn("Too many lab runs", json.loads(body)["error"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
