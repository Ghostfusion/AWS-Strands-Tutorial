/* Course metadata, glossary, and field-kit reference data. */
window.COURSE_META = {
  title: "Strands in Four Weeks",
  subtitle: "Build, control, and ship an AI agent with AWS Strands",
  project: "Northstar Support Copilot",
  updated: "December 31, 2026",
  sdkVersion: "1.72.0",
  evalsVersion: "1.14.1",
  harnessVersion: "0.9.0",
  pythonVersion: "3.14.0",
  // Serverless lab runner for static hosting (POST JSON {"lab": "<id>"}).
  // Localhost always uses /api/run first; static hosts use this function, then browser demo fallback.
  labApiUrl: "https://us-central1-gen-lang-client-0223527689.cloudfunctions.net/strands-lab-runner",
  sourceGroupNotes: {
    "Official documentation": "Primary API references and guides from strandsagents.com. Read these first when a course detail and the docs disagree; the docs are the source of truth.",
    "Guides & courses": "Decision guides, the FAQ, official samples, and AWS workshops that show the same concepts in more contexts.",
    "Blogs & announcements": "Launch announcements, technical deep dives, and field lessons from the AWS and Strands teams.",
    "Release & ecosystem": "Changelogs and repositories to pin versions, inspect implementation details, and follow breaking changes.",
  },
};

