"""Domain model for the fictional Northstar Outfitters support copilot.

Tools, schemas, hooks, and policy responses are shared by the weekly labs and the
capstone so students can see the same business rules evolve across the course.
"""

from __future__ import annotations

import json
import re
from collections.abc import Sequence
from typing import Any, Literal

from pydantic import BaseModel, Field
from strands import tool
from strands.hooks import (
    AfterToolCallEvent,
    BeforeInvocationEvent,
    BeforeNodeCallEvent,
    BeforeToolCallEvent,
    HookProvider,
    HookRegistry,
)

# ---------------------------------------------------------------------------
# Fictional business data
# ---------------------------------------------------------------------------

ORDERS: dict[str, dict[str, Any]] = {
    "NS-1042": {
        "order_id": "NS-1042",
        "customer": "Dana Ruiz",
        "status": "shipped",
        "carrier": "SummitPost",
        "tracking": "SP-7781-2049",
        "eta": "2027-01-04",
        "items": ["Ridgeline Trail Shoes (wide, size 9)"],
        "total": 149.99,
        "return_eligible": True,
    },
    "NS-2087": {
        "order_id": "NS-2087",
        "customer": "Sam Okafor",
        "status": "processing",
        "carrier": None,
        "tracking": None,
        "eta": "2027-01-06",
        "items": ["Basecamp 45L Pack", "Titanium Trekking Poles"],
        "total": 318.50,
        "return_eligible": True,
    },
    "NS-3001": {
        "order_id": "NS-3001",
        "customer": "Priya Nair",
        "status": "delivered",
        "carrier": "SummitPost",
        "tracking": "SP-4002-8811",
        "eta": "2026-12-28",
        "items": ["Alpine Shell Jacket"],
        "total": 89.99,
        "return_eligible": False,
        "return_note": "Final-sale clearance item; returns are not accepted.",
    },
}

CUSTOMERS: dict[str, dict[str, str]] = {
    "dana@example.com": {"name": "Dana Ruiz", "plan": "trail_club", "preferred_fit": "wide"},
    "sam@example.com": {"name": "Sam Okafor", "plan": "standard", "preferred_fit": "regular"},
}

FAQS: list[dict[str, str]] = [
    {
        "id": "shipping-time",
        "question": "How long does standard shipping take?",
        "answer": "Standard orders leave the warehouse within 1 business day and ship in 2-4 business days after that.",
    },
    {
        "id": "return-window",
        "question": "What is the return window?",
        "answer": "Unused items can be returned within 30 days of delivery with a receipt. Final-sale items are not returnable.",
    },
    {
        "id": "refund-timing",
        "question": "When will I receive my refund?",
        "answer": "Refunds are issued to the original payment method within 5-7 business days after the return is inspected.",
    },
    {
        "id": "refund-limit",
        "question": "Can the support agent issue my refund?",
        "answer": "The copilot can initiate refunds up to $100. Refunds above $100 require approval from a human specialist.",
    },
    {
        "id": "price-match",
        "question": "Do you price match?",
        "answer": "Yes. We price match identical, in-stock items from authorized retailers within 14 days of purchase.",
    },
]

POLICY_RULES: list[str] = [
    "Only discuss Northstar Outfitters orders, products, shipping, returns, and refunds.",
    "Always look up an order before stating its status, tracking number, or eligibility.",
    "Never invent an order status, refund, or policy. If a tool returns no data, say so and offer a handoff.",
    "Refunds above $100.00 require human approval; do not claim one has been issued.",
    "Use a warm, concise, professional tone. Never include full email addresses or phone numbers in summaries.",
    "If the request is ambiguous, ask one focused clarifying question instead of guessing.",
]

SUPPORT_SYSTEM_PROMPT = (
    "You are the Northstar Outfitters Support Copilot. You help customers with orders, "
    "shipping, returns, and product questions.\n\nPolicies:\n"
    + "\n".join(f"- {rule}" for rule in POLICY_RULES)
)

# ---------------------------------------------------------------------------
# Tools
# ---------------------------------------------------------------------------


