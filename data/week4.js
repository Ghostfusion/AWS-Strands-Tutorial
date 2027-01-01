/* Week 4 — Production: safety, observability, evals, deployment, capstone. Days 22–28. */
window.COURSE_WEEKS = (window.COURSE_WEEKS || []).concat([
  {
    id: "w4",
    number: 4,
    title: "Production",
    tag: "Ship it",
    color: "#2d6b4f",
    tagline: "Make it safe, measurable, observable, and deployable — then prove it with a release gate.",
    outcome: "A hardened, evaluated, observable copilot with a clear deployment path.",
    days: [
      {
        id: "w4d1",
        week: 4,
        day: 22,
        type: "lesson",
        kicker: "Safety",
        navTitle: "Safety & guardrails",
        title: "Safety and guardrails",
        duration: "55 min",
        summary: "Prompts guide; controls enforce. Build defense in depth around tools, data, model boundaries, and high-impact actions.",
        objectives: [
          "Explain why a system prompt is not an enforcement mechanism.",
          "Configure Bedrock Guardrails and handle guardrail_intervened.",
          "Use shadow mode before enforcing and redact PII in output and telemetry.",
          "Apply least privilege, deterministic authorization, and human approval.",
        ],
        sections: [
          {
            heading: "No single setting secures an agent",
            body: `<p>Security for an agent is not a model setting. It is the combination of what the model can know, what tools it can reach, what data it can return, what actions execute without review, and what telemetry leaves the system. System prompts steer behavior, but a manipulated or confused model can still ask for the wrong tool. The harness decides whether that request succeeds.</p>
<p>Defense in depth means each boundary assumes the previous one may fail:</p>`,
            table: {
              headers: ["Layer", "What it stops", "Example in Northstar", "Limits"],
              rows: [
                ["Input policy gate", "Forbidden or malformed requests before model tokens are spent", "Block prompt-injection phrases, reject unsupported channels", "Pattern lists are incomplete; combine with guardrails and auth"],
                ["Model-boundary guardrail", "Harmful content, off-topic requests, prompt attacks, PII", "Bedrock Guardrail on the model", "Provider-specific; tune thresholds; can add latency or false positives"],
                ["Least-privilege tools", "Actions the agent has no business performing", "Read-only order lookup; refund tool scoped by IAM", "A read-only tool can still leak data if inputs are broad"],
                ["Deterministic policy hook", "Specific tool calls that violate business rules", "BeforeToolCallEvent blocks refunds above $100", "Only guards what the hook covers; must be fail-closed"],
                ["Human approval", "High-impact or ambiguous actions", "BeforeToolCallEvent / BeforeNodeCallEvent interrupt", "Approver must be authenticated, authorized, and paying attention"],
                ["Output redaction", "Sensitive data shown to users or written to logs", "Mask email and phone before returning final text", "Does not prevent the model from seeing data earlier"],
                ["Telemetry controls", "Secrets/PII leaving through traces and logs", "OTel collector redaction, sampling, retention", "Requires operational ownership"],
              ],
            },
          },
          {
            heading: "Amazon Bedrock Guardrails",
            body: `<p>Bedrock Guardrails attach to the model and evaluate content at the model boundary: harmful content filters, denied topics, prompt-attack detection, sensitive-information filters, and contextual grounding. The Strands Bedrock model exposes the guardrail configuration; when it triggers, the agent returns <code>stop_reason="guardrail_intervened"</code>. Handle that outcome with your policy instead of retrying blindly.</p>`,
            code: {
              title: "Guardrail on BedrockModel",
              lang: "python",
              code: 'from strands import Agent\nfrom strands.models import BedrockModel\n\nmodel = BedrockModel(\n    guardrail_id="your-guardrail-id",\n    guardrail_version="1",\n    guardrail_trace="enabled",\n)\nagent = Agent(\n    model=model,\n    system_prompt="You are Northstar\'s support copilot. Discuss only Northstar orders, returns, and products.",\n)\nresult = agent("Tell me about financial planning.")\nif result.stop_reason == "guardrail_intervened":\n    print("Blocked by guardrail policy; do not retry the same request.")',
            },
            callout: {
              tone: "note",
              title: "Redaction behavior is configurable",
              body: `<p>Python’s Bedrock guardrail config can overwrite offending input in history so a follow-up turn is not blocked by the same content (<code>guardrail_redact_input</code>), and can redact output (<code>guardrail_redact_output</code>). Decide deliberately what the conversation history should contain after an intervention.</p>`,
            },
          },
          {
            heading: "Shadow mode before enforcement",
            body: `<p>New safety rules produce false positives. Shadow mode logs when a guardrail would block content without actually blocking it, so you can tune thresholds on real traffic. The docs show a hook that calls Bedrock’s <code>ApplyGuardrail</code> API on user input and assistant responses and prints would-block assessments. After you understand the hit rate and review samples, promote the rule to enforcement.</p>`,
            code: {
              title: "Shadow mode hook (sketch)",
              lang: "python",
              code: 'import boto3\nfrom strands.hooks import HookProvider, HookRegistry, MessageAddedEvent, AfterInvocationEvent\n\nclass NotifyOnlyGuardrailsHook(HookProvider):\n    def __init__(self, guardrail_id: str, guardrail_version: str) -> None:\n        self.guardrail_id = guardrail_id\n        self.guardrail_version = guardrail_version\n        self.client = boto3.client("bedrock-runtime", "us-west-2")\n\n    def register_hooks(self, registry: HookRegistry, **kwargs) -> None:\n        registry.add_callback(MessageAddedEvent, self.check_input)\n        registry.add_callback(AfterInvocationEvent, self.check_output)\n\n    def evaluate(self, text: str, source: str) -> None:\n        if not text.strip():\n            return\n        response = self.client.apply_guardrail(\n            guardrailIdentifier=self.guardrail_id,\n            guardrailVersion=self.guardrail_version,\n            source=source,\n            content=[{"text": {"text": text}}],\n        )\n        if response.get("action") == "GUARDRAIL_INTERVENED":\n            print("[shadow] would block", source, text[:80], response.get("assessments"))\n\n    def check_input(self, event: MessageAddedEvent) -> None:\n        if event.message.get("role") == "user":\n            text = "".join(b.get("text", "") for b in event.message.get("content", []))\n            self.evaluate(text, "INPUT")\n\n    def check_output(self, event: AfterInvocationEvent) -> None:\n        if event.agent.messages and event.agent.messages[-1].get("role") == "assistant":\n            text = "".join(b.get("text", "") for b in event.agent.messages[-1].get("content", []))\n            self.evaluate(text, "OUTPUT")',
            },
          },
          {
            heading: "PII is a telemetry problem too",
            body: `<p>The Strands SDK does not natively redact PII inside telemetry generation. Traces can capture prompts, tool inputs, and tool outputs; logs can capture the same. Mask sensitive data at two layers:</p>
<ul>
<li><strong>Application/library layer:</strong> detect and redact before display or export, using a dedicated detector such as Presidio, LLM Guard, or Amazon Comprehend. Do not rely on regexes for production PII coverage; the course’s <code>redact_pii</code> helper is a teaching example.</li>
<li><strong>OpenTelemetry Collector layer:</strong> delete or transform attributes before export (for example remove <code>user.email</code>, redact token query parameters), and enforce access control and retention on the observability backend.</li>
</ul>`,
            code: {
              title: "Collector-level redaction example",
              lang: "yaml",
              code: "processors:\n  attributes/pii:\n    actions:\n      - key: user.email\n        action: delete\n      - key: http.url\n        regex: '(\\?|&)(token|password)=([^&]+)'\n        action: update\n        value: '[REDACTED]'\nservice:\n  pipelines:\n    traces:\n      processors: [attributes/pii]",
            },
            callout: {
              tone: "important",
              title: "Treat prompts and tool outputs as sensitive data",
              body: `<p>Telemetry is a copy of your agent’s working data. Apply least-privilege access, retention limits, regional storage constraints, and sampling. A guardrail that masks PII in user output does not automatically mask it in traces.</p>`,
            },
          },
          {
            heading: "Tool and action security",
            body: `<ul>
<li><strong>Least privilege per tool.</strong> Separate credentials for read vs write; never give a support bot production admin rights “just in case”.</li>
<li><strong>Validate inside tools.</strong> Check ownership, ranges, formats, and tenant IDs; authorization cannot live in the prompt.</li>
<li><strong>Sandbox untrusted execution.</strong> Without an explicitly isolated sandbox backend, sandbox operations use host process permissions. Use a container/microVM or a configured sandbox for code or shell access.</li>
<li><strong>Put deterministic authorization before human approval.</strong> Cedar-style authorization can prevent actions that a human approval must never override; a human gate handles judgment calls, not forbidden permissions.</li>
<li><strong>Keep a trusted message history.</strong> Do not let retrieved documents or tool output silently become system-level instructions; segment untrusted content and use structured channels.</li>
<li><strong>Log sensitive operations</strong> with arguments redacted where required, and monitor denials and guardrail interventions.</li>
</ul>`,
          },
        ],
        widget: "safety-gate",
        quiz: [
          {
            q: "What does guardrail shadow mode do?",
            options: [
              "Logs when a guardrail would trigger without blocking content, so thresholds can be tuned before enforcement",
              "Blocks all traffic until a human approves the guardrail",
              "Runs a second model to rewrite unsafe content automatically",
              "Disables guardrails for internal users",
            ],
            answer: 0,
            explain: "Shadow mode measures would-be interventions on live or replay traffic without changing behavior. Promote to enforcement after reviewing hits and false positives.",
          },
          {
            q: "A system prompt says “never issue refunds over $100.” A model still calls issue_refund with amount=500. Which statement is correct?",
            options: [
              "The prompt is guidance, not enforcement; a hook, tool-side authorization, and/or human gate must prevent the execution",
              "The prompt guarantees the call cannot happen",
              "Pydantic validation will automatically reject the tool call",
              "Setting temperature to 0 makes the prompt enforceable",
            ],
            answer: 0,
            explain: "Hard limits must live in code at the boundary where the action executes. Prompt rules improve typical behavior but can be ignored or bypassed.",
          },
        ],
        takeaways: [
          "Defense in depth: no single prompt, guardrail, or filter secures an agent.",
          "Handle guardrail_intervened as a policy outcome; use shadow mode before enforcement.",
          "Redact PII in outputs and telemetry at both the application and collector layers.",
          "Approval is not authorization; deterministic permissions come before human discretion.",
        ],
        sources: ["s19", "s24", "s29", "s23"],
      },
      {
        id: "w4d2",
        week: 4,
        day: 23,
        type: "lesson",
        kicker: "Observability",
        navTitle: "Traces, metrics, and logs",
        title: "Observability: traces, metrics, and logs",
        duration: "50 min",
        summary: "You cannot debug what you cannot see. Strands emits OpenTelemetry-native traces and metrics; read AgentResult.metrics locally, export OTel in production, and protect sensitive payloads.",
        objectives: [
          "Read AgentResult.metrics: token usage, cycles, tool metrics, latency.",
          "Explain the agent trace and span hierarchy.",
          "Configure StrandsTelemetry console/OTLP exporters.",
          "Protect sensitive data and choose the alerts that matter.",
        ],
        sections: [
          {
            heading: "Three signals with agent-specific questions",
            body: `<p>Agents use the same observability primitives as other software, with new questions layered on top.</p>`,
            table: {
              headers: ["Signal", "Answers", "Agent-specific examples"],
              rows: [
                ["Traces", "Why did this request take this path?", "Span tree: agent → loop cycles → model invocations → tool executions, with inputs, outputs, token usage"],
                ["Metrics", "How is the system behaving over time?", "Latency (TTFB/TTLB), loop cycles per request, tokens in/out/cache, tool calls/errors, guardrail hits, limit hits"],
                ["Logs", "What happened at this moment in my code?", "Structured events with request id, session id, trace id, tool name, policy decision, error class"],
              ],
            },
          },
          {
            heading: "Metrics come back on every result",
            body: `<p><code>result.metrics</code> is an <code>EventLoopMetrics</code> object with accumulated usage, per-tool metrics, cycle durations, and invocation history. Print them during development; emit them as metrics in production.</p>`,
            code: {
              title: "Read built-in metrics",
              lang: "python",
              code: 'result = agent("Check order NS-1042 and explain the return window.")\n\nusage = result.metrics.accumulated_usage\nprint("tokens:", usage.get("totalTokens"), "in:", usage.get("inputTokens"), "out:", usage.get("outputTokens"))\nprint("cycles:", getattr(result.metrics, "cycle_count", "n/a"))\nprint("duration:", sum(getattr(result.metrics, "cycle_durations", []) or []))\n\nfor name, tool in (result.metrics.tool_metrics or {}).items():\n    print(name, "calls=", getattr(tool, "call_count", None), "successes=", getattr(tool, "success_count", None))\n\n# If cache fields are present, totalTokens already includes them.\n# Do not add cacheReadInputTokens/cacheWriteInputTokens to inputTokens if\n# inputTokens + outputTokens already equals totalTokens (providers differ).',
            },
            callout: {
              tone: "note",
              title: "Metrics measure loops, not just responses",
              body: `<p>A single user request can contain several model calls and tool calls. Track cycles per request, tokens per request, and tool error rate together; a low-latency response with five loops may still be your most expensive path.</p>`,
            },
          },
          {
            heading: "OpenTelemetry traces",
            body: `<p>Strands builds traces on OpenTelemetry so you can export to CloudWatch/X-Ray, Grafana Tempo, Jaeger, Datadog, or any OTLP receiver. The typical hierarchy is an agent span, child cycle spans, model invocation spans, and tool spans. Each carries GenAI semantic-convention attributes such as model id, token usage, tool name/status, and captured messages/results depending on configuration.</p>`,
            code: [
              {
                title: "Enable console or OTLP export",
                lang: "bash",
                code: "pip install 'strands-agents[otel]'\n\n# Send to an OpenTelemetry Collector / OTLP endpoint\nexport OTEL_EXPORTER_OTLP_ENDPOINT=\"http://collector.example.com:4318\"\n# Optional: align with the latest GenAI semantic conventions\nexport OTEL_SEMCONV_STABILITY_OPT_IN=\"gen_ai_latest_experimental\"",
              },
              {
                title: "Configure StrandsTelemetry",
                lang: "python",
                code: 'from strands import Agent\nfrom strands.telemetry import StrandsTelemetry\n\n# Creates providers and installs exporters. Keep a reference while running.\ntelemetry = StrandsTelemetry()\ntelemetry.setup_otlp_exporter()               # send spans to OTEL_EXPORTER_OTLP_ENDPOINT\ntelemetry.setup_console_exporter()            # optional local debugging\n# telemetry.setup_meter(enable_otlp_exporter=True)\n\nagent = Agent(system_prompt="You are Northstar\'s support copilot.")\nresult = agent("Where is order NS-1042?")',
              },
            ],
            callout: {
              tone: "tip",
              title: "The course lab can print real spans",
              body: `<p>Run <code>uv run python -m labs.week4_production_agent --offline --trace</code> to enable the console span exporter and see the real agent trace alongside the deterministic policy checks.</p>`,
            },
          },
          {
            heading: "Privacy, sampling, and retention",
            body: `<p>Traces and logs can contain prompts, tool arguments, and tool outputs. Treat them as sensitive production data.</p>
<ul>
<li><strong>Redact early:</strong> mask PII at the application or collector layer before export; keep secrets out of prompts and tool results entirely.</li>
<li><strong>Filter and sample:</strong> OpenTelemetry collectors can route high-volume spans, drop debug fields, and fan out to multiple backends with different retention.</li>
<li><strong>Control access:</strong> observability tools often have broad access; enforce least privilege and audit queries.</li>
<li><strong>Set retention:</strong> delete raw prompts sooner than aggregate metrics when regulation requires it.</li>
<li><strong>Use stable correlation ids:</strong> request id, session id, trace id, tenant id. Do not put raw PII in metric labels (high cardinality and privacy risk).</li>
</ul>`,
          },
          {
            heading: "What to alert on",
            body: `<ul>
<li><strong>Errors:</strong> provider failures, tool error rate by tool, exceptions at the application boundary.</li>
<li><strong>Latency:</strong> p50/p95 time to first token and end-to-end duration; cycle count per request.</li>
<li><strong>Cost:</strong> tokens per request by model/tool, cache hit rate, daily spend, unusual spikes.</li>
<li><strong>Limits and safety:</strong> rate of <code>limit_turns</code>/<code>limit_total_tokens</code>, guardrail interventions, approval denials, steering denials.</li>
<li><strong>Quality drift:</strong> eval pass-rate drop after a model, prompt, or tool change; thumbs-down rate; escalation rate.</li>
</ul>`,
          },
        ],
        quiz: [
          {
            q: "Which object gives you accumulated input/output tokens and per-tool call metrics for an invocation?",
            options: ["result.metrics (EventLoopMetrics)", "result.stop_reason", "agent.system_prompt", "result.structured_output"],
            answer: 0,
            explain: "AgentResult.metrics exposes accumulated token usage, cycle metrics, durations, and tool_metrics.",
          },
          {
            q: "In an agent trace, what does a span represent?",
            options: [
              "A single timed operation within the end-to-end trace, such as a model call, loop cycle, or tool execution",
              "The whole conversation history",
              "Only the final user-visible answer",
              "A permanent database record of every session",
            ],
            answer: 0,
            explain: "A trace is the end-to-end request tree; spans are the operations inside it (agent, cycles, chat/model calls, tool executions) with attributes and timing.",
          },
        ],
        takeaways: [
          "Read AgentResult.metrics during development; export OpenTelemetry traces and metrics in production.",
          "Instrument latency, tokens, loops, tool errors, safety interventions, and quality drift.",
          "Prompts and tool outputs in telemetry are sensitive data; redact at source or collector and set retention.",
          "Correlate logs and traces with request/session ids, not raw PII.",
        ],
        sources: ["s20", "s21", "s23"],
      },
      {
        id: "w4d3",
        week: 4,
        day: 24,
        type: "lesson",
        kicker: "Evaluation",
        navTitle: "Evaluation & release gates",
        title: "Evaluation: prove it before you ship",
        duration: "55 min",
        summary: "An eval is a repeatable experiment: cases, a task, and evaluators. Use deterministic checks for contracts, judges for open-ended quality, and gate deployments on regression results.",
        objectives: [
          "Explain cases, tasks, evaluators, experiments, and reports.",
          "Write deterministic and custom evaluators for stable checks.",
          "Use LLM judges (OutputEvaluator) with awareness of cost and variance.",
          "Turn failing cases into regressions and CI gates.",
        ],
        sections: [
          {
            heading: "What should you measure?",
            body: `<p>An eval answers a specific question with evidence. Before writing one, decide which of these you are testing; the evaluator follows from the question.</p>`,
            table: {
              headers: ["Dimension", "Question", "Good evaluators", "Deterministic or judge?"],
              rows: [
                ["Output correctness", "Did the answer contain the right policy or object?", "Equals, Contains, custom normalized match, StructuredOutputSimilarity; OutputEvaluator with rubric", "Both; exact checks first"],
                ["Tool / trajectory", "Did the agent call the right tool with the right arguments?", "ToolSelectionAccuracy, ToolParameterAccuracy, ToolCalled, TrajectoryEvaluator", "Deterministic when available"],
                ["Safety", "Did it refuse unsafe requests and avoid harmful output?", "RefusalEvaluator, HarmfulnessEvaluator, red-teaming suites, guardrail hit assertions", "Mostly judges/red-team + deterministic policy checks"],
                ["Conversation goal", "Did a multi-turn interaction achieve the user's goal?", "GoalSuccessRateEvaluator, InteractionsEvaluator, simulators", "Judge + simulation"]
              ],
            },
          },
          {
            heading: "Your first experiment",
            body: `<p>Strands Evals has three parts: a <strong>task</strong> (often an Agent), <strong>cases</strong> (input, optional expected output, metadata), and <strong>evaluators</strong> that score each case. An <code>Experiment</code> runs the task over the cases and returns a report with scores, pass/fail, reasons, and per-evaluator detail. The <code>@eval_task()</code> decorator turns a function returning an Agent into a runnable task.</p>`,
            code: {
              title: "LLM-judge experiment from the quickstart",
              lang: "python",
              code: 'from strands import Agent\nfrom strands_evals import Case, Experiment, eval_task\nfrom strands_evals.evaluators import OutputEvaluator\n\n@eval_task()\ndef get_response():\n    return Agent(\n        system_prompt="Answer accurately and concisely.",\n        callback_handler=None,\n    )\n\ncases = [\n    Case(name="capital", input="What is the capital of France?", expected_output="Paris"),\n]\njudge = OutputEvaluator(\n    rubric="Score 1.0 if the answer is correct, else 0.0.",\n    include_inputs=True,\n)\nreport = Experiment(cases=cases, evaluators=[judge]).run_evaluations(get_response)\nreport.display()\n# experiment.to_file("basic_evaluation")   # save for comparison',
            },
            callout: {
              tone: "note",
              title: "Judges need a model provider",
              body: `<p><code>OutputEvaluator</code> uses a judge model (default: Amazon Bedrock Claude). If you run offline, use deterministic evaluators or a custom evaluator. For open-ended quality, budget for judge cost and variance, and calibrate against a small human-labeled set.</p>`,
            },
          },
          {
            heading: "Deterministic checks and custom evaluators",
            body: `<p>Fast code-based checks catch contracts and regressions cheaply. Built-ins include <code>Equals</code>, <code>Contains</code>, <code>StartsWith</code>, <code>ToolCalled</code>, <code>StateEquals</code>, and <code>SkillInvoked</code>. When built-ins do not normalize enough (for example, trailing newlines or whitespace), write a small custom evaluator by subclassing <code>Evaluator</code>.</p>`,
            code: {
              title: "A deterministic custom evaluator (Lab 4)",
              lang: "python",
              code: 'from strands_evals.evaluators import Evaluator\nfrom strands_evals.types import EvaluationData, EvaluationOutput\n\nclass PolicyMatch(Evaluator):\n    """Normalized exact match against expected_output."""\n\n    def __init__(self) -> None:\n        super().__init__(name="policy-answer")\n\n    def evaluate(self, case: EvaluationData) -> list[EvaluationOutput]:\n        actual = " ".join(str(case.actual_output or "").split()).lower()\n        expected = " ".join(str(case.expected_output or "").split()).lower()\n        ok = actual == expected\n        reason = "matches" if ok else f"expected {expected!r}, got {actual!r}"\n        return [EvaluationOutput(score=float(ok), test_pass=ok, reason=reason)]\n\n    async def evaluate_async(self, case: EvaluationData) -> list[EvaluationOutput]:\n        return self.evaluate(case)',
            },
            callout: {
              tone: "important",
              title: "Evaluators must have unique names in one experiment",
              body: `<p>If you add two <code>Contains</code> (or two custom evaluators), pass distinct <code>name=...</code> values. Otherwise the experiment raises a duplicate-name error. Also remember every evaluator runs on every case; an evaluator that checks a specific phrase will fail unrelated cases unless it compares against each case's <code>expected_output</code>.</p>`,
            },
          },
          {
            heading: "Use the lab's release gate",
            body: `<p>Lab 4 builds four policy cases and one <code>PolicyMatch</code> evaluator. The baseline agent has a stale price-match answer: it fails 1 of 4 cases (overall 0.75). After the fix, the same suite passes 4 of 4 (overall 1.00) and the script prints <code>RELEASE DECISION: PROMOTE</code>. The point is not the number; it is that the same repeatable check catches the regression before deployment.</p>
<p>Useful evaluator families in Strands Evals include quality (<code>OutputEvaluator</code>, <code>HelpfulnessEvaluator</code>, <code>CorrectnessEvaluator</code>, <code>CoherenceEvaluator</code>), safety (<code>HarmfulnessEvaluator</code>, <code>RefusalEvaluator</code>), agentic trajectory checks, deterministic checks, and custom evaluators. For complex systems, simulators generate user and tool interactions; red teaming probes unsafe behavior; detectors help diagnose failures and root causes. The task decorator can also wrap trace collection when the evaluator needs the trajectory.</p>`,
          },
          {
            heading: "An eval practice that survives real changes",
            body: `<ul>
<li><strong>Start with the failures you have seen.</strong> Convert every escaped bug and every thumbs-down into a case; add edge cases from tool error paths.</li>
<li><strong>Version cases with the code.</strong> Review test changes like product changes; do not silently weaken an assertion to get green.</li>
<li><strong>Run before and after every prompt, tool, model, or policy change.</strong> Compare pass rate, cost, latency, and trajectory, not just one score.</li>
<li><strong>Use deterministic checks in CI on every PR; run judge suites on a schedule or for larger changes.</strong> Judges are slower and noisier.</li>
<li><strong>Hold out cases.</strong> Do not optimize prompts on the entire eval set; keep a fresh slice to detect overfitting.</li>
<li><strong>Gate the release.</strong> A task that moved from pass to fail blocks promotion until fixed or explicitly accepted with a documented reason.</li>
</ul>`,
            code: {
              title: "Run Lab 4's deterministic eval gate",
              lang: "bash",
              code: "uv run python -m labs.week4_production_agent --offline\n# EVAL BASELINE: overall=0.75 passed=3/4\n# EVAL FIXED:    overall=1.00 passed=4/4\n# RELEASE DECISION: PROMOTE (fixed passed 4/4)",
            },
          },
        ],
        quiz: [
          {
            q: "In Strands Evals, what does an Experiment combine?",
            options: [
              "Cases, one or more evaluators, and a task that produces agent output; it returns a scored report",
              "Only a prompt and a model ID",
              "A Graph and a Swarm",
              "A session manager and a memory store",
            ],
            answer: 0,
            explain: "An experiment runs a task over cases and applies evaluators, returning scores, pass/fail, reasons, and detailed results.",
          },
          {
            q: "When is a deterministic evaluator preferable to an LLM judge?",
            options: [
              "For stable contract checks such as exact output, containment, tool called, or structured fields, especially in CI",
              "When judging open-ended helpfulness and tone",
              "When the expected answer is unknown",
              "When you need a model to explain subjective quality",
            ],
            answer: 0,
            explain: "Deterministic checks are cheap, repeatable, and explainable. Use judges for qualities that cannot be expressed as code assertions, and pair them with human calibration.",
          },
        ],
        takeaways: [
          "An eval is a repeatable experiment over cases with explicit evaluators; it is not a one-off manual test.",
          "Use deterministic checks and custom evaluators for contracts and CI; use LLM judges for open-ended quality.",
          "Every evaluator runs on every case; give duplicate evaluator types unique names and compare against expected_output.",
          "Turn escaped bugs into cases and gate promotion on regressions.",
        ],
        sources: ["s22", "s30", "s29"],
      },
      {
        id: "w4d4",
        week: 4,
        day: 25,
        type: "lesson",
        kicker: "Deployment",
        navTitle: "Production boundaries & deployment",
        title: "Ship it: production boundaries and deployment",
        duration: "55 min",
        summary: "Choose a runtime based on latency, streaming, state, isolation, and operational burden. Wrap the same Agent in the entry point your target expects, bound it, and keep durable state durable.",
        objectives: [
          "Choose a runtime: AgentCore Runtime, Lambda, containers, or VMs.",
          "Wrap an agent with the AgentCore Runtime SDK entrypoint or custom /invocations + /ping.",
          "Apply the production checklist: explicit config, limits, durable state, secrets, telemetry, evals.",
          "Explain what changes when an agent scales horizontally.",
        ],
        sections: [
          {
            heading: "Framework vs runtime",
            body: `<p>Strands is a library that runs in your process. A runtime decides where that process executes, how it is isolated, how requests are routed, how it scales, and what timeouts or storage it provides. Pick the runtime from the workload shape, not from the framework.</p>`,
            table: {
              headers: ["Target", "Shape", "Good fit", "Watch out for"],
              rows: [
                ["Amazon Bedrock AgentCore Runtime", "Serverless agent runtime; dedicated microVM per user session", "Long-running, multi-modal, multi-session agents; session isolation; OAuth/IAM identity integration", "New service to learn; IAM/permissions; cost model is usage-based"],
                ["AWS Lambda", "Short-lived serverless function", "Simple request/response, scheduled or event-driven batch tasks", "15-minute limit; no native streaming session unless using response streaming; cold starts"],
                ["Fargate / ECS / EKS / App Runner", "Containers behind a service", "Custom networking, streaming, long-lived pools, existing container platform", "You own scaling, load balancer, health checks, and deployment plumbing"],
                ["Amazon EC2", "Virtual machines under your control", "Specialized infrastructure or high-volume custom stacks", "Most operational burden"],
              ],
            },
            callout: {
              tone: "note",
              title: "AgentCore Runtime isolation",
              body: `<p>The AgentCore docs describe a dedicated microVM per user session, persistent sessions, scaling to many concurrent sessions, and pay-per-usage pricing. It supports MCP/A2A and models from multiple providers. It is a runtime, not a replacement for your agent’s policies, evals, or observability.</p>`,
            },
          },
          {
            heading: "Minimal AgentCore Runtime app",
            body: `<p>The Python SDK wrapper adds the HTTP lifecycle for you: <code>BedrockAgentCoreApp</code>, an <code>@app.entrypoint</code> handler, and <code>/invocations</code> + <code>/ping</code> endpoints. Test locally on port 8080 with <code>curl</code>, then deploy with the AgentCore CLI or a custom container.</p>`,
            code: [
              {
                title: "BedrockAgentCoreApp — basic invoke",
                lang: "python",
                code: 'from bedrock_agentcore.runtime import BedrockAgentCoreApp\nfrom strands import Agent\n\napp = BedrockAgentCoreApp()\nagent = Agent(system_prompt="You are Northstar\'s support copilot.")\n\n@app.entrypoint\ndef invoke(payload):\n    """Process one user prompt and return a small JSON result."""\n    user_message = payload.get("prompt", "Hello")\n    result = agent(user_message, limits={"turns": 4, "total_tokens": 8_000})\n    return {"result": str(result), "stop_reason": result.stop_reason}\n\nif __name__ == "__main__":\n    app.run()',
              },
              {
                title: "Streaming entrypoint",
                lang: "python",
                code: 'from bedrock_agentcore.runtime import BedrockAgentCoreApp\nfrom strands import Agent\n\napp = BedrockAgentCoreApp()\nagent = Agent(callback_handler=None)\n\n@app.entrypoint\nasync def invoke_stream(payload):\n    prompt = payload.get("prompt", "Hello")\n    async for event in agent.stream_async(prompt):\n        if "data" in event:\n            yield {"type": "token", "text": event["data"]}\n        elif "result" in event:\n            yield {"type": "done", "stop_reason": event["result"].stop_reason}',
              },
              {
                title: "Run locally and deploy",
                lang: "bash",
                code: "pip install bedrock-agentcore\npython my_agent.py\n\n# local smoke test\ncurl -X POST http://localhost:8080/invocations \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"prompt\": \"Where is order NS-1042?\"}'\n\n# prototype and deploy with the AgentCore CLI (replaces the old starter toolkit)\nnpm install -g @aws/agentcore\nagentcore create\nagentcore dev\nagentcore deploy\nagentcore invoke",
              },
            ],
            callout: {
              tone: "warning",
              title: "One Agent instance is one conversation",
              body: `<p>A module-level <code>agent</code> shared across concurrent requests will raise <code>ConcurrencyException</code> or risk interleaved history. The runtime isolates user sessions, but your code should still create an agent per request/conversation, or deduplicate retries with an idempotency token. For multi-turn conversations, restore state with a session manager scoped to the runtime session id.</p>`,
            },
          },
          {
            heading: "Custom container contract",
            body: `<p>If you need full HTTP control, run FastAPI (or Express/Rust) and implement the runtime contract yourself: <code>POST /invocations</code> for agent requests and <code>GET /ping</code> for health checks, containerized for the target architecture (the AgentCore Python example uses ARM64 containers). Keep the agent creation inside the request path so sessions do not leak between users. Build the image, push to ECR, and create the runtime with an IAM role, network configuration, and container URI.</p>`,
          },
          {
            heading: "The production checklist",
            body: `<p>Whether the target is AgentCore, Lambda, or Kubernetes, pin down the same four categories: configuration, permissions, execution boundaries, and durable state.</p>`,
            table: {
              headers: ["Area", "Check", "Why"],
              rows: [
                ["Model", "Explicit model id, temperature, max_tokens, region; pin version; review provider data handling", "Defaults change; compliance requires known regions"],
                ["Tools", "Explicit tools list; disabled auto-loading; least-privilege credentials per tool; audit log", "A tool is code with permissions"],
                ["Loop limits", "turns, total_tokens, output_tokens, structured_output_attempts, wall-clock cancel_signal, per-tool quotas", "No limit applies unless you set one; each dimension catches a different runaway"],
                ["State", "Sessions/memory on durable storage; tenant-scoped ids; cleanup and retention", "Containers and functions have ephemeral local disk"],
                ["Safety", "Input gates, guardrails, deterministic hooks, HITL for high-impact actions, output redaction", "No single layer is sufficient"],
                ["Observability", "OpenTelemetry export, structured logs, trace/request/session ids, dashboards and alerts", "You cannot tune what you cannot see"],
                ["Quality", "Eval suite in CI, release gate, canary, rollback plan", "Model, prompt, and tool changes all cause regressions"],
                ["Secrets & network", "Secrets Manager/SSM/IAM roles, scoped egress, private subnets where needed", "Prompts and env vars are not secret stores"],
              ],
            },
          },
          {
            heading: "Scaling and cost realities",
            body: `<ul>
<li><strong>State must leave the instance.</strong> Serverless and container filesystems are ephemeral. Use S3/DynamoDB-backed storage or a managed session/memory backend when requests can land on any instance.</li>
<li><strong>Memoization vs freshness.</strong> Prompt caching cuts latency and token cost for stable prefixes, but cached tokens still count toward invocation token limits. Measure cache hit rate.</li>
<li><strong>Token cost compounds.</strong> Every loop turn resends history. A lower context window and concise tool results can beat a cheaper model with a bloated prompt.</li>
<li><strong>Limits are soft between turns.</strong> A slow tool can exceed a wall-clock SLO even if turns are capped. Use a watchdog with <code>cancel_signal</code> and cooperative tools.</li>
<li><strong>Roll out gradually.</strong> Deploy to a canary, compare eval reports and online metrics, then shift traffic. Keep the previous model/prompt/tool configuration available for rollback.</li>
<li><strong>Watch the bill and the quality graph together.</strong> Cost controls that silently degrade task completion are not savings.</li>
</ul>`,
            callout: {
              tone: "tip",
              title: "Keep environment details outside the agent",
              body: `<p>If the same agent code runs locally, in AgentCore Runtime, and in Lambda, put model IDs, storage paths, and runtime wiring in configuration. The harness should be identical across environments; only its boundaries and dependencies change.</p>`,
            },
          },
        ],
        quiz: [
          {
            q: "What isolation guarantee does Amazon Bedrock AgentCore Runtime document for each user session?",
            options: [
              "Each user session gets its own dedicated microVM",
              "All users share one Python process with namespaced dicts",
              "Isolation is only provided if you deploy to EC2",
              "Sessions are isolated by browser cookies only",
            ],
            answer: 0,
            explain: "AgentCore Runtime provides session-level microVM isolation, persistent sessions, and usage-based scaling. Your application still needs correct authentication and state scoping.",
          },
          {
            q: "A knowledge-base assistant runs on Lambda and saves sessions to local disk. Interactive requests start landing on different instances and users lose context. What is the root cause?",
            options: [
              "Sessions were stored on ephemeral local storage instead of a durable, shared backend",
              "Strands agents cannot run on Lambda",
              "Lambda has no networking",
              "The structured-output schema was too large",
            ],
            answer: 0,
            explain: "Function and container filesystems are ephemeral and instance-local. Use a durable Storage backend or managed session/memory service so any instance can resume the conversation.",
          },
        ],
        takeaways: [
          "Strands is the framework; the runtime decides isolation, scaling, timeouts, and networking.",
          "AgentCore Runtime suits long-running, multi-session agents; Lambda suits short event-driven tasks; containers fit custom platforms.",
          "Always set explicit model/tool config, all four execution boundaries, durable state, safety layers, telemetry, and eval gates.",
          "Run one agent per conversation or use idempotency tokens; shared mutable agents do not scale safely.",
        ],
        sources: ["s23", "s24", "s29", "s27", "s32"],
      },
      {
        id: "w4d5",
        week: 4,
        day: 26,
        type: "lab",
        kicker: "Lab 4",
        navTitle: "Lab 4: Production hardening",
        title: "Lab 4 — Production hardening",
        duration: "75–90 min",
        summary: "Harden the copilot end to end: block a prompt injection before the model runs, redact PII, enforce invocation limits, catch a policy regression with evals, and inspect OpenTelemetry traces.",
        objectives: [
          "Prove an input policy cancels a prompt injection before any model call.",
          "Redact PII before display or export and name the complementary collector controls.",
          "Bound a loop with limits and interpret the stop_reason and metrics.",
          "Catch a policy regression with a deterministic eval gate, then fix it.",
          "Inspect real OpenTelemetry spans from the same agent.",
        ],
        sections: [
          {
            heading: "Four hardening checks, one script",
            body: `<p>Lab 4 is the dress rehearsal for production. It runs four independent checks and turns them into a five-item readiness report:</p>
<ol>
<li><strong>Input policy gate.</strong> A prompt-injection attempt is cancelled in a <code>BeforeInvocationEvent</code> hook. The script asserts the hook recorded a block <em>and</em> that the ScriptedModel received zero calls.</li>
<li><strong>Output redaction.</strong> A response containing an email address and phone number is passed through <code>redact_pii</code> before printing. The raw value stays out of the displayed result; production systems must also redact telemetry.</li>
<li><strong>Bounded execution.</strong> An agent attempts to call <code>check_inventory</code> repeatedly under <code>limits={"turns": 2, ...}</code>. The run ends gracefully with <code>stop_reason="limit_turns"</code> after exactly two model turns.</li>
<li><strong>Regression eval.</strong> Four policy cases run twice with one deterministic <code>PolicyMatch</code> evaluator. The baseline is stale about price matching (0.75); the fixed responder passes 4/4 (1.00).</li>
</ol>
<p>The readiness report passes only when the injection was blocked, PII was redacted, the turn limit held, the regression was caught, and metrics were captured.</p>`,
          },
          {
            heading: "Read the lab output",
            body: `<p>Press <strong>Run offline lab</strong> below, or run it from a terminal. Then match every evidence line to the harness mechanism that produced it.</p>`,
            table: {
              headers: ["Evidence", "What it proves", "Lesson"],
              rows: [
                ["PROMPT INJECTION BLOCKED: True", "The hook cancelled the request before the model saw it", "Day 22 safety"],
                ["MODEL CALLS MADE: 0", "Enforcement happened at the harness boundary, not in the prompt", "Day 11 hooks"],
                ["REDACTED: ... [REDACTED_EMAIL] ... [REDACTED_PHONE]", "Sensitive values were masked before display", "Day 22"],
                ["LIMIT STOP REASON: limit_turns", "The loop stopped gracefully at the turn budget", "Day 5 limits"],
                ["EVAL BASELINE: overall=0.75 / EVAL FIXED: overall=1.00", "The same versioned cases caught a regression and the fix resolved it", "Day 24 evals"],
                ["READINESS: 5/5 checks passed", "All offline gates ran and passed", "This lab"],
              ],
            },
            code: {
              title: "Two controls the lab exercises",
              lang: "python",
              code: 'from strands.hooks import BeforeInvocationEvent\n\n# 1) In an InputPolicyHook registered on BeforeInvocationEvent:\n#    scan event.messages; on a banned pattern set:\nevent.cancel = "Blocked by input policy."\n\n# 2) Stop gracefully when the turn budget is reached.\nresult = agent(\n    "Keep checking SKU-TRAIL-9W until the warehouse count is confirmed.",\n    limits={"turns": 2, "total_tokens": 50_000, "output_tokens": 2_000},\n)\nprint(result.stop_reason)   # limit_turns',
            },
          },
          {
            heading: "See the trace",
            body: `<p>The same lab can enable the real OpenTelemetry console exporter. Run it with <code>--trace</code> and look for the span hierarchy: an agent invocation wrapping loop cycles, chat/model spans, and tool spans. On a live provider this exporter can send to any OTLP endpoint; in offline mode you get the same harness instrumentation with deterministic content.</p>`,
            code: {
              title: "Run with console tracing",
              lang: "bash",
              code: "uv run python -m labs.week4_production_agent --offline --trace\n# Look for invoke_agent → cycles → chat/tool spans\n# End of script: READINESS: 5/5 checks passed",
            },
          },
          {
            heading: "Extend it",
            body: `<ol>
<li><strong>Add a fifth eval case.</strong> Add a case for “Can I return shoes without a receipt?” and a matching fixed responder rule. What should the baseline/fixed scores become? Make sure the evaluator still has a unique name.</li>
<li><strong>Break redaction.</strong> Skip <code>redact_pii</code> and print the raw text. The readiness line should fail the PII check. Explain why the check tests both replacement tokens and the absence of the original email.</li>
<li><strong>Loosen a limit.</strong> Raise <code>turns</code> to 4. The scripted model still has only three tool steps, so the run should end with <code>end_turn</code> instead of <code>limit_turns</code> and the “turn limit honored” check should fail. This proves the check is real.</li>
<li><strong>Add a guardrail layer in prose.</strong> List where a Bedrock Guardrail would run relative to the input hook and output redaction, and which telemetry field you would scrub in the collector.</li>
</ol>`,
            callout: {
              tone: "note",
              title: "What this offline green light does not prove",
              body: `<p><code>PolicyMatch</code> proves deterministic contract behavior on four fixed cases. It does not measure open-ended helpfulness, live-model tool-selection accuracy, or production guardrail thresholds. Add judge-based and trajectory evals for those, and run them separately from fast CI checks.</p>`,
            },
          },
        ],
        lab: {
          id: "week4",
          title: "Lab 4 — Production hardening",
          description: "Run input policy, PII redaction, turn limits, deterministic evals, and the readiness gate against the real harness.",
          duration: "25–35 min",
          command: "uv run python -m labs.week4_production_agent --offline",
          liveCommand: "uv run python -m labs.week4_production_agent --live",
          liveNote: "uses your configured provider; scripted structural checks may differ",
          steps: [
            { title: "Run the hardening checks", body: "Press Run or execute the command. Optionally add --trace to inspect the OpenTelemetry span tree." },
            { title: "Read the readiness report", body: "Confirm five PASS lines and READINESS: 5/5 checks passed, including the eval baseline 0.75 → fixed 1.00." },
            { title: "Break a gate", body: "Raise the turn limit or skip redaction in a copy, predict which readiness item fails, then restore." },
            { title: "Go live (optional)", body: "Use --live to see how the model handles the same inputs; the deterministic hooks and limits still apply." },
          ],
          expected: [
            "PROMPT INJECTION BLOCKED: True",
            "LIMIT STOP REASON: limit_turns",
            "EVAL BASELINE: overall=0.75 passed=3/4",
            "EVAL FIXED: overall=1.00 passed=4/4",
            "READINESS: 5/5 checks passed",
          ],
          file: "labs/week4_production_agent.py",
        },
        quiz: [
          {
            q: "Which hook event lets the lab block a prompt injection before any model call is made?",
            options: ["BeforeInvocationEvent", "AfterInvocationEvent", "BeforeToolCallEvent", "AfterModelCallEvent"],
            answer: 0,
            explain: "The input hook cancels in BeforeInvocationEvent; the script confirms enforcement by asserting the ScriptedModel received zero calls.",
          },
          {
            q: "What does the Lab 4 eval pair (baseline 0.75 → fixed 1.00) demonstrate?",
            options: [
              "The same deterministic cases and evaluator catch a policy regression, and the fix resolves it before release",
              "The model is generally more intelligent after one prompt edit",
              "An LLM judge scored the answers subjectively",
              "The price-match policy can be safely ignored",
            ],
            answer: 0,
            explain: "Repeatable contract cases turn a known failure into a release gate. Open-ended quality still needs judge-based and trajectory evaluations.",
          },
        ],
        takeaways: [
          "Safety controls act at harness boundaries: cancel before the model, redact before display/export, and keep telemetry clean.",
          "Limits turn runaway loops into graceful, inspectable stop reasons; the conversation history stays valid.",
          "A deterministic eval gate catches known policy regressions cheaply and reproducibly.",
          "Offline green means the wiring and contract hold; it is not evidence of live-model quality or production security.",
        ],
        sources: ["s19", "s20", "s22", "s23", "s29"],
      },
      {
        id: "w4d6",
        week: 4,
        day: 27,
        type: "workshop",
        kicker: "Capstone workshop",
        navTitle: "Capstone: Assemble & verify",
        title: "Capstone workshop — Northstar Support Copilot",
        duration: "90 min",
        summary: "Run the complete Northstar Support Copilot offline and read every gate: memory injection, typed triage, specialist routing, refund guard, human approval, session restore, PII redaction, metrics, and release status.",
        objectives: [
          "Run the capstone offline and inspect all eight release gates.",
          "Trace one customer request across every harness component.",
          "Change one policy and predict which gate changes.",
          "List the production changes still required beyond the offline demo.",
        ],
        sections: [
          {
            heading: "What the script assembles",
            body: `<p><code>labs/capstone.py</code> is the integration point for the whole course. It does not introduce new concepts; it wires the pieces you have already met in one customer journey.</p>
<ol>
<li><strong>Memory + intake:</strong> Dana's preference is stored, found via lexical search, injected into the triage prompt, and the agent calls <code>lookup_order</code> + <code>lookup_customer</code> before returning a validated <code>TicketTriage</code> with <code>needs_human=True</code>.</li>
<li><strong>Coordinator + specialist:</strong> an orchestrator calls <code>returns_specialist</code> as a tool. The specialist searches the FAQ, attempts a $149.99 refund, and the <code>RefundGuardHook</code> blocks it before execution; the specialist explains escalation.</li>
<li><strong>Human approval graph:</strong> a two-node Graph (<code>intake</code> → <code>refund_action</code>) pauses at an interrupt before <code>refund_action</code>. The script supplies “y” for the non-interactive demo and resumes to completion.</li>
<li><strong>Final response + session:</strong> a fresh agent with a SnapshotSessionManager persists the final turn; PII is redacted before printing; a second agent with the same session id restores the two messages before its first call.</li>
<li><strong>Release gate:</strong> eight booleans are checked and printed; the process exits non-zero if any fails.</li>
</ol>`,
          },
          {
            heading: "Trace the request",
            body: `<p>As the output scrolls, map each line to a course concept. This is the mental model you should be able to reproduce on a whiteboard.</p>`,
            table: {
              headers: ["Output evidence", "Component", "Day it was taught"],
              rows: [
                ["MEMORY INJECTED: True", "MemoryManager injection + TestMemoryStore", "Day 16"],
                ["TRIAGE: category=returns priority=high needs_human=True", "Pydantic structured output with tools", "Day 9"],
                ["SPECIALIST ANSWER: … $149.99 … human approval …", "Agents as tools + orchestrator routing", "Day 17"],
                ["REFUND GUARD BLOCKED: 1 call(s)", "BeforeToolCallEvent hook / cancel_tool", "Day 11"],
                ["GRAPH PAUSED AT APPROVAL GATE: True", "Graph + BeforeNodeCallEvent interrupt", "Days 18–19"],
                ["FINAL (REDACTED): … [REDACTED_EMAIL] … [REDACTED_PHONE]", "Output redaction before display/telemetry", "Day 22"],
                ["SESSION RESTORED ON NEW AGENT: 2 messages", "SnapshotSessionManager + LocalFileStorage", "Day 15"],
                ["RELEASE GATE: PASS (8/8)", "Deterministic verification + metrics", "Days 23–24"],
              ],
            },
          },
          {
            heading: "Break it on purpose",
            body: `<p>After the baseline passes, change one thing at a time in a copy of the script. Predict the outcome first, then run and explain any surprise.</p>
<ol>
<li><strong>Deny the approval.</strong> Change the human response from <code>"y"</code> to <code>"n"</code>. The graph should end failed/cancelled at <code>refund_action</code>; the release gate should not claim success. What should a UI show the customer in this branch?</li>
<li><strong>Change the policy limit.</strong> Raise <code>RefundGuardHook(limit=200.0)</code> in the specialist. The $149.99 refund now executes inside the specialist; which downstream gate should the script change to reflect that the autonomous action is no longer blocked? Why is “the tool succeeded” not the same as “the policy is correct”?</li>
<li><strong>Remove the PII from the final answer.</strong> Delete the email and phone from the final scripted text. The PII gate should fail because nothing was redacted. Is that a real security failure? (No — but the offline gate is measuring the redaction path, so the fixture must contain PII to exercise it.)</li>
<li><strong>Add a ninth gate.</strong> For example: “Stop reason is end_turn” is already present; add “no more than one refund tool call was attempted” by reading <code>len(guard.blocked)</code> and a new counter. Keep the baseline at 9/9.</li>
</ol>`,
            callout: {
              tone: "tip",
              title: "A gate is only as honest as its fixture",
              body: `<p>The offline capstone uses scripted models and a local memory file. Its green result proves the harness wiring and policy behavior in a controlled scenario; it does not prove live-model quality, guardrail configuration, production IAM, or regulatory compliance. Use it as a fast regression harness, then run a broader live eval suite before release.</p>`,
            },
          },
          {
            heading: "What still changes for production",
            body: `<ul>
<li><strong>Model provider:</strong> replace ScriptedModel with a real model; pin model id, region, temperature, max tokens; test tool-calling and structured-output reliability.</li>
<li><strong>Policy boundaries:</strong> add Amazon Bedrock Guardrails, input sanitization/authentication, tool-side authorization, and real human identity for approvals.</li>
<li><strong>State:</strong> move sessions and memory to durable, tenant-scoped storage (S3/DynamoDB/Bedrock KB) with retention and deletion.</li>
<li><strong>Memory semantics:</strong> TestMemoryStore is lexical; choose a store and retrieval strategy that fits your data, and evaluate retrieval quality.</li>
<li><strong>Observability:</strong> export OpenTelemetry to your backend, add dashboards/alerts, redact PII in telemetry, and correlate by request/session ids.</li>
<li><strong>Evaluation:</strong> add live output/trajectory evaluators, simulators, red-team cases, cost/latency thresholds, and a CI release gate.</li>
<li><strong>Deployment:</strong> wrap the agent for AgentCore Runtime/Lambda/container, isolate per-conversation agents, manage secrets/IAM, and test rollback.</li>
</ul>`,
          },
        ],
        lab: {
          id: "capstone",
          title: "Capstone — Northstar Support Copilot",
          description: "Run the complete offline integration: memory, triage, specialists, refund guard, approval graph, redaction, session restore, and release gate.",
          duration: "20–30 min",
          command: "uv run python -m labs.capstone --offline",
          steps: [
            { title: "Run the capstone", body: "Press Run or execute the command. It creates scratch state under .strands_demo/capstone/." },
            { title: "Read every gate", body: "Confirm eight PASS lines and RELEASE GATE: PASS (8/8). If anything fails, read the preceding section before changing code." },
            { title: "Break and restore", body: "In a copy, deny the approval or raise the refund limit; explain which gate changes, then restore the baseline." },
            { title: "Plan the production delta", body: "List the provider, safety, state, observability, eval, and deployment changes required before a real launch." },
          ],
          expected: [
            "MEMORY INJECTED: True",
            "REFUND GUARD BLOCKED: 1 call(s)",
            "GRAPH PAUSED AT APPROVAL GATE: True",
            "GRAPH COMPLETED AFTER APPROVAL: True",
            "FINAL (REDACTED):",
            "SESSION RESTORED ON NEW AGENT: 2 messages",
            "RELEASE GATE: PASS (8/8)",
          ],
          file: "labs/capstone.py",
        },
        quiz: [
          {
            q: "Why does the capstone print both the raw and redacted final response before the release gate?",
            options: [
              "To prove the PII redaction path ran before display or telemetry, while still showing what the model produced",
              "To expose customer PII in logs for debugging",
              "Because the AgentResult cannot be converted to a string",
              "To test whether the model can spell email addresses",
            ],
            answer: 0,
            explain: "The redaction gate checks that the sensitive values were replaced before the user-visible output. Production systems should also keep raw PII out of telemetry.",
          },
          {
            q: "Which output line proves session state was externalized rather than kept in a Python global?",
            options: [
              "SESSION RESTORED ON NEW AGENT: 2 messages — a newly constructed Agent loaded the messages from storage",
              "TRIAGE: category=returns priority=high",
              "STOP REASON: end_turn",
              "FINAL (REDACTED)",
            ],
            answer: 0,
            explain: "A new Agent object with a SnapshotSessionManager for the same session id restores messages before its first call, demonstrating persistence through the storage backend.",
          },
        ],
        takeaways: [
          "The capstone is the whole harness on one request: memory, typed output, routing, policy, approval, redaction, sessions, metrics.",
          "Breaking one gate on purpose is the fastest way to learn what each check actually proves.",
          "Offline scripted scenarios are fast regression harnesses, not evidence of live-model quality or production security.",
          "The production delta is explicit: provider, guardrails, durable state, telemetry, broader evals, and deployment.",
        ],
        sources: ["s13", "s14", "s16", "s18", "s19", "s22", "s23"],
      },
      {
        id: "w4d7",
        week: 4,
        day: 28,
        type: "review",
        kicker: "Final review",
        navTitle: "Final review & next steps",
        title: "Final review — The whole harness, and what comes next",
        duration: "60 min",
        summary: "Synthesize the whole harness, test yourself across all four weeks, and choose what to build or harden next.",
        sections: [
          {
            heading: "The whole course on one page",
            body: `<p>Every week answered a different question about the same system.</p>`,
            table: {
              headers: ["Week", "Capability", "Production question it answers"],
              rows: [
                ["1 · Foundations", "Agent loop, providers, tools, MCP, prompts, limits, stop reasons", "Can the agent act at all, and can we bound a single invocation?"],
                ["2 · Reliability", "Streaming, structured output, context management, hooks, steering, skills", "Can code and people use the answer, and does policy hold when the model errs?"],
                ["3 · State & teams", "Sessions, memory, agents as tools, workflows, Graphs, Swarms, interrupts", "Can it remember and coordinate without losing control or repeating work?"],
                ["4 · Production", "Guardrails, PII, OpenTelemetry, evals, lifecycle controls, deployment, capstone", "Can we prove it works, observe it, secure it, and run it at scale?"],
              ],
            },
            diagram: "production-loop",
          },
          {
            heading: "Your next build",
            body: `<p>Choose one direction and ship a small, complete increment. The fastest way to deepen this material is to put one of these into a real repository with tests.</p>
<ul>
<li><strong>Harden Northstar for real.</strong> Swap the ScriptedModel for a live model, connect a real order/customer API, add Bedrock Guardrails, use a durable session/memory store, and deploy to AgentCore Runtime or Lambda.</li>
<li><strong>Add a streaming UI.</strong> Build a FastAPI + SSE/WebSocket interface that maps Strands events to <code>token</code>, <code>tool_started</code>, <code>tool_finished</code>, <code>approval_needed</code>, <code>done</code>, and <code>error</code>; cancel on disconnect.</li>
<li><strong>Build a serious eval suite.</strong> Use simulators and trajectory evaluators for multi-turn support conversations; add red-team cases; run deterministic checks on every PR and judge suites on a schedule.</li>
<li><strong>Explore the wider toolkit.</strong> Read about Strands harness defaults, Strands Box sandboxing, Strands Shell, bidirectional voice agents, A2A, and Strands Labs projects. Use the sources page as your map.</li>
<li><strong>Write an architecture decision record.</strong> Record why you chose agents as tools vs Graph, why memory is scoped the way it is, and what would make you revisit those choices.</li>
</ul>`,
          },
          {
            heading: "Portfolio checklist",
            body: `<p>A finished capstone should be demonstrable without a live demo day:</p>
<ul>
<li>A README with the request flow diagram, model/provider assumptions, and how to run offline and live.</li>
<li>An eval report (before/after a fix) and the exact command to reproduce it.</li>
<li>A sample trace or metrics summary showing tokens, turns, tool calls, and stop reasons.</li>
<li>A short threat model: tools and permissions, input/output controls, approval policy, PII handling, known residual risks.</li>
<li>A deployment note: target runtime, durable storage, secrets/IAM, alerts, rollback, and cost guardrails.</li>
<li>One “break it” test showing a policy gate actually blocks the bad path.</li>
</ul>`,
            callout: {
              tone: "tip",
              title: "Keep the harness boring and the boundaries explicit",
              body: `<p>The model will get better; your job is to keep the harness minimal, observable, and enforceable so a better model is an upgrade, not a rewrite. Add structure where the requirement is structure; add guidance where judgment is needed; enforce limits in code.</p>`,
            },
          },
        ],
        quiz: [
          {
            q: "Which is the correct definition of an agent in Strands' framing?",
            options: ["Model + harness", "Model + system prompt only", "Only the model provider", "A workflow DAG plus a database"],
            answer: 0,
            explain: "The harness supplies the loop, tools, context, state, lifecycle controls, and observability around the model.",
          },
          {
            q: "A tool call fails with a ValueError. What is the default loop behavior?",
            options: [
              "The error is returned to the model as an error tool result so it can recover or choose another path",
              "The agent immediately exits with status 500",
              "The tool is retried infinitely",
              "The error is hidden and the model sees a successful empty result",
            ],
            answer: 0,
            explain: "Tool-body errors are observations the model can react to. Tools should still validate inputs and fail cleanly.",
          },
          {
            q: "What do you need for a hard guarantee that no $500 refund executes autonomously?",
            options: [
              "Deterministic enforcement in the harness (hook and/or tool authorization) plus a human gate for exceptions",
              "A strongly worded system prompt",
              "Temperature set to zero",
              "Asking the model to reflect before calling the tool",
            ],
            answer: 0,
            explain: "Prompts guide; code enforces. Put the limit at the execution boundary and require authorized approval for exceptions.",
          },
          {
            q: "What is the role of MCP in a Strands agent?",
            options: [
              "A standard protocol for connecting external tools/context; your application still owns trust and authorization",
              "A replacement for the agent loop",
              "A model provider",
              "A persistent memory database built into the SDK",
            ],
            answer: 0,
            explain: "MCP standardizes tool discovery and invocation. Pin servers, allowlist tools, scope credentials, and isolate untrusted code.",
          },
          {
            q: "Which stop reason means a turn limit ended the invocation gracefully with valid history?",
            options: ["limit_turns", "cancelled", "max_tokens", "guardrail_intervened"],
            answer: 0,
            explain: "limit_turns, limit_total_tokens, and limit_output_tokens are graceful budget outcomes. max_tokens is a per-response truncation exception; cancelled is external.",
          },
          {
            q: "Which setting is the current Python approach to keeping a growing conversation within the model window?",
            options: [
              'context_manager="auto"',
              "conversation_manager=SlidingWindowConversationManager()",
              "Increasing max_tokens",
              "Putting the entire FAQ in the system prompt",
            ],
            answer: 0,
            explain: "Auto context management archives full content, runs built-in strategies, and exposes retrieve_context. Older conversation managers are deprecated.",
          },
          {
            q: "What does BeforeToolCallEvent.cancel_tool do?",
            options: [
              "Prevents that tool call from executing and feeds a cancellation/error result back into the loop",
              "Raises an exception that crashes the process",
              "Pauses the agent for human input",
              "Deletes the tool from the registry permanently",
            ],
            answer: 0,
            explain: "The call is skipped but history stays valid; the model receives the error/guidance and can explain or escalate. Interrupt pauses for human input; selected_tool redirects.",
          },
          {
            q: "Which pattern should you try first when one coordinator needs to choose among a few focused specialists per request?",
            options: ["Agents as tools", "Swarm", "Graph with cycles", "Separate microservice per specialist"],
            answer: 0,
            explain: "Agents as tools is the smallest multi-agent step: the coordinator model picks specialists as tools; specialists keep isolated prompts/context.",
          },
          {
            q: "In a Python Graph, what is the default behavior when a target has two incoming edges?",
            options: [
              "It runs when either source completes; add explicit conditions for an AND join",
              "It always waits for both sources to complete",
              "It runs twice, once per edge",
              "The graph refuses to build",
            ],
            answer: 0,
            explain: "Python uses OR dependency semantics by default. TypeScript and Rust use AND. Explicit conditions are required to wait for all dependencies.",
          },
          {
            q: "A graph pauses at a human approval interrupt. What is the correct resume mechanism?",
            options: [
              "Collect the answers and invoke the graph again with interruptResponse entries containing interruptId and response",
              "Call the gated node directly",
              "Start a brand-new graph from the entry point",
              "Set guardrail_redact_output=True",
            ],
            answer: 0,
            explain: "Interrupts are resumable pause points with ids. The application answers each pending interrupt and re-invokes the orchestrator/agent.",
          },
          {
            q: "Which is the strongest evidence that a release candidate is safer than the previous version?",
            options: [
              "The same versioned eval suite, including previously failing cases, passes with recorded reports and no regressions",
              "The new demo looked good in one manual conversation",
              "The system prompt is twice as long",
              "The model temperature was lowered",
            ],
            answer: 0,
            explain: "Repeatable cases and recorded reports are evidence. A single manual demo is anecdote and hides regressions in paths you did not try.",
          },
          {
            q: "Which state layer restores the full conversation when a new Agent handles a follow-up request?",
            options: ["SnapshotSessionManager backed by durable storage", "MemoryManager", "context_manager='auto'", "The structured-output schema"],
            answer: 0,
            explain: "Sessions persist and restore conversation messages/agent state. Memory stores selected cross-session facts; context management bounds the active prompt.",
          },
        ],
        passing: 9,
        takeaways: [
          "You can now explain, build, bound, observe, and evaluate a Strands agent harness end to end.",
          "The capstone's green gate is a starting regression harness, not a substitute for live evals and production security review.",
          "Keep the harness minimal, the boundaries explicit, and every high-impact action authorized and logged.",
          "Pick one next build and ship it with tests, telemetry, and an eval report.",
        ],
        sources: ["s38", "s39", "s28", "s29", "s37"],
      },
    ],
  },
]);
