"""Week 3 lab: stateful, coordinated support.

Concepts: SnapshotSessionManager, long-term MemoryManager, agents as tools,
GraphBuilder workflow, and a human approval interrupt.
Run:

    uv run python -m labs.week3_memory_team --offline
    uv run python -m labs.week3_memory_team --live
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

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
    is_offline,
    lab_parser,
    make_live_model,
    subheader,
)
from labs.northstar import (
    SUPPORT_SYSTEM_PROMPT,
    ApprovalGateHook,
    search_faq,
)
from labs.scripted_model import ScriptedModel

SESSION_ID = "northstar-lab3-session"


def demo_sessions(offline: bool):
    subheader("A. Sessions: resume the same conversation in a new process")
    session_dir = ensure_demo_dir("week3_sessions", clean=True)

    def new_session_manager() -> SnapshotSessionManager:
        return SnapshotSessionManager(
            session_id=SESSION_ID,
            storage=LocalFileStorage(str(session_dir)),
        )

    first_model = (
        ScriptedModel(
            [
                {
                    "type": "text",
                    "text": "Noted: order NS-1042 belongs to Dana and is eligible for return.",
                }
            ]
        )
        if offline
        else make_live_model()
    )
    first_agent = Agent(
        model=first_model,
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        session_manager=new_session_manager(),
        callback_handler=None,
    )
    first_agent("Please note that order NS-1042 is Dana's order and she may return the shoes.")
    persisted_messages = len(first_agent.messages)

    # A brand-new Agent object restores messages and state from the same snapshot store.
    second_model = (
        ScriptedModel(
            [
                {
                    "type": "text",
                    "text": "You asked me to note that order NS-1042 is Dana's order and she may return the shoes.",
                }
            ]
        )
        if offline
        else make_live_model()
    )
    second_agent = Agent(
        model=second_model,
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        session_manager=new_session_manager(),
        callback_handler=None,
    )
    restored_before_call = len(second_agent.messages)
    result = second_agent("What did I ask you to note?")
    print(f"SESSION ID: {SESSION_ID}")
    print(f"FIRST AGENT MESSAGES: {persisted_messages}")
    print(f"NEW AGENT RESTORED BEFORE FIRST CALL: {restored_before_call}")
    print(f"RESTORED MESSAGE ROLES: {[m['role'] for m in second_agent.messages[:restored_before_call]]}")
    print(f"ANSWER: {str(result).strip()}")
    print(f"RESUMED HISTORY LENGTH AFTER CALL: {len(second_agent.messages)}")
    return restored_before_call


def demo_memory(offline: bool):
    subheader("B. Long-term memory: durable knowledge across sessions")
    memory_dir = ensure_demo_dir("week3_memory", clean=True)
    store = TestMemoryStore(name="preferences", path=str(memory_dir / "preferences.json"))

    async def write_memory() -> None:
        await store.add(
            "Dana prefers wide-fit trail shoes, email updates, and order number NS-1042."
        )

    asyncio.run(write_memory())
    matches = asyncio.run(store.search("wide-fit trail shoes email updates"))
    print(f"MEMORY SEARCH HITS: {len(matches)}")
    if matches:
        print(f"MEMORY HIT: {matches[0].content}")

    model = (
        ScriptedModel(
            [
                {
                    "type": "text",
                    "text": (
                        "I remember: you prefer wide-fit trail shoes and email updates, "
                        "and order NS-1042 is associated with your account."
                    ),
                }
            ]
        )
        if offline
        else make_live_model()
    )
    agent = Agent(
        model=model,
        system_prompt=SUPPORT_SYSTEM_PROMPT,
        memory_manager=MemoryManager(stores=[store]),
        callback_handler=None,
    )
    result = agent("What do you remember about my wide-fit trail shoes and email updates?")
    if offline and isinstance(model, ScriptedModel) and model.calls:
        injected = "<memory>" in json.dumps(model.calls[0]["messages"])
        print(f"MEMORY INJECTED INTO PROMPT: {injected}")
    print(f"ANSWER: {str(result).strip()}")
    print("NOTE: sessions replay one conversation; memory carries selected knowledge across them.")
    return len(matches)


def demo_agents_as_tools(offline: bool):
    subheader("C. Agents as tools: one coordinator, focused specialists")
    returns_model = (
        ScriptedModel(
            [
                {
                    "type": "text",
                    "text": (
                        "Returns specialist: the Ridgeline Trail Shoes are return-eligible "
                        "within 30 days of delivery with a receipt."
                    ),
                }
            ]
        )
        if offline
        else make_live_model()
    )
    billing_model = (
        ScriptedModel(
            [
                {
                    "type": "text",
                    "text": "Billing specialist: any refund above $100 requires human approval.",
                }
            ]
        )
        if offline
        else make_live_model()
    )
    returns_specialist = Agent(
        name="returns_specialist",
        description="Handles returns, exchanges, and return eligibility.",
        system_prompt="You are Northstar's returns specialist. Answer only return questions.",
        model=returns_model,
        tools=[search_faq],
        callback_handler=None,
    )
    billing_specialist = Agent(
        name="billing_specialist",
        description="Handles billing questions and refund policy.",
        system_prompt="You are Northstar's billing specialist. Answer only billing questions.",
        model=billing_model,
        callback_handler=None,
    )
    orchestrator_model = (
        ScriptedModel(
            [
                {
                    "type": "tool",
                    "calls": [
                        {
                            "name": "returns_specialist",
                            "input": {
                                "input": "Is order NS-1042 eligible for a return, and what is the window?"
                            },
                        }
                    ],
                },
                {
                    "type": "text",
                    "text": (
                        "The returns specialist confirms the Ridgeline Trail Shoes from "
                        "NS-1042 can be returned within 30 days of delivery with a receipt."
                    ),
                },
            ]
        )
        if offline
        else make_live_model()
    )
    orchestrator = Agent(
        system_prompt=(
            "Route return questions to returns_specialist and billing questions to "
            "billing_specialist. Combine the specialist's answer for the customer."
        ),
        tools=[returns_specialist, billing_specialist],
        model=orchestrator_model,
        callback_handler=None,
    )
    result = orchestrator("Can I return the trail shoes from order NS-1042?")
    print("ORCHESTRATOR TOOLS: billing_specialist, returns_specialist")
    print(f"SPECIALIST CALLS: {len(returns_specialist.messages) // 2} invocation(s) to returns_specialist")
    print(f"ANSWER: {str(result).strip()}")
    print("NOTE: each specialist has its own prompt, context, tools, and model choice.")
    return result


def demo_graph_approval(offline: bool):
    subheader("D. Graph + interrupt: approve a high-impact refund before it runs")
    intake = Agent(
        name="intake",
        system_prompt="Extract the customer, order, and requested action as one sentence.",
        model=ScriptedModel(
            [{"type": "text", "text": "Dana requests a $149.99 refund for order NS-1042."}]
        )
        if offline
        else make_live_model(),
        callback_handler=None,
    )
    policy = Agent(
        name="policy",
        system_prompt="Check return eligibility and refund policy.",
        model=ScriptedModel(
            [
                {
                    "type": "text",
                    "text": "The order is return-eligible; the $149.99 refund exceeds the $100 autonomous limit and needs human approval.",
                }
            ]
        )
        if offline
        else make_live_model(),
        callback_handler=None,
    )
    refund_action = Agent(
        name="refund_action",
        system_prompt="Prepare the approved refund confirmation for the customer.",
        model=ScriptedModel(
            [
                {
                    "type": "text",
                    "text": "Approved: the $149.99 refund for order NS-1042 will be processed within 5-7 business days.",
                }
            ]
        )
        if offline
        else make_live_model(),
        callback_handler=None,
    )

    gate = ApprovalGateHook(gated_node="refund_action")
    builder = GraphBuilder()
    builder.add_node(intake, "intake")
    builder.add_node(policy, "policy")
    builder.add_node(refund_action, "refund_action")
    builder.add_edge("intake", "policy")
    builder.add_edge("policy", "refund_action")
    builder.set_entry_point("intake")
    builder.set_node_timeout(45)
    builder.set_execution_timeout(180)
    builder.set_hook_providers([gate])
    graph = builder.build()

    result = graph("Dana wants to return her trail shoes from NS-1042 and get a $149.99 refund.")
    print(f"GRAPH STATUS AFTER FIRST CALL: {result.status.value}")
    print(f"PENDING INTERRUPTS: {len(result.interrupts or [])}")
    print(f"HANDOFFS LOGGED: {' -> '.join(gate.handoffs)}")

    rounds = 0
    while result.status == Status.INTERRUPTED and rounds < 3:
        rounds += 1
        responses = []
        for interrupt in result.interrupts or []:
            print(f"APPROVAL GATE: {interrupt.name} reason={interrupt.reason}")
            # Offline lab is non-interactive; a real UI would collect this from a person.
            print("HUMAN DECISION: y (auto-supplied for the non-interactive demo)")
            responses.append(
                {
                    "interruptResponse": {
                        "interruptId": interrupt.id,
                        "response": "y",
                    }
                }
            )
        result = graph(responses)

    print(f"GRAPH STATUS AFTER RESUME: {result.status.value}")
    print(f"EXECUTION ORDER: {' -> '.join(node.node_id for node in result.execution_order)}")
    print(f"GRAPH RESULT: {str(result).strip()}")
    return result.status


def run(offline: bool = True):
    header("LAB 3 — STATEFUL SUPPORT AND A COORDINATED TEAM")
    print("Goal: persist what matters, then coordinate specialists with explicit control.")
    print(f"Mode: {'OFFLINE ScriptedModel' if offline else 'LIVE model provider'}.")

    restored = demo_sessions(offline)
    memory_hits = demo_memory(offline)
    demo_agents_as_tools(offline)
    graph_status = demo_graph_approval(offline)

    subheader("Lab 3 summary")
    print(
        f"restored_messages={restored}; memory_hits={memory_hits}; "
        f"graph_status={getattr(graph_status, 'value', graph_status)}"
    )
    print("Next: Week 4 hardens safety, observability, evals, limits, and deployment.")
    return {
        "restored_messages": restored,
        "memory_hits": memory_hits,
        "graph_status": graph_status,
    }


def main(argv: list[str] | None = None) -> int:
    args = lab_parser(__doc__ or "Week 3 lab").parse_args(argv)
    run(offline=is_offline(args))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