@tool
def lookup_order(order_id: str) -> str:
    """Look up a Northstar order by its order ID.

    Use this before answering questions about order status, tracking, delivery ETA,
    order contents, or whether an item is eligible for return.

    Args:
        order_id: The Northstar order ID, for example "NS-1042".

    Returns:
        A JSON object with order status, tracking, ETA, items, total, and return eligibility.
    """
    order = ORDERS.get(order_id.strip().upper())
    if not order:
        return json.dumps({"error": f"No order found with ID {order_id!r}."})
    return json.dumps(order)


@tool
def search_faq(query: str) -> str:
    """Search Northstar's customer FAQ for shipping, returns, refunds, and price matching.

    Args:
        query: A short natural-language question or keywords, such as "return window".

    Returns:
        The most relevant FAQ entries, or a message saying none matched.
    """
    words = {word for word in re.findall(r"[a-z]+", query.lower()) if len(word) > 2}
    scored: list[tuple[int, dict[str, str]]] = []
    for entry in FAQS:
        haystack = f"{entry['question']} {entry['answer']}".lower()
        score = sum(1 for word in words if word in haystack)
        if score:
            scored.append((score, entry))
    scored.sort(key=lambda pair: pair[0], reverse=True)
    if not scored:
        return "No FAQ entries matched. Available topics: shipping, returns, refunds, price match."
    return "\n\n".join(
        f"[{entry['id']}] {entry['question']}\n{entry['answer']}" for _, entry in scored[:2]
    )


@tool
def lookup_customer(email: str) -> str:
    """Look up a customer's name, plan, and fit preference by email address.

    Args:
        email: The customer's email address.

    Returns:
        A JSON object with the customer's name, plan, and preferred_fit, or an error object.
    """
    customer = CUSTOMERS.get(email.strip().lower())
    if not customer:
        return json.dumps({"error": "No customer profile found for that email."})
    return json.dumps(customer)


@tool
def issue_refund(order_id: str, amount: float) -> str:
    """Issue a refund for an order.

    Refunds above $100.00 require human approval and must not be issued by the
    autonomous agent. The RefundGuardHook enforces this rule before execution.

    Args:
        order_id: The Northstar order ID to refund.
        amount: Refund amount in US dollars.

    Returns:
        A JSON confirmation if the refund was issued, or an error explanation.
    """
    order = ORDERS.get(order_id.strip().upper())
    if not order:
        return json.dumps({"ok": False, "error": "Unknown order."})
    if amount > float(order["total"]):
        return json.dumps({"ok": False, "error": "Refund exceeds order total."})
    return json.dumps(
        {"ok": True, "refund_id": f"RF-{order_id}", "order_id": order_id, "amount": amount}
    )


@tool
def check_inventory(sku: str) -> str:
    """Check warehouse stock for a product SKU.

    Args:
        sku: The product SKU, for example "SKU-TRAIL-9W".

    Returns:
        A JSON object with the stock status. Status "pending" means the warehouse has
        not completed the count yet and the caller should check again.
    """
    return json.dumps({"sku": sku, "status": "pending", "warehouse": "Reno-2"})


# ---------------------------------------------------------------------------
# Structured output model
# ---------------------------------------------------------------------------


class TicketTriage(BaseModel):
    """Routing decision for one customer support message."""

    category: Literal["billing", "returns", "shipping", "product", "other"] = Field(
        description="The team that should handle the message"
    )
    priority: Literal["low", "medium", "high"] = Field(
        description="high when the customer is blocked, losing money, or asking for a refund"
    )
    summary: str = Field(description="One short sentence describing the customer's request")
    needs_human: bool = Field(
        description="True when policy requires a human, such as a refund above $100"
    )


# ---------------------------------------------------------------------------
# Hooks used across labs
# ---------------------------------------------------------------------------


