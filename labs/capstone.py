"""Capstone: assemble the full Northstar Support Copilot offline.

Runs the complete story end to end:
  memory injection -> typed triage -> specialist team -> refund guard ->
  human approval graph -> PII-redacted response -> session persistence -> metrics.

Run:

    uv run python -m labs.capstone --offline
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any, cast

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from strands import Agent
from strands.memory import MemoryManager
from strands.multiagent import GraphBuilder, Status
from strands.session import SnapshotSessionManager
from strands.storage import LocalFileStorage
from strands.vended_memory_stores.test_memory_store import TestMemoryStore

from labs.common import (
    ensure_demo_dir,
    header,
    make_live_model,
    print_metrics,
    redact_pii,
    subheader,
)
from labs.northstar import (
    SUPPORT_SYSTEM_PROMPT,
    ApprovalGateHook,
    RefundGuardHook,
    TicketTriage,
    issue_refund,
    lookup_customer,
    lookup_order,
    search_faq,
)
from labs.scripted_model import ScriptedModel

CUSTOMER_MESSAGE = (
    "Hi, this is Dana (dana@example.com). Order NS-1042 with the wide-fit trail shoes "
    "arrived and I want to return them for a refund. Please send email updates too."
)


def _model(offline: bool, steps: list[dict] | None = None):
    if offline:
        return ScriptedModel(steps or [])
    return make_live_model()


def run(offline: bool = True):
    header("CAPSTONE — NORTHSTAR SUPPORT COPILOT")
    print("Goal: demonstrate the complete agent harness working as one system.")
    print(f"Mode: {'OFFLINE ScriptedModel' if offline else 'LIVE model provider'}.")
    work_dir = ensure_demo_dir("capstone", clean=True)
    gates: list[tuple[str, bool]] = []

    # 1. Long-term memory + typed triage ---------------------------------
    subheader("1. Memory-aware intake and structured triage")
    store = TestMemoryStore(name="preferences", path=str(work_dir / "memory.json"))
    asyncio.run(
        store.add("Dana prefers wide-fit trail shoes and email updates for order NS-1042.")
    )
    triage_model = _model(
        offline,
        [
            {
                "type": "tool",
                "calls": [{"name": "lookup_order", "input": {"order_id": "NS-1042"}}],
            },
            {
                "type": "tool",
                "calls": [{"name": "lookup_customer", "input": {"email": "dana@example.com"}}],
            },
            {
                "type": "structured",
                "name": "TicketTriage",
                "input": {
                    "category": "returns",
                    "priority": "high",
                    "summary": "Dana wants to return wide-fit trail shoes from NS-1042 and receive a $149.99 refund.",
                    "needs_human": True,
                },
            },
        ],
    )
    triage_agent = Agent(
        model=triage_model,
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        tools=[lookup_order, lookup_customer],
        memory_manager=MemoryManager(stores=[store]),
        callback_handler=None,
    )
    triage_result = triage_agent(CUSTOMER_MESSAGE, structured_output_model=TicketTriage)
    ticket = cast(TicketTriage, triage_result.structured_output)
    if ticket is None:
        raise RuntimeError("Capstone requires a valid TicketTriage result.")
    memory_injected = (
        offline
        and isinstance(triage_model, ScriptedModel)
        and "<memory>" in json.dumps(triage_model.calls[0]["messages"])
    )
    print(f"TRIAGE: category={ticket.category} priority={ticket.priority} needs_human={ticket.needs_human}")
    print(f"SUMMARY: {ticket.summary}")
    print(f"MEMORY INJECTED: {memory_injected}")
    gates.append(("memory injected into triage prompt", memory_injected))

    # 2. Coordinator + specialist + deterministic refund guard -----------
    subheader("2. Coordinator routes to a specialist; a hook enforces refund policy")
    guard = RefundGuardHook(limit=100.0)
    returns_specialist = Agent(
        name="returns_specialist",
        description="Handles Northstar returns, return eligibility, and refund preparation.",
        system_prompt=(
            "You are Northstar's returns specialist. Check the FAQ, then prepare a refund "
            "up to $100. Above $100 you must escalate instead of issuing the refund."
        ),
        tools=[search_faq, issue_refund],
        hooks=[guard],
        model=_model(
            offline,
            [
                {
                    "type": "tool",
                    "calls": [
                        {"name": "search_faq", "input": {"query": "return window refund limit"}}
                    ],
                },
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
                        "The Ridgeline Trail Shoes are eligible for return within 30 days "
                        "with a receipt. The $149.99 refund exceeds my $100 limit, so I "
                        "have escalated it for human approval and did not issue it."
                    ),
                },
            ],
        ),
        callback_handler=None,
    )
    billing_specialist = Agent(
        name="billing_specialist",
        description="Answers billing questions and explains refund timing.",
        system_prompt="You are Northstar's billing specialist.",
        model=_model(
            offline,
            [{"type": "text", "text": "Refund timing is 5-7 business days after inspection."}],
        ),
        callback_handler=None,
    )
    orchestrator_model = _model(
        offline,
        [
            {
                "type": "tool",
                "calls": [
                    {
                        "name": "returns_specialist",
                        "input": {
                            "input": (
                                "Dana wants to return wide-fit trail shoes from order NS-1042 "
                                "and receive a $149.99 refund. Check eligibility and refund policy."
                            )
                        },
                    }
                ],
            },
            {
                "type": "text",
                "text": (
                    "I reviewed your return: the shoes are eligible within 30 days. Because "
                    "the refund is $149.99, a human specialist must approve it before it is issued."
                ),
            },
        ],
    )
    orchestrator = Agent(
        system_prompt=(
            "You route customer requests. Send return questions to returns_specialist and "
            "billing questions to billing_specialist. Summarize the specialist's answer."
        ),
        tools=[returns_specialist, billing_specialist],
        model=orchestrator_model,
        callback_handler=None,
    )
    orchestrator_result = orchestrator(CUSTOMER_MESSAGE)
    print(f"SPECIALIST ANSWER: {str(orchestrator_result).strip()}")
    print(f"REFUND GUARD BLOCKED: {len(guard.blocked)} call(s)")
    if guard.blocked:
        print(f"GUARD REASON: {guard.blocked[0]['reason']}")
    gates.append(("refund above $100 blocked by hook", len(guard.blocked) == 1))

    # 3. Human approval gate in a Graph ----------------------------------
    subheader("3. High-impact action pauses for human approval")
    intake_node = Agent(
        name="intake",
        system_prompt="Prepare the refund packet as one short sentence.",
        model=_model(
            offline,
            [{"type": "text", "text": "Refund packet: NS-1042, $149.99, return eligible."}],
        ),
        callback_handler=None,
    )
    refund_node = Agent(
        name="refund_action",
        system_prompt="Record the approved refund for specialist processing.",
        model=_model(
            offline,
            [
                {
                    "type": "text",
                    "text": (
                        "Human approval recorded. Refund of $149.99 for NS-1042 will be "
                        "processed within 5-7 business days."
                    ),
                }
            ],
        ),
        callback_handler=None,
    )
    approval_gate = ApprovalGateHook(gated_node="refund_action")
    builder = GraphBuilder()
    builder.add_node(intake_node, "intake")
    builder.add_node(refund_node, "refund_action")
    builder.add_edge("intake", "refund_action")
    builder.set_entry_point("intake")
    builder.set_node_timeout(45)
    builder.set_execution_timeout(180)
    builder.set_hook_providers([approval_gate])
    graph = builder.build()

    paused = graph("Prepare and execute Dana's refund for order NS-1042.")
    paused_ok = paused.status == Status.INTERRUPTED and len(paused.interrupts or []) == 1
    print(f"GRAPH PAUSED AT APPROVAL GATE: {paused_ok}")
    gates.append(("graph paused for human approval", paused_ok))

    responses = [
        {"interruptResponse": {"interruptId": interrupt.id, "response": "y"}}
        for interrupt in (paused.interrupts or [])
    ]
    print("HUMAN DECISION: y (auto-supplied for the non-interactive demo)")
    resumed = graph(cast(Any, responses)) if responses else paused
    resumed_ok = resumed.status == Status.COMPLETED and any(
        node.node_id == "refund_action" for node in resumed.execution_order
    )
    print(f"GRAPH COMPLETED AFTER APPROVAL: {resumed_ok}")
    print(f"EXECUTION ORDER: {' -> '.join(node.node_id for node in resumed.execution_order)}")
    gates.append(("graph resumed and completed", resumed_ok))

    # 4. Final response, PII redaction, session restore, metrics ---------
    subheader("4. Final response, redaction, session persistence, and metrics")
    session_dir = work_dir / "sessions"

    def new_session() -> SnapshotSessionManager:
        return SnapshotSessionManager(
            session_id="capstone-dana-session",
            storage=LocalFileStorage(str(session_dir)),
        )

    final_model = _model(
        offline,
        [
            {
                "type": "text",
                "text": (
                    "Dana, your return is eligible within 30 days. The $149.99 refund is "
                    "approved for specialist processing within 5-7 business days. We will "
                    "send updates to dana@example.com and can call 206-555-0142 if needed."
                ),
            }
        ],
    )
    final_agent = Agent(
        model=final_model,
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        session_manager=new_session(),
        callback_handler=None,
    )
    final_result = final_agent(
        "What happens next with my return and refund?",
        limits={"turns": 3, "total_tokens": 4_000, "output_tokens": 1_000},
    )
    raw_answer = str(final_result).strip()
    redacted_answer = redact_pii(raw_answer)
    print(f"FINAL (REDACTED): {redacted_answer}")
    print(f"FINAL STOP REASON: {final_result.stop_reason}")
    pii_ok = (
        "[REDACTED_EMAIL]" in redacted_answer
        and "[REDACTED_PHONE]" in redacted_answer
        and "dana@example.com" not in redacted_answer
    )
    print(f"PII REDACTED: {pii_ok}")
    gates.append(("PII redacted from final answer", pii_ok))

    restored_agent = Agent(
        model=_model(offline, [{"type": "text", "text": "Restored session acknowledged."}]),
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        session_manager=new_session(),
        callback_handler=None,
    )
    restored_messages = len(restored_agent.messages)
    print(f"SESSION RESTORED ON NEW AGENT: {restored_messages} messages")
    gates.append(("session restored on new agent", restored_messages >= 2))
    gates.append(("final stop reason is end_turn", final_result.stop_reason == "end_turn"))
    print_metrics(final_result)
    metrics_ok = int(final_result.metrics.accumulated_usage.get("totalTokens", 0)) > 0
    gates.append(("metrics captured", metrics_ok))

    subheader("Release gate")
    for name, ok in gates:
        print(f"[{'PASS' if ok else 'FAIL'}] {name}")
    passed = sum(1 for _, ok in gates if ok)
    all_ok = passed == len(gates)
    print(f"RELEASE GATE: {'PASS' if all_ok else 'FAIL'} ({passed}/{len(gates)})")
    print(
        "Next steps for a real deployment: pin model IDs, add Bedrock Guardrails and "
        "authentication, export OpenTelemetry, deploy to AgentCore Runtime or Lambda, "
        "and run a broader eval suite in CI."
    )
    return {"passed": passed, "total": len(gates), "all_ok": all_ok, "gates": gates}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Run the Northstar Support Copilot capstone with the deterministic offline model."
    )
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Use the deterministic ScriptedModel (default and only supported capstone mode).",
    )
    parser.parse_args(argv)
    result = run(offline=True)
    return 0 if result["all_ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
