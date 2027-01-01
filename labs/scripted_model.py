"""Deterministic offline ``Model`` used by the tutorial's lab runner and tests.

The real Strands agent loop, tools, hooks, sessions, multi-agent orchestrators, and
evals all run unchanged. Only the model is replaced with a scripted stream, so every
lab is runnable without API keys and produces repeatable output.

Step shapes accepted by ``ScriptedModel``::

    {"type": "text", "text": "Hello"}
    {"type": "text", "text": "Hello", "chunks": ["Hel", "lo"]}
    {"type": "tool", "calls": [{"name": "lookup_order", "input": {"order_id": "NS-1042"}}]}
    {"type": "structured", "name": "TicketTriage", "input": {...}}
"""

from __future__ import annotations

import copy
import json
from collections import deque
from collections.abc import AsyncGenerator, Callable, Iterable
from typing import Any

from strands.models.model import Model
from strands.types.streaming import StreamEvent

Step = dict[str, Any]
Responder = Callable[[list[dict[str, Any]], list[dict[str, Any]], str | None], Step]


def _last_user_text(messages: list[dict[str, Any]]) -> str:
    for message in reversed(messages or []):
        if message.get("role") != "user":
            continue
        parts: list[str] = []
        for block in message.get("content", []):
            if isinstance(block, dict) and isinstance(block.get("text"), str):
                parts.append(block["text"])
        if parts:
            return "\n".join(parts)
    return ""


