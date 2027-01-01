"""Week 2 lab: make Northstar's agent reliable.

Concepts: Pydantic structured output, streaming, context management, lifecycle hooks.
Run:

    uv run python -m labs.week2_reliable_agent --offline
    uv run python -m labs.week2_reliable_agent --live
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path
from typing import cast

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from strands import Agent

from labs.common import (
    header,
    is_offline,
    lab_parser,
    make_live_model,
    print_metrics,
    subheader,
)
from labs.northstar import (
    SUPPORT_SYSTEM_PROMPT,
    RefundGuardHook,
    TicketTriage,
    issue_refund,
    lookup_customer,
)
from labs.scripted_model import ScriptedModel

TRIAGE_MESSAGE = (
    "From dana@example.com: my wide-fit trail shoes from order NS-1042 arrived, "
    "and I want to return them."
)


def demo_structured_triage(offline: bool):
    subheader("A. Structured triage (schema, validation, tools)")
    steps = [
        {
            "type": "tool",
            "calls": [{"name": "lookup_customer", "input": {"email": "dana@example.com"}}],
        },
        {
            "type": "structured",
            "name": "TicketTriage",
            "input": {
                "category": "returns",
                "priority": "medium",
                "summary": "Dana wants to return wide-fit trail shoes from order NS-1042.",
                "needs_human": False,
            },
        },
    ]
    model = ScriptedModel(steps) if offline else make_live_model()
    agent = Agent(
        model=model,
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        tools=[lookup_customer],
        callback_handler=None,
    )
    result = agent(TRIAGE_MESSAGE, structured_output_model=TicketTriage)
    ticket = cast(TicketTriage | None, result.structured_output)
    if ticket is None:
        raise RuntimeError("Structured output was not returned; add a retry/fallback in production.")
    print("TRIAGE JSON:", json.dumps(ticket.model_dump(), sort_keys=True))
    print(f"TRIAGE TYPED: {type(ticket).__name__}, needs_human={ticket.needs_human}")
    print(f"TRIAGE MESSAGE: {TRIAGE_MESSAGE}")
    print(f"VALIDATED BY: Pydantic; result.structured_output is a {type(ticket).__name__} instance")
    return ticket


async def _stream_once(agent: Agent, prompt: str) -> str:
    chunks: list[str] = []
    async for event in agent.stream_async(prompt):
        if "data" in event:
            chunks.append(event["data"])
            print(event["data"], end="", flush=True)
    print()
    return "".join(chunks)


def demo_streaming(offline: bool):
    subheader("B. Streaming + automatic context management")
    text = (
        "Standard orders leave the warehouse in one business day and arrive in 2-4 "
        "business days after that. Returns are accepted within 30 days with a receipt. "
        "Tell me your order ID and I can check your specific ETA."
    )
    chunks = [
        "Standard orders ",
        "leave the warehouse in one business day ",
        "and arrive in 2-4 business days after that. ",
        "Returns are accepted within 30 days with a receipt. ",
        "Tell me your order ID and I can check your specific ETA.",
    ]
    model = ScriptedModel([{"type": "text", "text": text, "chunks": chunks}]) if offline else make_live_model()
    agent = Agent(
        model=model,
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        context_manager="auto",
        callback_handler=None,
    )
    answer = asyncio.run(_stream_once(agent, "How long does shipping take, and can I return an item?"))
    print(f"STREAM CHUNKS RECEIVED: {len(chunks) if offline else 'live stream'}")
    print(f"STREAM COMPLETE: {answer.strip()}")
    print("CONTEXT MANAGER: auto (archive + built-in strategies + retrieve_context tool)")
    return answer


def demo_refund_guard(offline: bool):
    subheader("C. Hook-enforced refund guard (policy in code, not vibes)")
    hook = RefundGuardHook(limit=100.0)
    steps = [
        {
            "type": "tool",
            "calls": [
                {
                    "name": "issue_refund",
                    "input": {"order_id": "NS-1042", "amount": 149.99},
                }
            ],
        },
        {
            "type": "text",
            "text": (
                "A $149.99 refund is above my $100 autonomous limit, so I have escalated "
                "this to a human specialist. They will follow up within one business day. "
                "I did not issue the refund."
            ),
        },
    ]
    model = ScriptedModel(steps) if offline else make_live_model()
    agent = Agent(
        model=model,
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        tools=[issue_refund],
        hooks=[hook],
        callback_handler=None,
    )
    result = agent("Please refund my order NS-1042 for $149.99.")
    print(f"HOOK BLOCKED CALLS: {len(hook.blocked)}")
    if hook.blocked:
        print(f"BLOCK REASON: {hook.blocked[0]['reason']}")
    print(f"ANSWER: {str(result).strip()}")
    print(f"STOP REASON: {result.stop_reason}")
    print(f"LIFECYCLE EVENTS: {', '.join(hook.tool_events)}")
    print_metrics(result)
    return hook.blocked


def run(offline: bool = True):
    header("LAB 2 — RELIABLE TRIAGE, STREAMING, AND GUARDRAILS")
    print("Goal: typed output, responsive output, bounded context, deterministic policy.")
    print(f"Mode: {'OFFLINE ScriptedModel' if offline else 'LIVE model provider'}.")

    triage = demo_structured_triage(offline)
    streamed = demo_streaming(offline)
    blocked = demo_refund_guard(offline)

    subheader("Lab 2 summary")
    print(
        f"Structured output={type(triage).__name__}; "
        f"stream_chars={len(streamed)}; blocked_refunds={len(blocked)}"
    )
    print("Next: Week 3 adds state (sessions + memory) and coordination (multi-agent).")
    return {"triage": triage, "streamed": streamed, "blocked": blocked}


def main(argv: list[str] | None = None) -> int:
    args = lab_parser(__doc__ or "Week 2 lab").parse_args(argv)
    run(offline=is_offline(args))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
