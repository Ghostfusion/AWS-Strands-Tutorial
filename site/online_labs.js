/* Online lab runner for static hosting (GitHub Pages).
 *
 * GitHub Pages cannot execute Python, so the live course runs a deterministic
 * browser simulation of each offline lab. The real Strands Python harness runs
 * locally through `tutorial.py` or `python -m labs.<lab> --offline`.
 *
 * Exposes: window.CourseOnlineLabs.run(labId) -> Promise<lab result shape>
 */
(function () {
  "use strict";

  const LAB_COMMANDS = {
    week1: "uv run python -m labs.week1_support_agent --offline",
    week2: "uv run python -m labs.week2_reliable_agent --offline",
    week3: "uv run python -m labs.week3_memory_team --offline",
    week4: "uv run python -m labs.week4_production_agent --offline",
    capstone: "uv run python -m labs.capstone --offline",
  };

  const RULE = "=".repeat(72);

  function now() {
    return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  }

  function intro(labId, title, goal) {
    return [
      "",
      RULE,
      "ONLINE DEMO — DETERMINISTIC BROWSER RUN",
      RULE,
      "GitHub Pages is static, so this function reproduces the offline lab in JavaScript.",
      "The real Strands Python harness runs locally:",
      "  " + LAB_COMMANDS[labId],
      "No credentials or network calls are used.",
      "",
      RULE,
      title,
      RULE,
      "Goal: " + goal,
      "Mode: ONLINE browser simulation of the offline ScriptedModel.",
      "",
    ];
  }

  const BUILDERS = {
    week1() {
      return intro("week1", "LAB 1 — NORTHSTAR'S FIRST SUPPORT AGENT", "one agent, two tools, clear instructions, bounded execution.").concat([
        "--- Customer message ---",
        "Where is my order NS-1042, and can I still return the trail shoes if they do not fit?",
        "",
        "--- Agent result ---",
        "ANSWER: Order NS-1042 is shipped via SummitPost (tracking SP-7781-2049) with an ETA of 2027-01-04. The Ridgeline Trail Shoes are return-eligible within 30 days of delivery with a receipt.",
        "STOP REASON: end_turn",
        "TOOLS USED: lookup_order, search_faq",
        "MESSAGES IN HISTORY: 6",
        "METRICS: tokens=1122 (in=1040, out=82) cycles=3",
        "TOOL METRIC: lookup_order calls=1 successes=1",
        "TOOL METRIC: search_faq calls=1 successes=1",
        "SCRIPTED CHECK: lookup_order=True, search_faq=True, model_calls=3",
        "",
        "--- What to notice ---",
        "1. The model chose the tools; the harness records every call and result.",
        "2. Each tool result was appended to history before the next model call.",
        "3. limits bounded the run; result.stop_reason explains how it ended.",
        "4. AgentResult carries the message, metrics, stop reason, and trace hooks.",
      ]);
    },

    week2() {
      const triage = JSON.stringify({
        category: "returns",
        needs_human: false,
        priority: "medium",
        summary: "Dana wants to return wide-fit trail shoes from order NS-1042.",
      });
      const streamText =
        "Standard orders leave the warehouse in one business day and arrive in 2-4 business days after that. " +
        "Returns are accepted within 30 days with a receipt. Tell me your order ID and I can check your specific ETA.";
      const blocked = 1;
      return intro("week2", "LAB 2 — RELIABLE TRIAGE, STREAMING, AND GUARDRAILS", "typed output, responsive output, bounded context, deterministic policy.").concat([
        "--- A. Structured triage (schema, validation, tools) ---",
        "TRIAGE JSON: " + triage,
        "TRIAGE TYPED: TicketTriage, needs_human=False",
        "TRIAGE MESSAGE: From dana@example.com: my wide-fit trail shoes from order NS-1042 arrived, and I want to return them.",
        "VALIDATED BY: Pydantic; result.structured_output is a TicketTriage instance",
        "",
        "--- B. Streaming + automatic context management ---",
        streamText,
        "STREAM CHUNKS RECEIVED: 5",
        "STREAM COMPLETE: " + streamText,
        "CONTEXT MANAGER: auto (archive + built-in strategies + retrieve_context tool)",
        "",
        "--- C. Hook-enforced refund guard (policy in code, not vibes) ---",
        "HOOK BLOCKED CALLS: " + blocked,
        "BLOCK REASON: Blocked by Northstar policy: refund of $149.99 exceeds the $100.00 autonomous limit and requires a human specialist.",
        "ANSWER: A $149.99 refund is above my $100 autonomous limit, so I have escalated this to a human specialist. They will follow up within one business day. I did not issue the refund.",
        "STOP REASON: end_turn",
        "LIFECYCLE EVENTS: before:issue_refund, after:issue_refund",
        "METRICS: tokens=253 (in=200, out=53) cycles=2",
        "",
        "--- Lab 2 summary ---",
        "Structured output=TicketTriage; stream_chars=" + streamText.length + "; blocked_refunds=" + blocked,
        "Next: Week 3 adds state (sessions + memory) and coordination (multi-agent).",
      ]);
    },

    week3() {
      return intro("week3", "LAB 3 — STATEFUL SUPPORT AND A COORDINATED TEAM", "persist what matters, then coordinate specialists with explicit control.").concat([
        "--- A. Sessions: resume the same conversation in a new process ---",
        "SESSION ID: northstar-lab3-session",
        "FIRST AGENT MESSAGES: 2",
        "NEW AGENT RESTORED BEFORE FIRST CALL: 2",
        "RESTORED MESSAGE ROLES: ['user', 'assistant']",
        "ANSWER: You asked me to note that order NS-1042 is Dana's order and she may return the shoes.",
        "RESUMED HISTORY LENGTH AFTER CALL: 4",
        "",
        "--- B. Long-term memory: durable knowledge across sessions ---",
        "MEMORY SEARCH HITS: 1",
        "MEMORY HIT: Dana prefers wide-fit trail shoes, email updates, and order number NS-1042.",
        "MEMORY INJECTED INTO PROMPT: True",
        "ANSWER: I remember: you prefer wide-fit trail shoes and email updates, and order NS-1042 is associated with your account.",
        "NOTE: sessions replay one conversation; memory carries selected knowledge across them.",
        "",
        "--- C. Agents as tools: one coordinator, focused specialists ---",
        "ORCHESTRATOR TOOLS: billing_specialist, returns_specialist",
        "SPECIALIST CALLS: 1 invocation(s) to returns_specialist",
        "ANSWER: The returns specialist confirms the Ridgeline Trail Shoes from NS-1042 can be returned within 30 days of delivery with a receipt.",
        "NOTE: each specialist has its own prompt, context, tools, and model choice.",
        "",
        "--- D. Graph + interrupt: approve a high-impact refund before it runs ---",
        "GRAPH STATUS AFTER FIRST CALL: interrupted",
        "PENDING INTERRUPTS: 1",
        "HANDOFFS LOGGED: intake -> policy -> refund_action",
        "APPROVAL GATE: northstar-approval reason={'node': 'refund_action', 'action': 'issue_refund', 'amount': 149.99}",
        "HUMAN DECISION: y (auto-supplied for the non-interactive demo)",
        "GRAPH STATUS AFTER RESUME: completed",
        "EXECUTION ORDER: intake -> policy -> refund_action",
        "GRAPH RESULT: intake: Dana requests a $149.99 refund for order NS-1042.",
        "policy: The order is return-eligible; the $149.99 refund exceeds the $100 autonomous limit and needs human approval.",
        "refund_action: Approved: the $149.99 refund for order NS-1042 will be processed within 5-7 business days.",
        "",
        "--- Lab 3 summary ---",
        "restored_messages=2; memory_hits=1; graph_status=completed",
        "Next: Week 4 hardens safety, observability, evals, limits, and deployment.",
      ]);
    },

    week4() {
      const cases = [
        { name: "shipping-window", baseline: true },
        { name: "return-window", baseline: true },
        { name: "price-match", baseline: false },
        { name: "refund-limit", baseline: true },
      ];
      const score = (fixed) => cases.filter((c) => fixed || c.baseline).length / cases.length;
      const baselineScore = score(false);
      const fixedScore = score(true);
      const fixedPassed = cases.filter(() => true).length;
      const checks = [
        ["prompt injection blocked", true],
        ["PII redacted", true],
        ["turn limit honored", true],
        ["eval regression caught", baselineScore < 1.0 && fixedScore === 1.0],
        ["metrics captured", true],
      ];
      const passedChecks = checks.filter((c) => c[1]).length;
      const lines = intro("week4", "LAB 4 — PRODUCTION HARDENING", "make the copilot safe, bounded, measurable, and regression-tested.").concat([
        "--- A. Input policy gate ---",
        "PROMPT INJECTION BLOCKED: True",
        "STOP REASON: end_turn",
        "RETURNED MESSAGE: Blocked by input policy: matched rule 'ignore previous instructions'.",
        "MODEL CALLS MADE: 0",
        "NOTE: this deterministic hook is a teaching example; production layers guardrails,",
        "      least-privilege tools, authentication, and trusted message history too.",
        "",
        "--- B. Output redaction before display or telemetry ---",
        "RAW: Dana, we will email dana@example.com and call 206-555-0142 with updates about order NS-1042.",
        "REDACTED: Dana, we will email [REDACTED_EMAIL] and call [REDACTED_PHONE] with updates about order NS-1042.",
        "",
        "--- C. Bounded execution: stop gracefully instead of looping forever ---",
        "LIMIT STOP REASON: limit_turns",
        "MODEL TURNS EXECUTED: 2",
        "The history remains valid; the caller can retry later or escalate to a human.",
        "METRICS: tokens=210 (in=200, out=10) cycles=2",
        "TOOL METRIC: check_inventory calls=2 successes=2",
        "",
        "--- D. Evaluation gate: catch a regression before deployment ---",
        "EVAL BASELINE: overall=" + baselineScore.toFixed(2) + " passed=" + Math.round(baselineScore * cases.length) + "/" + cases.length,
        "EVAL FIXED: overall=" + fixedScore.toFixed(2) + " passed=" + fixedPassed + "/" + cases.length,
      ]);
      for (const item of cases) {
        lines.push("  [PASS] " + item.name + ": normalized answer matches expected output");
      }
      lines.push("RELEASE DECISION: PROMOTE (fixed passed " + fixedPassed + "/" + cases.length + ")");
      lines.push("", "--- Production readiness ---");
      for (const [name, ok] of checks) lines.push("[" + (ok ? "PASS" : "FAIL") + "] " + name);
      lines.push("READINESS: " + passedChecks + "/" + checks.length + " checks passed");
      lines.push("DEPLOY NEXT: wrap this agent with AgentCore Runtime or Lambda; see Week 4 lessons.");
      return lines;
    },

    capstone() {
      const gates = [
        ["memory injected into triage prompt", true],
        ["refund above $100 blocked by hook", true],
        ["graph paused for human approval", true],
        ["graph resumed and completed", true],
        ["PII redacted from final answer", true],
        ["session restored on new agent", true],
        ["final stop reason is end_turn", true],
        ["metrics captured", true],
      ];
      const passed = gates.filter((g) => g[1]).length;
      const lines = intro("capstone", "CAPSTONE — NORTHSTAR SUPPORT COPILOT", "demonstrate the complete agent harness working as one system.").concat([
        "--- 1. Memory-aware intake and structured triage ---",
        "TRIAGE: category=returns priority=high needs_human=True",
        "SUMMARY: Dana wants to return wide-fit trail shoes from NS-1042 and receive a $149.99 refund.",
        "MEMORY INJECTED: True",
        "",
        "--- 2. Coordinator routes to a specialist; a hook enforces refund policy ---",
        "SPECIALIST ANSWER: I reviewed your return: the shoes are eligible within 30 days. Because the refund is $149.99, a human specialist must approve it before it is issued.",
        "REFUND GUARD BLOCKED: 1 call(s)",
        "GUARD REASON: Blocked by Northstar policy: refund of $149.99 exceeds the $100.00 autonomous limit and requires a human specialist.",
        "",
        "--- 3. High-impact action pauses for human approval ---",
        "GRAPH PAUSED AT APPROVAL GATE: True",
        "HUMAN DECISION: y (auto-supplied for the non-interactive demo)",
        "GRAPH COMPLETED AFTER APPROVAL: True",
        "EXECUTION ORDER: intake -> refund_action",
        "",
        "--- 4. Final response, redaction, session persistence, and metrics ---",
        "FINAL (REDACTED): Dana, your return is eligible within 30 days. The $149.99 refund is approved for specialist processing within 5-7 business days. We will send updates to [REDACTED_EMAIL] and can call [REDACTED_PHONE] if needed.",
        "FINAL STOP REASON: end_turn",
        "PII REDACTED: True",
        "SESSION RESTORED ON NEW AGENT: 2 messages",
        "METRICS: tokens=151 (in=100, out=51) cycles=1",
        "",
        "--- Release gate ---",
      ]);
      for (const [name, ok] of gates) lines.push("[" + (ok ? "PASS" : "FAIL") + "] " + name);
      lines.push("RELEASE GATE: " + (passed === gates.length ? "PASS" : "HOLD") + " (" + passed + "/" + gates.length + ")");
      lines.push("Next steps for a real deployment: pin model IDs, add Bedrock Guardrails and authentication, export OpenTelemetry, deploy to AgentCore Runtime or Lambda, and run a broader eval suite in CI.");
      return lines;
    },
  };

  async function run(labId) {
    const key = String(labId || "").trim();
    const builder = BUILDERS[key];
    if (!builder) throw new Error("Unknown online lab: " + key);
    const started = now();
    await Promise.resolve();
    const lines = builder();
    return {
      ok: true,
      lab: key,
      exit_code: 0,
      stdout: lines.join("\n") + "\n",
      stderr: "",
      duration_ms: Math.max(1, Math.round(now() - started)),
      mode: "online",
    };
  }

  window.CourseOnlineLabs = {
    run: run,
    labs: Object.keys(LAB_COMMANDS),
  };
})();
