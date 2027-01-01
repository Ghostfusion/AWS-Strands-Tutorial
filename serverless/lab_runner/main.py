"""HTTP Cloud Function that runs the real offline Strands labs.

Deploy with `scripts/deploy_lab_runner.sh`. The function accepts JSON
`{"lab": "<id>"}` and executes the same allowlisted Python modules as
`tutorial.py`, returning captured stdout/stderr as JSON. It never runs
arbitrary commands and makes no model-provider calls (all labs use the
deterministic ScriptedModel).
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
# Deployed layout: labs/ sits next to this file. Repo layout: serverless/lab_runner/.
ROOT = HERE if (HERE / "labs").is_dir() else HERE.parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

LAB_COMMANDS: dict[str, list[str]] = {
    "week1": ["-m", "labs.week1_support_agent", "--offline"],
    "week2": ["-m", "labs.week2_reliable_agent", "--offline"],
    "week3": ["-m", "labs.week3_memory_team", "--offline"],
    "week4": ["-m", "labs.week4_production_agent", "--offline"],
    "capstone": ["-m", "labs.capstone", "--offline"],
}

ALLOWED_ORIGINS = {
    "https://ghostfusion.github.io",
    "http://127.0.0.1:8765",
    "http://localhost:8765",
    "http://127.0.0.1:8766",
    "http://localhost:8766",
}

MAX_OUTPUT_CHARS = 40_000
RUN_TIMEOUT_SECONDS = 45
RATE_LIMIT_PER_MINUTE = 40

_RATE: dict[str, deque[float]] = defaultdict(deque)


def _cors_headers(origin: str) -> dict[str, str]:
    headers = {"Vary": "Origin", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600"}
    if origin in ALLOWED_ORIGINS:
        headers["Access-Control-Allow-Origin"] = origin
    return headers


def _json_response(payload: dict[str, Any], status: int, origin: str) -> tuple[str, int, dict[str, str]]:
    headers = _cors_headers(origin)
    headers["Content-Type"] = "application/json; charset=utf-8"
    return json.dumps(payload), status, headers


def _client_ip(request: Any) -> str:
    forwarded = request.headers.get("X-Forwarded-For", "")
    return forwarded.split(",")[0].strip() if forwarded else "unknown"


def _rate_limited(request: Any) -> bool:
    now = time.monotonic()
    bucket = _RATE[_client_ip(request)]
    while bucket and now - bucket[0] > 60:
        bucket.popleft()
    if len(bucket) >= RATE_LIMIT_PER_MINUTE:
        return True
    bucket.append(now)
    return False


def lab_runner(request: Any) -> tuple[str, int, dict[str, str]]:
    """HTTP entry point for the serverless lab runner."""
    origin = request.headers.get("Origin", "")
    if request.method == "OPTIONS":
        return "", 204, _cors_headers(origin)
    if request.method != "POST":
        return _json_response({"ok": False, "error": "Use POST with JSON {\"lab\": \"week1\"}."}, 405, origin)
    if _rate_limited(request):
        return _json_response({"ok": False, "error": "Too many lab runs from this client; wait a minute and retry."}, 429, origin)

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return _json_response({"ok": False, "error": "Request body must be a JSON object."}, 400, origin)
    lab_id = str(payload.get("lab", "")).strip()
    command = LAB_COMMANDS.get(lab_id)
    if command is None:
        return _json_response({"ok": False, "error": f"Unknown lab {lab_id!r}. Allowed: {sorted(LAB_COMMANDS)}"}, 400, origin)

    scratch = tempfile.mkdtemp(prefix=f"strands-{lab_id}-")
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    env["STRANDS_DEMO_DIR"] = scratch
    started = time.perf_counter()
    try:
        completed = subprocess.run(
            [sys.executable, *command],
            cwd=str(ROOT),
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=RUN_TIMEOUT_SECONDS,
            check=False,
        )
        duration_ms = int((time.perf_counter() - started) * 1000)
        return _json_response(
            {
                "ok": completed.returncode == 0,
                "lab": lab_id,
                "exit_code": completed.returncode,
                "stdout": completed.stdout[-MAX_OUTPUT_CHARS:],
                "stderr": completed.stderr[-MAX_OUTPUT_CHARS:],
                "duration_ms": duration_ms,
                "mode": "cloud",
            },
            200,
            origin,
        )
    except subprocess.TimeoutExpired:
        return _json_response(
            {"ok": False, "lab": lab_id, "error": f"Lab timed out after {RUN_TIMEOUT_SECONDS}s.", "stdout": "", "stderr": ""},
            200,
            origin,
        )
    except OSError as exc:
        return _json_response(
            {"ok": False, "lab": lab_id, "error": f"{type(exc).__name__}: {exc}", "stdout": "", "stderr": ""},
            500,
            origin,
        )
    finally:
        shutil.rmtree(scratch, ignore_errors=True)
