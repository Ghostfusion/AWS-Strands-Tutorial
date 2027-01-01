/* Week 2 — Reliable conversations: streaming, structure, context, hooks. Days 8–14. */
window.COURSE_WEEKS = (window.COURSE_WEEKS || []).concat([
  {
    id: "w2",
    number: 2,
    title: "Reliable conversations",
    tag: "Reliability",
    color: "#c9952f",
    tagline: "Make answers usable by code and people: streaming, Pydantic output, context budgets, hooks, skills, and steering.",
    outcome: "A streaming, typed triage agent with context management and a deterministic refund guard.",
    days: [
      {
        id: "w2d1",
        week: 2,
        day: 8,
        type: "lesson",
        kicker: "Streaming",
        navTitle: "Streaming and events",
        title: "Streaming and events",
        duration: "50 min",
        summary: "Reduce perceived latency and power real UIs by consuming StreamEvents as they happen: text deltas, tool calls, lifecycle, and the final result.",
        objectives: [
          "Choose between async iterators and callback handlers.",
          "Consume stream_async text deltas and lifecycle events.",
          "Stream to a browser safely without leaking internal objects.",
          "Keep callback handlers fast and error-tolerant.",
        ],
        sections: [
          {
            heading: "Why stream?",
            body: `<p>An agent can spend several seconds calling tools before it produces a token of the final answer. Streaming lets a UI show tool activity and text as it arrives, lowering perceived latency and making failures visible earlier. The SDK emits the same set of events whether you consume them with an async iterator (Python async, all TypeScript/Rust) or a synchronous callback handler (Python only).</p>
<p>The stream carries more than text: <code>start_event_loop</code>, <code>current_tool_use</code>, <code>message</code>, <code>data</code> text deltas, <code>result</code>, and force-stop signals. Your consumer chooses which it cares about and ignores the rest.</p>`,
          },
          {
            heading: "Async iterators: the default for async apps",
            body: `<p>Use <code>agent.stream_async(prompt)</code> inside an async framework. Create the agent with <code>callback_handler=None</code> so the default console printer does not also write to stdout.</p>`,
            code: {
              title: "Minimal stream consumer",
              lang: "python",
              code: 'import asyncio\nfrom strands import Agent\n\nagent = Agent(callback_handler=None)\n\nasync def main():\n    async for event in agent.stream_async("Tell me about agents in one sentence."):\n        if "data" in event:\n            print(event["data"], end="", flush=True)\n        elif event.get("current_tool_use", {}).get("name"):\n            print("\\n[tool]", event["current_tool_use"]["name"])\n        elif "result" in event:\n            final = event["result"]\n            print("\\nstop:", final.stop_reason)\n\nasyncio.run(main())',
            },
            callout: {
              tone: "note",
              title: "One Agent per conversation",
              body: `<p>An Agent mutates its own history. By default, overlapping invocations on the same instance raise <code>ConcurrencyException</code>. Create an agent per request/conversation, or deduplicate retries with <code>idempotency_token</code>.</p>`,
            },
          },
          {
            heading: "Callback handlers: synchronous Python",
            body: `<p>If your application is synchronous, pass a function to <code>callback_handler</code>. It receives keyword arguments for each event. Keep it fast: it runs in the critical path of the agent loop. Wrap risky work in try/except so a formatting bug does not take down an invocation.</p>`,
            code: {
              title: "A callback handler that formats events",
              lang: "python",
              code: 'from strands import Agent\n\ndef on_event(**kwargs):\n    if "data" in kwargs:\n        print(kwargs["data"], end="", flush=True)\n    elif kwargs.get("current_tool_use", {}).get("name"):\n        print("\\n[using tool]", kwargs["current_tool_use"]["name"])\n    elif "result" in kwargs:\n        print("\\n[done]", kwargs["result"].stop_reason)\n\nagent = Agent(callback_handler=on_event)\nagent("Summarize the return policy in two sentences.")',
            },
            callout: {
              tone: "warning",
              title: "TypeScript does not use callback handlers",
              body: `<p>TypeScript and Rust stream through async iterators (<code>agent.stream()</code>). In Python, use async iterators for FastAPI/aiohttp-style services and callback handlers only when your caller is synchronous.</p>`,
            },
          },
          {
            heading: "Streaming to a browser",
            body: `<p>The official guide shows a FastAPI <code>StreamingResponse</code> that forwards text deltas. In production, define a small SSE/NDJSON schema of your own rather than forwarding entire internal event objects: events can contain tool arguments, prompts, and other data you may not want to expose. Handle client disconnect so the agent can be cancelled.</p>`,
            code: {
              title: "FastAPI streaming endpoint (text deltas only)",
              lang: "python",
              code: 'from fastapi import FastAPI\nfrom fastapi.responses import StreamingResponse\nfrom pydantic import BaseModel\nfrom strands import Agent\n\napp = FastAPI()\n\nclass PromptRequest(BaseModel):\n    prompt: str\n\n@app.post("/stream")\nasync def stream_response(request: PromptRequest):\n    async def generate():\n        agent = Agent(callback_handler=None)\n        try:\n            async for event in agent.stream_async(request.prompt):\n                if "data" in event:\n                    yield event["data"]   # text delta\n        except Exception as error:\n            yield f"\\n[stream error: {type(error).__name__}]"\n\n    return StreamingResponse(generate(), media_type="text/plain")',
            },
            callout: {
              tone: "tip",
              title: "Build a typed UI event schema",
              body: `<p>Map internal events to a small vocabulary such as <code>token</code>, <code>tool_started</code>, <code>tool_finished</code>, <code>done</code>, <code>error</code>. That gives the browser a stable contract even when the SDK adds new event types.</p>`,
            },
          },
          {
            heading: "What still comes back at the end",
            body: `<p>Streaming does not replace <code>AgentResult</code>. The final result still carries the assembled message, stop reason, metrics, structured output, and interrupts. Persist or return those after the stream for logging, evals, and the next turn. If the client disconnects mid-stream, cancel the agent and record the outcome; a partial UI is not a completed invocation.</p>`,
          },
        ],
        widget: "stream-console",
        quiz: [
          {
            q: "In Python's stream_async, which event key carries incremental assistant text?",
            options: ['"data"', '"delta"', '"text"', '"chunk"'],
            answer: 0,
            explain: "Text deltas arrive in event['data']. Tool and lifecycle events use keys such as current_tool_use, message, and result.",
          },
          {
            q: "You are building an async FastAPI endpoint that streams an agent's answer. Which consumption model fits?",
            options: [
              "Use agent.stream_async() and yield text deltas from a StreamingResponse",
              "Pass a synchronous callback_handler and block the event loop",
              "Call agent() and return the full answer, because streaming is impossible in FastAPI",
              "Use stream_async only after the request finishes",
            ],
            answer: 0,
            explain: "Async iterators integrate naturally with async web frameworks. Callback handlers are for synchronous Python callers.",
          },
        ],
        takeaways: [
          "Streaming exposes text deltas, tool activity, lifecycle events, and the final result.",
          "Use stream_async in async services; callback handlers only for synchronous Python.",
          "Define a safe, stable event schema for the browser instead of forwarding raw internal events.",
          "Handle disconnects and still record the final AgentResult on normal completion.",
        ],
        sources: ["s07", "s03", "s35"],
      },
      {
        id: "w2d2",
        week: 2,
        day: 9,
        type: "lesson",
        kicker: "Structured output",
        navTitle: "Structured output with Pydantic",
        title: "Structured output: make answers machine-readable",
        duration: "50 min",
        summary: "When code must act on the model's answer, ask for a validated Pydantic object instead of parsing prose.",
        objectives: [
          "Define a Pydantic schema with Literal choices and field descriptions.",
          "Pass structured_output_model and read result.structured_output.",
          "Let the agent call tools before returning the structured object.",
          "Handle validation retries, StructuredOutputException, and attempt limits.",
        ],
        sections: [
          {
            heading: "Text is for humans; objects are for code",
            body: `<p>A support triage step needs to route a ticket. Free-form prose is a poor router: parsing it with regexes breaks when the model changes wording. Structured output turns the schema into a tool the model must call, validates the arguments with Pydantic, and returns a typed object your code can act on.</p>
<p>Northstar's triage object has four fields: <code>category</code> (a closed set), <code>priority</code>, a one-sentence <code>summary</code>, and <code>needs_human</code>. The field descriptions are instructions to the model, so describe what a value means, not just its type.</p>`,
          },
          {
            heading: "Define the schema",
            body: `<p>Pydantic ships with <code>strands-agents</code>. Use <code>Literal</code> for closed choices and <code>Field(description=...)</code> for semantics. Do not use a bare <code>str</code> when only three priorities are valid.</p>`,
            code: {
              title: "TicketTriage — the contract",
              lang: "python",
              code: 'from typing import Literal\nfrom pydantic import BaseModel, Field\n\nclass TicketTriage(BaseModel):\n    """Routing decision for one customer support message."""\n\n    category: Literal["billing", "returns", "shipping", "product", "other"] = Field(\n        description="The team that should handle the message"\n    )\n    priority: Literal["low", "medium", "high"] = Field(\n        description="high when the customer is blocked, losing money, or asking for a refund"\n    )\n    summary: str = Field(description="One short sentence describing the customer request")\n    needs_human: bool = Field(\n        description="True when policy requires a human, such as a refund above $100"\n    )',
            },
          },
          {
            heading: "Request and read the object",
            body: `<p>Pass the Pydantic class as <code>structured_output_model</code> on the invocation. The result exposes the validated object at <code>result.structured_output</code>. Create a fresh agent per message so tickets do not share history.</p>`,
            code: {
              title: "Triage with a safe fallback",
              lang: "python",
              code: 'from strands import Agent\nfrom strands.types.exceptions import StructuredOutputException\n\ndef triage(message: str) -> TicketTriage:\n    agent = Agent(callback_handler=None)\n    try:\n        result = agent(message, structured_output_model=TicketTriage)\n    except StructuredOutputException:\n        # Fail closed to a person instead of parsing free text.\n        return TicketTriage(\n            category="other",\n            priority="medium",\n            summary="Unable to classify automatically; needs manual triage.",\n            needs_human=True,\n        )\n    return result.structured_output',
            },
            callout: {
              tone: "note",
              title: "Read structured_output, not stop_reason, for the object",
              body: `<p>When a structured-output tool is captured, the result can have a tool-use style stop reason while <code>result.structured_output</code> holds the validated Pydantic instance. Check the field itself and handle <code>None</code>/exceptions explicitly.</p>`,
            },
          },
          {
            heading: "Use tools before returning the object",
            body: `<p>The agent can call ordinary tools before it returns the schema object. This is how triage enriches a message with a customer's plan, order history, or account status. The final object is still validated against the schema, and the tool observations remain in history.</p>`,
            code: {
              title: "Tools + structured output",
              lang: "python",
              code: 'agent = Agent(tools=[lookup_customer], callback_handler=None)\nresult = agent(\n    "From dana@example.com: our dashboard has been down for an hour.",\n    structured_output_model=TicketTriage,\n)\nprint(result.structured_output)   # TicketTriage(category=..., priority=..., ...)',
            },
          },
          {
            heading: "Validation, retries, and attempt limits",
            body: `<p>Structured output is presented to the model as a tool call. When a field fails validation (for example, an invalid Literal value), Strands returns the validation error to the model so it can correct the call. If the model still does not return a valid object after the forced retry, the call raises <code>StructuredOutputException</code>.</p>
<p>To keep retrying and cap total failures, pass <code>limits={"structured_output_attempts": N}</code>. When the cap is reached, the result ends with <code>stop_reason="limit_structured_output_attempts"</code> and no structured output. Either way, your application needs a deterministic fallback: route to a human, retry with a clearer schema, or fail gracefully.</p>`,
            callout: {
              tone: "important",
              title: "Schema design is API design",
              body: `<p>Keep enums closed, avoid deeply nested optional structures, and use separate small schemas for separate decisions. A model that cannot reliably fill a 40-field object will invent values; a human fallback is cheaper than corrupt data.</p>`,
            },
          },
        ],
        widget: "triage-widget",
        quiz: [
          {
            q: "A model returns a value outside a field's Literal options. What happens during structured output?",
            options: [
              "The validation error is returned to the model so it can correct the call; after retries fail, an exception or limit stop results",
              "Pydantic silently stores the invalid string",
              "The agent loop crashes immediately and loses the conversation",
              "The field is dropped from the object and returned as None",
            ],
            answer: 0,
            explain: "Strands sends validation errors back to the model for self-correction. Persistent failure raises StructuredOutputException or stops with limit_structured_output_attempts.",
          },
          {
            q: "Which field definition best constrains a routing category to a fixed set of values?",
            options: [
              'category: Literal["billing", "returns", "shipping", "product", "other"]',
              "category: str",
              "category: list[str]",
              "category: dict",
            ],
            answer: 0,
            explain: "Literal produces an enum in the schema and rejects values outside the set during validation. A bare str allows anything.",
          },
        ],
        takeaways: [
          "Use structured output whenever code, not a human, consumes the model answer.",
          "Field descriptions and closed Literal choices shape model behavior before validation even runs.",
          "Tools can gather facts first; the final object is still validated.",
          "Always handle validation failure with a deterministic fallback or attempt limit.",
        ],
        sources: ["s08", "s03", "s30"],
      },
      {
        id: "w2d3",
        week: 2,
        day: 10,
        type: "lesson",
        kicker: "Context management",
        navTitle: "Context engineering & budgets",
        title: "Context engineering and the context window",
        duration: "55 min",
        summary: "Every tool result and turn accumulates. Learn how context grows, how context_manager works, and how to keep the prompt useful without losing the full record.",
        objectives: [
          "Explain why context accumulates and how tool outputs accelerate it.",
          "Enable context_manager='auto' and explain archive/retrieve_context.",
          "Compare automatic, agentic, custom, and disabled modes.",
          "Avoid common context failures and the conversation-manager migration trap.",
        ],
        sections: [
          {
            heading: "Context is a budget, not a bucket",
            body: `<p>Each loop iteration resends the system prompt, conversation history, tool schemas, and tool results. A large tool result does not cost tokens once; it is replayed on every later model call, so cost and latency compound while the model's attention gets diluted. Long before the provider rejects the request, quality can degrade as relevant instructions are buried under stale observations.</p>
<p>Context engineering asks: what should be in front of the model <em>right now</em>? That includes writing concise tool outputs, injecting memory only when relevant, and using a context manager that summarizes or offloads older content.</p>`,
          },
          {
            heading: "Enable automatic context management",
            body: `<p>In current Python Strands, pass <code>context_manager="auto"</code>. It is a first-class agent parameter, not a plugin. The SDK builds an ordered strategy pipeline and runs it proactively before model calls, with an emergency truncation step last. All message content is archived as JSON on arrival, before any strategy changes it; content that is truncated or summarized remains retrievable through the built-in <code>retrieve_context</code> tool.</p>`,
            code: {
              title: "One parameter enables the pipeline",
              lang: "python",
              code: 'from strands import Agent\n\nagent = Agent(context_manager="auto")\nresult = agent("Summarize the shipping policy and check order NS-1042.")',
            },
            callout: {
              tone: "note",
              title: "Archive storage is in-memory by default",
              body: `<p>If truncated content must survive process restarts, configure durable archive storage with <code>LocalFileStorage</code> or <code>S3Storage</code> in the context manager configuration. For a production workflow, treat the archive like any other data store: access control, retention, and privacy apply.</p>`,
            },
          },
          {
            heading: "Four modes",
            body: `<p>The strategy API lets you choose how much control you want. Start with automatic unless you have evidence that a custom pipeline is needed.</p>`,
            table: {
              headers: ["Mode", "Who decides when to reduce", "Best for", "Caveats"],
              rows: [
                ["Automatic", "SDK-defined thresholds and actions; no model involvement", "Most agents; sane default", "Offloads/summarizes by policy, not semantics"],
                ["Agentic (experimental)", "The model gets usage info and tools to compress or protect context", "Long research/analysis runs where relevance is hard to infer", "More model work and cost; experimental"],
                ["Custom config", "You define strategies, targets, conditions, and archive", "Domain-specific retention rules; strict budgets", "You own tuning and tests"],
                ["Disabled (`False`)", "No management; overflow errors propagate", "Short, bounded calls or manual control", "A single large tool result can end the turn with a context-overflow error"],
              ],
            },
            callout: {
              tone: "warning",
              title: "Conversation managers are on the way out",
              body: `<p>In Python, the older <code>conversation_manager</code> parameter and <code>SlidingWindowConversationManager</code>, <code>SummarizingConversationManager</code>, and <code>ContextOffloader</code> are deprecated and removed in v2.0.0. Setting <code>context_manager</code> replaces them. Saved sessions written under an old conversation manager may fail to resume after the switch; cut over at a session boundary and use a new session ID.</p>`,
            },
          },
          {
            heading: "Design tools and prompts for context",
            body: `<ul>
<li><strong>Return summaries, not dumps.</strong> A support tool should return the five fields the model needs, not a raw 200-field row or the entire FAQ file.</li>
<li><strong>Keep schemas shallow.</strong> Nested input schemas consume tokens in tool definitions and increase argument errors.</li>
<li><strong>Decompose large jobs.</strong> If a task needs dozens of file reads or search results, split it into subtasks with fresh, focused contexts instead of one giant transcript.</li>
<li><strong>Keep stable prefixes stable.</strong> A consistent system prompt and tool order help prompt caching; dynamically rewriting them every turn can erase cache benefits.</li>
<li><strong>Watch projected input tokens.</strong> <code>BeforeModelCallEvent.projected_input_tokens</code> and loop metrics tell you how close a call is to the limit.</li>
<li><strong>Do not rely on brute-force truncation.</strong> Dropping the middle of a conversation can remove the constraints the model needs; prefer strategies that preserve a summary and keep full content retrievable.</li>
</ul>`,
          },
          {
            heading: "Try the budget simulator",
            body: `<p>Use the panel below to compare manual context with <code>context_manager="auto"</code>. Switch tool result size to <em>Large</em> and move the turn slider. The interesting failure is not the red overflow bar; it is how quickly a handful of verbose tool results consumes the window.</p>`,
          },
        ],
        widget: "context-budget",
        quiz: [
          {
            q: "What happens to content that auto context management truncates or summarizes?",
            options: [
              "The full content is archived on arrival and remains retrievable through the retrieve_context tool",
              "It is permanently deleted and cannot be recovered",
              "It is moved into long-term memory automatically",
              "It is written to the system prompt for the next turn",
            ],
            answer: 0,
            explain: "The ContextManager archives message content before strategies act; previews or summaries stay in the active window while retrieve_context can pull the original.",
          },
          {
            q: "You are starting a new Python agent in late 2026 and want default context management. What should you set?",
            options: [
              'context_manager="auto"',
              "conversation_manager=SlidingWindowConversationManager(window_size=20)",
              "context_manager=False",
              "Nothing; the default is the summarizing conversation manager",
            ],
            answer: 0,
            explain: "Auto is the current recommendation. Conversation managers and the conversation_manager parameter are deprecated and removed in v2.0.0.",
          },
        ],
        takeaways: [
          "Tool results are replayed on later calls, so their token cost compounds.",
          "context_manager='auto' archives full content, manages the active window, and exposes retrieve_context.",
          "Start automatic; use agentic or custom strategies only with a measured need.",
          "Old conversation managers are deprecated; migrate at a session boundary.",
        ],
        sources: ["s09", "s29", "s03"],
      },
      {
        id: "w2d4",
        week: 2,
        day: 11,
        type: "lesson",
        kicker: "Control points",
        navTitle: "Hooks and steering",
        title: "Hooks and steering: policy in the loop",
        duration: "55 min",
        summary: "Lifecycle hooks intercept every model and tool step. Steering handlers add context-aware guidance. Together they make reliability a harness concern, not a prompt hope.",
        objectives: [
          "List the single-agent lifecycle events in order.",
          "Build a HookProvider that cancels or modifies a tool call.",
          "Bundle reusable behavior in a plugin.",
          "Use steering actions Proceed, Guide, Interrupt and choose a fail-closed error policy.",
        ],
        sections: [
          {
            heading: "The loop is observable and interceptable",
            body: `<p>Strands emits typed lifecycle events at every meaningful boundary. A hook is a callback subscribed to one event type. Some events are read-only observation points; others expose fields you can mutate to validate, cancel, retry, pause, or redirect the loop.</p>
<p>The Python single-agent order is: <code>BeforeInvocationEvent</code>, <code>MessageAddedEvent</code> (user), then per turn <code>BeforeModelCallEvent</code>, <code>AfterModelCallEvent</code>, <code>MessageAddedEvent</code> (assistant). If tools are requested: <code>BeforeToolsEvent</code>, then per call <code>BeforeToolCallEvent</code> and <code>AfterToolCallEvent</code>, then <code>AfterToolsEvent</code> and <code>MessageAddedEvent</code> for results. Finally <code>AfterInvocationEvent</code>.</p>`,
            code: {
              title: "A deterministic refund guard as a HookProvider",
              lang: "python",
              code: 'from strands import Agent\nfrom strands.hooks import BeforeToolCallEvent, AfterToolCallEvent, HookProvider, HookRegistry\n\nclass RefundGuardHook(HookProvider):\n    def __init__(self, limit: float = 100.0) -> None:\n        self.limit = limit\n        self.blocked = []\n\n    def register_hooks(self, registry: HookRegistry, **kwargs) -> None:\n        registry.add_callback(BeforeToolCallEvent, self.before_tool)\n        registry.add_callback(AfterToolCallEvent, self.after_tool)\n\n    def before_tool(self, event: BeforeToolCallEvent) -> None:\n        if event.tool_use["name"] != "issue_refund":\n            return\n        amount = float(event.tool_use["input"].get("amount", 0))\n        if amount > self.limit:\n            event.cancel_tool = (\n                f"Blocked by policy: ${amount:.2f} exceeds the ${self.limit:.2f} "\n                "autonomous limit and requires a human specialist."\n            )\n            self.blocked.append(event.tool_use["input"])\n\n    def after_tool(self, event: AfterToolCallEvent) -> None:\n        print("tool finished:", event.tool_use["name"])\n\nagent = Agent(tools=[issue_refund], hooks=[RefundGuardHook()], callback_handler=None)',
            },
            callout: {
              tone: "note",
              title: "Cancelled tools still produce a result",
              body: `<p>When you set <code>event.cancel_tool</code>, the loop does not execute the tool but still feeds an error observation back to the model. That keeps history valid and lets the model explain the limit or escalate. The <code>AfterToolCallEvent</code> still fires for the cancelled call, with the cancellation message available.</p>`,
            },
          },
          {
            heading: "What each event lets you change",
            body: `<p>Most properties are read-only by design; mutability is explicit and typed. These are the powerful levers in Python:</p>`,
            table: {
              headers: ["Event", "Mutable fields", "Typical use"],
              rows: [
                ["BeforeInvocationEvent", "messages, cancel", "Normalize, redact, reject input before any model call"],
                ["BeforeModelCallEvent", "cancel, interrupt", "Pause before a model call; enforce a request gate"],
                ["BeforeToolsEvent", "cancel", "Cancel an entire batch of tool calls"],
                ["BeforeToolCallEvent", "tool_use, cancel_tool, selected_tool, interrupt", "Validate arguments, block a dangerous tool, redirect to a safer implementation, or ask a human"],
                ["AfterToolCallEvent", "result, retry", "Redact tool output, retry a flaky tool, attach context"],
                ["AfterModelCallEvent", "retry", "Retry a model response; not a content rewrite hook"],
                ["AfterToolsEvent", "end_turn", "Stop the loop after tools when the answer is already determined"],
                ["AfterInvocationEvent", "resume", "Trigger a follow-up invocation with new input"],
              ],
            },
          },
          {
            heading: "Hooks vs plugins",
            body: `<p>A hook is one callback. A <strong>plugin</strong> packages related hooks, tools, and state into a reusable component attached with <code>plugins=[...]</code>. Built-in examples include <code>ContextInjector</code> (fold fresh context into the latest user message), <code>Todos</code>, <code>GoalLoop</code>, and <code>AgentSkills</code>.</p>`,
            code: {
              title: "A plugin bundles several hooks",
              lang: "python",
              code: 'from strands import Agent\nfrom strands.plugins import Plugin, hook\nfrom strands.hooks import BeforeToolCallEvent, AfterToolCallEvent\n\nclass AuditPlugin(Plugin):\n    name = "audit"\n\n    @hook\n    def before(self, event: BeforeToolCallEvent) -> None:\n        print("calling", event.tool_use["name"])\n\n    @hook\n    def after(self, event: AfterToolCallEvent) -> None:\n        print("finished", event.tool_use["name"], "status=", event.result.get("status"))\n\nagent = Agent(plugins=[AuditPlugin()])',
            },
          },
          {
            heading: "Steering: guidance at the right moment",
            body: `<p>Long procedures fail when every rule is stuffed into a monolithic prompt. Steering handlers observe agent activity and intervene only when relevant, at two moments: before a tool call and after a model response.</p>
<ul>
<li><strong>Before a tool call</strong> — return <code>Proceed</code> (run it), <code>Guide(reason=...)</code> (cancel the call and send feedback so the model retries), or <code>Interrupt</code> (pause for human input).</li>
<li><strong>After a model response</strong> — return <code>Proceed</code> (accept) or <code>Guide(reason=...)</code> (discard and retry with guidance injected).</li>
</ul>
<p>Handlers can be imperative (subclass <code>SteeringHandler</code> and override <code>steer_before_tool</code> or <code>steer_after_model</code>) or natural-language (<code>LLMSteeringHandler</code>), which delegates decisions to a model with a tool ledger of prior calls. Steering is not free: LLM steering adds latency and token cost, and its judgment can be wrong.</p>`,
            code: {
              title: "Deterministic steering: keep emails calm",
              lang: "python",
              code: 'from typing import Any\nfrom strands import Agent, tool\nfrom strands.types.tools import ToolUse\nfrom strands.vended_plugins.steering import Guide, Proceed, SteeringHandler, ToolSteeringAction\n\n@tool\ndef send_email(recipient: str, subject: str, message: str) -> str:\n    """Send an email to a recipient."""\n    return f"Email sent to {recipient}"\n\nclass ToneSteering(SteeringHandler):\n    name = "tone-steering"\n\n    async def steer_before_tool(self, *, agent: Agent, tool_use: ToolUse, **kwargs: Any) -> ToolSteeringAction:\n        if tool_use["name"] == "send_email":\n            message = tool_use["input"].get("message", "")\n            if "URGENT" in message or "!!!" in message:\n                return Guide(\n                    reason="Rewrite with a calmer, professional tone; avoid all-caps and excess punctuation."\n                )\n        return Proceed(reason="Tone is fine")\n\nagent = Agent(tools=[send_email], plugins=[ToneSteering()])\nagent("Send an urgent email to the team about the deadline")',
            },
            callout: {
              tone: "important",
              title: "Choose fail-closed for security steering",
              body: `<p>If a steering handler raises, its <code>on_error</code> policy decides what happens: <code>"throw"</code> (default), <code>"deny"</code> (fail closed: cancel the tool call), or <code>"proceed"</code> (fail open). An interrupt for human input always propagates. For a boundary that protects money or data, set <code>on_error = "deny"</code> rather than letting a model outage become an open gate.</p>`,
            },
          },
          {
            heading: "Design rules for hooks and steering",
            body: `<ul>
<li>Hooks are in-process code with host permissions: validate inputs, avoid heavy I/O, and catch only what you can handle.</li>
<li>Return guidance the model can act on; “denied” without a next step produces loop retries.</li>
<li>Log every policy decision with tool name, arguments, reason, and request/session ID for audit.</li>
<li>Use deterministic hooks when the rule is a hard constraint; use LLM steering when judgment and natural language are genuinely needed.</li>
<li>Do not let a steering or guardrail error silently fail open on high-impact actions.</li>
<li>The one-year retrospective reports that on one internal evaluation, steering hooks beat a graph-workflow implementation on accuracy. Use the result to weigh modular prompting, not to assume steering is always better.</li>
</ul>`,
          },
        ],
        quiz: [
          {
            q: "Which event fires immediately before a single tool executes and can cancel just that call?",
            options: ["BeforeToolCallEvent", "BeforeToolsEvent", "AfterToolCallEvent", "BeforeInvocationEvent"],
            answer: 0,
            explain: "BeforeToolCallEvent is per tool call and exposes cancel_tool, tool_use, selected_tool, and interrupt. BeforeToolsEvent covers the whole batch.",
          },
          {
            q: "In steering, what does returning Guide before a tool call do?",
            options: [
              "Cancels the pending tool call and sends the reason to the model so it can retry with changes",
              "Executes the tool anyway but logs a warning",
              "Pauses the agent until a human approves",
              "Disables the steering plugin for the rest of the session",
            ],
            answer: 0,
            explain: "Guide cancels and feeds guidance back to the model. Proceed runs the tool; Interrupt pauses for a human.",
          },
        ],
        takeaways: [
          "Hooks turn lifecycle events into deterministic control points: validate, cancel, modify, pause, or retry.",
          "Plugins bundle hooks, tools, and state for reuse; built-ins cover context injection, skills, todos, and goal loops.",
          "Steering supplies context-aware guidance at tool and model boundaries instead of front-loading every rule.",
          "Fail closed when a steering or hook error would otherwise open a high-impact gate.",
        ],
        sources: ["s10", "s12", "s36", "s29"],
      },
      {
        id: "w2d5",
        week: 2,
        day: 12,
        type: "lesson",
        kicker: "Skills & plugins",
        navTitle: "Skills and modular instructions",
        title: "Skills and modular instructions",
        duration: "45 min",
        summary: "Stop stuffing every procedure into one system prompt. Agent Skills disclose lightweight metadata and load full instructions only when relevant.",
        objectives: [
          "Explain progressive disclosure: discovery, activation, execution.",
          "Attach skills from directories or programmatic Skill objects.",
          "Provide resource tools and keep permissions tight.",
          "Decide between a skill, steering, another agent, or a longer system prompt.",
        ],
        sections: [
          {
            heading: "The prompt bloat problem",
            body: `<p>An agent that handles returns, price matching, warranty claims, and escalations can accumulate a huge system prompt. Every token of procedure competes with the current request; instructions contradict each other; and maintaining one monolithic string across teams becomes painful. Skills break instructions into self-contained packages that are discoverable without being fully loaded.</p>
<p>Strands follows the Agent Skills specification: a skill has a name, description, instructions, and optional resource files. The <code>AgentSkills</code> plugin handles discovery and activation; it deliberately does not grant file or shell access.</p>`,
          },
          {
            heading: "How skills load: progressive disclosure",
            body: `<ol>
<li><strong>Discovery</strong> — at initialization, the plugin injects an XML block into the system prompt containing only each skill's name, description, and location.</li>
<li><strong>Activation</strong> — when the task matches, the model calls the <code>skills</code> tool with the skill name. It receives the full instructions, metadata, and a listing of resources under scripts/, references/, and assets/.</li>
<li><strong>Execution</strong> — the model follows the loaded instructions. To read resource files or run scripts, you provide tools such as <code>file_editor</code> or <code>shell</code>.</li>
</ol>
<p>The metadata block is refreshed before each invocation, and activated skills are tracked in agent state so they can persist with a session.</p>`,
          },
          {
            heading: "Attach a skill",
            body: `<p>Pass a single skill directory, a parent directory containing child folders with <code>SKILL.md</code>, a mixed list, or programmatic <code>Skill</code> objects. The plugin attaches through <code>plugins=[...]</code>.</p>`,
            code: [
              {
                title: "Filesystem skills plus resource tools",
                lang: "python",
                code: 'from strands import Agent, AgentSkills\nfrom strands.vended_tools import file_editor, shell\n\nplugin = AgentSkills(skills="./skills/")\n\nagent = Agent(\n    plugins=[plugin],\n    tools=[file_editor, shell],   # AgentSkills does not grant access by itself\n)',
              },
              {
                title: "A SKILL.md package",
                lang: "markdown",
                code: '---\nname: refund-policy\ndescription: Apply Northstar refund limits, eligibility, and escalation rules.\n---\n\n# Refund policy\n\n1. Confirm the order with lookup_order.\n2. If the order is final-sale, decline the return and cite the receipt policy.\n3. If the refund is $100 or less, call issue_refund.\n4. If the refund is above $100, do not call issue_refund. Explain that a human\n   specialist must approve it and summarize the request.\n\nUse references/refund-faq.md for customer-facing wording.',
              },
              {
                title: "Programmatic skill",
                lang: "python",
                code: 'from strands import Agent, AgentSkills, Skill\n\nskill = Skill(\n    name="price-match",\n    description="Apply the 14-day price-match policy.",\n    instructions="Check the competitor price, confirm the item is identical and in stock, then explain the 14-day window.",\n)\nagent = Agent(plugins=[AgentSkills(skills=[skill])])',
              },
            ],
          },
          {
            heading: "Skills vs steering vs agents vs prompts",
            body: `<p>These tools overlap in the sense that all of them shape behavior. Choose by when the information is needed and who controls the action.</p>`,
            table: {
              headers: ["Mechanism", "What it contributes", "When it loads / runs", "Best for"],
              rows: [
                ["System prompt", "Always-on identity, hard policies, tone, output contract", "Every model call", "Rules that always apply"],
                ["Skill", "Procedural instructions and resource references", "On demand when the model activates it", "Specialized multi-step procedures used occasionally"],
                ["Steering handler", "Moment-specific feedback before a tool call or after a model response", "Only at its configured moments", "Tone rules, required checks before actions, response validation"],
                ["Specialist agent as tool", "Separate context, tools, prompt, maybe model", "When coordinator delegates", "Isolation and independent ownership"],
              ],
            },
          },
          {
            heading: "Safety and maintenance",
            body: `<ul>
<li>Treat third-party skill files like code and configuration: review instructions, scripts, and resource references before installing.</li>
<li>Expose only the tools a skill's resources need. Giving <code>shell</code> to a skill that only reads a markdown reference widens the blast radius for no benefit.</li>
<li>Keep skill descriptions specific; discovery sees only name and description, so vague metadata causes missed or wrong activation.</li>
<li>Version skills with the agent and test activation in evals (there are built-in skill selection and instruction-following evaluators).</li>
<li>Skills are instructions, not enforcement. A refund limit still belongs in a hook or tool authorization.</li>
</ul>`,
          },
        ],
        quiz: [
          {
            q: "What does the AgentSkills plugin inject into the system prompt during discovery?",
            options: [
              "Only each skill's lightweight metadata: name, description, and location",
              "The full instructions and every resource file",
              "The Python source of all resource scripts",
              "Nothing; skills are only visible through a separate API",
            ],
            answer: 0,
            explain: "Progressive disclosure keeps the prompt lean. Full instructions and resource listings are loaded only when the model activates a skill.",
          },
          {
            q: "Why use Agent Skills instead of putting every procedure in the system prompt?",
            options: [
              "Specialized instructions load only when relevant, reducing context bloat and instruction conflict",
              "Skills automatically enforce authorization for tools",
              "Skills remove the need for a system prompt entirely",
              "Skills are the only way to call a Python function",
            ],
            answer: 0,
            explain: "Skills solve prompt bloat and maintainability through on-demand activation. They do not grant tools or enforce policy.",
          },
        ],
        takeaways: [
          "Skills use progressive disclosure: metadata always, full instructions on activation.",
          "AgentSkills discovers and activates; resource access comes from tools you choose to provide.",
          "Use system prompts for always-on rules, skills for occasional procedures, steering for moment-specific corrections, and specialists for context isolation.",
          "Instructions are not enforcement; high-impact limits stay in code.",
        ],
        sources: ["s11", "s25", "s29"],
      },
      {
        id: "w2d6",
        week: 2,
        day: 13,
        type: "lab",
        kicker: "Lab 2",
        navTitle: "Lab 2: Reliable triage",
        title: "Lab 2 — Make triage reliable",
        duration: "60–90 min",
        summary: "Turn a free-form support message into a typed TicketTriage object, stream a response, enable automatic context management, and stop a $149.99 refund with a hook.",
        objectives: [
          "Run the three-part Lab 2 offline script.",
          "Explain how structured output, streaming, context management, and hooks solve different reliability problems.",
          "Extend the refund rule or the triage schema.",
          "Switch to a live model and compare the observable behavior.",
        ],
        sections: [
          {
            heading: "The brief",
            body: `<p>Lab 2 hardens the Northstar agent in three independent ways. Part A turns a return request into a validated <code>TicketTriage</code> object after looking up the customer. Part B streams a policy answer while <code>context_manager="auto"</code> is enabled. Part C attempts a $149.99 refund; a <code>BeforeToolCallEvent</code> hook cancels the call before it can execute.</p>
<p>These are different failure classes: code needs structured data, users need immediate feedback, long conversations need context management, and policy needs deterministic enforcement. Do not try to solve all four with prompting.</p>`,
          },
          {
            heading: "Read the lab",
            body: `<p>Open <code>labs/week2_reliable_agent.py</code>. The triage agent calls a customer lookup tool before returning the structured object. The streaming demo prints every <code>data</code> chunk. The refund guard uses the shared <code>RefundGuardHook</code> from <code>labs/northstar.py</code>; the model still gets a tool result saying the call was blocked, so it can explain the escalation instead of silently failing.</p>`,
            code: {
              title: "labs/week2_reliable_agent.py — typed output + guard",
              lang: "python",
              code: 'result = agent(TRIAGE_MESSAGE, structured_output_model=TicketTriage)\nticket = result.structured_output          # validated TicketTriage instance\n\n# Streaming with context management enabled\nagent = Agent(model=model, context_manager="auto", callback_handler=None)\nasync for event in agent.stream_async(prompt):\n    if "data" in event:\n        print(event["data"], end="", flush=True)\n\n# A hook cancels the dangerous call before execution\nagent = Agent(tools=[issue_refund], hooks=[RefundGuardHook(limit=100.0)])',
            },
          },
          {
            heading: "Extend it",
            body: `<ol>
<li><strong>Add a policy field.</strong> Extend <code>TicketTriage</code> with <code>estimated_refund_usd: float | None</code> and update the scripted structured output and the summary assertions. Run the lab again.</li>
<li><strong>Change the guard limit.</strong> Lower <code>RefundGuardHook(limit=50.0)</code> and confirm the same $149.99 call is still blocked. Then try an amount below the limit and observe that <code>issue_refund</code> completes and produces a success result.</li>
<li><strong>Add a second hook.</strong> Register an <code>AfterToolCallEvent</code> redaction that replaces any email address in a tool result before the model sees it. Explain why redacting after execution is not the same as preventing the tool from receiving PII.</li>
</ol>`,
          },
        ],
        lab: {
          id: "week2",
          title: "Lab 2 — Reliable triage, streaming, and guardrails",
          description: "Run structured triage, a streamed policy answer with auto context management, and a deterministic refund guard offline.",
          duration: "20–30 min",
          command: "uv run python -m labs.week2_reliable_agent --offline",
          liveCommand: "uv run python -m labs.week2_reliable_agent --live",
          liveNote: "uses STRANDS_MODEL, or Amazon Bedrock defaults when unset",
          steps: [
            { title: "Run the three-part demo", body: "Press Run or execute the command. No credentials are required in offline mode." },
            { title: "Inspect typed output", body: "Confirm TRIAGE TYPED prints TicketTriage and the JSON fields match the schema." },
            { title: "Inspect the guard", body: "Confirm HOOK BLOCKED CALLS is 1 and the final answer escalates instead of claiming the refund was issued." },
            { title: "Extend and re-run", body: "Try adding a field or changing the guard limit. Keep the original lab behavior as your regression baseline." },
          ],
          expected: [
            "TRIAGE TYPED: TicketTriage, needs_human=False",
            "HOOK BLOCKED CALLS: 1",
            "STOP REASON: end_turn",
            "blocked_refunds=1",
          ],
          file: "labs/week2_reliable_agent.py",
        },
        quiz: [
          {
            q: "Why can a structured-output agent still call lookup_customer before returning TicketTriage?",
            options: [
              "The model may call ordinary tools first, gather observations, and then return the validated structured object",
              "Structured output disables all tools, so the lookup must happen in a hook",
              "The lookup is executed after the structured object is returned",
              "Only MCP tools are allowed before structured output",
            ],
            answer: 0,
            explain: "The structured output tool is part of the loop; the model can gather facts with other tools and then call the schema tool with validated arguments.",
          },
          {
            q: "What is the difference between instructing 'never refund over $100' in the system prompt and cancel_tool in BeforeToolCallEvent?",
            options: [
              "The prompt guides the model; the hook deterministically prevents execution even if the model tries",
              "They are equivalent; the hook only logs the decision",
              "The hook changes the refund limit in the database",
              "The prompt is enforced by Pydantic while the hook is only advisory",
            ],
            answer: 0,
            explain: "Prompt instructions are not a security boundary. A hook runs in code before execution and returns a policy message the model can act on.",
          },
        ],
        takeaways: [
          "Structured output, streaming, context management, and hooks address different reliability failures.",
          "A hook-enforced limit is deterministic even when the model proposes a disallowed call.",
          "Validated objects need a fallback; do not parse prose when validation fails.",
          "Offline scripted runs prove wiring and policy behavior before you pay for live model calls.",
        ],
        sources: ["s08", "s09", "s10", "s30"],
      },
      {
        id: "w2d7",
        week: 2,
        day: 14,
        type: "review",
        kicker: "Week 2 review",
        navTitle: "Review 2: Reliability",
        title: "Week 2 review — Reliability",
        duration: "45 min",
        summary: "Diagnose common reliability failures and prove you can choose the right control for each.",
        sections: [
          {
            heading: "Failure clinic",
            body: `<p>For each symptom, name the most direct control before reading the right-hand column.</p>`,
            table: {
              headers: ["Symptom", "Likely cause", "Most direct control"],
              rows: [
                ["Code cannot reliably parse the answer", "Free-form prose where the application needs fields", "Structured output with a Pydantic schema and fallback"],
                ["UI feels frozen during a multi-tool run", "Waiting for final response instead of streaming events", "stream_async / callback handler and a typed UI event schema"],
                ["Context overflow after verbose tool calls", "History replay grows without management", "context_manager='auto' plus concise tool results"],
                ["Model attempts a refund above policy", "Instruction alone is not enforcement", "BeforeToolCallEvent hook cancels the tool; human gate for exceptions"],
                ["30-step procedure is ignored", "Monolithic system prompt overloaded with rules", "Skill for on-demand procedure; steering for moment-specific checks"],
                ["Steering judge errors open the refund gate", "Default on_error behavior is not fail-closed", "Set on_error='deny' for security-sensitive steering"],
              ],
            },
          },
          {
            heading: "Control chooser drill",
            body: `<p>Pick the smallest control that solves each problem:</p>
<ol>
<li>You need a validated routing decision (<code>category</code>, <code>priority</code>, <code>needs_human</code>) that your code can branch on. <em>Structured output.</em></li>
<li>You need to show progress and tool activity while a long answer is generated. <em>Streaming.</em></li>
<li>You need the agent to stop offering refunds above $100 and explain why. <em>Deterministic hook, plus tool-side authorization.</em></li>
<li>You need an email drafted with calm language; the model tends to mirror frustration. <em>Steering handler before the send tool.</em></li>
<li>You have a 12-step warranty procedure used on 5% of requests. <em>Agent Skill.</em></li>
<li>Conversations with 20 tool calls are running out of context. <em>context_manager='auto' and shorter tool outputs.</em></li>
</ol>`,
          },
        ],
        quiz: [
          {
            q: "Which key in a Python stream_async event carries a text delta?",
            options: ["data", "current_tool_use", "result", "message"],
            answer: 0,
            explain: "data holds incremental assistant text. current_tool_use, message, and result carry tool activity, completed messages, and the final AgentResult.",
          },
          {
            q: "Structured output fails validation after the forced retry and no attempt limit was set. What is raised?",
            options: ["StructuredOutputException", "ValueError", "ConcurrencyException", "MaxTokensReachedException"],
            answer: 0,
            explain: "The call raises StructuredOutputException when no valid object is produced. With limits['structured_output_attempts'], it can instead stop with limit_structured_output_attempts.",
          },
          {
            q: "What is the role of a field description in a Pydantic structured-output model?",
            options: [
              "It tells the model what the field means and when to choose a value",
              "It is ignored by the model and only shown in API docs",
              "It replaces validation",
              "It forces the field to be a string",
            ],
            answer: 0,
            explain: "Descriptions are model-facing instructions. Precise semantics and Literal enums make validation succeed more often.",
          },
          {
            q: "With context_manager='auto', what does retrieve_context provide?",
            options: [
              "On-demand access to full content that was archived before truncation or summarization",
              "A tool for retrieving the model provider's API key",
              "A replacement for session persistence",
              "A tool that restores deleted sessions",
            ],
            answer: 0,
            explain: "Archived content stays retrievable while the active window holds summaries or previews.",
          },
          {
            q: "Which hook event can cancel a single tool call before it runs?",
            options: ["BeforeToolCallEvent", "AfterToolsEvent", "AfterInvocationEvent", "MessageAddedEvent"],
            answer: 0,
            explain: "Set event.cancel_tool on BeforeToolCallEvent. BeforeToolsEvent cancels the whole batch.",
          },
          {
            q: "A steering handler returns Guide before a tool call. What happens next?",
            options: [
              "The pending tool call is cancelled and the model receives the reason so it can retry with changes",
              "The tool executes and the reason is appended to its result",
              "The agent pauses for a human decision",
              "The plugin is removed for the rest of the session",
            ],
            answer: 0,
            explain: "Guide is corrective feedback. Proceed runs the tool; Interrupt pauses for a person.",
          },
          {
            q: "What does an Agent Skill expose to the system prompt before activation?",
            options: [
              "Name, description, and location metadata only",
              "Full instructions and resource file contents",
              "All scripts in the skill directory",
              "Nothing; skills cannot be discovered until called",
            ],
            answer: 0,
            explain: "Progressive disclosure keeps the prompt lean; full instructions load when the model activates the skill.",
          },
          {
            q: "You want a hard guarantee that no autonomous refund over $100 is issued. Which answer is strongest?",
            options: [
              "Enforce the limit in a hook and inside tool authorization, then add a human approval gate for exceptions",
              "Add stronger wording to the system prompt",
              "Lower the model temperature",
              "Ask the model to self-check before calling the refund tool",
            ],
            answer: 0,
            explain: "Defense in depth: deterministic code prevents the call; authorization prevents bypass; a human gate handles exceptions.",
          },
        ],
        passing: 6,
        takeaways: [
          "Match the control to the failure class: schema, stream, context manager, hook, skill, or steering.",
          "Prompt instructions guide; hooks and authorization enforce.",
          "Every added reliability layer should be visible in output, metrics, or tests.",
          "Week 3 adds durable state and coordinated specialists on top of these controls.",
        ],
        sources: ["s07", "s08", "s09", "s10", "s12", "s11"],
      },
    ],
  },
]);