window.COURSE_TOOLKIT = {
  setup: {
    intro: "The tutorial is a small Python project. The site is static; tutorial.py serves it on 127.0.0.1 and exposes one allowlisted endpoint to run the offline labs. Nothing is deployed to the cloud by default.",
    commands:
      "# from the project root\nuv sync\nuv run python tutorial.py\n\n# or serve without opening a browser\nuv run python tutorial.py --no-browser --port 8765\n\n# run any lab directly\nuv run python -m labs.week1_support_agent --offline\nuv run python -m labs.capstone --offline\n\n# run the verification tests\nuv run python -m unittest discover -s tests -v",
    offline:
      "Offline mode swaps only the model for a deterministic ScriptedModel. The real Strands Agent loop, @tool decorator, hooks, session manager, memory manager, GraphBuilder, interrupt/resume, and Evals SDK all run unchanged. Output is repeatable, free, and needs no credentials.",
    live:
      "Live mode uses a real provider. Set STRANDS_MODEL to 'provider:model-id' or leave it unset to use Amazon Bedrock's default provider. Model IDs in examples follow the December 2026 docs snapshot; confirm the current catalog for your account and region. For open-ended correctness checks, also use an LLM-judge evaluator such as OutputEvaluator with your judge model.",
    liveEnv:
      "# Amazon Bedrock (default provider)\naws configure\n# or export AWS_BEARER_TOKEN_BEDROCK=...\n\n# Local Ollama\nollama serve\nollama pull llama3.1\nexport STRANDS_MODEL=ollama:llama3.1\n\n# Hosted provider (install the extra first)\nexport STRANDS_MODEL=openai:gpt-5.4        # pip install 'strands-agents[openai]'\nexport STRANDS_MODEL=anthropic:claude-sonnet-5\n\n# PowerShell uses $env:STRANDS_MODEL = \"ollama:llama3.1\"",
  },
  providers: [
    ["Amazon Bedrock", "Default; AWS credentials, IAM role, or AWS_BEARER_TOKEN_BEDROCK; enable model access", "AWS-native production, Claude/Nova and other models through one API"],
    ["Anthropic", "pip install 'strands-agents[anthropic]'; ANTHROPIC_API_KEY", "Direct Claude access without Bedrock"],
    ["OpenAI", "pip install 'strands-agents[openai]'; OPENAI_API_KEY", "GPT models or OpenAI-compatible endpoints"],
    ["Google Gemini", "pip install 'strands-agents[gemini]'; GEMINI_API_KEY", "Gemini models"],
    ["Ollama", "pip install 'strands-agents[ollama]'; ollama serve + pull a model", "Local development, offline experiments, privacy-sensitive prototypes"],
  ],
  commands: [
    ["uv sync", "Install the project dependencies from pyproject.toml / uv.lock into .venv."],
    ["uv run python tutorial.py", "Serve the course at 127.0.0.1:8765 and open it in your browser."],
    ["uv run python -m labs.<week> --offline", "Run one weekly lab with the deterministic ScriptedModel."],
    ["uv run python -m labs.<week> --live", "Run the same lab against the provider selected by STRANDS_MODEL."],
    ["uv run python -m labs.week4_production_agent --offline --trace", "Enable the OpenTelemetry console span exporter for the Week 4 lab."],
    ["uv run python -m unittest discover -s tests -v", "Run the offline lab, capstone, and course-data tests."],
    ["uv lock", "Refresh the lockfile after changing dependencies; commit the lockfile for reproducible installs."],
  ],
  labs: [
    ["Day 6", "Week 1 — First support agent", "uv run python -m labs.week1_support_agent --offline", "Agent loop, @tool, system prompt, AgentResult, invocation limits"],
    ["Day 13", "Week 2 — Reliable triage", "uv run python -m labs.week2_reliable_agent --offline", "Pydantic structured output, streaming, context_manager='auto', refund guard hook"],
    ["Day 20", "Week 3 — Stateful team", "uv run python -m labs.week3_memory_team --offline", "SnapshotSessionManager, MemoryManager, agents-as-tools, Graph + approval interrupt"],
    ["Day 27", "Week 4 — Production hardening", "uv run python -m labs.week4_production_agent --offline", "Input gate, PII redaction, turn limit, deterministic eval gate, metrics"],
    ["Capstone", "Northstar copilot assembly", "uv run python -m labs.capstone --offline", "Memory injection + triage + specialist routing + refund guard + human gate + session restore + redaction + release gate"],
  ],
  troubleshooting: [
    ["ModuleNotFoundError: No module named 'strands'", "Dependencies not installed in the active environment", "Run `uv sync`; run commands with `uv run ...` so the project .venv is used."],
    ["AccessDeniedException on Bedrock", "Missing model access or IAM permission in the region", "Enable the model in the Bedrock console and use credentials/role with bedrock:InvokeModel; or use Ollama for local runs."],
    ["No credentials / could not load credentials", "No live provider configured", "Use `--offline` for labs, or set up `aws configure`, AWS_BEARER_TOKEN_BEDROCK, or STRANDS_MODEL for Ollama/another provider."],
    ["Port 8765 already in use", "Another process bound the default port", "Run `uv run python tutorial.py --port 8766`; the server also falls back to an ephemeral port automatically."],
    ["Lab runner API unavailable", "The local Python API and the cloud function are unreachable (offline, blocked, or opened as a file)", "The page falls back to the online browser demo automatically. For the real Strands harness locally, run `uv run python tutorial.py` and open http://127.0.0.1:8765/, or copy the displayed lab command into your terminal."],
    ["PowerShell does not accept `export`", "export is a bash builtin", "Use `$env:STRANDS_MODEL = \"ollama:llama3.1\"` and `$env:OPENAI_API_KEY = \"...\"` in PowerShell."],
    ["Ollama connection refused", "Ollama server not running or wrong host", "Run `ollama serve`, pull the model, confirm `ollama list`, and set `OLLAMA_HOST` if not on localhost:11434."],
    ["Context window warning with ScriptedModel", "A custom model has no known context window limit", "Set `context_window_limit` in the model config; the course's ScriptedModel sets it to 200,000."],
    ["OutputEvaluator fails offline", "LLM-as-judge needs a model provider", "Use the deterministic PolicyMatch evaluator in Lab 4 offline; use OutputEvaluator with a configured judge model for open-ended checks."],
  ],
};

