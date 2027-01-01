"""Shared helpers for the Northstar Support Copilot labs."""

from __future__ import annotations

import argparse
import os
import re
import sys
from pathlib import Path
from typing import Any

LABS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = LABS_DIR.parent
# Local labs use .strands_demo; the serverless runner redirects scratch state to /tmp.
DEMO_DIR = Path(os.environ.get("STRANDS_DEMO_DIR", str(PROJECT_ROOT / ".strands_demo")))
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))


def header(title: str) -> None:
    """Print a consistent section header."""
    line = "=" * 72
    print(f"\n{line}\n{title}\n{line}")


def subheader(title: str) -> None:
    print(f"\n--- {title} ---")


def ensure_demo_dir(*parts: str, clean: bool = False) -> Path:
    """Create and return a directory under ``.strands_demo``.

    Runtime files from labs stay in one ignored folder so the repo stays tidy.
    """
    path = DEMO_DIR.joinpath(*parts)
    if clean and path.exists():
        import shutil

        shutil.rmtree(path, ignore_errors=True)
    path.mkdir(parents=True, exist_ok=True)
    return path


def lab_parser(description: str) -> argparse.ArgumentParser:
    """Standard CLI: offline by default, ``--live`` for a real model provider."""
    parser = argparse.ArgumentParser(description=description)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--offline",
        action="store_true",
        help="Use the deterministic ScriptedModel (default; no credentials needed).",
    )
    mode.add_argument(
        "--live",
        action="store_true",
        help="Use a real model provider (set STRANDS_MODEL or AWS credentials for Bedrock).",
    )
    return parser


def is_offline(args: argparse.Namespace) -> bool:
    return not bool(getattr(args, "live", False))


def make_live_model(spec: str | None = None):
    """Build a real model provider.

    ``STRANDS_MODEL`` examples::

        bedrock:us.anthropic.claude-sonnet-5
        anthropic:claude-sonnet-5
        openai:gpt-5.4
        gemini:gemini-2.5-flash
        ollama:llama3.1

    With no ``STRANDS_MODEL`` set, Strands' default Amazon Bedrock provider is used.
    Model IDs evolve; check your provider's current catalog and the Strands provider docs.
    """
    spec = (spec if spec is not None else os.getenv("STRANDS_MODEL", "")).strip()
    if not spec:
        from strands.models import BedrockModel

        return BedrockModel()

    provider, _, model_id = spec.partition(":")
    provider = provider.lower().strip()
    model_id = model_id.strip()
    if not model_id:
        raise ValueError(
            "STRANDS_MODEL must look like 'provider:model-id', for example "
            "'ollama:llama3.1' or 'bedrock:us.anthropic.claude-sonnet-5'."
        )

    if provider == "bedrock":
        from strands.models import BedrockModel

        return BedrockModel(model_id=model_id)
    if provider == "ollama":
        try:
            from strands.models.ollama import OllamaModel
        except ImportError as exc:  # pragma: no cover - depends on optional extra
            raise SystemExit(
                "Ollama support needs the optional extra: "
                "uv pip install 'strands-agents[ollama]'"
            ) from exc
        return OllamaModel(
            host=os.getenv("OLLAMA_HOST", "http://localhost:11434"),
            model_id=model_id,
        )
    if provider == "openai":
        try:
            from strands.models.openai import OpenAIModel
        except ImportError as exc:  # pragma: no cover
            raise SystemExit(
                "OpenAI support needs: uv pip install 'strands-agents[openai]'"
            ) from exc
        return OpenAIModel(model_id=model_id)
    if provider == "anthropic":
        try:
            from strands.models.anthropic import AnthropicModel
        except ImportError as exc:  # pragma: no cover
            raise SystemExit(
                "Anthropic support needs: uv pip install 'strands-agents[anthropic]'"
            ) from exc
        return AnthropicModel(model_id=model_id)
    if provider in {"gemini", "google"}:
        try:
            from strands.models.gemini import GeminiModel
        except ImportError as exc:  # pragma: no cover
            raise SystemExit(
                "Gemini support needs: uv pip install 'strands-agents[gemini]'"
            ) from exc
        return GeminiModel(model_id=model_id)

    raise ValueError(
        f"Unknown provider {provider!r}. Use one of: bedrock, ollama, openai, anthropic, gemini."
    )


EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(r"(?<!\d)(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}(?!\d)")


def redact_pii(text: str) -> str:
    """A deliberately simple redaction example.

    Production systems should use a dedicated PII detector and redact telemetry at
    the collector as well; see the Week 4 lesson.
    """
    text = EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    return PHONE_RE.sub("[REDACTED_PHONE]", text)


def print_metrics(result: Any) -> None:
    """Print the AgentResult metrics the SDK collects automatically."""
    metrics = result.metrics
    usage = getattr(metrics, "accumulated_usage", {}) or {}
    print(
        "METRICS: "
        f"tokens={usage.get('totalTokens', 0)} "
        f"(in={usage.get('inputTokens', 0)}, out={usage.get('outputTokens', 0)}) "
        f"cycles={getattr(metrics, 'cycle_count', 'n/a')}"
    )
    tool_metrics = getattr(metrics, "tool_metrics", {}) or {}
    if tool_metrics:
        for name, tool in tool_metrics.items():
            calls = getattr(tool, "call_count", None)
            success = getattr(tool, "success_count", None)
            print(f"TOOL METRIC: {name} calls={calls} successes={success}")


def reset_stdout() -> None:
    """Flush prompt output before a long-running call."""
    sys.stdout.flush()
