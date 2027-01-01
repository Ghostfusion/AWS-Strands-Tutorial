#!/usr/bin/env python3
"""Local server for the 4-week interactive Strands tutorial.

Serves the static course site and exposes one local-only, allowlisted endpoint
that runs the offline lab scripts so learners can execute demos from the browser.

Usage:
    uv run python tutorial.py
    uv run python tutorial.py --port 8765 --no-browser
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import threading
import time
import webbrowser
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
SITE_DIR = ROOT / "site"

LAB_COMMANDS: dict[str, list[str]] = {
    "week1": ["-m", "labs.week1_support_agent", "--offline"],
    "week2": ["-m", "labs.week2_reliable_agent", "--offline"],
    "week3": ["-m", "labs.week3_memory_team", "--offline"],
    "week4": ["-m", "labs.week4_production_agent", "--offline"],
    "capstone": ["-m", "labs.capstone", "--offline"],
}

MAX_OUTPUT_CHARS = 40_000
RUN_TIMEOUT_SECONDS = 120


class TutorialHandler(SimpleHTTPRequestHandler):
    """Static file handler plus the local lab runner API."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(SITE_DIR), **kwargs)

    def log_message(self, fmt: str, *args: Any) -> None:
        # Keep the console quiet for static requests; API runs are logged explicitly.
        if self.path.startswith("/api/"):
            super().log_message(fmt, *args)

    def end_headers(self) -> None:
        if self.path.startswith("/api/") or self.path.endswith((".html", ".js", ".css")):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, payload: dict[str, Any], status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/api/health":
            self._send_json(
                {
                    "ok": True,
                    "labs": sorted(LAB_COMMANDS),
                    "site": str(SITE_DIR),
                    "python": sys.version.split()[0],
                }
            )
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self.path != "/api/run":
            self._send_json({"ok": False, "error": "Not found"}, HTTPStatus.NOT_FOUND)
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 4096:
                raise ValueError("invalid content length")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            lab_id = str(payload.get("lab", "")).strip()
        except (ValueError, json.JSONDecodeError) as exc:
            self._send_json({"ok": False, "error": f"Bad request: {exc}"}, HTTPStatus.BAD_REQUEST)
            return

        command = LAB_COMMANDS.get(lab_id)
        if command is None:
            self._send_json(
                {"ok": False, "error": f"Unknown lab {lab_id!r}. Allowed: {sorted(LAB_COMMANDS)}"},
                HTTPStatus.BAD_REQUEST,
            )
            return

        env = os.environ.copy()
        env.setdefault("PYTHONIOENCODING", "utf-8")
        env.setdefault("PYTHONUTF8", "1")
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
            stdout = completed.stdout[-MAX_OUTPUT_CHARS:]
            stderr = completed.stderr[-MAX_OUTPUT_CHARS:]
            print(
                f"[lab-run] {lab_id}: exit={completed.returncode} duration={duration_ms}ms",
                flush=True,
            )
            self._send_json(
                {
                    "ok": completed.returncode == 0,
                    "lab": lab_id,
                    "exit_code": completed.returncode,
                    "stdout": stdout,
                    "stderr": stderr,
                    "duration_ms": duration_ms,
                }
            )
        except subprocess.TimeoutExpired:
            self._send_json(
                {
                    "ok": False,
                    "lab": lab_id,
                    "error": f"Lab timed out after {RUN_TIMEOUT_SECONDS}s.",
                    "stdout": "",
                    "stderr": "",
                }
            )
        except OSError as exc:  # pragma: no cover - local server safety net
            self._send_json(
                {
                    "ok": False,
                    "lab": lab_id,
                    "error": f"{type(exc).__name__}: {exc}",
                    "stdout": "",
                    "stderr": "",
                }
            )


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Serve the interactive Strands tutorial.")
    parser.add_argument("--port", type=int, default=8765, help="Port to bind (default 8765).")
    parser.add_argument("--no-browser", action="store_true", help="Do not open a browser window.")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not SITE_DIR.exists() or not (SITE_DIR / "index.html").exists():
        print(f"Site files not found under {SITE_DIR}", file=sys.stderr)
        return 1

    try:
        server = ReusableThreadingHTTPServer(("127.0.0.1", args.port), TutorialHandler)
    except OSError as exc:
        print(f"Could not bind 127.0.0.1:{args.port} ({exc}); trying an ephemeral port.", file=sys.stderr)
        server = ReusableThreadingHTTPServer(("127.0.0.1", 0), TutorialHandler)

    host, port = server.server_address[:2]
    url = f"http://{host}:{port}/"
    print("\nStrands in Four Weeks — interactive tutorial")
    print(f"  Local URL : {url}")
    print(f"  Site dir  : {SITE_DIR}")
    print("  Lab runner: POST /api/run (offline labs only, allowlisted)")
    print("  Stop with : Ctrl+C\n", flush=True)

    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping tutorial server.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