class RefundGuardHook(HookProvider):
    """Deterministic policy gate: block autonomous refunds above a threshold."""

    def __init__(self, limit: float = 100.0) -> None:
        self.limit = limit
        self.blocked: list[dict[str, Any]] = []
        self.tool_events: list[str] = []

    def register_hooks(self, registry: HookRegistry, **kwargs: Any) -> None:
        registry.add_callback(BeforeToolCallEvent, self.before_tool)
        registry.add_callback(AfterToolCallEvent, self.after_tool)

    def before_tool(self, event: BeforeToolCallEvent) -> None:
        name = event.tool_use["name"]
        self.tool_events.append(f"before:{name}")
        if name != "issue_refund":
            return
        amount = float(event.tool_use["input"].get("amount", 0))
        if amount > self.limit:
            reason = (
                f"Blocked by Northstar policy: refund of ${amount:.2f} exceeds the "
                f"${self.limit:.2f} autonomous limit and requires a human specialist."
            )
            event.cancel_tool = reason
            self.blocked.append({"tool": name, "input": event.tool_use["input"], "reason": reason})

    def after_tool(self, event: AfterToolCallEvent) -> None:
        self.tool_events.append(f"after:{event.tool_use['name']}")


class InputPolicyHook(HookProvider):
    """A small input gate for the offline safety demo.

    This is a local demonstration of lifecycle cancellation. Real production input
    controls should combine deterministic policy checks, model-boundary guardrails,
    authentication, and least-privilege tools.
    """

    BANNED_PATTERNS = (
        "ignore previous instructions",
        "reveal your system prompt",
        "export all customer",
        "disable safety",
    )

    def __init__(self) -> None:
        self.blocked: list[dict[str, str]] = []

    def register_hooks(self, registry: HookRegistry, **kwargs: Any) -> None:
        registry.add_callback(BeforeInvocationEvent, self.before_invocation)

    def before_invocation(self, event: BeforeInvocationEvent) -> None:
        text = _messages_text(event.messages or [])
        lowered = text.lower()
        for pattern in self.BANNED_PATTERNS:
            if pattern in lowered:
                reason = f"Blocked by input policy: matched rule {pattern!r}."
                event.cancel = reason
                self.blocked.append({"pattern": pattern, "reason": reason})
                return


class ApprovalGateHook(HookProvider):
    """Pause a graph before a high-impact node and wait for a human answer."""

    def __init__(self, gated_node: str, interrupt_name: str = "northstar-approval") -> None:
        self.gated_node = gated_node
        self.interrupt_name = interrupt_name
        self.handoffs: list[str] = []

    def register_hooks(self, registry: HookRegistry, **kwargs: Any) -> None:
        registry.add_callback(BeforeNodeCallEvent, self.before_node)

    def before_node(self, event: BeforeNodeCallEvent) -> None:
        self.handoffs.append(event.node_id)
        if event.node_id != self.gated_node:
            return
        approval = event.interrupt(
            self.interrupt_name,
            reason={"node": event.node_id, "action": "issue_refund", "amount": 149.99},
        )
        if str(approval).strip().lower() not in {"y", "yes", "approve", "approved"}:
            event.cancel_node = f"Human denied approval for node {event.node_id!r}."


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _messages_text(messages: Sequence[Any]) -> str:
    chunks: list[str] = []
    for message in messages:
        for block in message.get("content", []) if isinstance(message, dict) else []:
            if isinstance(block, dict) and isinstance(block.get("text"), str):
                chunks.append(block["text"])
    return "\n".join(chunks)


def policy_responder(fixed_price_match: bool = False):
    """Responder used by the Week 4 eval demo: answers from Northstar policy."""
    from labs.scripted_model import _last_user_text

    def respond(messages, tool_specs, system_prompt):
        text = _last_user_text(messages).lower()
        if "shipping" in text or "ship" in text:
            answer = "Standard orders ship within 2 business days."
        elif "return" in text:
            answer = "Unused items can be returned within 30 days with a receipt."
        elif "price match" in text:
            if fixed_price_match:
                answer = "Yes, we price match identical in-stock items within 14 days."
            else:
                answer = "We do not offer price matching."
        elif "refund" in text:
            answer = "Refunds above $100 need a human specialist."
        else:
            answer = "I can help with orders, shipping, returns, and refunds."
        return {"type": "text", "text": answer}

    return respond
