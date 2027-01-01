/* Week 3 — State & teams: sessions, memory, multi-agent, human approval. Days 15–21. */
window.COURSE_WEEKS = (window.COURSE_WEEKS || []).concat([
  {
    id: "w3",
    number: 3,
    title: "State & teams",
    tag: "Coordination",
    color: "#345f86",
    tagline: "Carry state across sessions, remember what matters, and coordinate specialists without losing control.",
    outcome: "A stateful specialist team with memory, sessions, routing, and a human approval gate.",
    days: [
      {
        id: "w3d1",
        week: 3,
        day: 15,
        type: "lesson",
        kicker: "Sessions",
        navTitle: "Sessions: resume the conversation",
        title: "Sessions: resume the conversation",
        duration: "50 min",
        summary: "A session persists messages and agent state so a new process can pick up where the last one stopped. Learn what it stores, how to configure it, and what it is not.",
        objectives: [
          "Explain what a session contains and when to use it.",
          "Configure SnapshotSessionManager with durable storage.",
          "Avoid deprecated repository-format managers for new Python work.",
          "Choose correctly between a session, long-term memory, and context management.",
        ],
        sections: [
          {
            heading: "What a session is",
            body: `<p>Without persistence, every <code>Agent</code> starts from an empty history. A session captures the stateful information an agent needs to continue: conversation messages, agent key-value state, and conversation/context-manager state. For multi-agent systems, the orchestrator can persist its own state, per-agent state, shared context, and node transition history.</p>
<p>“Session” answers: <em>can this conversation or workflow resume after a restart or on another machine?</em> It does not automatically summarize what is in the prompt, and it is not a semantic long-term memory store.</p>`,
          },
          {
            heading: "Configure a session",
            body: `<p>The recommended Python manager for new single-agent sessions is <code>SnapshotSessionManager</code>, backed by a <code>Storage</code> implementation. Give each conversation a stable, unique <code>session_id</code>; a new Agent object with the same id restores state when it initializes.</p>`,
            code: [
              {
                title: "Persist and resume with SnapshotSessionManager",
                lang: "python",
                code: 'from strands import Agent\nfrom strands.session import SnapshotSessionManager\nfrom strands.storage import LocalFileStorage\n\nsession = SnapshotSessionManager(\n    session_id="customer-42",\n    storage=LocalFileStorage("./sessions/"),\n)\n\nagent = Agent(session_manager=session, callback_handler=None)\nagent("Please note that order NS-1042 is Dana\'s order.")\n\n# Later, in a new process or request:\nsession2 = SnapshotSessionManager(\n    session_id="customer-42",\n    storage=LocalFileStorage("./sessions/"),\n)\nagent2 = Agent(session_manager=session2, callback_handler=None)\nprint(agent2.session_id)          # "customer-42"\nprint(len(agent2.messages))       # restored before the first new call',
              },
              {
                title: "Expose the session id",
                lang: "python",
                code: 'print(agent.session_id)             # matches session.session_id when attached\nprint(session.session_id)          # "customer-42"\nprint(Agent().session_id)          # generated, non-persisted handle when no manager',
              },
            ],
            callout: {
              tone: "note",
              title: "Snapshot vs repository managers",
              body: `<p>In Python, <code>RepositorySessionManager</code>, <code>FileSessionManager</code>, and <code>S3SessionManager</code> remain supported in v1 but are deprecated and removed in v2.0.0. Use <code>SnapshotSessionManager</code> for new sessions. It cannot read repository-format records; migrate old data deliberately and cut over at a session boundary.</p>`,
            },
          },
          {
            heading: "Multi-agent sessions belong to the orchestrator",
            body: `<p>For a Graph or Swarm, attach the session manager to the orchestrator, not to the individual agents inside it. The orchestrator captures and restores node state and execution flow; an agent-level session manager inside a graph conflicts with that persistence and raises a <code>ValueError</code>. In Python, pass the manager through <code>GraphBuilder.set_session_manager(...)</code>; the default multi-agent strategy saves after every node (<code>multi_agent_save_latest_on="node"</code>), and <code>"invocation"</code> reduces writes by saving at the end.</p>`,
            code: {
              title: "Graph session on the orchestrator",
              lang: "python",
              code: 'from strands.multiagent import GraphBuilder\nfrom strands.session import SnapshotSessionManager\nfrom strands.storage import LocalFileStorage\n\nsession = SnapshotSessionManager(\n    session_id="return-flow-7",\n    storage=LocalFileStorage("./sessions/"),\n    multi_agent_save_latest_on="node",\n)\n\nbuilder = GraphBuilder()\nbuilder.add_node(intake, "intake")\nbuilder.add_node(refund_action, "refund_action")\nbuilder.add_edge("intake", "refund_action")\nbuilder.set_session_manager(session)     # not on intake or refund_action\ngraph = builder.build()',
            },
          },
          {
            heading: "What sessions do not do",
            body: `<ul>
<li><strong>They do not manage the context window.</strong> A saved conversation can still outgrow the model. Pair sessions with <code>context_manager="auto"</code>.</li>
<li><strong>They do not recall cross-session knowledge.</strong> If you need “this customer prefers email updates” on a future, separate conversation, use <code>MemoryManager</code>.</li>
<li><strong>They do not enforce tenant isolation.</strong> Derive session IDs from authenticated user/tenant identifiers and never accept another user’s session ID from a client without authorization. Storage permissions and encryption are your responsibility.</li>
<li><strong>They do not by themselves make a workflow idempotent.</strong> A resumed workflow can re-enter steps; side-effecting tools need idempotency keys and authorization.</li>
</ul>`,
          },
          {
            heading: "Three state layers, three questions",
            body: `<p>Keep the vocabulary precise. Most “the agent forgot” bugs come from using the wrong layer.</p>`,
            table: {
              headers: ["Layer", "Question", "Scope", "Strands API"],
              rows: [
                ["Context management", "What is in front of the model right now?", "Active window for the next call", "context_manager='auto', retrieve_context"],
                ["Session", "Can this conversation or workflow resume later?", "One conversation/workflow across restarts", "SnapshotSessionManager + Storage"],
                ["Long-term memory", "What selected knowledge should carry across conversations?", "Per user, team, or organization", "MemoryManager + MemoryStore"],
              ],
            },
            diagram: "state-layers",
          },
        ],
        quiz: [
          {
            q: "Which session manager is recommended for new Python single-agent sessions?",
            options: ["SnapshotSessionManager with a Storage backend", "FileSessionManager", "S3SessionManager", "RepositorySessionManager"],
            answer: 0,
            explain: "SnapshotSessionManager is the current recommendation. The repository-based managers remain for compatibility but are deprecated and removed in v2.0.0.",
          },
          {
            q: "In a multi-agent Graph, where should the session manager be attached?",
            options: [
              "On the Graph orchestrator only; individual node agents must not have their own",
              "On every node agent plus the orchestrator",
              "Only on the first node agent",
              "Sessions cannot be used with graphs",
            ],
            answer: 0,
            explain: "The orchestrator captures and restores node state and execution flow. Agent-level managers inside the graph conflict and raise ValueError.",
          },
        ],
        takeaways: [
          "Sessions persist messages and agent state so a conversation or workflow can resume.",
          "SnapshotSessionManager + Storage is the current Python path; old repository managers are deprecated.",
          "Attach multi-agent sessions to the orchestrator, not inside the graph.",
          "Sessions, context management, and long-term memory solve three different state problems.",
        ],
        sources: ["s13", "s29", "s09"],
      },
      {
        id: "w3d2",
        week: 3,
        day: 16,
        type: "lesson",
        kicker: "Memory",
        navTitle: "Memory across sessions",
        title: "Memory: durable knowledge across sessions",
        duration: "55 min",
        summary: "Sessions replay one conversation; memory carries selected knowledge across conversations. Learn recall, injection, extraction, stores, and the privacy choices they force.",
        objectives: [
          "Explain the three jobs of MemoryManager: recall, injection, extraction.",
          "Attach MemoryManager with TestMemoryStore and reason about persistence.",
          "Choose between test, file, knowledge-base, and custom stores.",
          "Enable writes deliberately and scope memory per user or tenant.",
        ],
        sections: [
          {
            heading: "Three jobs",
            body: `<p>A <code>MemoryManager</code> sits between an agent and one or more memory stores. It does three jobs:</p>
<ol>
<li><strong>Recall</strong> — registers a search tool (default <code>search_memory</code>) so the model can look up stored knowledge on demand.</li>
<li><strong>Injection</strong> — automatically folds relevant memories into the prompt before the model runs. Recall and injection are on by default when you attach a store.</li>
<li><strong>Extraction</strong> — turns conversation content into new memories and writes them to stores. Writing is opt-in, either through an <code>add_memory</code> tool or automatic extraction.</li>
</ol>
<p>That distinction is the whole design. Memory is not “the chat history”; it is selected knowledge that should outlive a conversation.</p>`,
          },
          {
            heading: "A memory agent with no cloud account",
            body: `<p><code>TestMemoryStore</code> is a local JSON store with lexical search. It is ideal for prototyping and tests, not production scale: each add rewrites the file, and search is keyword overlap rather than semantic similarity. By default it persists under <code>~/.strands/memory/</code>; pass an explicit <code>path</code> in labs so artifacts stay in your repo's ignored demo folder.</p>`,
            code: {
              title: "Attach memory and use the programmatic API",
              lang: "python",
              code: 'import asyncio\nfrom strands import Agent\nfrom strands.memory import MemoryManager\nfrom strands.vended_memory_stores.test_memory_store import TestMemoryStore\n\nstore = TestMemoryStore(name="preferences", path=".strands_demo/preferences.json")\n\n# Programmatic write/read (the manager also exposes add/search methods).\nasync def seed():\n    await store.add("Dana prefers wide-fit trail shoes and email updates for order NS-1042.")\n    hits = await store.search("wide-fit trail shoes email updates")\n    print(hits[0].content)\n\nasyncio.run(seed())\n\nagent = Agent(\n    memory_manager=MemoryManager(stores=[store]),\n    system_prompt="You are Northstar\'s support copilot.",\n    callback_handler=None,\n)\nagent("What do you remember about my wide-fit trail shoes and email updates?")',
            },
            callout: {
              tone: "note",
              title: "Injection is visible in the prompt",
              body: `<p>With injection enabled, relevant memories are appended to the latest user message inside a <code>&lt;memory&gt;</code> block before the model is called. In Lab 3 offline, the ScriptedModel records the prompt and the script checks for <code>&lt;memory&gt;</code> to prove injection happened.</p>`,
            },
          },
          {
            heading: "Choosing a store",
            body: `<p>The manager can own several stores at once, each scoped to its own tenant or purpose: a personal store, a team store, and an organization knowledge store can be searched together while keeping ownership clear.</p>`,
            table: {
              headers: ["Store", "Backed by", "Best for", "Limits / notes"],
              rows: [
                ["TestMemoryStore", "Local JSON file (or in-memory with persist=False)", "Prototyping, labs, deterministic tests", "Lexical matching; rewrites whole file; not production scale"],
                ["FileMemoryStore", "Markdown files on a Storage backend", "Human-readable team knowledge, small curated memory", "Topic-aware extraction; needs governance and review"],
                ["BedrockKnowledgeBaseStore", "Amazon Bedrock Knowledge Base + vector store", "Production semantic recall over many entries", "Managed service cost and IAM; configure scope, writable, extraction"],
                ["Custom MemoryStore", "Your database or service implementing the interface", "Existing platform, strict residency or tenancy requirements", "You own embeddings/search, consistency, and security"],
              ],
            },
          },
          {
            heading: "Writing memories is opt-in",
            body: `<p>Recall and injection read. Writing requires an explicit decision:</p>
<ul>
<li><strong>Agent-decided writes</strong> — enable <code>add_tool_config=True</code> (or a <code>MemoryAddToolConfig</code>) on the manager. The model can call <code>add_memory</code> for writable stores. By default the tool waits for writes so failures can be reported; <code>wait_for_writes=False</code> makes it fire-and-forget.</li>
<li><strong>Automatic extraction</strong> — configure <code>writable=True, extraction=True</code> on a store. Extraction runs on a trigger (every 5 turns by default), uses an extractor model resolved from the store/extractor config, then the agent’s <code>aux_model</code>, then the agent model.</li>
<li><strong>Programmatic writes</strong> — your application calls <code>store.add(...)</code> or the manager API after a verified transaction. This is the easiest path to audit and test.</li>
</ul>`,
            code: {
              title: "Writes + multi-store scoping",
              lang: "python",
              code: 'from strands import Agent\nfrom strands.memory import MemoryManager\n\nagent = Agent(\n    memory_manager=MemoryManager(\n        stores=[personal_store, team_store],   # separate tenants/scopes\n        add_tool_config=True,                  # let the model save memories\n    ),\n    aux_model="global.anthropic.claude-haiku-4-5-20251001-v1:0",  # optional cheaper side calls\n)',
            },
          },
          {
            heading: "Memory is a privacy boundary",
            body: `<p>Memory is long-lived and gets injected into future prompts. A mistake here can leak one customer's data into another customer's conversation or keep sensitive data beyond its retention window.</p>
<ul>
<li><strong>Scope by authenticated identity.</strong> Separate stores (or tenant-aware metadata) per user/org; test cross-tenant retrieval explicitly.</li>
<li><strong>Store facts, not secrets.</strong> Do not persist passwords, tokens, full card numbers, health details, or unnecessary PII. Prefer “prefers email updates” over an email address unless the contact detail is required.</li>
<li><strong>Support deletion and export.</strong> “Forget me” must remove both the searchable entry and any derived extraction artifacts.</li>
<li><strong>Evaluate retrieval quality.</strong> Bad memory is worse than no memory: wrong preferences get confidently injected.</li>
<li><strong>Keep extraction reviewable.</strong> A memory write is a data mutation; log it and consider human or rule-based approval for sensitive categories.</li>
</ul>`,
            callout: {
              tone: "warning",
              title: "Injected memory is untrusted text too",
              body: `<p>A stored memory is data, not an instruction. Do not let retrieved content override system policy; validate or sanitize content written from untrusted conversations, and keep hard boundaries in hooks, tool authorization, and guardrails.</p>`,
            },
          },
        ],
        quiz: [
          {
            q: "What is the difference between memory recall and memory injection?",
            options: [
              "Recall searches memory on demand through a tool; injection automatically folds relevant memories into the prompt before the model runs",
              "Recall writes memories; injection deletes them",
              "Injection is only for sessions; recall is only for vector databases",
              "They are the same operation with different names",
            ],
            answer: 0,
            explain: "Recall is the agent-initiated search tool. Injection is manager-driven context enrichment before the model call.",
          },
          {
            q: "Which memory write behavior is true by default after you attach a store?",
            options: [
              "Recall and injection are on, but writing memories is opt-in",
              "All conversations are automatically saved to memory every turn",
              "Only extraction is on, and search is disabled",
              "Memory is read-only forever",
            ],
            answer: 0,
            explain: "Attaching a store enables recall and injection. Writes require add_tool_config or extraction enabled on a writable store.",
          },
        ],
        takeaways: [
          "MemoryManager handles recall, injection, and extraction over one or more stores.",
          "TestMemoryStore is for prototyping; use a managed Knowledge Base store or custom store for production.",
          "Writes are opt-in and long-lived; log them and scope them by authenticated tenant.",
          "Memory is data to govern, not a place to dump conversations or secrets.",
        ],
        sources: ["s14", "s29", "s13"],
      },
      {
        id: "w3d3",
        week: 3,
        day: 17,
        type: "lesson",
        kicker: "Multi-agent I",
        navTitle: "Agents as tools & workflows",
        title: "Multi-agent: agents as tools and workflows",
        duration: "55 min",
        summary: "Most tasks need one agent. When a second is justified, start with the smallest step: agents as tools, then application-owned workflows.",
        objectives: [
          "Decide when one agent is not enough.",
          "Wrap specialist agents as tools and use as_tool() options.",
          "Build a sequential workflow in ordinary application code.",
          "Control context, callbacks, and token cost across nested agents.",
        ],
        sections: [
          {
            heading: "Do you actually need more than one agent?",
            body: `<p>The Strands multi-agent guide starts with a blunt question: most tasks do not need more than one agent. A single agent with the right tools is simpler to build, cheaper to run, and easier to debug. Reach for a second agent only when one of these is true:</p>
<ul>
<li><strong>One prompt is doing too much.</strong> Research, analysis, and review blur together when a single system prompt juggles them.</li>
<li><strong>You need isolated context.</strong> A specialist should not see the orchestrator’s full history or another subtask’s noise.</li>
<li><strong>You want independent iteration.</strong> Different owners, models, tools, or eval suites per role.</li>
</ul>
<p>If none apply, give one agent more tools. Every agent boundary adds latency, token cost, handoff failure modes, and observability work.</p>`,
          },
          {
            heading: "Agents as tools: the smallest step up",
            body: `<p>Pass a specialist <code>Agent</code> directly in the orchestrator’s <code>tools</code> list. The SDK automatically wraps it as a tool that takes an <code>input</code> string and returns the specialist’s text response. The orchestrator model reads each specialist’s description and decides when to call it, exactly like any other tool.</p>`,
            code: {
              title: "One coordinator, two focused specialists",
              lang: "python",
              code: 'from strands import Agent\n\nreturns_specialist = Agent(\n    name="returns_specialist",\n    description="Answers Northstar return and exchange questions.",\n    system_prompt="You are Northstar\'s returns specialist. Focus only on return policy and eligibility.",\n    tools=[search_faq],\n    callback_handler=None,          # only the orchestrator should print\n)\n\nbilling_specialist = Agent(\n    name="billing_specialist",\n    description="Answers billing questions and explains refund timing.",\n    system_prompt="You are Northstar\'s billing specialist. Focus only on billing and refunds.",\n    callback_handler=None,\n)\n\norchestrator = Agent(\n    system_prompt=(\n        "Route return questions to returns_specialist and billing questions to "\n        "billing_specialist. For simple questions, answer directly."\n    ),\n    tools=[returns_specialist, billing_specialist],\n)',
            },
            callout: {
              tone: "tip",
              title: "Silence specialists",
              body: `<p>Set <code>callback_handler=None</code> on specialist agents. Otherwise a specialist’s default console handler prints its response alongside the orchestrator’s output, and delegated text can appear twice.</p>`,
            },
          },
          {
            heading: "Customize with as_tool()",
            body: `<p>Use <code>.as_tool()</code> when you need a different tool name or description, or when a specialist should keep its conversation context across calls. By default both direct passing and <code>as_tool()</code> reset the specialist’s context between invocations so each call starts clean.</p>`,
            code: {
              title: "Name, description, and context policy",
              lang: "python",
              code: 'orchestrator = Agent(\n    system_prompt="You route requests to the right specialist.",\n    tools=[\n        returns_specialist.as_tool(\n            name="returns_assistant",\n            description="Check return eligibility and explain the 30-day return window.",\n        ),\n        billing_specialist.as_tool(preserve_context=True),   # remembers prior calls\n    ],\n)',
            },
          },
          {
            heading: "Workflows in your own code",
            body: `<p>When the steps are known and a sequence of calls is enough, keep coordination in application code. Call an agent, inspect its result, pass it to the next, and handle failures with ordinary Python. There is no orchestrator status object, persistence, or overall deadline unless you add it.</p>`,
            code: {
              title: "A sequential workflow is just code",
              lang: "python",
              code: 'def process_workflow(notes: str) -> str:\n    researcher = Agent(system_prompt="Extract facts from incident notes.", callback_handler=None)\n    analyst = Agent(system_prompt="Analyze the facts. Separate causes from guesses.", callback_handler=None)\n    writer = Agent(system_prompt="Write a concise incident report from the analysis.", callback_handler=None)\n\n    facts = researcher(f"Extract facts from these notes:\\n{notes}")\n    if not str(facts).strip():\n        raise RuntimeError("extraction returned nothing")\n    analysis = analyst(f"Analyze these incident facts:\\n{facts}")\n    return str(writer(f"Write a report from this analysis:\\n{analysis}"))',
            },
            callout: {
              tone: "note",
              title: "Upgrade to a Graph when the dependency shape demands it",
              body: `<p>Use a Graph when you need parallel branches, conditional routes, loops with explicit exit conditions, checkpoints, or human approval gates. Use the vended <code>graph</code> tool when the model should construct a small acyclic task graph itself. Use a Swarm when the next specialist is genuinely unknown until work is underway.</p>`,
            },
          },
          {
            heading: "Cost, context, and observability",
            body: `<ul>
<li><strong>Each boundary hides a full agent loop.</strong> A specialist invocation can make several model and tool calls; the orchestrator only sees the final returned text.</li>
<li><strong>Preserve context only when needed.</strong> <code>preserve_context=True</code> can improve multi-turn specialist work but increases replay cost and state complexity.</li>
<li><strong>Keep descriptions crisp.</strong> The orchestrator selects specialists by reading their name/description; overlap causes routing errors.</li>
<li><strong>Test specialists independently.</strong> Give each specialist a small eval suite before testing routing. A bad specialist response and a bad routing decision look identical at the top level.</li>
<li><strong>Trace the handoffs.</strong> Hooks and OpenTelemetry spans show which agent ran, what it returned, and how long it took.</li>
</ul>`,
          },
        ],
        quiz: [
          {
            q: "In the agents-as-tools pattern, who decides which specialist to call?",
            options: [
              "The orchestrator model, using each specialist's tool name and description",
              "A fixed round-robin scheduler in the SDK",
              "The specialist agents vote among themselves",
              "The user must name the specialist in every prompt",
            ],
            answer: 0,
            explain: "Specialists become tools. The orchestrator model reads their descriptions and chooses, just as it chooses any other tool.",
          },
          {
            q: "Which situation is the clearest reason to use a workflow in ordinary application code?",
            options: [
              "Three known steps always run in the same order and the application passes each result to the next",
              "Agents must autonomously hand off work as the task evolves",
              "You need a human approval gate before one node in a parallel graph",
              "You want the model to construct a task graph at runtime",
            ],
            answer: 0,
            explain: "A simple known sequence is just function calls. Graph, Swarm, and the vended graph tool cover dynamic paths, dependencies, gates, and emergent handoffs.",
          },
        ],
        takeaways: [
          "Start with one agent; add another only for prompt focus, isolated context, or independent iteration.",
          "Agents as tools keep one coordinator in control and are the smallest multi-agent step.",
          "as_tool() customizes name, description, and whether specialist context is preserved.",
          "A workflow in code is enough for known sequential steps; use Graph or Swarm when the path or dependencies demand it.",
        ],
        sources: ["s15", "s29", "s36"],
      },
      {
        id: "w3d4",
        week: 3,
        day: 18,
        type: "lesson",
        kicker: "Multi-agent II",
        navTitle: "Graphs & approval gates",
        title: "Graphs: deterministic workflows with an approval gate",
        duration: "60 min",
        summary: "When the path matters, define nodes and edges. GraphBuilder supports parallel branches, conditional routes, cycles, nested teams, and interrupts before high-impact steps.",
        objectives: [
          "Build a Graph with GraphBuilder nodes, edges, and an entry point.",
          "Use conditional edges and handle Python's OR vs AND dependency semantics.",
          "Bound execution with node timeouts, execution timeouts, and max node executions.",
          "Pause before a high-impact node with BeforeNodeCallEvent.interrupt and resume with responses.",
        ],
        sections: [
          {
            heading: "When to reach for a Graph",
            body: `<p>Agents as tools let the model choose the next specialist. A Graph puts the path in your hands: you define nodes (agents, custom nodes, or nested teams) and edges, and execution follows dependencies. Reach for it when the order is a requirement, not a suggestion:</p>
<ul>
<li>Fixed sequences with parallel branches (for example research in parallel, then analysis and fact-check, then writer).</li>
<li>Conditional routing based on a returned verdict, not an exception.</li>
<li>Validation with a rejection path, or refinement loops with explicit exit conditions.</li>
<li>High-impact steps that must pause for human approval.</li>
</ul>
<p>A Graph gives deterministic order and output propagation along edges. Entry points receive the original task; each dependent node receives upstream outputs.</p>`,
          },
          {
            heading: "Build a graph",
            body: `<p>Use <code>GraphBuilder</code> to declare nodes, edges, entry points, and safety limits. The Northstar refund workflow has three nodes: intake extracts the request, policy checks rules, and refund_action prepares the result.</p>`,
            code: {
              title: "GraphBuilder — refund workflow",
              lang: "python",
              code: 'from strands import Agent\nfrom strands.multiagent import GraphBuilder, Status\n\nintake = Agent(name="intake", system_prompt="Extract the customer, order, and requested action.")\npolicy = Agent(name="policy", system_prompt="Check return eligibility and refund policy.")\nrefund_action = Agent(name="refund_action", system_prompt="Prepare the approved refund confirmation.")\n\nbuilder = GraphBuilder()\nbuilder.add_node(intake, "intake")\nbuilder.add_node(policy, "policy")\nbuilder.add_node(refund_action, "refund_action")\nbuilder.add_edge("intake", "policy")\nbuilder.add_edge("policy", "refund_action")\nbuilder.set_entry_point("intake")\nbuilder.set_node_timeout(45)          # seconds per node\nbuilder.set_execution_timeout(180)    # seconds for the whole run\nbuilder.set_max_node_executions(10)   # bound cycles / revisits\ngraph = builder.build()\n\nresult = graph("Dana wants to return her shoes from NS-1042 and get a $149.99 refund.")\nprint(result.status)                              # Status.COMPLETED / FAILED / INTERRUPTED\nprint([node.node_id for node in result.execution_order])',
            },
          },
          {
            heading: "Conditional edges and the Python OR gotcha",
            body: `<p>An unconditional edge always runs when its source completes. A conditional edge receives graph state and runs only when its predicate returns true. Conditions route on returned results; an exception raised inside a node is not routed to another node — in Python it raises from the graph call and ends the run.</p>`,
            code: {
              title: "Conditional edge with runtime context",
              lang: "python",
              code: 'from strands.multiagent.graph import GraphState\n\ndef needs_human(state: GraphState, *, invocation_state: dict, **kwargs) -> bool:\n    policy_result = state.results.get("policy")\n    if not policy_result:\n        return False\n    return "human approval" in str(policy_result.result).lower()\n\nbuilder.add_edge("policy", "refund_action", condition=needs_human)\nresult = graph(task, invocation_state={"role": "support_agent", "region": "us"})',
            },
            callout: {
              tone: "important",
              title: "Python graphs default to OR dependencies",
              body: `<p>If a target node has several incoming edges, Python fires it when <em>any</em> source completes. To wait for all dependencies, add an explicit condition that checks every required node is <code>Status.COMPLETED</code> (for example an <code>all_dependencies_complete([...])</code> factory) on each incoming edge. TypeScript and Rust default to AND. This difference causes subtle early runs in join nodes.</p>`,
            },
          },
          {
            heading: "Interrupt before a high-impact node",
            body: `<p>A Graph can pause before running a node and return pending interrupts to your application. The hook raises the interrupt on <code>BeforeNodeCallEvent</code>; if the human denies it, set <code>event.cancel_node</code> with a recorded reason. The application collects responses and calls the graph again with them.</p>`,
            code: {
              title: "Approval hook + interrupt/resume loop",
              lang: "python",
              code: 'from strands.hooks import BeforeNodeCallEvent, HookProvider, HookRegistry\n\nclass ApprovalGateHook(HookProvider):\n    def __init__(self, gated_node: str) -> None:\n        self.gated_node = gated_node\n\n    def register_hooks(self, registry: HookRegistry, **kwargs) -> None:\n        registry.add_callback(BeforeNodeCallEvent, self.before_node)\n\n    def before_node(self, event: BeforeNodeCallEvent) -> None:\n        if event.node_id != self.gated_node:\n            return\n        approval = event.interrupt(\n            "northstar-approval",\n            reason={"node": event.node_id, "action": "issue_refund", "amount": 149.99},\n        )\n        if str(approval).strip().lower() not in {"y", "yes", "approve"}:\n            event.cancel_node = f"Human denied approval for node {event.node_id!r}."\n\nbuilder.set_hook_providers([ApprovalGateHook("refund_action")])\ngraph = builder.build()\n\nresult = graph(task)\nwhile result.status == Status.INTERRUPTED:\n    responses = []\n    for interrupt in result.interrupts or []:\n        print("Approval needed:", interrupt.reason)\n        answer = input("Approve? (y/N): ")\n        responses.append({\n            "interruptResponse": {"interruptId": interrupt.id, "response": answer}\n        })\n    result = graph(responses)',
            },
            callout: {
              tone: "note",
              title: "Interrupts resume; cancellations stop",
              body: `<p>An interrupt pauses the graph and persists its checkpoint so it can resume after a restart. A denied node is cancelled with the reason and the run ends failed. Do not treat a pending interrupt as an error or silently auto-approve it in production.</p>`,
            },
          },
          {
            heading: "Supervision checklist",
            body: `<ul>
<li><strong>Bound every run:</strong> <code>set_node_timeout</code>, <code>set_execution_timeout</code>, <code>set_max_node_executions</code>, and <code>set_max_concurrency</code> for parallel branches.</li>
<li><strong>Log handoffs:</strong> register a <code>BeforeNodeCallEvent</code> hook to record which node ran and why; pair it with session persistence for audit.</li>
<li><strong>Validate before gating:</strong> put cheap deterministic policy checks before expensive or high-impact nodes so humans review only real exceptions.</li>
<li><strong>Expect node errors in Python:</strong> an exception propagates out of the graph call; wrap the call in error handling and persist enough state to explain what ran.</li>
<li><strong>Do not use a human gate as authorization:</strong> the person approving must be authenticated and authorized for that amount; add policy checks that approval can never override.</li>
<li><strong>Use nested systems sparingly:</strong> a Swarm or Graph can be a node in a larger Graph, but each layer multiplies cost, latency, and failure surface.</li>
</ul>`,
          },
        ],
        quiz: [
          {
            q: "In Python, a Graph target node has two incoming edges and no conditions. When does it execute?",
            options: [
              "When either source completes (OR semantics); add explicit conditions to wait for all dependencies",
              "Only after both sources complete (AND semantics)",
              "Never; Python graphs require exactly one incoming edge",
              "Only when a human approves it",
            ],
            answer: 0,
            explain: "Python defaults to OR dependencies. TypeScript and Rust default to AND. Use an explicit condition for join behavior in Python.",
          },
          {
            q: "A Graph hits a BeforeNodeCallEvent interrupt. What does the call return, and how do you resume?",
            options: [
              "Status.INTERRUPTED with pending interrupts; call the graph again with interruptResponse entries after collecting human answers",
              "Status.FAILED with an exception; restart from the first node",
              "Status.COMPLETED with a default approval",
              "A plain string; call the node directly",
            ],
            answer: 0,
            explain: "Interrupts pause and checkpoint the run. The application answers each interrupt id and re-invokes the graph with the responses.",
          },
        ],
        takeaways: [
          "A Graph is the right tool when the execution path, dependencies, or approval gates are requirements.",
          "Use GraphBuilder limits to bound nodes, total time, node executions, and concurrency.",
          "Python uses OR dependency semantics by default; add explicit conditions for joins.",
          "BeforeNodeCallEvent.interrupt pauses a graph; collect responses and resume with interruptResponse entries.",
        ],
        sources: ["s16", "s18", "s15"],
      },
      {
        id: "w3d5",
        week: 3,
        day: 19,
        type: "lesson",
        kicker: "Multi-agent III · HITL",
        navTitle: "Swarms & human-in-the-loop",
        title: "Swarms, interrupts, and human-in-the-loop",
        duration: "55 min",
        summary: "Swarms let specialists hand off work autonomously. Interrupts pause any agent or graph for human input. Use both with explicit bounds.",
        objectives: [
          "Explain swarm handoffs, shared context, and when a swarm fits.",
          "Set handoff, iteration, timing, and repetitive-handoff bounds.",
          "Implement an interrupt/resume loop for human approval.",
          "Choose between agents as tools, workflow, Graph, and Swarm.",
        ],
        sections: [
          {
            heading: "What a Swarm is",
            body: `<p>A <code>Swarm</code> gives a pool of specialized agents one shared task. Each agent can see the original request, which agents have already worked, shared knowledge they contributed, and the list of available peers. Instead of a developer-defined graph, agents decide when to hand off to a peer with a different specialty. When an agent answers without handing off, the swarm ends and that message becomes the final result.</p>
<p>For example: a researcher hands to an architect, who hands to a coder, who hands to a reviewer. The path emerges from the work. That is powerful for exploration and cross-specialty incident response; it is the least predictable pattern and needs budgets.</p>`,
          },
          {
            heading: "Bound the swarm",
            body: `<p>Python’s <code>Swarm</code> exposes several independent safety limits. Set them explicitly; defaults are 20 handoffs, 20 total iterations, a 900-second execution timeout, and a 300-second per-node timeout. Repetitive handoff detection is disabled by default.</p>`,
            code: {
              title: "A bounded swarm",
              lang: "python",
              code: 'from strands import Agent\nfrom strands.multiagent import Swarm\n\nresearcher = Agent(name="researcher", system_prompt="Gather facts and hand off to the architect.")\narchitect = Agent(name="architect", system_prompt="Design the solution and hand off to the coder.")\ncoder = Agent(name="coder", system_prompt="Implement the design and hand off to the reviewer.")\nreviewer = Agent(name="reviewer", system_prompt="Review the work. Return the final answer; do not hand off.")\n\nswarm = Swarm(\n    [researcher, architect, coder, reviewer],\n    entry_point=researcher,\n    max_handoffs=10,\n    max_iterations=12,\n    execution_timeout=600.0,       # seconds for the whole swarm\n    node_timeout=180.0,            # seconds per agent\n    repetitive_handoff_detection_window=6,\n    repetitive_handoff_min_unique_agents=3,\n)\nresult = swarm("Design a small returns workflow for Northstar.")\nprint(result.status, [node.node_id for node in result.node_history])',
            },
            callout: {
              tone: "warning",
              title: "Autonomy needs a ceiling",
              body: `<p>Repetitive handoff detection only runs once the window is full and stops a run whose recent trailing window has fewer than the minimum distinct agents, returning a FAILED result with an error. Handoff and iteration caps stop runaway cost; timeouts need cooperative tools to honor cancellation. A swarm with no explicit bound made in TypeScript warns at construction; in production always set them.</p>`,
            },
          },
          {
            heading: "Interrupts: pause, don’t guess",
            body: `<p>Some moments need a person: moving money, deleting data, sending external communication, or approving a policy exception. An interrupt pauses the agent from inside a hook or tool and returns pending interrupts to your application. You collect answers and resume; the agent continues from the point where it stopped. Interrupt is not cancellation: cancellation ends the invocation; an interrupt can resume.</p>
<p>In Python, <code>BeforeToolCallEvent</code>, <code>BeforeToolsEvent</code>, and <code>BeforeModelCallEvent</code> are interruptible. Tools can also raise interrupts directly. In a Graph, use <code>BeforeNodeCallEvent</code> as shown on Day 18.</p>`,
            code: {
              title: "Interrupt a tool call and resume",
              lang: "python",
              code: 'from strands.hooks import BeforeToolCallEvent, HookProvider, HookRegistry\n\nclass RefundApproval(HookProvider):\n    def register_hooks(self, registry: HookRegistry, **kwargs) -> None:\n        registry.add_callback(BeforeToolCallEvent, self.approve)\n\n    def approve(self, event: BeforeToolCallEvent) -> None:\n        if event.tool_use["name"] != "issue_refund":\n            return\n        answer = event.interrupt("refund-approval", reason=event.tool_use["input"])\n        if str(answer).strip().lower() not in {"y", "yes", "approve"}:\n            event.cancel_tool = "Human denied the refund."\n\nagent = Agent(tools=[issue_refund], hooks=[RefundApproval()], callback_handler=None)\nresult = agent("Refund order NS-1042 for $149.99.")\n\nwhile result.stop_reason == "interrupt":\n    responses = []\n    for interrupt in result.interrupts or []:\n        print("Approval needed:", interrupt.name, interrupt.reason)\n        answer = input("Approve? (y/N): ")\n        responses.append({\n            "interruptResponse": {"interruptId": interrupt.id, "response": answer}\n        })\n    result = agent(responses)',
            },
          },
          {
            heading: "Approval patterns that hold up",
            body: `<ul>
<li><strong>Always prompt for a specific tool:</strong> use the Human-in-the-Loop helper with a negated allowed tool (for example <code>allowed_tools=["!delete_files"]</code>) when every call must be confirmed. A model-based risk classifier can reduce noise but is a judgment, not authorization.</li>
<li><strong>Layer authorization before approval:</strong> a human clicking “yes” must not override a permission that policy forbids. Use deterministic authorization (such as Cedar) before the approval gate.</li>
<li><strong>Use steering Interrupt when the model asks for something risky</strong> and the context needs a person; use a tool hook when the rule is deterministic.</li>
<li><strong>Persist interrupt state</strong> through session management so a paused approval can resume after a restart or on another instance. In multi-agent systems, the orchestrator owns pending interrupts.</li>
<li><strong>Record the decision</strong>: who approved, what they saw, which tool/arguments, timestamp, and request id. This is audit evidence.</li>
</ul>`,
          },
          {
            heading: "Choose the pattern at the right size",
            body: `<p>Use the interactive picker below to see how four patterns map to common work shapes. Then read the table as a quick reference.</p>`,
            table: {
              headers: ["Pattern", "Who defines the path", "Fits", "Avoid when"],
              rows: [
                ["Agents as tools", "Orchestrator model picks a specialist per query", "Routing between focused experts; isolated specialist context", "You need a guaranteed order or hard dependencies"],
                ["Workflow in code", "Your application calls agents in a fixed order", "Short repeatable extraction → analysis → writing pipelines", "You need parallel branches, gates, or persistence"],
                ["Graph", "Developer-defined nodes, edges, conditions, gates", "Compliance gates, parallel branches, cycles with exits", "The path genuinely cannot be known ahead of time"],
                ["Swarm", "Agents choose the next peer via handoffs", "Exploration, incident response, emergent collaboration", "Compliance requires a fixed path; cost/latency must be tight"],
              ],
            },
          },
        ],
        widget: "pattern-picker",
        quiz: [
          {
            q: "Which pair of Swarm settings detects repetitive ping-pong handoffs?",
            options: [
              "repetitive_handoff_detection_window and repetitive_handoff_min_unique_agents",
              "max_turns and temperature",
              "preserve_context and callback_handler",
              "entry_point and session_id",
            ],
            answer: 0,
            explain: "Set both positive to enable detection. Once the trailing window is full, a run with fewer unique agents than the minimum stops with a FAILED result.",
          },
          {
            q: "What is the difference between an interrupt and cancellation?",
            options: [
              "An interrupt pauses and can resume with human input; cancellation stops the invocation entirely",
              "An interrupt deletes history; cancellation keeps it",
              "They are identical",
              "Cancellation requires a Graph; interrupts only work in a Swarm",
            ],
            answer: 0,
            explain: "Interrupt returns control to the application with pending interrupt ids and resumes with responses. Cancel ends the run with stop_reason='cancelled'.",
          },
        ],
        takeaways: [
          "Swarms are for emergent handoffs; bound them with handoff, iteration, timeout, and repetition limits.",
          "Interrupts pause any agent or graph for human input and resume with matching response ids.",
          "Approval is not authorization; put deterministic permissions before the human gate.",
          "Choose the smallest pattern: agents as tools, workflow, Graph, then Swarm.",
        ],
        sources: ["s17", "s18", "s15", "s29"],
      },
      {
        id: "w3d6",
        week: 3,
        day: 20,
        type: "lab",
        kicker: "Lab 3",
        navTitle: "Lab 3: Stateful support team",
        title: "Lab 3 — A stateful support team",
        duration: "75–90 min",
        summary: "Run sessions, long-term memory, agents-as-tools, and a Graph approval interrupt in one script, then explain which state layer owns each fact.",
        objectives: [
          "Demonstrate session restore in a brand-new Agent object.",
          "Show memory search and automatic memory injection into the prompt.",
          "Delegate to a specialist through the orchestrator's tool list.",
          "Pause a Graph at a human approval gate, resume it, and print the execution order.",
        ],
        sections: [
          {
            heading: "The brief",
            body: `<p>Lab 3 has four parts. <strong>A — Sessions:</strong> a first agent stores a conversation; a second agent with the same session id restores messages before its first call. <strong>B — Memory:</strong> a preference is written to a JSON store, searched, and injected into a fresh agent's prompt. <strong>C — Agents as tools:</strong> an orchestrator delegates a return question to a returns specialist. <strong>D — Graph + approval:</strong> a $149.99 refund pauses before <code>refund_action</code>; the script auto-answers “y” for the non-interactive demo and resumes.</p>`,
          },
          {
            heading: "Read the lab",
            body: `<p>Open <code>labs/week3_memory_team.py</code>. Watch for these evidence lines:</p>
<ul>
<li><code>NEW AGENT RESTORED BEFORE FIRST CALL: 2</code> — sessions, not memory, restored the earlier user and assistant messages.</li>
<li><code>MEMORY INJECTED INTO PROMPT: True</code> — the manager added a <code>&lt;memory&gt;</code> block to the latest user message; the store search and injection are separate operations.</li>
<li><code>SPECIALIST CALLS: 1</code> — the orchestrator called <code>returns_specialist</code> as a tool and folded its answer into the final response.</li>
<li><code>GRAPH STATUS AFTER FIRST CALL: interrupted</code> then <code>completed</code> — the approval hook paused before the high-impact node and the same graph resumed from its checkpoint.</li>
</ul>`,
            code: {
              title: "The approval gate used in Lab 3",
              lang: "python",
              code: 'gate = ApprovalGateHook(gated_node="refund_action")\nbuilder.add_node(intake, "intake")\nbuilder.add_node(policy, "policy")\nbuilder.add_node(refund_action, "refund_action")\nbuilder.add_edge("intake", "policy")\nbuilder.add_edge("policy", "refund_action")\nbuilder.set_hook_providers([gate])\ngraph = builder.build()\n\nresult = graph("Dana wants to return her trail shoes from NS-1042 and get a $149.99 refund.")\n# result.status == Status.INTERRUPTED; result.interrupts has the pending gate\nresponses = [\n    {"interruptResponse": {"interruptId": i.id, "response": "y"}}\n    for i in result.interrupts or []\n]\nresult = graph(responses)   # resumes and completes',
            },
          },
          {
            heading: "Extend it",
            body: `<ol>
<li><strong>Deny the approval.</strong> Change the response in the resume loop from <code>"y"</code> to <code>"n"</code> and run again. Read the error or status and confirm the cancellation reason reaches your logs. This is the path a production UI must handle.</li>
<li><strong>Change the state backend.</strong> Point the session at a different directory and rerun. Then delete the directory between the two agents and confirm restore count drops to zero — proving the state came from storage, not a Python global.</li>
<li><strong>Add a third specialist.</strong> Create <code>shipping_specialist</code> and add it to the orchestrator’s tools. Update the orchestrator prompt to route shipping questions there. What happens to routing if the descriptions overlap?</li>
<li><strong>Evaluate the memory.</strong> Add a second preference and query with a phrase that shares no keywords. Note that TestMemoryStore is lexical; this motivates a semantic store in production.</li>
</ol>`,
          },
        ],
        lab: {
          id: "week3",
          title: "Lab 3 — Stateful support and a coordinated team",
          description: "Run sessions, memory, agents-as-tools, and a Graph approval interrupt with the deterministic offline model.",
          duration: "25–35 min",
          command: "uv run python -m labs.week3_memory_team --offline",
          liveCommand: "uv run python -m labs.week3_memory_team --live",
          liveNote: "auto-approves the Graph gate for this non-interactive lab; real apps must ask a person",
          steps: [
            { title: "Run the four-part demo", body: "Press Run or execute the command. It writes demo state under .strands_demo/ (ignored scratch space)." },
            { title: "Compare state layers", body: "Point to the line proving each of: restored session messages, injected memory, delegated specialist call, paused/resumed graph." },
            { title: "Deny the gate", body: "Edit the auto-approval response to 'n' and observe the cancelled node path." },
            { title: "Go live (optional)", body: "Use --live with Ollama or Bedrock. Model wording changes; check the same structural evidence." },
          ],
          expected: [
            "NEW AGENT RESTORED BEFORE FIRST CALL: 2",
            "MEMORY INJECTED INTO PROMPT: True",
            "SPECIALIST CALLS: 1 invocation(s) to returns_specialist",
            "GRAPH STATUS AFTER FIRST CALL: interrupted",
            "GRAPH STATUS AFTER RESUME: completed",
          ],
          file: "labs/week3_memory_team.py",
        },
        quiz: [
          {
            q: "In Lab 3, a new Agent object knows the previous conversation before its first call. What restored that state?",
            options: [
              "SnapshotSessionManager loaded the persisted messages from the shared LocalFileStorage session when the Agent initialized",
              "MemoryManager injected the full transcript into the system prompt",
              "The Python process kept a global agent instance",
              "The Graph replayed the conversation",
            ],
            answer: 0,
            explain: "Both agents were created with a SnapshotSessionManager for the same session_id and storage path. Session restore happens on initialization.",
          },
          {
            q: "Why must a multi-agent Graph's node agents not have their own session managers?",
            options: [
              "The orchestrator captures and restores node state on every execution; agent-level managers conflict and raise ValueError",
              "Node agents are not allowed to access storage for security",
              "Sessions only work with single agents",
              "Only Swarms support persistence",
            ],
            answer: 0,
            explain: "State ownership stays at the orchestrator. Attach the session manager once, on the GraphBuilder or Swarm.",
          },
        ],
        takeaways: [
          "Sessions replay a conversation; memory injects selected facts; context management trims the active window. Different jobs.",
          "A graph interrupt is an outcome, not a crash: handle Status.INTERRUPTED and resume with responses.",
          "Agents-as-tools gives one orchestrator control while specialists keep focused context.",
          "If a human denies the gate, your code must handle the cancelled node path.",
        ],
        sources: ["s13", "s14", "s15", "s18", "s30", "s31"],
      },
      {
        id: "w3d7",
        week: 3,
        day: 21,
        type: "review",
        kicker: "Week 3 review",
        navTitle: "Review 3: State & teams",
        title: "Week 3 review — State & teams",
        duration: "50 min",
        summary: "Check your mental model of sessions vs memory vs context, then critique a multi-agent design that ignores budgets and approval boundaries.",
        sections: [
          {
            heading: "Architecture critique",
            body: `<p>A team proposes the following refund flow and asks for your review:</p>
<blockquote>“We put four specialist agents in a Swarm with default limits. Each agent gets a session manager. We store the entire chat transcript in long-term memory so nothing is forgotten. There is no approval step because the system prompt says refunds over $100 need one.”</blockquote>
<p>Without looking below, list at least five risks and the fix for each.</p>
<p><strong>Reference answers:</strong> (1) default Swarm bounds are finite but still too loose for money movement; set explicit lower handoff/iteration/timeouts and repetition detection; (2) only the orchestrator may own a session manager — node agents with managers raise ValueError; (3) storing full transcripts in memory mixes conversation logs with durable knowledge and leaks PII across sessions; use sessions for replay, memory for selected facts, tenant scoping, retention policy; (4) a system prompt does not enforce refund limits — add a deterministic hook/tool authorization and a human approval interrupt before high-impact nodes; (5) a semantic retrieval store over transcript logs is not an audit trail and may retrieve another customer’s data; (6) auto-approved autonomy needs observability and eval gates on routing, tool calls, and escalation behavior.</p>`,
          },
          {
            heading: "State chooser",
            body: `<table class="quiz-table"><thead><tr><th>Need</th><th>Use</th></tr></thead><tbody>
<tr><td>Resume the same conversation after a process restart</td><td>SnapshotSessionManager + durable Storage</td></tr>
<tr><td>Remember “prefers email updates” in a future, separate conversation</td><td>MemoryManager + scoped MemoryStore</td></tr>
<tr><td>Keep the active prompt within the model window</td><td>context_manager='auto' + concise tool results</td></tr>
<tr><td>Pause before issuing a $149.99 refund</td><td>BeforeNodeCallEvent / BeforeToolCallEvent interrupt</td></tr>
<tr><td>Guarantee policy and an approval gate in a fixed order</td><td>Graph with deterministic hooks and human gate</td></tr>
<tr><td>Let specialists decide who works next</td><td>Swarm with explicit bounds</td></tr>
</tbody></table>`,
          },
        ],
        quiz: [
          {
            q: "Which statement about SnapshotSessionManager is true?",
            options: [
              "It is the recommended Python session manager for new work and persists messages/state via a Storage backend",
              "It is deprecated and removed in v2",
              "It stores only long-term facts and not messages",
              "It can only be used with a single process and no filesystem",
            ],
            answer: 0,
            explain: "SnapshotSessionManager is current and storage-backed. Repository-based managers are the deprecated path.",
          },
          {
            q: "What is long-term memory designed to store?",
            options: [
              "Selected knowledge such as preferences or past decisions that should persist across separate sessions",
              "Every message from every conversation",
              "The active context window",
              "Only model API keys",
            ],
            answer: 0,
            explain: "Memory is selected knowledge shared across sessions, not a raw transcript archive. Sessions handle replay.",
          },
          {
            q: "Which MemoryManager behavior is enabled by default when you attach a store?",
            options: [
              "Recall and injection are enabled; writing is opt-in",
              "Writing is enabled for every conversation; recall is off",
              "Both writing and injection are disabled",
              "Only extraction is enabled",
            ],
            answer: 0,
            explain: "Reading (recall via search tool and prompt injection) is on by default. Writes require add_tool_config or store extraction.",
          },
          {
            q: "An orchestrator passes a specialist Agent directly in tools=[...]. What happens to the specialist's context between calls by default?",
            options: [
              "It resets, so each call starts from a clean baseline unless preserve_context=True is set",
              "It is preserved forever for every specialist",
              "The orchestrator's full history is copied into it every time",
              "The specialist cannot be called more than once",
            ],
            answer: 0,
            explain: "Direct passing and as_tool() default to preserve_context=False. Use preserve_context=True when multi-turn specialist memory is needed.",
          },
          {
            q: "In a Python Graph, what is the default dependency semantics for multiple incoming edges?",
            options: [
              "OR: the target runs when any incoming source completes",
              "AND: the target waits for every incoming source",
              "XOR: exactly one source may ever run",
              "The model chooses which edge to follow",
            ],
            answer: 0,
            explain: "Python defaults to OR. Add explicit conditions (for example checking all required nodes completed) for AND behavior.",
          },
          {
            q: "A Graph returns Status.INTERRUPTED with one pending interrupt. What should the application do next?",
            options: [
              "Collect the human answer and call the graph again with an interruptResponse containing the interrupt id and response",
              "Restart the graph from its entry point and discard the interrupt",
              "Treat it as a failed run and return an error to the user",
              "Call the gated node directly, bypassing the hook",
            ],
            answer: 0,
            explain: "Interrupts are resumable pause points. The response shape is {'interruptResponse': {'interruptId': id, 'response': answer}}.",
          },
          {
            q: "Which Swarm setting limits total wall-clock time for the entire swarm run?",
            options: ["execution_timeout", "node_timeout", "max_handoffs", "repetitive_handoff_detection_window"],
            answer: 0,
            explain: "execution_timeout bounds the whole run; node_timeout bounds a single agent; max_handoffs counts handoffs; the detection window finds ping-ponging.",
          },
          {
            q: "Which is the smallest multi-agent pattern when one coordinator should choose among focused specialists per request?",
            options: [
              "Agents as tools — pass specialists in the orchestrator's tools list",
              "A Swarm with autonomous handoffs",
              "A Graph with seven conditional edges",
              "A separate hosted control plane",
            ],
            answer: 0,
            explain: "Agents as tools is the smallest step: the coordinator model picks a specialist like any other tool, with isolated specialist context.",
          },
        ],
        passing: 6,
        takeaways: [
          "State has three layers: active context, resumable session, durable memory. Put each fact in one layer.",
          "Multi-agent power comes with routing, cost, and failure modes; start with agents as tools or a workflow.",
          "Graphs supply deterministic paths and resumable human gates; Swarms supply emergent handoffs and need explicit bounds.",
          "Week 4 turns all of this into something you can prove with evals and ship with telemetry.",
        ],
        sources: ["s13", "s14", "s15", "s16", "s17", "s18"],
      },
    ],
  },
]);