def _usage(step: Step, text: str = "") -> dict[str, int]:
    supplied = step.get("usage")
    if supplied:
        return {
            "inputTokens": int(supplied.get("inputTokens", supplied.get("input", 100))),
            "outputTokens": int(supplied.get("outputTokens", supplied.get("output", 20))),
            "totalTokens": int(
                supplied.get(
                    "totalTokens",
                    supplied.get("input", 100) + supplied.get("output", 20),
                )
            ),
        }
    output = max(1, len(text) // 4)
    return {"inputTokens": 100, "outputTokens": output, "totalTokens": 100 + output}


class ScriptedModel(Model):
    """A deterministic ``Model`` backed by a list of steps or a responder function."""

    def __init__(
        self,
        steps: Iterable[Step] | None = None,
        *,
        responder: Responder | None = None,
        model_id: str = "scripted-offline-model",
        on_exhausted: str | None = None,
    ) -> None:
        if steps is not None and responder is not None:
            raise ValueError("Pass either steps or responder, not both")
        self.model_id = model_id
        self._config: dict[str, Any] = {
            "model_id": model_id,
            "context_window_limit": 200_000,
        }
        self._steps: deque[Step] = deque(steps or [])
        self._responder = responder
        self._on_exhausted = on_exhausted or (
            "[scripted model exhausted] Add another step to the ScriptedModel."
        )
        self.calls: list[dict[str, Any]] = []

    # -- Model protocol -------------------------------------------------
    def update_config(self, **model_config: Any) -> None:
        self._config.update(model_config)

    def get_config(self) -> dict[str, Any]:
        return dict(self._config)

    async def structured_output(
        self, output_model: type, prompt: Any, system_prompt: str | None = None, **kwargs: Any
    ) -> AsyncGenerator[dict[str, Any], None]:  # type: ignore[override]
        """Minimal implementation for callers that use the legacy helper."""
        payload = getattr(self, "_structured_payload", None) or {}
        yield {"output": output_model(**payload)}

    def _next_step(
        self,
        messages: list[dict[str, Any]],
        tool_specs: list[dict[str, Any]],
        system_prompt: str | None,
    ) -> Step:
        if self._responder is not None:
            return self._responder(messages or [], tool_specs or [], system_prompt)
        if self._steps:
            return self._steps.popleft()
        return {"type": "text", "text": self._on_exhausted}

    async def stream(
        self,
        messages: Any,
        tool_specs: list[dict[str, Any]] | None = None,
        system_prompt: str | None = None,
        *args: Any,
        **kwargs: Any,
    ) -> AsyncGenerator[StreamEvent, None]:
        tool_specs = tool_specs or []
        step = self._next_step(messages, tool_specs, system_prompt)
        try:
            snapshot = copy.deepcopy(messages)
        except (TypeError, ValueError):  # pragma: no cover - defensive for exotic content blocks
            snapshot = messages
        self.calls.append(
            {
                "messages": snapshot,
                "tool_specs": [spec.get("name") for spec in tool_specs],
                "system_prompt": system_prompt,
                "step": step,
            }
        )

        yield {"messageStart": {"role": "assistant"}}
        kind = step.get("type", "text")

        if kind == "text":
            text = str(step.get("text", ""))
            chunks = step.get("chunks") or [text]
            for index, chunk in enumerate(chunks):
                yield {
                    "contentBlockDelta": {
                        "contentBlockIndex": 0,
                        "delta": {"text": str(chunk)},
                    }
                }
            yield {"contentBlockStop": {"contentBlockIndex": 0}}
            yield {"messageStop": {"stopReason": "end_turn"}}
            usage = _usage(step, text)
        elif kind in {"tool", "structured"}:
            calls = step.get("calls")
            if calls is None:
                calls = [
                    {
                        "name": step.get("name"),
                        "input": step.get("input", {}),
                        "id": step.get("id"),
                    }
                ]
            if kind == "structured" and not calls[0].get("name"):
                # Structured output is the last dynamic tool registered by the agent.
                calls[0]["name"] = tool_specs[-1]["name"] if tool_specs else "StructuredOutput"
            rendered = ""
            for index, call in enumerate(calls):
                if not call.get("name"):
                    raise ValueError(f"Scripted tool call is missing a name: {call!r}")
                tool_use_id = call.get("id") or f"scripted-call-{len(self.calls)}-{index}"
                payload = json.dumps(call.get("input", {}))
                rendered += payload
                yield {
                    "contentBlockStart": {
                        "contentBlockIndex": index,
                        "start": {
                            "toolUse": {
                                "toolUseId": tool_use_id,
                                "name": call["name"],
                            }
                        },
                    }
                }
                yield {
                    "contentBlockDelta": {
                        "contentBlockIndex": index,
                        "delta": {"toolUse": {"input": payload}},
                    }
                }
                yield {"contentBlockStop": {"contentBlockIndex": index}}
            yield {"messageStop": {"stopReason": "tool_use"}}
            usage = _usage(step, rendered)
        else:
            raise ValueError(f"Unknown ScriptedModel step type: {kind!r}")

        yield {
            "metadata": {
                "usage": usage,
                "metrics": {"latencyMs": int(step.get("latency_ms", 5))},
            }
        }


class EchoModel(Model):
    """A tiny one-call model useful for smoke tests of provider-agnostic wiring."""

    def __init__(self, reply: str = "Scripted reply.", model_id: str = "echo-offline-model") -> None:
        self.reply = reply
        self.model_id = model_id
        self._config: dict[str, Any] = {"model_id": model_id}

    def update_config(self, **model_config: Any) -> None:
        self._config.update(model_config)

    def get_config(self) -> dict[str, Any]:
        return dict(self._config)

    async def structured_output(self, output_model: type, *args: Any, **kwargs: Any):  # type: ignore[override]
        yield {"output": output_model()}

    async def stream(self, *args: Any, **kwargs: Any) -> AsyncGenerator[StreamEvent, None]:
        yield {"messageStart": {"role": "assistant"}}
        yield {
            "contentBlockDelta": {
                "contentBlockIndex": 0,
                "delta": {"text": self.reply},
            }
        }
        yield {"contentBlockStop": {"contentBlockIndex": 0}}
        yield {"messageStop": {"stopReason": "end_turn"}}
        yield {
            "metadata": {
                "usage": {"inputTokens": 10, "outputTokens": 5, "totalTokens": 15},
                "metrics": {"latencyMs": 1},
            }
        }
