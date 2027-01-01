# Strands in Four Weeks

A hands-on, 4-week interactive tutorial for building production AI agents with the **AWS Strands Agents SDK** (the Strands harness). Learn the agent loop, tools, MCP, structured output, context management, hooks, sessions, memory, multi-agent coordination, human approval, safety, observability, evaluation, and deployment — then prove it all in a capstone.

The course is one fictional project, **Northstar Support Copilot**, built in layers across 28 days: a support assistant for orders, returns, refunds, and customer preferences.

- **No API keys needed by default.** Every lab runs offline with a real Strands `Agent` harness around a deterministic `ScriptedModel`.
- **Real SDK, not a simulation of it.** Hooks, sessions, memory, Graph interrupts, evals, and metrics use the actual Strands APIs.
- **Interactive local course site.** 28 days, diagrams, seven browser widgets, 84 quiz questions, progress tracking, and an allowlisted lab runner that executes the Python labs from the page.
- **Research snapshot: December 2026.** Pinned to `strands-agents 1.72.0` and `strands-agents-evals 1.14.1` on Python 3.14.

> This is an independent educational course, not an official AWS product or training certification. See [Where this comes from](#where-this-comes-from) for primary sources and the disclaimer.

**Live course:** [ghostfusion.github.io/AWS-Strands-Tutorial](https://ghostfusion.github.io/AWS-Strands-Tutorial/) — the static course is published with GitHub Pages. The online **Run offline lab** button runs the real Python labs through a Google Cloud Function (gen2), with a browser-demo fallback (`site/online_labs.js`) if the function is unreachable. Localhost prefers `tutorial.py`.

## Quick start

From this project root:

```bash
uv sync
uv run python tutorial.py
```

Open the printed local URL (default `http://127.0.0.1:8765/`). Press **Start Day 1** for the course or **Lab 1** in the sidebar.

Options:

```bash
uv run python tutorial.py --no-browser --port 8765
uv run python main.py              # same launcher, convenient in PyCharm
```

Requirements: Python 3.10+ (project `.python-version` is 3.14), `uv`, and Node.js only for the optional course-data tests. The course server binds to `127.0.0.1` and runs only allowlisted offline lab modules; it does not expose credentials or arbitrary command execution.

## The four weeks

| Week | Theme | Days | What you learn | Lab |
|---|---|---|---|---|
| 1 | **Foundations** | 1–7 | Agents, models, tools, MCP, prompts, limits, stop reasons | [Lab 1 — First support agent](#labs) |
| 2 | **Reliable conversations** | 8–14 | Streaming, Pydantic structured output, context engineering, hooks, steering, Agent Skills | [Lab 2 — Reliable triage](#labs) |
| 3 | **State & teams** | 15–21 | Sessions, long-term memory, agents as tools, workflows, Graphs, Swarms, interrupts and human approval | [Lab 3 — Stateful support team](#labs) |
| 4 | **Production** | 22–28 | Guardrails and PII redaction, OpenTelemetry traces/metrics, Strands Evals and release gates, production boundaries, deployment, capstone | [Lab 4 — Production hardening](#labs) and **Capstone** |

Weeks 1–3 each have five lessons, a runnable lab, and a review quiz. Week 4 has four lessons, Lab 4, a capstone workshop with the runnable capstone, and a final review. Plan for about 5–7 focused hours per week; the labs are the core.

### Course site features

- **28-day route:** `#/home`, `#/day/<id>`, `#/sources`, `#/toolkit`, `#/glossary`.
- **Interactive widgets:** agent loop simulator, model provider switchboard, streaming event console, Pydantic triage validator, context budget slider, multi-agent pattern picker, and a defense-in-depth safety gate.
- **Quizzes:** 84 multiple-choice questions with explanations and saved answers; review days have a passing threshold.
- **Progress:** completed days, quiz answers, and lab results persist in browser `localStorage` (`strands-four-weeks-progress-v1`). Reset from the sidebar.
- **Lab runner:** lab days have a **Run offline lab** button. Localhost calls `POST /api/run` via `tutorial.py`; static hosting calls the deployed Google Cloud Function, which executes the real Python labs and reports `cloud Python function`. If the function is unreachable, the deterministic browser demo (`site/online_labs.js`) runs as a clearly labeled fallback. Expected-output highlighting works in all modes.
- **Research dossier and field kit:** 39 linked primary sources, setup commands, provider guidance, troubleshooting, and a 30-term glossary.

## Labs

All labs live in `labs/` and are runnable offline:

```bash
uv run python -m labs.week1_support_agent --offline
uv run python -m labs.week2_reliable_agent --offline
uv run python -m labs.week3_memory_team --offline
uv run python -m labs.week4_production_agent --offline
uv run python -m labs.capstone --offline
```

| Lab | File | What it proves offline |
|---|---|---|
| Week 1 | `labs/week1_support_agent.py` | Real agent loop, tool calls, metrics, and stop reason with a scripted model and a real tool loop |
| Week 2 | `labs/week2_reliable_agent.py` | Pydantic `TicketTriage` structured output, streamed chunks, and a `BeforeToolCallEvent` hook blocking a refund above the autonomous limit |
| Week 3 | `labs/week3_memory_team.py` | `SnapshotSessionManager` restore into a new agent, `MemoryManager` injection, agents as tools, and a Graph interrupt/resume approval gate |
| Week 4 | `labs/week4_production_agent.py` | Input policy blocking a prompt injection before any model call, PII redaction, turn limits, policy evals baseline vs fix, readiness checks |
| Capstone | `labs/capstone.py` | Memory → typed triage → specialist routing → refund guard → human approval → redaction → session restore → metrics → release gate |

Expected evidence lines:

| Lab | Key output |
|---|---|
| Week 1 | `STOP REASON: end_turn`, `TOOLS USED: lookup_order, search_faq`, `SCRIPTED CHECK: lookup_order=True, search_faq=True, model_calls=3` |
| Week 2 | `TRIAGE TYPED: TicketTriage`, `STREAM CHUNKS RECEIVED: 5`, `HOOK BLOCKED CALLS: 1` |
| Week 3 | `NEW AGENT RESTORED BEFORE FIRST CALL: 2`, `MEMORY INJECTED INTO PROMPT: True`, `GRAPH STATUS AFTER FIRST CALL: interrupted`, `GRAPH STATUS AFTER RESUME: completed` |
| Week 4 | `PROMPT INJECTION BLOCKED: True`, `EVAL BASELINE: overall=0.75 passed=3/4`, `EVAL FIXED: overall=1.00 passed=4/4`, `READINESS: 5/5 checks passed` |
| Capstone | `REFUND GUARD BLOCKED: 1 call(s)`, `GRAPH PAUSED AT APPROVAL GATE: True`, `FINAL (REDACTED): ...`, `RELEASE GATE: PASS (8/8)` |

### Offline vs live models

Offline mode (`--offline`, default) swaps only the model for `ScriptedModel`; the harness, tools, hooks, sessions, memory, Graph, and evals are real. This makes runs deterministic, free, and CI-safe.

Live mode (`--live`) builds a real provider with `make_live_model()` and uses the same lab code. Model wording and tool decisions will vary; the structural lessons still apply, but exact offline scripted outputs will differ.

| Provider | `STRANDS_MODEL` example | Credentials / setup |
|---|---|---|
| Amazon Bedrock (default if unset) | `bedrock:us.anthropic.claude-sonnet-5` | AWS credentials and Bedrock model access in the configured region |
| Ollama (local) | `ollama:llama3.1` | Install Ollama, pull the model (`ollama pull llama3.1`), optionally set `OLLAMA_HOST`; extra included in this project |
| OpenAI | `openai:gpt-5.4` | `OPENAI_API_KEY`; install `uv pip install 'strands-agents[openai]'` |
| Anthropic | `anthropic:claude-sonnet-5` | `ANTHROPIC_API_KEY`; install `uv pip install 'strands-agents[anthropic]'` |
| Gemini | `gemini:gemini-2.5-flash` | `GEMINI_API_KEY`; install `uv pip install 'strands-agents[gemini]'` |

Example:

```bash
export STRANDS_MODEL="ollama:llama3.1"
uv run python -m labs.week1_support_agent --live
```

Model IDs and provider catalogs change frequently. Pin current IDs from your provider’s catalog and Strands provider documentation before using this in production. Week 4’s trace demo can be inspected offline:

```bash
uv run python -m labs.week4_production_agent --offline --trace
```

The capstone is offline-only: its release gate uses deterministic scripted scenarios.

## Serverless lab function

The GitHub Pages site cannot execute Python, so the online lab runner is a public Google Cloud Function (2nd gen) named `strands-lab-runner` in project `gen-lang-client-0223527689` (`us-central1`):

- **Endpoint:** `https://us-central1-gen-lang-client-0223527689.cloudfunctions.net/strands-lab-runner`
- **Source:** `serverless/lab_runner/main.py` and `requirements.txt` (pins `strands-agents==1.72.0`, `strands-agents-evals==1.14.1`, `functions-framework`).
- **Contract:** `POST {"lab": "week1" | "week2" | "week3" | "week4" | "capstone"}` returns the same JSON shape as `tutorial.py` plus `"mode": "cloud"`. `OPTIONS` implements CORS for the GitHub Pages origin and localhost.
- **Isolation and safety:** allowlisted lab modules only; child process per request; 45s timeout; 40k output cap; per-request `/tmp` scratch via `STRANDS_DEMO_DIR`; no credentials and no model-provider calls (deterministic offline labs only); 40 requests/minute per client IP per instance; 512MiB memory, 1 CPU, 60s HTTP timeout, max 2 instances, concurrency 2.
- **Redeploy:** `bash scripts/deploy_lab_runner.sh [project-id] [region]`. On Windows Git Bash, set `GCLOUD_BIN="/d/Program Files (x86)/Google/Cloud SDK/google-cloud-sdk/bin/gcloud.cmd"`. Requires `gcloud` auth plus Cloud Functions, Cloud Build, Artifact Registry, Cloud Run, and billing on the project. After deploying, put the printed URL into `COURSE_META.labApiUrl` in `site/data/meta.js`.
- **Fallback:** `site/app.js` tries the local `/api/run` on localhost, the configured function URL on static hosts, then `site/online_labs.js` if the network call fails or returns non-JSON.

## How the course is built

```text
.
├── tutorial.py                  # Local HTTP server: static site + allowlisted /api/run
├── main.py                      # Convenience launcher → tutorial.main()
├── pyproject.toml / uv.lock     # Dependencies: strands-agents[otel,ollama], strands-agents-evals
├── serverless/lab_runner/
│   ├── main.py                  # Cloud Function HTTP handler (real Python labs)
│   └── requirements.txt         # Runtime dependencies for the function
├── scripts/deploy_lab_runner.sh # Cloud Functions gen2 deploy script
├── labs/
│   ├── scripted_model.py        # Deterministic Model subclass for offline labs
│   ├── common.py                # CLI parsing, live model factory, PII helper, metrics printer
│   ├── northstar.py             # Fictional domain: orders, FAQs, tools, TicketTriage, hooks, policy responder
│   ├── week1_support_agent.py
│   ├── week2_reliable_agent.py
│   ├── week3_memory_team.py
│   ├── week4_production_agent.py
│   └── capstone.py
├── site/
│   ├── index.html               # Course shell
│   ├── styles.css               # Responsive editorial design
│   ├── app.js                   # Hash router, search, quizzes, progress, lab runner, code highlighting
│   ├── online_labs.js           # Browser demo runner used automatically on static hosts
│   ├── widgets.js               # Seven interactive widgets + four diagrams
│   └── data/
│       ├── meta.js              # Snapshot metadata, toolkit, glossary
│       ├── sources.js           # 39 researched primary sources
│       ├── week1.js … week4.js  # 28 days of lessons, labs, quizzes, sources
  └── tests/
    ├── test_labs.py             # Harness unit tests + offline CLI runs
    ├── test_lab_function.py     # Serverless HTTP handler tests (CORS, allowlist, real labs)
    ├── test_online_labs.mjs     # Browser-demo fallback markers for all 5 labs
    └── test_course_data.mjs     # Node validation of all course data invariants
```

### Design choices

- **Current SDK paths:** `context_manager="auto"`; `SnapshotSessionManager` + `LocalFileStorage`; `MemoryManager` + `TestMemoryStore`; `GraphBuilder` with node-execution hooks; `strands.vended_tools` (not the older community `strands_tools`); Strands Harness covered as the declarative alternative.
- **Offline deterministic evals:** Lab 4 uses a custom normalized `PolicyMatch(Evaluator)` so CI does not need a judge model or network. Production evals should add live output/trajectory evaluators, simulators, and red-team cases.
- **No single safety control:** Lab 4 and the capstone combine input policy, deterministic hooks, human approval interrupts, output redaction, session/memory scoping, and observability. See Week 4 for the production delta beyond the offline demo.
- **State separation:** context management bounds the active prompt; sessions resume a conversation or workflow; memory stores selected cross-session knowledge; business systems remain the system of record.

## Verify

Run after edits (from the project root):

```bash
# Python: core harness tests and all offline labs/capstone (about 10 seconds)
uv run python -m unittest tests.test_labs -v

# Serverless function handler: CORS, allowlist, rate limit, real week1/capstone runs
uv run python -m unittest tests.test_lab_function -v

# Course data invariants: 4 weeks, 28 days, 84 quiz questions, valid source/widget IDs, lab files
node tests/test_course_data.mjs

# Online browser-demo runner: all expected lab markers present for all 5 labs
node tests/test_online_labs.mjs

# Syntax-check every browser script
for f in site/app.js site/widgets.js site/online_labs.js site/data/*.js; do node --check "$f" || exit 1; done

# Byte-compile Python sources
uv run python -m compileall -q tutorial.py main.py labs tests
```

Manual browser check: start the server, then verify home (4 week cards, 28 sidebar days), Day 1 (widget, quiz, Mark complete), a lab day (Run offline lab → **Passed**, expected items highlighted), Day 28 (12-question final review and production-loop diagram), Sources (39 cards), Glossary (30 terms), and mobile width (no horizontal overflow).

## Where this comes from

Research snapshot: **December 31, 2026**. The course was written from the official Strands documentation (`strandsagents.com`), AWS documentation (`docs.aws.amazon.com`), the `strands-agents` GitHub repositories and samples, AWS Workshops, and AWS/Strands blog posts. The in-app **Sources** page lists all 39 links with notes, and **Field kit** contains setup and live-provider guidance.

Links drift and model IDs evolve. When a course detail and the official docs disagree, the docs are the source of truth; pin versions in any production deployment.

**Disclaimer:** This is an independent educational project. AWS, Amazon Bedrock, and Strands are trademarks or product names of their respective owners. The course is not affiliated with, endorsed by, or an official training product of AWS or the Strands project.
