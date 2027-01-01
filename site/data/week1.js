/* Week 1 — Foundations: From Prompt to Agent. Days 1–7. */
window.COURSE_WEEKS = (window.COURSE_WEEKS || []).concat([
  {
    id: "w1",
    number: 1,
    title: "Foundations",
    tag: "Agent loop",
    color: "#e4572e",
    tagline: "What an agent harness is, how the loop runs, and how to give a model tools without giving away control.",
    outcome: "A bounded support agent with two custom tools and a clear system prompt.",
    days: [
      {
        id: "w1d1",
        week: 1,
        day: 1,
        type: "lesson",
        kicker: "The agent loop",
        navTitle: "How agents really work",
        title: "How agents really work",
        duration: "45 min",
        summary: "A model answers; an agent acts. See how Strands turns a stateless model into a reasoning-and-action loop, and what the harness owns.",
        objectives: [
          "Explain the equation model + harness = agent.",
          "Trace one loop iteration: context, model, tool, observation.",
          "Separate prompt, context, and harness engineering.",
          "Read AgentResult.stop_reason, messages, and metrics as evidence.",
        ],
        sections: [
          {
            heading: "A model is not an agent",
            body: `<p>A language model processes one request and produces one completion. It cannot read your order database, remember yesterday's conversation, or notice that it is looping. Those capabilities come from a <strong>harness</strong>: the runtime around the model that supplies instructions, tools, state, boundaries, and a loop.</p>
<p>Strands takes a <strong>model-driven</strong> stance. You define the environment and the boundaries; the model decides which tool to call next and when it has enough information to answer. That is why a Strands agent can be a few lines of code, and why the same agent can handle a request path the developer never enumerated.</p>
<div class="callout callout-note"><div class="callout-icon">DEFINE</div><div class="callout-body"><strong class="callout-title">Agent = model + harness</strong><p>The model reasons. The harness runs the loop, executes tools, keeps history, manages context, persists state, enforces limits, and emits traces. “Agent” is the whole system, not just the model call.</p></div></div>`,
          },
          {
            heading: "The loop, one turn at a time",
            body: `<p>Every invocation follows the same cycle: assemble context, call the model, inspect what it asked for, execute tools if needed, append observations, and repeat. When the model stops requesting tools, the loop exits and returns an <code>AgentResult</code>.</p>
<ol>
<li><strong>Context</strong> — system prompt, user message, tool definitions, and all messages accumulated so far go to the model.</li>
<li><strong>Reason</strong> — the model either writes a final answer or requests one or more tools with typed arguments.</li>
<li><strong>Act</strong> — the harness validates the arguments, executes the tool, and captures either a result or an error.</li>
<li><strong>Observe</strong> — the result is appended to conversation history, and the loop calls the model again.</li>
</ol>
<p>The loop continues until a stop condition: normally <code>end_turn</code>, or a deliberate boundary such as <code>limit_turns</code>, <code>cancelled</code>, <code>interrupt</code>, or <code>guardrail_intervened</code>. The next section of this lesson shows the same cycle as the harness sees it.</p>`,
            diagram: "agent-harness",
          },
          {
            heading: "Three layers of engineering",
            body: `<p>When an agent misbehaves, teams often reach for a longer prompt. That is only one of three layers. Strong agents are designed across all three.</p>`,
            table: {
              headers: ["Layer", "Question it answers", "Examples", "What it cannot fix"],
              rows: [
                ["Prompt engineering", "What should the model know and do?", "Role, policy rules, tone, output format, examples", "Hard limits, missing data, runaway loops"],
                ["Context engineering", "What information is in front of the model right now?", "Retrieved facts, tool outputs, memory injection, summarization, offloading", "Authorization, tool side effects"],
                ["Harness engineering", "What can the system allow, observe, and recover from?", "Loop controls, tool execution, hooks, limits, sessions, guardrails, evals", "Ambiguous instructions or poor model reasoning"],
              ],
            },
          },
          {
            heading: "Model-driven, not workflow-driven",
            body: `<p>A tester asks: “Where is my order, and can I still return it?” The model can choose to call <code>lookup_order</code>, then <code>search_faq</code>, or only one of them, or neither. Because the loop is model-driven, the same agent can handle a new phrasing or a new tool without a developer drawing a new edge.</p>
<p>That flexibility is not a reason to avoid structure. When the order of work is fixed, or a high-impact step needs an approval gate, you add orchestration deliberately in Week 3. The Strands team’s own one-year retrospective reports that on an internal library-renewal evaluation, steering hooks reached a higher pass rate than a graph-workflow implementation by keeping policy checks inside the loop instead of hard-coding every step. Treat that as a case study in choosing the right control, not a universal law: compliance, parallel dependencies, and explicit gates still belong in a Graph or a human approval flow.</p>
<div class="callout callout-warning"><div class="callout-icon">WATCH</div><div class="callout-body"><strong class="callout-title">Do not freeze today’s model into yesterday’s workflow</strong><p>Every fixed step is a place where a better model cannot reason around an edge case. Start with the smallest harness that solves the task; add orchestration when the cost of the model choosing wrong exceeds the cost of specifying the path.</p></div></div>`,
          },
          {
            heading: "What Strands is — and is not",
            body: `<p>Strands is an open-source SDK that runs inside your process. There is no hosted control plane, scheduler, or database to stand up before your first agent; adding it to an existing FastAPI, Express, or Rust service is a dependency and a few lines of code. It is not a model, and it is not a deployment platform. Amazon Bedrock AgentCore Runtime is one runtime you can deploy an agent to, but the SDK itself stays local and provider-agnostic.</p>
<p>As of the December 2026 documentation snapshot, the toolkit has two practical starting points: <strong>Strands harness</strong> (<code>strands-harness</code>), a fully assembled agent returned by <code>create_harness()</code> with tuned defaults, and the <strong>Strands Harness SDK</strong> (<code>strands-agents</code>), the lower-level loop and components this course builds with. The harness returns an ordinary <code>Agent</code>; you can move between the two without a rewrite.</p>`,
            callout: {
              tone: "tip",
              title: "Use the simulator above",
              body: `<p>Step through the <strong>One tool call</strong> and <strong>Runaway needs a limit</strong> scenarios in the interactive panel below. Notice when history grows, when the model is called again, and why the second scenario ends with <code>limit_turns</code> rather than an exception.</p>`,
            },
          },
        ],
        widget: "agent-loop",
        quiz: [
          {
            q: "In the Strands agent loop, what happens immediately after a tool returns its result?",
            options: [
              "The harness appends the observation to history and calls the model again.",
              "The agent returns the tool result directly as the final answer.",
              "The tool is retried automatically until it succeeds.",
              "The system prompt is rewritten with the tool result.",
            ],
            answer: 0,
            explain: "Tool results are observations added to conversation history; the model then decides whether to call another tool or produce the final answer.",
          },
          {
            q: "Which change is harness engineering rather than prompt engineering?",
            options: [
              "Adding a hook that cancels refund calls above $100 before they execute",
              "Rewriting the greeting to sound friendlier",
              "Adding a one-shot example to the system prompt",
              "Specifying the desired output format in the instructions",
            ],
            answer: 0,
            explain: "A hook that enforces a boundary in code is a runtime control. Prompt edits guide behavior; they do not enforce it.",
          },
        ],
        takeaways: [
          "A model is stateless; the harness supplies tools, history, state, and boundaries.",
          "The loop repeats model → tool → observation until a stop condition is reached.",
          "Prompt, context, and harness engineering solve different failure classes.",
          "Design the smallest harness that solves the work; add orchestration when the path itself is the requirement.",
        ],
        sources: ["s03", "s28", "s33", "s34", "s36"],
      },
      {
        id: "w1d2",
        week: 1,
        day: 2,
        type: "lesson",
        kicker: "Setup & providers",
        navTitle: "Your first Strands agent",
        title: "Your first Strands agent",
        duration: "50 min",
        summary: "Install the SDK, pick a model provider, run your first prompt, and know when to start with Strands harness instead of the SDK.",
        objectives: [
          "Install strands-agents and run a minimal Agent.",
          "Configure Amazon Bedrock, Anthropic, OpenAI, Gemini, or Ollama.",
          "Decide between Strands harness and the Strands Harness SDK.",
          "Read the first AgentResult and know how to silence console output.",
        ],
        sections: [
          {
            heading: "Install and run",
            body: `<p>The SDK requires Python 3.10 or newer. Amazon Bedrock is the default provider: if you supply AWS credentials with permission to invoke the model, no model object is needed. The official quickstart installs <code>strands-agents</code> and runs a first prompt in a few lines.</p>`,
            code: [
              {
                title: "Terminal",
                lang: "bash",
                code: "pip install strands-agents\npython -u agent.py",
              },
              {
                title: "agent.py — Bedrock default",
                lang: "python",
                code: 'from strands import Agent\n\n# Bedrock is the default provider when no model is passed.\nagent = Agent()\nresult = agent("What is an agent harness, in one sentence?")\nprint(result)  # str(result) returns the final assistant text',
              },
            ],
          },
          {
            heading: "A library, not a platform",
            body: `<p>Creating an agent is constructing an object in your process. The only service a simple agent reaches is the model provider. That matters for architecture: you can drop an agent behind an existing HTTP route, a background worker, or a CLI without introducing a control plane. The official overview shows an entire FastAPI handler as a route, <code>Agent()</code>, and <code>agent(request.prompt)</code>.</p>
<p>The loop is provider-agnostic. The model is one object you hand to the agent; tools, hooks, limits, and results stay the same when you switch. The trade-off is that provider capabilities are not identical: streaming, tool calling, structured output, prompt caching, and model limits vary by provider and model ID.</p>`,
          },
          {
            heading: "Pick a provider",
            body: `<p>Start with whichever provider you can authenticate today. Use the switchboard below to compare the install extra, auth requirement, model object, and minimal code for the first-party providers in the current docs. Model IDs in examples come from the December 2026 documentation snapshot; always confirm the current catalog and region for your account.</p>`,
          },
          {
            heading: "Harness or SDK?",
            body: `<p>The toolkit now has two on-ramps. Choose by how much of the harness you want to own.</p>`,
            table: {
              headers: ["If you want…", "Start with", "Why"],
              rows: [
                ["A complete agent with tested defaults", "Strands harness: pip install strands-harness; create_harness()", "Model, tools, memory, sessions, context management, hooks, and a tuned system prompt are wired together."],
                ["To control every component", "Strands Harness SDK: pip install strands-agents; Agent(...)", "You choose tools, model, memory, control flow, limits, and policies explicitly. This course builds here."],
                ["Defaults now, control later", "Strands harness, then drop down", "create_harness() returns a normal Agent built on the SDK; override individual defaults without a rewrite."],
              ],
            },
            code: {
              title: "The assembled harness (optional path)",
              lang: "python",
              code: 'from strands_harness import create_harness\n\n# Shell, file tools, web access, memory, sessions, and context management are wired in.\nagent = create_harness()\nagent("Research the top three vector databases and write comparison.md")',
            },
            callout: {
              tone: "warning",
              title: "Defaults have security consequences",
              body: `<p>The assembled harness exposes shell, file, and web tools out of the box, and its session/memory defaults write under local filesystem paths. The docs recommend explicit tool lists and durable storage configuration before production. In this course every tool is listed explicitly.</p>`,
            },
          },
          {
            heading: "The first run in this repo",
            body: `<p>You do not need credentials to see the SDK working. The repo’s labs swap only the model for a deterministic <code>ScriptedModel</code>; the real <code>Agent</code>, tools, hooks, and later orchestrators all run. Run Lab 1 now as a preview, then return on Day 6 to extend it.</p>`,
            code: {
              title: "Preview Lab 1 without credentials",
              lang: "bash",
              code: "uv sync\nuv run python -m labs.week1_support_agent --offline\n\n# later, against a real provider\n# export STRANDS_MODEL=ollama:llama3.1   (or configure AWS credentials for Bedrock)\nuv run python -m labs.week1_support_agent --live",
            },
            callout: {
              tone: "tip",
              title: "Silence the default console output in apps",
              body: `<p>By default a Python Agent streams formatted output to your console. Pass <code>callback_handler=None</code> when you want to control presentation yourself; the return value is still an <code>AgentResult</code>.</p>`,
            },
          },
        ],
        widget: "provider-switch",
        quiz: [
          {
            q: "You want to define your own tools, hooks, and loop limits from scratch. Which starting point matches that goal?",
            options: [
              "The Strands Harness SDK (pip install strands-agents; Agent)",
              "Only the assembled Strands harness (create_harness)",
              "A hosted control plane that Strands requires",
              "Amazon Bedrock AgentCore Runtime alone",
            ],
            answer: 0,
            explain: "The SDK gives you the loop and composable primitives. The assembled harness is built on it and returns a normal Agent, but its defaults come first.",
          },
          {
            q: "You call Agent() with no model and no other provider configuration. What does Strands assume?",
            options: [
              "Amazon Bedrock, using your AWS credentials and model access",
              "OpenAI, using OPENAI_API_KEY",
              "Ollama on localhost:11434",
              "It refuses to run until a model object is passed",
            ],
            answer: 0,
            explain: "Bedrock is the default provider. You need AWS credentials (or a Bedrock API key) and model access enabled in the console.",
          },
        ],
        takeaways: [
          "Strands runs in your process; there is no control plane to stand up first.",
          "Bedrock is the default, but any supported provider swaps in as one model object.",
          "Use Strands harness for assembled defaults, the SDK when you want control, and move between them as needed.",
          "Offline labs use a deterministic model so setup failures are never obscured by credential problems.",
        ],
        sources: ["s01", "s02", "s06", "s25", "s26", "s39"],
      },
      {
        id: "w1d3",
        week: 1,
        day: 3,
        type: "lesson",
        kicker: "Tools I",
        navTitle: "Tools: give the model hands",
        title: "Tools: give the model hands",
        duration: "50 min",
        summary: "A tool is a typed contract. Learn how @tool turns a Python function into a schema the model can choose, call, and recover with.",
        objectives: [
          "Write a well-documented @tool with type hints.",
          "Explain how the docstring and signature become the tool schema.",
          "Use vended tools without ignoring their permissions.",
          "Treat tool errors and token-heavy results as design responsibilities.",
        ],
        sections: [
          {
            heading: "What is a tool?",
            body: `<p>A tool is a function the model may decide to call. The model never executes Python directly; it emits a <code>toolUse</code> block containing a tool name and JSON arguments. The harness validates those arguments, runs the tool, and returns the observation to the model.</p>
<p>That means your tool has two audiences. The Python caller needs a reliable function. The model needs a short, unambiguous contract: what the tool does, when to use it, what each argument means, and what shape the result takes. Strands generates the model-facing schema from your docstring and type hints.</p>
<div class="callout callout-warning"><div class="callout-icon">SECURITY</div><div class="callout-body"><strong class="callout-title">Tools run with host-process permissions</strong><p>Every custom, vended, community, or MCP tool executes with the permissions of your application. The shared-responsibility model is real: audit file access, network calls, shell execution, and credential exposure before giving a tool to an agent.</p></div></div>`,
            diagram: "tool-contract",
          },
          {
            heading: "Write your first @tool",
            body: `<p>This is the order lookup used by the Northstar labs. The first docstring paragraph becomes the tool description; the <code>Args</code> section describes each parameter; the return annotation tells the model what to expect. Keep the description focused on <em>when</em> to use the tool, and keep the return value compact.</p>`,
            code: {
              title: "A typed, documented tool",
              lang: "python",
              code: 'from strands import tool\nimport json\n\n@tool\ndef lookup_order(order_id: str) -> str:\n    """Look up a Northstar order by its order ID.\n\n    Use this before answering questions about order status, tracking,\n    delivery ETA, order contents, or return eligibility.\n\n    Args:\n        order_id: The Northstar order ID, for example "NS-1042".\n    """\n    order = ORDERS.get(order_id.strip().upper())\n    if not order:\n        return json.dumps({"error": f"No order found with ID {order_id!r}."})\n    return json.dumps(order)',
            },
          },
          {
            heading: "What the model actually sees",
            body: `<p>The decorator combines the description, input schema, and tool name into a tool specification. The model chooses tools by reading these descriptions. Vague or overlapping descriptions are the most common reason an agent picks the wrong tool.</p>`,
            code: {
              title: "The generated contract, conceptually",
              lang: "json",
              code: '{\n  "name": "lookup_order",\n  "description": "Look up a Northstar order by its order ID...",\n  "inputSchema": {\n    "type": "object",\n    "properties": {\n      "order_id": {"type": "string", "description": "The Northstar order ID, for example NS-1042."}\n    },\n    "required": ["order_id"]\n  }\n}',
            },
          },
          {
            heading: "Custom, vended, or MCP?",
            body: `<p>Strands supports three practical sources of tools, and one agent can mix them. Start with the one that gives you the clearest contract and the smallest blast radius.</p>`,
            table: {
              headers: ["Source", "What it is", "Reach for it when", "Watch out for"],
              rows: [
                ["Custom @tool", "A Python function in your codebase", "You own the logic and want explicit types, validation, and side effects", "You own permissions, errors, and token size of results"],
                ["Vended tool", "Ready-made tool shipped with the SDK, e.g. file_editor, shell, http_request, notebook", "You need standard file, shell, web, or notebook capability", "Broad host permissions; audit and restrict before exposing to untrusted input"],
                ["MCP tool", "Tool discovered from an MCP server process or remote URL", "The capability already exists behind a standard protocol or separate service", "Supply-chain trust, network access, and lifecycle management"],
              ],
            },
            callout: {
              tone: "note",
              title: "Vended tools replaced the old community package",
              body: `<p>The docs now point to <code>strands.vended_tools</code> for file editing, shell, HTTP, notebook, and other built-ins. Older tutorials import <code>strands_tools</code> from the community package; follow the migration guide instead of copying stale imports.</p>`,
            },
          },
          {
            heading: "Errors, results, and tool design",
            body: `<p>When a tool raises, the default execution system captures the error and returns it to the model as an error tool result so the loop can recover or try another path. That is useful, but it is not a substitute for validation: a good tool rejects bad input early, returns a clear error message, and never leaks a stack trace, secret, or another customer’s data.</p>
<ul>
<li><strong>Return only what the model needs.</strong> A shipping summary beats a 40-field database row; every result is replayed in context on later turns.</li>
<li><strong>Make failures legible.</strong> “Order NS-9999 not found; IDs look like NS-1042” is recoverable. An empty string is not.</li>
<li><strong>Validate arguments.</strong> Check ranges, formats, ownership, and authorization inside the tool, not only in the prompt.</li>
<li><strong>Keep tool counts tight.</strong> Every tool schema is prompt overhead, and overlapping descriptions cause wrong selections.</li>
<li><strong>Support cooperative cancellation.</strong> Long-running tools can accept a <code>tool_context</code> and poll its cancel signal; otherwise a running tool finishes before cancellation is observed.</li>
</ul>`,
          },
          {
            heading: "Inspect what happened",
            body: `<p>After an invocation, <code>agent.messages</code> shows the full loop: user turn, assistant text, tool requests, and tool results. <code>result.metrics.tool_metrics</code> shows which tools ran, how often, and with what success count. Make inspecting both a habit before you add more complexity.</p>`,
            code: {
              title: "Read the loop's own record",
              lang: "python",
              code: 'result = agent("Where is order NS-1042, and can I return it?")\n\nprint("stop:", result.stop_reason)\nprint("messages:", len(agent.messages))\nfor name, metrics in result.metrics.tool_metrics.items():\n    print(name, "calls=", metrics.call_count, "successes=", metrics.success_count)\n\n# Tool results live in user messages as toolResult blocks.\nfor message in agent.messages:\n    for block in message["content"]:\n        if "toolResult" in block:\n            print("observation:", block["toolResult"])',
            },
          },
        ],
        quiz: [
          {
            q: "Where does the model-facing description and argument schema for a Python @tool come from?",
            options: [
              "The function's docstring and type hints, which Strands converts into a tool specification",
              "A separate OpenAPI file that must be written by hand for every tool",
              "The function body, which the model reads at runtime",
              "Only the tool's name; the model infers arguments",
            ],
            answer: 0,
            explain: "Strands uses the first docstring paragraph and Args section together with type hints to build the tool schema. Clear descriptions directly improve tool selection.",
          },
          {
            q: "A tool raises a ValueError while an agent is running. What happens by default?",
            options: [
              "The error is captured and returned to the model as an error tool result so the loop can recover",
              "The entire agent process crashes immediately",
              "The tool is silently retried until it succeeds",
              "The exception is ignored and the model sees an empty success result",
            ],
            answer: 0,
            explain: "Tool-body failures are fed back to the model for recovery. Configuration errors, exhausted model retries, and hook failures can still propagate.",
          },
        ],
        takeaways: [
          "Tools are typed contracts: docstring, type hints, and return shape are model-facing API.",
          "The model chooses tools; your code validates and executes them with host permissions.",
          "Prefer concise, structured tool results; every observation consumes context on later turns.",
          "Audit vended and MCP tools as carefully as code you write yourself.",
        ],
        sources: ["s01", "s03", "s04", "s35"],
      },
      {
        id: "w1d4",
        week: 1,
        day: 4,
        type: "lesson",
        kicker: "Tools II · MCP",
        navTitle: "MCP and the tool ecosystem",
        title: "MCP and the tool ecosystem",
        duration: "50 min",
        summary: "Connect external tools through the Model Context Protocol, choose transports, and decide when a capability should be code you own versus a server you connect.",
        objectives: [
          "Explain MCP and when it beats a custom @tool.",
          "Create an MCPClient with stdio and pass it directly to an Agent.",
          "Choose between stdio, Streamable HTTP, and SSE; understand managed lifecycle.",
          "Apply least privilege, pinning, and tool budgets to external servers.",
        ],
        sections: [
          {
            heading: "Why MCP exists",
            body: `<p>Your agent needs tools that live outside your Python process: a documentation search service, a ticketing system, a database gateway, a browser. The Model Context Protocol (MCP) gives those capabilities a standard interface. Strands loads an MCP server's tools and hands them to the model like any other tool; you can mix MCP and custom tools in one agent.</p>
<p>A custom <code>@tool</code> is still the simplest choice when you own the logic. MCP earns its keep when the capability is already exposed by an MCP server, maintained by another team, or needs to be shared across agents and languages.</p>`,
          },
          {
            heading: "Connect an MCP server",
            body: `<p>The Python quickstart uses an <code>MCPClient</code> with a stdio transport. Passing the client directly in <code>Agent(tools=[mcp_client])</code> lets Strands manage the connection lifecycle: it connects when needed and can pick up tool-list changes announced by the server. The <code>uvx</code> command below starts the AWS documentation MCP server; it requires <code>uv</code> on your PATH.</p>`,
            code: {
              title: "MCPClient with stdio",
              lang: "python",
              code: 'from mcp import StdioServerParameters, stdio_client\nfrom strands import Agent\nfrom strands.tools.mcp import MCPClient\n\nmcp_client = MCPClient(lambda: stdio_client(\n    StdioServerParameters(\n        command="uvx",\n        args=["awslabs.aws-documentation-mcp-server@latest"],\n    )\n))\n\nagent = Agent(tools=[mcp_client])\nagent("What is AWS Lambda, in two sentences?")',
            },
          },
          {
            heading: "Transports and lifecycle",
            body: `<p>Only the transport object changes across connection patterns.</p>`,
            table: {
              headers: ["Transport", "Use when", "Notes"],
              rows: [
                ["stdio", "Local MCP server launched as a child process", "Simplest; the server runs with your process's permissions and inherits its environment"],
                ["Streamable HTTP", "Remote MCP server reachable over HTTP", "Supports OAuth or AWS IAM auth; pin endpoints and validate TLS"],
                ["SSE", "Older HTTP server-sent-events servers", "Compatibility path for servers that have not moved to Streamable HTTP"],
              ],
            },
            code: [
              {
                title: "Managed: pass the client directly",
                lang: "python",
                code: 'agent = Agent(tools=[mcp_client])\nresult = agent("Search the AWS docs for Lambda cold starts.")',
              },
              {
                title: "Manual: control the session yourself",
                lang: "python",
                code: 'with mcp_client:\n    tools = mcp_client.list_tools_sync()   # fixed snapshot inside this context\n    agent = Agent(tools=tools)\n    agent("Search the AWS docs for Lambda cold starts.")',
              },
              {
                title: "Load several servers from configuration",
                lang: "python",
                code: 'clients = MCPClient.load_servers(\n    {\n        "mcpServers": {\n            "documentation": {\n                "command": "uvx",\n                "args": ["awslabs.aws-documentation-mcp-server@latest"],\n            },\n            "internal-api": {\n                "url": "https://mcp.internal.example.com/mcp/",\n                "auth": {\n                    "client_id": "${MCP_CLIENT_ID}",\n                    "client_secret": "${MCP_CLIENT_SECRET}",\n                    "issuer": "https://auth.example.com",\n                    "scopes": ["mcp:tools"],\n                },\n            },\n        }\n    },\n    prefix_with_server_name=True,\n)\nagent = Agent(tools=clients)',
              },
            ],
            callout: {
              tone: "note",
              title: "Lifecycle differs by SDK",
              body: `<p>Python’s managed client uses a tool provider and automatic lifecycle. In TypeScript, an agent’s <code>shutdown()</code> closes the clients it connected; a shared client stays alive until every agent using it shuts down. Read the lifecycle section for your language before holding a connection across requests.</p>`,
            },
          },
          {
            heading: "Treat MCP servers as dependencies with risk",
            body: `<p>An MCP server is code and network access you did not write. A tool that can read files, query a database, or send messages is a potential exfiltration path if the agent is manipulated. Apply the same discipline you would to a production service dependency.</p>
<ul>
<li><strong>Pin versions</strong> instead of tracking <code>@latest</code> in production; review updates.</li>
<li><strong>Allowlist the tools you need</strong>; do not expose an entire server catalog to an agent working on a narrow task.</li>
<li><strong>Use least-privilege credentials</strong> per server. Separate read and write identities; never pass broad admin tokens.</li>
<li><strong>Run untrusted servers in a container or microVM</strong>, with restricted network egress and no host secrets in the environment.</li>
<li><strong>Rate-limit side-effect tools</strong> with hooks or tool quotas; MCP does not make a write idempotent.</li>
</ul>`,
            callout: {
              tone: "important",
              title: "Tool discovery is not authorization",
              body: `<p>A server advertising a tool does not mean the agent should call it. Permission belongs in your application: explicit tool lists, scoped credentials, authorization checks, and human approval for high-impact actions.</p>`,
            },
          },
          {
            heading: "Keep the catalog small",
            body: `<p>Every tool description consumes context and creates selection ambiguity. When an agent has dozens of overlapping tools, “which tool should I call?” becomes harder than the task. Start with the two or three capabilities the workflow needs, measure tool-selection errors in an eval, and add tools only when a concrete case requires them.</p>
<p>Production guidance is consistent on this point: pass an explicit list of tools, keep automatic loading/reloading disabled in stable services, and review which tools are actually used. In the Week 3 multi-agent lesson you will see how delegating to a specialist with a smaller toolset is another way to shrink the model's choice set.</p>`,
          },
        ],
        quiz: [
          {
            q: "Which MCP transport launches a local server as a child process and talks over stdin/stdout?",
            options: ["stdio", "Streamable HTTP", "SSE", "gRPC"],
            answer: 0,
            explain: "stdio is the local-process transport. Streamable HTTP and SSE are for remote HTTP servers.",
          },
          {
            q: "What is the best reason to choose an MCP tool over writing a custom @tool?",
            options: [
              "The capability already lives behind an MCP server or needs to be shared across services and languages",
              "MCP tools always run faster than local functions",
              "MCP tools are automatically authorized and safe",
              "MCP removes the need to describe tools to the model",
            ],
            answer: 0,
            explain: "MCP standardizes discovery and invocation of external capabilities. It does not remove trust, latency, authorization, or description-quality concerns.",
          },
        ],
        takeaways: [
          "MCP connects external tools; custom tools remain the simplest choice for application code you own.",
          "Pass a managed client directly, or use a context manager when you need explicit session control.",
          "External servers carry supply-chain and permission risk; pin, allowlist, isolate, and scope credentials.",
          "Tool count is a context and reliability budget, not a scoreboard.",
        ],
        sources: ["s04", "s05", "s02", "s29"],
      },
      {
        id: "w1d5",
        week: 1,
        day: 5,
        type: "lesson",
        kicker: "Loop control",
        navTitle: "Prompts, messages, limits, stop reasons",
        title: "Prompts, messages, limits, stop reasons",
        duration: "55 min",
        summary: "System prompts set direction, messages carry state, limits bound work, and stop reasons tell your application what to do next.",
        objectives: [
          "Write a system prompt that defines role, policy, tool use, tone, and escalation.",
          "Explain how messages and tool results form the working history.",
          "Set turn, total-token, output-token, and structured-output-attempt limits.",
          "Handle stop reasons, cancellation, and retries deliberately.",
        ],
        sections: [
          {
            heading: "The system prompt is an operating manual",
            body: `<p>A useful system prompt tells the model who it is, what it may do, which tools to prefer, how to communicate, and when to stop or escalate. For Northstar, the prompt is short enough to read in one pass and explicit about the $100 refund boundary it cannot enforce on its own.</p>`,
            code: {
              title: "Northstar's policy prompt",
              lang: "python",
              code: 'SUPPORT_SYSTEM_PROMPT = """You are the Northstar Outfitters Support Copilot. You help customers with orders, shipping, returns, and product questions.\n\nPolicies:\n- Only discuss Northstar Outfitters orders, products, shipping, returns, and refunds.\n- Always look up an order before stating its status, tracking number, or eligibility.\n- Never invent an order status, refund, or policy. If a tool returns no data, say so and offer a handoff.\n- Refunds above $100.00 require human approval; do not claim one has been issued.\n- Use a warm, concise, professional tone. Never include full email addresses or phone numbers in summaries.\n- If the request is ambiguous, ask one focused clarifying question instead of guessing."""',
            },
            callout: {
              tone: "warning",
              title: "Prompts guide; they do not enforce",
              body: `<p>“Never refund above $100” belongs in the prompt for good behavior, but a model can still call the refund tool. Enforcement is a <code>BeforeToolCallEvent</code> hook, tool-side authorization, or a human approval interrupt. Week 2 and Week 4 make that separation concrete.</p>`,
            },
          },
          {
            heading: "Messages are the working memory",
            body: `<p>Conversation history alternates user and assistant messages. Tool results are carried as blocks inside user messages. On each loop iteration the whole history is resent to the model, which is why context grows and why tool outputs should be concise.</p>`,
            code: {
              title: "Inspect the shape of history",
              lang: "python",
              code: 'result = agent("Where is order NS-1042?")\n\nfor message in agent.messages:\n    kinds = [list(block.keys())[0] for block in message["content"]]\n    print(message["role"], kinds)\n\n# Typical shape after one tool call:\n# user      ["text"]\n# assistant ["toolUse"]\n# user      ["toolResult"]\n# assistant ["text"]',
            },
          },
          {
            heading: "Limits are part of the API contract",
            body: `<p>Strands exposes four per-invocation limits. Set the ones your request budget needs; no limit applies unless you pass one. They are checked before each loop turn, so a model call or tool already in flight can finish and overshoot a token cap slightly. The history stays valid and reinvokable after a limit stop.</p>`,
            table: {
              headers: ["Limit", "Caps", "Typical use"],
              rows: [
                ["turns", "Model calls (each followed by any tools it requested) for the request", "Prevent runaway tool loops; bound expected workflow depth"],
                ["total_tokens", "Cumulative input + output tokens across model calls in the request", "End-to-end spend budget; note cached tokens still count"],
                ["output_tokens", "Cumulative model-generated tokens", "Cap generative verbosity separately from input replay"],
                ["structured_output_attempts", "Failed structured-output attempts before giving up", "Bound retry loops when a schema is hard to satisfy"],
              ],
            },
            code: {
              title: "Bound a call and branch on why it stopped",
              lang: "python",
              code: 'result = agent(\n    "Check inventory for SKU-TRAIL-9W and confirm availability.",\n    limits={"turns": 4, "total_tokens": 8_000, "output_tokens": 1_500},\n)\n\nif result.stop_reason == "end_turn":\n    deliver(result)\nelif result.stop_reason in {"limit_turns", "limit_total_tokens", "limit_output_tokens"}:\n    escalate_or_retry_later(result)      # graceful budget exhaustion\nelif result.stop_reason in {"guardrail_intervened", "content_filtered", "refusal"}:\n    apply_safety_policy(result)          # do not retry blindly\nelif result.stop_reason == "interrupt":\n    collect_human_input(result.interrupts)',
            },
            callout: {
              tone: "important",
              title: "One call can overshoot; tools finish first",
              body: `<p>Token limits are checked between turns. A model call can use more than the remaining budget, and tools requested by the previous turn finish before the next check. Wall-clock deadlines are separate: pass a <code>cancel_signal</code> and set a timer, or call <code>agent.cancel()</code> from a watchdog. Limits cover nested agents invoked as tools; hand-written tools that start their own agent should forward the invocation context to join the request.</p>`,
            },
          },
          {
            heading: "Stop reasons are a contract with your application",
            body: `<p>Do not treat every non-answer as an exception. Most endings are typed outcomes your code should branch on.</p>`,
            table: {
              headers: ["stop_reason", "Meaning", "What your app should do"],
              rows: [
                ["end_turn / stop_sequence", "The model finished normally or hit a configured stop sequence", "Deliver the result"],
                ["tool_use", "The loop ended after a tool batch without a final text response (for example during structured output capture)", "Inspect the result object; usually read structured_output"],
                ["limit_turns / limit_total_tokens / limit_output_tokens", "Graceful budget exhaustion; history remains valid", "Report, retry later with a higher budget, or escalate"],
                ["limit_structured_output_attempts", "Schema retries exhausted; no structured output", "Fallback path; do not parse free text"],
                ["cancelled", "Stopped by <code>cancel_signal</code> or <code>agent.cancel()</code>", "Stop work; release resources"],
                ["interrupt", "Paused for human input; interrupts are pending", "Collect responses and resume"],
                ["guardrail_intervened / content_filtered / refusal", "A safety control or model refusal stopped output", "Apply policy; do not blindly retry"],
              ],
            },
          },
          {
            heading: "Cancellation and retries",
            body: `<p>Use an external <code>threading.Event</code> passed as <code>cancel_signal</code> for a per-request deadline or disconnect; use <code>agent.cancel()</code> when another component owns the running agent. The signal is observed during streaming, before tools, and before the next model call. Once a tool starts, cancellation is cooperative: only the tool can stop early, so poll the cancel signal inside long-running work.</p>
<p>Model providers already retry transient failures with backoff; tune retry strategies when the defaults do not fit your SLO. A tool-level retry can be built with hooks, but avoid retrying side-effecting tools without idempotency keys. Never auto-retry a guardrail intervention as if it were a network blip.</p>`,
          },
          {
            heading: "AgentResult is the receipt",
            body: `<p>Every call returns an <code>AgentResult</code> with the final <code>message</code>, <code>stop_reason</code>, <code>metrics</code>, optional <code>structured_output</code>, pending <code>interrupts</code>, and invocation context. <code>str(result)</code> is a convenience that extracts assistant text. Log the stop reason and token usage at your application boundary; those two fields explain most production surprises.</p>`,
          },
        ],
        quiz: [
          {
            q: "Which stop_reason indicates that a turn limit ended the run gracefully while leaving history valid?",
            options: ["limit_turns", "cancelled", "max_tokens", "tool_use"],
            answer: 0,
            explain: "limit_turns, limit_total_tokens, and limit_output_tokens are graceful budget outcomes. max_tokens is a provider-side truncation error; cancelled means an external stop.",
          },
          {
            q: "After a tool executes successfully, where does its result go?",
            options: [
              "It is appended to conversation history before the next model call.",
              "It is returned directly to the caller as the final answer.",
              "It is stored only in metrics, not shown to the model.",
              "It overwrites the original user message.",
            ],
            answer: 0,
            explain: "The observation becomes part of the context the next model call sees. That is how the model reasons over tool output.",
          },
        ],
        takeaways: [
          "A system prompt defines behavior; code enforces boundaries.",
          "History grows every turn and every tool result is replayed to the model.",
          "Limits are checked between turns; add external wall-clock cancellation for slow work.",
          "Branch on stop_reason instead of treating every non-answer as a crash.",
        ],
        sources: ["s03", "s15", "s27", "s29"],
      },
      {
        id: "w1d6",
        week: 1,
        day: 6,
        type: "lab",
        kicker: "Lab 1",
        navTitle: "Lab 1: First support agent",
        title: "Lab 1 — Build Northstar's first support agent",
        duration: "60–90 min",
        summary: "Assemble the smallest useful Northstar agent: a policy prompt, lookup_order and search_faq tools, explicit limits, and a readable run report.",
        objectives: [
          "Implement two @tool functions with clear descriptions and type hints.",
          "Run the same Agent offline and against a live model provider.",
          "Read stop reason, tool metrics, token usage, and history length.",
          "Explain why the model selected each tool for the demo prompt.",
        ],
        sections: [
          {
            heading: "The brief",
            body: `<p>Northstar Outfitters receives a message: <em>“Where is my order NS-1042, and can I still return the trail shoes if they do not fit?”</em> The agent has two tools: <code>lookup_order</code> for order facts and <code>search_faq</code> for policy. It must look up the order before stating status or eligibility, answer concisely, and stay inside explicit limits.</p>
<p><strong>Success criteria:</strong> both tools are called, the final answer includes the real status/ETA and the return window, the run ends with <code>end_turn</code>, and no tool returns data it should not expose.</p>`,
          },
          {
            heading: "Read the lab",
            body: `<p>Open <code>labs/week1_support_agent.py</code>. The offline run uses <code>ScriptedModel</code> to choose the same two tool calls a well-behaved model would make; the real <code>Agent</code>, <code>@tool</code> decorator, tool registry, limits, and <code>AgentResult</code> are all exercised. The live run swaps in a real provider with the same build function.</p>`,
            code: {
              title: "labs/week1_support_agent.py — the agent wiring",
              lang: "python",
              code: 'def build_agent(model) -> Agent:\n    return Agent(\n        model=model,\n        system_prompt=SUPPORT_SYSTEM_PROMPT,\n        tools=[lookup_order, search_faq],\n        callback_handler=None,\n    )\n\nresult = agent(\n    USER_PROMPT,\n    limits={"turns": 5, "total_tokens": 6000, "output_tokens": 1200},\n)',
            },
          },
          {
            heading: "What to notice in the output",
            body: `<ul>
<li><code>STOP REASON: end_turn</code> means the model stopped asking for tools after two observations.</li>
<li><code>TOOLS USED: lookup_order, search_faq</code> comes from <code>result.metrics.tool_metrics</code>, not from string parsing.</li>
<li><code>MESSAGES IN HISTORY: 6</code> reflects user → tool request → tool result → tool request → tool result → final assistant message.</li>
<li><code>METRICS</code> shows cumulative tokens across all three model calls, so you can see the cost of replaying history.</li>
</ul>`,
          },
          {
            heading: "Extend it",
            body: `<p>Finish the lab run first, then try at least two extensions in your own copy or branch:</p>
<ol>
<li><strong>Add a guardrail in the tool.</strong> Make <code>lookup_order</code> reject IDs that do not match <code>NS-\\d{4}</code> with a clear error object. Verify the model can recover from the error observation.</li>
<li><strong>Add a third specialist tool.</strong> Implement <code>check_return_eligibility(order_id)</code> that combines order data and policy, and update the system prompt so the model knows when to use it instead of <code>search_faq</code>.</li>
<li><strong>Measure a tighter budget.</strong> Lower <code>total_tokens</code> until the call stops with <code>limit_total_tokens</code>. Confirm <code>agent.messages</code> still ends in a valid state and explain what the application should do next.</li>
</ol>`,
          },
        ],
        lab: {
          id: "week1",
          title: "Lab 1 — First support agent",
          description: "Run the real Strands loop with two custom tools and a deterministic scripted model. No credentials required.",
          duration: "20–30 min",
          command: "uv run python -m labs.week1_support_agent --offline",
          liveCommand: "uv run python -m labs.week1_support_agent --live",
          liveNote: "uses STRANDS_MODEL, or Amazon Bedrock defaults when unset",
          steps: [
            { title: "Run it offline", body: "Press the button below or run the command. No API key or cloud account is needed." },
            { title: "Read the result block", body: "Check the answer, stop reason, tools used, history length, and cumulative token metrics." },
            { title: "Switch to a live model (optional)", body: "Configure Ollama or Bedrock, then run with --live. Compare the answer and metrics; model wording will differ." },
            { title: "Extend the contract", body: "Try one of the three extensions above and re-run. Keep the original expected output as a regression check." },
          ],
          expected: [
            "STOP REASON: end_turn",
            "TOOLS USED: lookup_order, search_faq",
            "SCRIPTED CHECK: lookup_order=True, search_faq=True, model_calls=3",
            "TOOL METRIC: lookup_order calls=1 successes=1",
          ],
          file: "labs/week1_support_agent.py",
        },
        quiz: [
          {
            q: "The offline lab replaces the model with ScriptedModel. Why does it still validate agent-loop behavior?",
            options: [
              "The real Agent, @tool registry, tool execution, limits, and AgentResult run unchanged; only the model's tool choices are scripted",
              "It does not; nothing meaningful runs without a real LLM",
              "ScriptedModel bypasses the agent loop and calls the tools directly",
              "It only tests the Python syntax of the tool functions",
            ],
            answer: 0,
            explain: "The model is one replaceable object. Tool selection is scripted, but validation, execution, history, limits, metrics, and stop reasons all come from the real SDK.",
          },
          {
            q: "What does passing callback_handler=None to Agent do?",
            options: [
              "Disables the default streamed console output; the Agent still returns an AgentResult",
              "Disables all tools and forces direct answers",
              "Turns off token metrics collection",
              "Forces the model to stream only to the browser",
            ],
            answer: 0,
            explain: "callback_handler controls presentation of events in synchronous Python. It does not change the loop, tools, metrics, or structured output.",
          },
        ],
        takeaways: [
          "The smallest useful agent is a clear prompt, two sharp tools, and explicit limits.",
          "Tool metrics and message history are evidence; read them before adding features.",
          "Offline scripted runs make loop behavior testable in CI without credentials.",
          "Live mode should be a model swap, not a rewrite.",
        ],
        sources: ["s01", "s03", "s04", "s30"],
      },
      {
        id: "w1d7",
        week: 1,
        day: 7,
        type: "review",
        kicker: "Week 1 review",
        navTitle: "Review 1: Foundations",
        title: "Week 1 review — Foundations",
        duration: "45 min",
        summary: "Consolidate the agent loop, prompt and tool contracts, provider choice, and loop limits with a mixed quiz and a whiteboard challenge.",
        sections: [
          {
            heading: "The week in five sentences",
            body: `<ol>
<li>An agent is a model plus a harness; the harness owns the loop, tools, context, state, and boundaries.</li>
<li>Tools are typed contracts generated from Python functions; the model chooses, the harness executes.</li>
<li>MCP connects external tools through a standard protocol, but discovery is not authorization.</li>
<li>System prompts guide behavior; messages carry working history; limits bound each invocation.</li>
<li><code>AgentResult.stop_reason</code> tells your application whether to deliver, retry, escalate, or apply a safety policy.</li>
</ol>`,
          },
          {
            heading: "Whiteboard challenge",
            body: `<p>Without looking at your notes, draw the loop for: <em>“Can I return the trail shoes from order NS-1042, and what is the refund timeline?”</em> Mark:</p>
<ul>
<li>the two tool calls the model might choose and the observation each returns;</li>
<li>where conversation history grows and what gets replayed to the model;</li>
<li>where a turn limit is checked and which stop reason ends a normal run;</li>
<li>one thing a system prompt cannot enforce, and the harness control that would.</li>
</ul>
<p>If you can explain the drawing in two minutes, you have the Week 1 model.</p>`,
          },
          {
            heading: "Common confusions to clear up",
            body: `<table class="quiz-table"><thead><tr><th>Confusion</th><th>Clarification</th></tr></thead><tbody>
<tr><td>“The prompt is the safety policy.”</td><td>Prompts steer. Hooks, tool authorization, guardrails, and human approval enforce.</td></tr>
<tr><td>“Strands runs the model.”</td><td>Strands calls a model provider. The provider hosts the model; Strands drives the loop in your process.</td></tr>
<tr><td>“A tool error breaks the agent.”</td><td>By default it returns an error observation to the model so the loop can recover; configuration and exhausted retries still raise.</td></tr>
<tr><td>“A limit raises an exception.”</td><td>Turn and token limits return a result with a <code>limit_*</code> stop reason and valid history. A per-response output truncation raises <code>MaxTokensReachedException</code>.</td></tr>
<tr><td>“More tools means more capable.”</td><td>More tools means more prompt overhead and selection ambiguity. Start with the two or three the job needs.</td></tr>
</tbody></table>`,
          },
        ],
        quiz: [
          {
            q: "Which equation matches the Strands framing?",
            options: ["Agent = model + harness", "Agent = model + prompt", "Agent = workflow graph + database", "Agent = system prompt + temperature"],
            answer: 0,
            explain: "The harness is the runtime around the model: loop, tools, context, state, lifecycle controls, and observability.",
          },
          {
            q: "What is the first thing the model receives in an agent loop turn?",
            options: [
              "The system prompt, user input, tool definitions, and accumulated history",
              "Only the latest user message, with history discarded",
              "Only the list of tool outputs, with the user message removed",
              "The Python source code of the tools",
            ],
            answer: 0,
            explain: "Context accumulates: every turn resends the system prompt, conversation history, tool list, and current request.",
          },
          {
            q: "Where do a @tool function's model-facing name, description, and arguments come from?",
            options: [
              "The function name, docstring, and type hints, converted by the decorator",
              "A hand-written OpenAPI spec stored next to the function",
              "The module filename and return annotation only",
              "The model guesses them from the function body",
            ],
            answer: 0,
            explain: "Strands builds the tool spec from the docstring (description and Args) plus the typed signature.",
          },
          {
            q: "A tool raises an exception inside its body. What does Strands do by default?",
            options: [
              "Returns the error to the model as an error tool result so it can recover",
              "Terminates the Python process",
              "Ignores the tool call and proceeds without a result",
              "Retries the tool forever",
            ],
            answer: 0,
            explain: "Tool failures become observations the model can react to. The tool should still validate inputs and return clean errors.",
          },
          {
            q: "You configure no model provider. What does Agent() use by default?",
            options: [
              "Amazon Bedrock with your AWS credentials and model access",
              "OpenAI with OPENAI_API_KEY",
              "A built-in local model bundled with the SDK",
              "Ollama on localhost:11434",
            ],
            answer: 0,
            explain: "Bedrock is the default. You can switch by passing a provider-specific model object.",
          },
          {
            q: "A call ends with stop_reason='limit_turns'. What is true?",
            options: [
              "The turn budget was exhausted gracefully; history remains valid and reinvokable",
              "The model provider rate-limited the request and the call was lost",
              "The user cancelled the request, so all history was discarded",
              "The tool crashed and the loop aborted",
            ],
            answer: 0,
            explain: "limit_turns is a graceful exit checked before the next turn. The application can report, escalate, or retry with a higher budget.",
          },
          {
            q: "What does callback_handler=None change when creating an Agent?",
            options: [
              "It disables the default formatted console output while keeping the AgentResult",
              "It disables all tools",
              "It prevents the model from calling more than one tool",
              "It makes the Agent provider-agnostic",
            ],
            answer: 0,
            explain: "The callback handler is presentation only. Loop behavior, tools, and metrics still run.",
          },
          {
            q: "Which statement about MCP is correct?",
            options: [
              "MCP standardizes how external tools are discovered and called; your application still owns authorization",
              "MCP tools are automatically safe because they come from a server",
              "MCP can only connect local Python functions",
              "Using MCP removes the need to describe tools to the model",
            ],
            answer: 0,
            explain: "MCP is a protocol, not a trust boundary. Pin versions, allowlist tools, scope credentials, and isolate servers.",
          },
        ],
        passing: 6,
        takeaways: [
          "If you can trace one request from prompt to observation to stop reason, the rest of Strands is composable detail.",
          "Keep a short list of tool contracts and a short list of policy boundaries.",
          "Move to Week 2 to make responses typed, streamed, context-aware, and enforced in code.",
        ],
        sources: ["s01", "s03", "s04", "s05", "s15", "s27"],
      },
    ],
  },
]);