window.COURSE_GLOSSARY = [
  { term: "Agent", definition: "A model plus a harness: the loop, instructions, tools, state, and boundaries that let the model take actions toward a goal." },
  { term: "Harness", definition: "Everything around the model that makes it an agent: the agent loop, tool execution, context management, memory, lifecycle controls, hooks, and observability." },
  { term: "Strands Harness SDK", definition: "The open-source library (`strands-agents` on PyPI) that gives you the agent loop and composable primitives: Agent, tools, hooks, sessions, memory, multi-agent orchestrators, and streaming." },
  { term: "Strands harness", definition: "A batteries-included starter agent (`strands-harness`) built on the SDK with benchmarked defaults for model, tools, memory, sessions, context, and hooks. It returns an ordinary Agent." },
  { term: "Agent loop", definition: "The repeat cycle: send context to the model; if it asks for tools, execute them and append results; call the model again until it produces a final response or hits a stop condition." },
  { term: "Tool", definition: "A typed function the model may call. In Python, `@tool` turns a function's docstring and type hints into the schema the model reads." },
  { term: "Vended tool", definition: "A ready-made tool shipped with the SDK, such as `file_editor`, `shell`, `http_request`, or `notebook`. Audit it like any other code you give an agent." },
  { term: "MCP", definition: "Model Context Protocol: an open standard for connecting an agent to tools and context served by external processes or remote services." },
  { term: "Model provider", definition: "The service or runtime that serves the model. Strands wraps providers behind one Model interface, so swapping providers changes a model object rather than the loop." },
  { term: "System prompt", definition: "The standing instructions that define the agent's role, policies, tone, and boundaries. It guides behavior but is not an enforcement mechanism." },
  { term: "Context window", definition: "The maximum amount of text (system prompt, history, tool results, and output) the model can process in one call." },
  { term: "Context management", definition: "Strategies that keep the active context within the model window by offloading, truncating, or summarizing older content while preserving retrievability." },
  { term: "Session", definition: "Persisted conversation state and agent state for one conversation or workflow, so a new process or Agent can resume where it left off." },
  { term: "Memory", definition: "Durable knowledge stored across sessions (for example preferences or past decisions) that can be recalled or injected without replaying the full conversation." },
  { term: "Structured output", definition: "A validated object (for example a Pydantic model) returned by the agent instead of free text, with field descriptions and value constraints the model must satisfy." },
  { term: "Hook", definition: "A typed callback subscribed to a lifecycle event, such as BeforeToolCallEvent or AfterInvocationEvent, used to observe, modify, cancel, or pause agent behavior." },
  { term: "Plugin", definition: "A reusable bundle of hooks, tools, and state attached to an agent. Built-in examples include AgentSkills, ContextInjector, Todos, and GoalLoop." },
  { term: "Steering", definition: "Context-aware modular guidance that intervenes at key moments, returning Proceed, Guide, or Interrupt instead of front-loading every rule in the system prompt." },
  { term: "Interrupt", definition: "A pause raised by a hook or tool that returns control to the application for human input; the agent resumes from that point when given a response." },
  { term: "Human in the loop (HITL)", definition: "A control pattern where a person approves, denies, or supplies input before a high-impact action completes." },
  { term: "Agents as tools", definition: "A multi-agent pattern where a coordinator agent calls specialist Agents exactly as it calls tools, keeping one agent in control of routing." },
  { term: "Workflow in code", definition: "A sequential multi-agent pattern where ordinary application code calls agents in a known order and passes results between them." },
  { term: "Graph", definition: "A deterministic multi-agent orchestrator: developer-defined nodes (agents, custom nodes, nested systems) connected by edges that may be fixed, conditional, parallel, or cyclic." },
  { term: "Swarm", definition: "A multi-agent orchestrator where specialized agents share task context and autonomously hand off work to one another, bounded by handoff and timeout limits." },
  { term: "Guardrail", definition: "Model-boundary controls such as content filters, topic blocks, prompt-attack detection, and PII detection/redaction, for example Amazon Bedrock Guardrails." },
  { term: "Stop reason", definition: "The field on AgentResult that says why the loop ended: end_turn, tool_use, limit_turns, limit_total_tokens, cancelled, interrupt, guardrail_intervened, content_filtered, and others." },
  { term: "Eval", definition: "A repeatable experiment that runs an agent on cases and scores outputs, trajectories, or interactions with deterministic checks or model judges." },
  { term: "Trace / span", definition: "OpenTelemetry observability data: a trace is one end-to-end request; spans represent model calls, loop cycles, tool executions, and other steps within it." },
  { term: "Prompt injection", definition: "An attack where untrusted input tries to override instructions or redirect the agent. Mitigate with least privilege, deterministic policy checks, guardrails, and human gates, not prompt wording alone." },
  { term: "PII", definition: "Personally identifiable information. Keep it out of outputs and telemetry with redaction at the application and collector layers." },
];
