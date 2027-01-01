"""Week 1 lab: Northstar's first support agent.

Concepts: Agent, system prompt, custom tools, vended loop, AgentResult, invocation limits.
Run:

    uv run python -m labs.week1_support_agent --offline
    uv run python -m labs.week1_support_agent --live
"""

from __future__ import annotations

import sys
from pathlib import Path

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
from labs.northstar import SUPPORT_SYSTEM_PROMPT, lookup_order, search_faq
from labs.scripted_model import ScriptedModel

USER_PROMPT = (
    "Where is my order NS-1042, and can I still return the trail shoes if they do not fit?"
)


def scripted_steps() -> list[dict]:
    """The exact decisions a well-behaved model makes for the demo prompt."""
    return [
        {
            "type": "tool",
            "calls": [{"name": "lookup_order", "input": {"order_id": "NS-1042"}}],
            "usage": {"inputTokens": 180, "outputTokens": 18, "totalTokens": 198},
        },
        {
            "type": "tool",
            "calls": [{"name": "search_faq", "input": {"query": "return window"}}],
            "usage": {"inputTokens": 340, "outputTokens": 16, "totalTokens": 356},
        },
        {
            "type": "text",
            "text": (
                "Order NS-1042 is shipped via SummitPost (tracking SP-7781-2049) with an "
                "ETA of 2027-01-04. The Ridgeline Trail Shoes are return-eligible within "
                "30 days of delivery with a receipt."
            ),
            "usage": {"inputTokens": 520, "outputTokens": 48, "totalTokens": 568},
        },
    ]


def build_agent(model) -> Agent:
    """Create the Northstar agent with only the tools it needs."""
    return Agent(
        model=model,
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        tools=[lookup_order, search_faq],
        callback_handler=None,
    )


def run(offline: bool = True):
    header("LAB 1 — NORTHSTAR'S FIRST SUPPORT AGENT")
    print("Goal: one agent, two tools, clear instructions, bounded execution.")
    model = ScriptedModel(scripted_steps()) if offline else make_live_model()
    agent = build_agent(model)

    subheader("Customer message")
    print(USER_PROMPT)
    print(
        f"\nMode: {'OFFLINE ScriptedModel' if offline else 'LIVE model provider'}. "
        "The same Agent and tools run in both modes."
    )

    # Limits apply to this invocation only. They are checked between turns, so a
    # single in-flight model call or tool can finish before the loop stops.
    result = agent(
        USER_PROMPT,
        limits={"turns": 5, "total_tokens": 6000, "output_tokens": 1200},
    )

    subheader("Agent result")
    print(f"ANSWER: {str(result).strip()}")
    print(f"STOP REASON: {result.stop_reason}")
    used = sorted((getattr(result.metrics, "tool_metrics", {}) or {}).keys())
    print(f"TOOLS USED: {', '.join(used) if used else '(none)'}")
    print(f"MESSAGES IN HISTORY: {len(agent.messages)}")
    print_metrics(result)

    if offline and isinstance(model, ScriptedModel):
        print(
            "SCRIPTED CHECK: "
            f"lookup_order={'lookup_order' in used}, "
            f"search_faq={'search_faq' in used}, "
            f"model_calls={len(model.calls)}"
        )

    subheader("What to notice")
    print("1. The model chose the tools; our code never hard-coded the tool order.")
    print("2. Each tool result was appended to history before the next model call.")
    print("3. limits bounded the run; result.stop_reason explains how it ended.")
    print("4. AgentResult carries the message, metrics, stop reason, and trace hooks.")
    return result


def main(argv: list[str] | None = None) -> int:
    args = lab_parser(__doc__ or "Week 1 lab").parse_args(argv)
    run(offline=is_offline(args))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
