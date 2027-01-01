/* Strands in Four Weeks — static course shell, router, progress, labs, quizzes. */
(function () {
  "use strict";

  const WIDGETS = window.CourseWidgets;
  const META = window.COURSE_META || {};
  const WEEKS = window.COURSE_WEEKS || [];
  const SOURCES = window.COURSE_SOURCES || [];
  const GLOSSARY = window.COURSE_GLOSSARY || [];
  const TOOLKIT = window.COURSE_TOOLKIT || {};

  const DAYS = [];
  WEEKS.forEach((week) => {
    week.days.forEach((day) => {
      day.weekNumber = week.number;
      day.weekTitle = week.title;
      day.weekColor = week.color;
      DAYS.push(day);
    });
  });
  const DAY_MAP = new Map(DAYS.map((day) => [day.id, day]));
  const SOURCE_MAP = new Map(SOURCES.map((source) => [source.id, source]));
  const STORAGE_KEY = "strands-four-weeks-progress-v1";

  const TYPE_LABELS = {
    lesson: "Lesson",
    lab: "Hands-on lab",
    review: "Weekly review",
    workshop: "Capstone workshop",
  };

  const KEYWORDS = new Set([
    "from", "import", "def", "class", "return", "if", "elif", "else", "for", "in", "while",
    "with", "as", "try", "except", "finally", "raise", "async", "await", "True", "False",
    "None", "and", "or", "not", "is", "lambda", "yield", "pass", "break", "continue",
    "assert", "del", "global", "nonlocal", "match", "case", "true", "false", "null",
    "export", "uv", "run", "python", "pip", "install", "curl", "echo", "cd", "set",
  ]);

  /* ------------------------------------------------------------------------
     Utilities
     ------------------------------------------------------------------------ */

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));
  }

  function highlightCode(code, lang) {
    const source = String(code || "");
    const re = /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
    let out = "";
    let last = 0;
    let match;
    while ((match = re.exec(source)) !== null) {
      out += esc(source.slice(last, match.index));
      if (match[1]) {
        out += '<span class="tok-comment">' + esc(match[1]) + "</span>";
      } else if (match[2]) {
        out += '<span class="tok-string">' + esc(match[2]) + "</span>";
      } else if (match[3]) {
        out += '<span class="tok-number">' + esc(match[3]) + "</span>";
      } else {
        const word = match[4];
        const rest = source.slice(match.index + word.length);
        if (KEYWORDS.has(word)) out += '<span class="tok-keyword">' + esc(word) + "</span>";
        else if (/^\s*\(/.test(rest)) out += '<span class="tok-fn">' + esc(word) + "</span>";
        else out += esc(word);
      }
      last = match.index + match[0].length;
    }
    out += esc(source.slice(last));
    return out;
  }

  function codeBlock(title, lang, code) {
    return '<div class="code-block"><div class="code-head"><span class="code-head-label"><span class="lang">' +
      esc(lang || "python") + "</span>" + esc(title || "Snippet") +
      '</span><button class="copy-btn" type="button" data-copy>Copy</button></div>' +
      "<pre><code>" + highlightCode(code, lang) + "</code></pre></div>";
  }

  function renderCodeField(field) {
    if (!field) return "";
    const items = Array.isArray(field) ? field : [{ title: "Snippet", lang: "python", code: field }];
    return items.map((item) => codeBlock(item.title, item.lang || "python", item.code || "")).join("");
  }

  function renderTable(table) {
    if (!table) return "";
    const head = (table.headers || []).map((h) => "<th>" + esc(h) + "</th>").join("");
    const rows = (table.rows || []).map((row) => "<tr>" + row.map((cell) => "<td>" + esc(cell) + "</td>").join("") + "</tr>").join("");
    return '<div class="table-wrap"><table>' + (table.caption ? "<caption>" + esc(table.caption) + "</caption>" : "") +
      "<thead><tr>" + head + "</tr></thead><tbody>" + rows + "</tbody></table></div>";
  }

  function renderCallout(callout) {
    if (!callout) return "";
    const tones = { note: ["NOTE", "note"], tip: ["TIP", "tip"], warning: ["WATCH", "warning"], important: ["RULE", "important"] };
    const [label, tone] = tones[callout.tone] || tones.note;
    return '<div class="callout callout-' + tone + '"><div class="callout-icon">' + label + "</div>" +
      '<div class="callout-body">' + (callout.title ? '<strong class="callout-title">' + esc(callout.title) + "</strong>" : "") +
      (callout.body || "") + "</div></div>";
  }

  function renderSteps(steps) {
    if (!steps || !steps.length) return "";
    return '<div class="lab-steps">' + steps.map((step, i) =>
      '<div class="lab-step"><span class="lab-step-num">' + (i + 1) + "</span><div><strong>" + esc(step.title) +
      "</strong><p>" + (step.body || "") + "</p></div></div>"
    ).join("") + "</div>";
  }

  function renderSection(section) {
    if (!section) return "";
    return '<section class="lesson-section"><h2>' + esc(section.heading) + "</h2>" +
      (section.body || "") +
      (section.diagram ? WIDGETS.renderDiagram(section.diagram) : "") +
      (section.code ? renderCodeField(section.code) : "") +
      (section.table ? renderTable(section.table) : "") +
      (section.callout ? renderCallout(section.callout) : "") +
      (section.steps ? renderSteps(section.steps) : "") +
      "</section>";
  }

  /* ------------------------------------------------------------------------
     State and routing
     ------------------------------------------------------------------------ */

  function defaultState() {
    return { version: 1, completed: {}, quiz: {}, labRuns: {}, lastDay: null };
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        completed: parsed.completed && typeof parsed.completed === "object" ? parsed.completed : {},
        quiz: parsed.quiz && typeof parsed.quiz === "object" ? parsed.quiz : {},
        labRuns: parsed.labRuns && typeof parsed.labRuns === "object" ? parsed.labRuns : {},
        lastDay: typeof parsed.lastDay === "string" ? parsed.lastDay : null,
      };
    } catch (error) {
      return defaultState();
    }
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      /* localStorage may be unavailable (private mode, file://). Progress still works for this page. */
    }
  }

  let state = loadState();
  let route = parseRoute();
  let searchTerm = "";
  let widgetCleanup = null;

  function parseRoute() {
    const raw = (window.location.hash || "").replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);
    if (parts[0] === "day" && parts[1]) return { name: "day", id: decodeURIComponent(parts[1]) };
    if (["home", "sources", "toolkit", "glossary"].includes(parts[0])) return { name: parts[0] };
    return { name: "home" };
  }

  function isComplete(dayId) { return !!state.completed[dayId]; }
  function completedCount() { return DAYS.filter((day) => isComplete(day.id)).length; }
  function overallPercent() { return DAYS.length ? Math.round((completedCount() / DAYS.length) * 100) : 0; }
  function weekDone(week) { return week.days.filter((day) => isComplete(day.id)).length; }

  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => toast.classList.remove("visible"), 2300);
  }

  function closeSidebar() {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    const menu = document.getElementById("menu-button");
    if (sidebar) sidebar.classList.remove("open");
    if (backdrop) backdrop.classList.remove("visible");
    if (menu) menu.setAttribute("aria-expanded", "false");
  }

  function toggleSidebar() {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    const menu = document.getElementById("menu-button");
    if (!sidebar) return;
    const open = sidebar.classList.toggle("open");
    if (backdrop) backdrop.classList.toggle("visible", open);
    if (menu) menu.setAttribute("aria-expanded", String(open));
  }

  /* ------------------------------------------------------------------------
     Sidebar
     ------------------------------------------------------------------------ */

  function weekNavHtml(term) {
    const needle = String(term || "").trim().toLowerCase();
    const html = WEEKS.map((week) => {
      const days = week.days.filter((day) => {
        if (!needle) return true;
        return [day.title, day.navTitle || "", day.summary, week.title, day.type].join(" ").toLowerCase().includes(needle);
      });
      if (!days.length) return "";
      const done = weekDone(week);
      return '<div class="week-nav"><div class="week-nav-head"><div class="week-nav-title">' +
        '<span class="week-nav-kicker">Week ' + week.number + "</span><strong>" + esc(week.title) + "</strong></div>" +
        '<span class="week-nav-count">' + done + "/" + week.days.length + "</span></div>" +
        '<div class="week-mini-track"><div class="week-mini-fill" style="width:' + (week.days.length ? (done / week.days.length) * 100 : 0) + '%"></div></div>' +
        '<ul class="day-nav-list">' + days.map(dayNavHtml).join("") + "</ul></div>";
    }).join("");
    return html || '<p style="color:#cdbfa8;font-size:12px;padding:8px 6px">No days match that search.</p>';
  }

  function dayNavHtml(day) {
    const done = isComplete(day.id);
    const active = route.name === "day" && route.id === day.id;
    return '<li><a class="day-nav-link' + (done ? " done" : "") + (active ? " active" : "") +
      '" href="#/day/' + encodeURIComponent(day.id) + '"' + (active ? ' aria-current="page"' : "") + ">" +
      '<span class="day-num">' + String(day.day).padStart(2, "0") + "</span>" +
      '<span class="day-title">' + esc(day.navTitle || day.title) + "</span>" +
      '<span class="day-check" aria-hidden="true"><svg viewBox="0 0 12 12" width="9" height="9"><path d="M2 6.2 4.8 9 10 3.2" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span></a></li>';
  }

  function renderSidebar() {
    const content = document.getElementById("sidebar-content");
    if (!content) return;
    const completed = completedCount();
    const pct = overallPercent();
    content.innerHTML =
      '<a class="brand" href="#/home" aria-label="Strands in Four Weeks home">' +
      '<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 44 44" width="28" height="28"><path d="M7 15c7-6 11 6 18 0s6 8 8 14M7 29c7-6 11 6 18 0" fill="none" stroke="#ff9b74" stroke-width="3.2" stroke-linecap="round"/><circle cx="33" cy="14" r="2.4" fill="#f4e3c5"/></svg></span>' +
      '<span class="brand-copy"><strong>Strands</strong><span>in four weeks</span></span></a>' +
      '<div class="progress-card"><div class="progress-card-top"><span>Course progress</span><strong>' + pct + '%</strong></div>' +
      '<div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Course progress"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '<small>' + completed + " of " + DAYS.length + " days complete</small></div>" +
      '<div class="sidebar-search"><svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m12.5 12.5 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      '<input id="sidebar-search" type="search" placeholder="Find a day or topic…" value="' + esc(searchTerm) + '" aria-label="Search course days" autocomplete="off"></div>' +
      '<nav class="sidebar-nav" aria-label="Course sections">' +
      '<a class="nav-link' + (route.name === "home" ? " active" : "") + '" href="#/home"><svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M3 9.5 10 3l7 6.5V17h-4.5v-4.5h-5V17H3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>Course home</a>' +
      '<div id="week-nav-container">' + weekNavHtml(searchTerm) + "</div>" +
      '<div class="sidebar-foot">' +
      '<button type="button" data-nav="toolkit"><svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M3 5.5h14M3 10h14M3 14.5h9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>Field kit &amp; setup</button>' +
      '<button type="button" data-nav="glossary"><svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M4 4.5h5.5A2.5 2.5 0 0 1 12 7v9a2 2 0 0 0-2-2H4zM16 4.5h-4V16a2 2 0 0 1 2-2h2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>Glossary</button>' +
      '<button type="button" data-nav="sources"><svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M5 3.5h10v13H5zM7.5 6.5h5M7.5 9.5h5M7.5 12.5h3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>Research sources</button>' +
      '<button type="button" class="danger" id="reset-progress"><svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l.8 10h6.4L14 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>Reset progress</button>' +
      "</div></nav>";

    const search = document.getElementById("sidebar-search");
    if (search) {
      search.addEventListener("input", (event) => {
        searchTerm = event.target.value;
        const container = document.getElementById("week-nav-container");
        if (container) container.innerHTML = weekNavHtml(searchTerm);
      });
    }
    content.querySelectorAll("button[data-nav]").forEach((button) => {
      button.addEventListener("click", () => {
        window.location.hash = "#/" + button.dataset.nav;
        closeSidebar();
      });
    });
    content.querySelectorAll("a").forEach((anchor) => {
      anchor.addEventListener("click", () => closeSidebar());
    });
    updateMobileProgress();
  }

  function updateMobileProgress() {
    const el = document.getElementById("mobile-progress");
    if (el) el.textContent = overallPercent() + "%";
  }

  /* ------------------------------------------------------------------------
     Home page
     ------------------------------------------------------------------------ */

  function heroSvg() {
    return '<svg viewBox="0 0 420 390" role="img" aria-label="A four-stop route map: foundations, reliability, state and teams, production">' +
      '<defs><linearGradient id="heroLine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb18e"/><stop offset="1" stop-color="#f6e2b8"/></linearGradient></defs>' +
      '<circle cx="330" cy="60" r="92" fill="none" stroke="#f8ecda" stroke-opacity=".12" stroke-width="1.4"/>' +
      '<circle cx="330" cy="60" r="64" fill="none" stroke="#f8ecda" stroke-opacity=".1" stroke-width="1.4" stroke-dasharray="4 7"/>' +
      '<circle cx="45" cy="340" r="105" fill="none" stroke="#f8ecda" stroke-opacity=".09" stroke-width="1.4"/>' +
      '<path d="M92 62 C250 12, 362 92, 292 150 S 60 192, 106 242 S 310 288, 300 338" fill="none" stroke="url(#heroLine)" stroke-width="4.2" stroke-linecap="round" stroke-dasharray="1 10"/>' +
      '<path d="M92 62 C250 12, 362 92, 292 150 S 60 192, 106 242 S 310 288, 300 338" fill="none" stroke="#f8ecda" stroke-opacity=".18" stroke-width="1.2"/>' +
      [[92, 62, "01", "Foundations", "#e4572e"], [292, 150, "02", "Reliability", "#d7a53f"], [106, 242, "03", "State & teams", "#8ec4e8"], [300, 338, "04", "Production", "#9ed4b0"]].map(([cx, cy, num, label, color]) =>
        '<g><circle cx="' + cx + '" cy="' + cy + '" r="27" fill="#0e2d27" stroke="' + color + '" stroke-width="2.5"/>' +
        '<text x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle" font-family="Fraunces, serif" font-size="20" font-weight="650" fill="' + color + '">' + num + "</text>" +
        '<text x="' + (cx < 200 ? cx + 38 : cx - 38) + '" y="' + (cy + 4) + '" text-anchor="' + (cx < 200 ? "start" : "end") + '" font-family="Spline Sans, sans-serif" font-size="13.5" font-weight="600" fill="#fbf3e5">' + label + "</text>" +
        '<text x="' + (cx < 200 ? cx + 38 : cx - 38) + '" y="' + (cy + 20) + '" text-anchor="' + (cx < 200 ? "start" : "end") + '" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#c7b9a2">WEEK ' + Number(num) + "</text></g>"
      ).join("") +
      '<g transform="translate(38 372)"><rect x="0" y="-14" width="150" height="26" rx="13" fill="#f8ecda" fill-opacity=".1" stroke="#f8ecda" stroke-opacity=".22"/><text x="75" y="3" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" letter-spacing="1" fill="#f2dfc2">PYTHON · HANDS-ON</text></g>' +
      "</svg>";
  }

  function renderHome() {
    const lessonCount = DAYS.filter((day) => day.type === "lesson" || day.type === "workshop").length;
    const labCount = DAYS.filter((day) => day.lab).length;
    const quizCount = DAYS.reduce((sum, day) => sum + ((day.quiz || []).length), 0);
    const completed = completedCount();
    const firstIncomplete = DAYS.find((day) => !isComplete(day.id));
    const resumeDay = (state.lastDay && DAY_MAP.get(state.lastDay)) || firstIncomplete || DAYS[0];
    const ctaLabel = completed === 0 ? "Start Day 1" : firstIncomplete ? "Continue Day " + firstIncomplete.day : "Course complete — review";

    const weekCards = WEEKS.map((week) => {
      const done = weekDone(week);
      const first = week.days[0];
      return '<a class="week-card" href="#/day/' + encodeURIComponent(first.id) + '" style="--week-color:' + week.color + '">' +
        '<div class="week-card-top"><div><span class="week-card-num">Week ' + week.number + " · Days " + week.days[0].day + "–" + week.days[week.days.length - 1].day + "</span><h3>" + esc(week.title) + "</h3></div>" +
        '<span class="pill" style="border-color:' + week.color + '55;color:' + week.color + '">' + esc(week.tag) + "</span></div>" +
        "<p>" + esc(week.tagline) + "</p>" +
        '<div class="week-outcome"><span><strong>Outcome:</strong> ' + esc(week.outcome) + "</span>" +
        '<span class="week-progress-line"><span class="progress-track"><span class="progress-fill" style="width:' + (done / week.days.length) * 100 + '%"></span></span><span>' + done + "/" + week.days.length + "</span></span></div></a>";
    }).join("");

    return '<div class="home">' +
      '<section class="home-hero"><div class="home-hero-grid"><div>' +
      '<div class="hero-stamp">4-week interactive field course</div>' +
      "<h1>Build an agent.<br><em>Then learn to control it.</em></h1>" +
      '<p class="hero-lede">A hands-on course in AWS Strands: start with one model and a tool, then add typed output, context management, memory, coordinated specialists, human approval, safety gates, evals, and a path to production. Each week ends with a runnable lab in your own repo.</p>' +
      '<div class="hero-meta"><span class="pill">Python</span><span class="pill">Strands Harness SDK</span><span class="pill">No API keys needed for offline labs</span><span class="pill">Updated Dec 2026</span></div>' +
      '<div class="hero-actions"><a class="btn btn-primary btn-lg" href="#/day/' + encodeURIComponent(resumeDay.id) + '">' + esc(ctaLabel) + ' <span class="arrow">→</span></a>' +
      '<button class="btn btn-dark btn-lg" type="button" data-scroll-weeks>See the 4-week map</button></div>' +
      '<p class="hero-note">Project: build the <strong>Northstar Support Copilot</strong>, a triage, returns, and refund assistant for a fictional outdoor-gear store.</p>' +
      "</div><div class=\"hero-visual\">" + heroSvg() + "</div></div></section>" +

      '<div class="stats-row">' +
      '<div class="stat-card"><strong>28</strong><span>days, four 7-day weeks</span></div>' +
      '<div class="stat-card"><strong>' + lessonCount + '</strong><span>lessons + capstone workshop</span></div>' +
      '<div class="stat-card"><strong>' + labCount + '</strong><span>runnable offline labs</span></div>' +
      '<div class="stat-card"><strong>' + quizCount + '</strong><span>quiz questions with explanations</span></div>' +
      "</div>" +

      '<div class="section-heading"><h2>One project, built in layers</h2><p>Every lesson feeds the same support copilot. You will see exactly where each harness component belongs.</p></div>' +
      '<div class="project-strip"><div><h3>Northstar Support Copilot</h3><p>A customer asks about an order, return, or refund. The finished copilot remembers preferences, routes the work, enforces a $100 refund limit, pauses for human approval, redacts PII, captures metrics, and proves it still works with an eval gate.</p><span class="pill pill-green">Capstone included</span> <span class="pill pill-gold">5 offline demos</span></div>' +
      '<div class="flow-chips"><span class="flow-chip">Memory</span><span class="flow-arrow">→</span><span class="flow-chip">Typed triage</span><span class="flow-arrow">→</span><span class="flow-chip">Specialists</span><span class="flow-arrow">→</span><span class="flow-chip hot">Refund guard</span><span class="flow-arrow">→</span><span class="flow-chip hot">Human gate</span><span class="flow-arrow">→</span><span class="flow-chip">Redaction</span><span class="flow-arrow">→</span><span class="flow-chip">Metrics + evals</span></div></div>' +

      '<div class="section-heading" id="weeks"><h2>Four weeks, four basecamps</h2><p>Each week: five lessons, a lab, and a review. About 5–7 focused hours per week.</p></div>' +
      '<div class="week-cards">' + weekCards + "</div>" +

      '<div class="section-heading"><h2>How the field course works</h2><p>Learn the concept, break it on purpose, then prove the fix. The interactive pieces are here; the labs run in your repo.</p></div>' +
      '<div class="how-grid">' +
      '<div class="how-card"><span class="how-num">1</span><h3>Read the model</h3><p>Short lessons explain the loop, tools, context, memory, multi-agent control, safety, evals, and deployment, with diagrams and current Python examples.</p></div>' +
      '<div class="how-card"><span class="how-num">2</span><h3>Turn the knobs</h3><p>Simulate an agent loop, context budget, streaming events, triage schema, multi-agent pattern choice, and a defense-in-depth gate. Wrong answers are the lesson.</p></div>' +
      '<div class="how-card"><span class="how-num">3</span><h3>Run the lab</h3><p>Run offline labs from the page or your terminal. They use the real Strands SDK with a deterministic scripted model, so they work without API keys; switch to a live model when ready.</p></div>' +
      "</div>" +

      '<div class="home-setup"><div><h2>Setup in two minutes</h2><p>The course site is served by a tiny local Python server. The same project contains the lab scripts and the interactive runner.</p>' +
      '<ul class="check-list"><li><code>uv sync</code> installs Strands and the evals SDK into the project environment.</li><li>Start the site with <code>uv run python tutorial.py</code>.</li><li>Open a lab day and press <strong>Run offline lab</strong> — no AWS account or key required.</li><li>For live runs, set a provider key or AWS credentials and add <code>--live</code>.</li></ul></div>' +
      '<div>' + codeBlock("Terminal — run the course and first lab", "bash", "# from the project root\nuv sync\nuv run python tutorial.py\n\n# offline lab, no API keys needed\nuv run python -m labs.week1_support_agent --offline\n\n# later: run against a real model\n# export STRANDS_MODEL=ollama:llama3.1  (or use Amazon Bedrock credentials)\nuv run python -m labs.week1_support_agent --live") + "</div></div>" +

      '<p class="lab-hint" style="margin-top:22px">Research snapshot: ' + esc(META.updated || "December 2026") + " · verified against <code>strands-agents " + esc(META.sdkVersion || "1.72.0") + "</code> and <code>strands-agents-evals " + esc(META.evalsVersion || "1.14.1") + '</code>. <a href="#/sources">Browse the sources →</a></p>' +
      "</div>";
  }

  /* ------------------------------------------------------------------------
     Day page
     ------------------------------------------------------------------------ */

  function renderLabPanel(day) {
    const lab = day.lab;
    const prev = state.labRuns[lab.id];
    const expected = (lab.expected || []).map((item) => (
      '<li class="' + (prev && prev.ok && (prev.stdout || "").includes(item) ? "hit" : "") + '">' + esc(item) + "</li>"
    )).join("");
    const output = prev
      ? esc(((prev.stdout || "") + (prev.stderr ? "\n[stderr]\n" + prev.stderr : "")).trim())
      : '<span class="out-placeholder">Click “Run offline lab” to execute the allowlisted script through the local tutorial server, or run the online browser demo when the Python API is unavailable. No credentials leave your machine.</span>';
    const statusClass = prev ? (prev.ok ? "ok" : "error") : "";
    const statusText = prev
      ? (prev.ok ? (prev.mode === "online" ? "Last run passed — online browser demo" : prev.mode === "cloud" ? "Last run passed — cloud Python function" : "Last run passed — offline ScriptedModel") : "Last run exited with errors")
      : "Not run yet — local harness or online browser demo, no API keys needed";
    return '<section class="lab-panel" aria-label="Hands-on lab">' +
      '<div class="lab-panel-head"><div><p class="eyebrow">Hands-on lab</p><h2>' + esc(lab.title || day.title) + "</h2><p>" + esc(lab.description || "") + "</p></div>" +
      '<span class="pill pill-dark">' + esc(lab.duration || "15–25 min") + "</span></div>" +
      '<div class="lab-panel-body">' +
      (lab.steps && lab.steps.length ? renderSteps(lab.steps) : "") +
      '<div class="lab-command-row"><div class="lab-command"><span class="prompt">$</span><span data-lab-command>' + esc(lab.command) + "</span></div>" +
      '<button class="btn btn-primary btn-sm" id="run-lab-btn" type="button" data-lab="' + esc(lab.id) + '">▶ Run offline lab</button>' +
      '<button class="btn btn-sm" type="button" data-copy-command>Copy command</button></div>' +
      (lab.liveCommand ? '<p class="lab-hint">Live model option: <code>' + esc(lab.liveCommand) + "</code>" + (lab.liveNote ? " — " + esc(lab.liveNote) : "") + "</p>" : "") +
      '<div class="lab-run-status ' + statusClass + '" id="lab-status"><span class="status-dot"></span><span id="lab-status-text">' + esc(statusText) + "</span></div>" +
      '<pre class="lab-output" id="lab-output" aria-live="polite">' + output + "</pre>" +
      (expected ? '<ul class="lab-expected" id="lab-expected">' + expected + "</ul>" : "") +
      (lab.file ? '<p class="lab-hint">Open <code>' + esc(lab.file) + "</code> in your editor alongside this lesson; every lab is commented and under 300 lines.</p>" : "") +
      "</div></section>";
  }

  function quizRecord(dayId, qi) {
    const dayState = state.quiz[dayId];
    const record = dayState && dayState[qi];
    return record && typeof record === "object" ? record : { selected: null, checked: false };
  }

  function quizScore(day) {
    let checked = 0;
    let correct = 0;
    (day.quiz || []).forEach((q, qi) => {
      const record = quizRecord(day.id, qi);
      if (record.checked) {
        checked += 1;
        if (record.selected === q.answer) correct += 1;
      }
    });
    return { checked, correct, total: (day.quiz || []).length };
  }

  function renderQuizQuestion(day, qi, q) {
    const record = quizRecord(day.id, qi);
    const options = q.options.map((option, oi) => {
      const selected = record.selected === oi;
      let cls = "quiz-option";
      if (selected) cls += " selected";
      if (record.checked) {
        if (oi === q.answer) cls += " correct";
        else if (selected) cls += " incorrect";
      }
      return '<label class="' + cls + '"><input type="radio" name="quiz-' + esc(day.id) + "-" + qi + '" value="' + oi +
        '" data-quiz-day="' + esc(day.id) + '" data-quiz-q="' + qi + '" data-quiz-opt="' + oi + '"' +
        (selected ? " checked" : "") + (record.checked ? " disabled" : "") + "><span>" + esc(option) + "</span></label>";
    }).join("");
    const feedback = record.checked
      ? '<div class="quiz-feedback ' + (record.selected === q.answer ? "ok" : "bad") + '"><strong>' +
        (record.selected === q.answer ? "Correct" : "Not quite") + "</strong>" + esc(q.explain || "") + "</div>"
      : "";
    return '<div class="quiz-question" data-q-card="' + qi + '">' +
      '<div class="quiz-q-head"><span class="quiz-q-num">' + (qi + 1) + '</span><p class="quiz-q-text">' + esc(q.q) + "</p></div>" +
      '<div class="quiz-options">' + options + "</div>" +
      '<div class="quiz-foot"><button type="button" class="btn btn-sm" data-quiz-check="' + qi + '"' +
      (record.checked || record.selected === null ? " disabled" : "") + ">" + (record.checked ? "Checked" : "Check answer") + "</button></div>" +
      feedback + "</div>";
  }

  function quizScoreText(day) {
    const score = quizScore(day);
    if (score.checked === score.total && score.total > 0) {
      let text = score.correct + "/" + score.total + " correct";
      if (day.passing) text += score.correct >= day.passing ? " · PASS" : " · REVIEW";
      return text;
    }
    return score.checked + "/" + score.total + " checked · " + score.correct + " correct";
  }

  function renderQuiz(day) {
    if (!day.quiz || !day.quiz.length) return "";
    return '<section class="quiz-section" data-quiz-section="' + esc(day.id) + '" data-quiz-day="' + esc(day.id) + '" aria-labelledby="quiz-title-' + esc(day.id) + '">' +
      '<div class="quiz-head"><div><p class="eyebrow">Check yourself</p><h2 id="quiz-title-' + esc(day.id) + '">' + (day.id === "w4d7" ? "Final review" : day.type === "review" ? "Week review" : "Quick check") + "</h2></div>" +
      '<span class="quiz-score" data-quiz-score="' + esc(day.id) + '">' + esc(quizScoreText(day)) + "</span></div>" +
      '<div class="quiz-list">' + day.quiz.map((q, qi) => renderQuizQuestion(day, qi, q)).join("") + "</div></section>";
  }

  function refreshQuizQuestion(dayId, qi) {
    const day = DAY_MAP.get(dayId);
    if (!day) return;
    const section = document.querySelector('[data-quiz-section="' + dayId + '"]');
    if (!section) return;
    const card = section.querySelector('[data-q-card="' + qi + '"]');
    if (card) card.outerHTML = renderQuizQuestion(day, qi, day.quiz[qi]);
    const scoreEl = section.querySelector("[data-quiz-score]");
    if (scoreEl) scoreEl.textContent = quizScoreText(day);
  }

  function renderSourceChips(day) {
    if (!day.sources || !day.sources.length) return "";
    const links = day.sources.map((id) => {
      const source = SOURCE_MAP.get(id);
      if (!source) return "";
      return '<a class="source-chip" href="' + esc(source.url) + '" target="_blank" rel="noopener">↗ ' + esc(source.shortTitle || source.title) + "</a>";
    }).join("");
    return '<div class="source-chips">' + links + "</div>";
  }

  function renderDay(day) {
    const index = DAYS.indexOf(day);
    const prev = index > 0 ? DAYS[index - 1] : null;
    const next = index < DAYS.length - 1 ? DAYS[index + 1] : null;
    const done = isComplete(day.id);
    const typeLabel = TYPE_LABELS[day.type] || "Lesson";

    const objectives = day.objectives && day.objectives.length
      ? '<div class="objectives"><p class="objectives-title">By the end of this day you can</p><ul>' +
        day.objectives.map((item) => "<li>" + esc(item) + "</li>").join("") + "</ul></div>"
      : "";
    const sections = (day.sections || []).map(renderSection).join("");
    const labPanel = day.lab ? renderLabPanel(day) : "";
    const widget = day.widget ? WIDGETS.renderWidget(day.widget) : "";
    const takeaways = day.takeaways && day.takeaways.length
      ? '<section class="takeaways"><h2>Keep these</h2><ul>' + day.takeaways.map((item) => "<li>" + esc(item) + "</li>").join("") + "</ul></section>"
      : "";
    const quiz = renderQuiz(day);
    const sources = renderSourceChips(day);

    const prevLink = prev
      ? '<a class="prev-next" href="#/day/' + encodeURIComponent(prev.id) + '"><span>← Previous</span><strong>' + esc(prev.navTitle || prev.title) + "</strong></a>"
      : '<a class="prev-next" href="#/home"><span>← Back</span><strong>Course home</strong></a>';
    const nextLink = next
      ? '<a class="prev-next next" href="#/day/' + encodeURIComponent(next.id) + '"><span>Next →</span><strong>' + esc(next.navTitle || next.title) + "</strong></a>"
      : '<a class="prev-next next" href="#/home"><span>Finish →</span><strong>Course home</strong></a>';

    const labFirst = day.type === "lab" ? labPanel : "";
    const labLater = day.type === "lab" ? "" : labPanel;

    return '<article class="day-view" style="--week-color:' + day.weekColor + '">' +
      '<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="#/home">Course home</a><span class="sep">/</span><span>Week ' + day.weekNumber + " · " + esc(day.weekTitle) + '</span><span class="sep">/</span><span>Day ' + day.day + "</span></nav>" +
      '<header class="day-header"><div class="day-header-inner"><div class="day-stamp"><span class="day-word">Day</span><span class="day-big">' + String(day.day).padStart(2, "0") + '</span><span class="day-of">of ' + DAYS.length + '</span></div>' +
      '<div class="day-heading"><div class="day-meta-row"><span class="pill" style="border-color:' + day.weekColor + '88;color:' + day.weekColor + '">Week ' + day.weekNumber + " · " + esc(day.weekTitle) + '</span><span class="pill">' + esc(typeLabel) + '</span><span class="pill">' + esc(day.duration || "45 min") + '</span><span class="pill ' + (done ? "pill-green" : "pill-gold") + '" id="completion-pill">' + (done ? "Completed" : "In progress") + "</span></div>" +
      "<h1>" + esc(day.title) + '</h1><p class="day-summary">' + esc(day.summary) + "</p></div>" +
      '<div class="day-header-side"><span class="pill pill-dark">' + esc(day.kicker || day.weekTitle) + "</span></div></div></header>" +
      objectives + labFirst + sections + widget + labLater + takeaways + quiz + sources +
      '<footer class="day-footer-nav"><div class="nav-side">' + prevLink + nextLink + "</div>" +
      '<button class="btn btn-primary complete-btn' + (done ? " done" : "") + '" id="complete-btn" type="button" aria-pressed="' + done + '">' + (done ? "✓ Completed — click to undo" : "Mark day complete") + "</button></footer>" +
      "</article>";
  }

  /* ------------------------------------------------------------------------
     Sources, field kit, glossary
     ------------------------------------------------------------------------ */

  function renderSources() {
    const order = ["Official documentation", "Guides & courses", "Blogs & announcements", "Release & ecosystem"];
    const groups = order.map((category) => {
      const items = SOURCES.filter((source) => source.category === category);
      if (!items.length) return "";
      return '<section class="sources-group"><h2>' + esc(category) + "</h2><p>" + esc((META.sourceGroupNotes || {})[category] || "") + '</p><div class="source-list">' +
        items.map((source) =>
          '<a class="source-card" href="' + esc(source.url) + '" target="_blank" rel="noopener"><div class="source-meta"><span class="pill">' + esc(source.publisher) + '</span><span class="source-id">' + esc(source.id) + "</span></div>" +
          "<strong>" + esc(source.title) + "</strong><p>" + esc(source.note) + '</p><span class="source-url">' + esc(source.url.replace(/^https?:\/\//, "")) + "</span></a>"
        ).join("") + "</div></section>";
    }).join("");
    return '<div class="sources-page"><header class="page-header"><p class="eyebrow">Research dossier</p><h1>Where this course comes from</h1>' +
      "<p>Primary sources, read in December 2026. The course translates the official Strands Harness SDK guides, AWS announcements, and production write-ups into a sequenced, hands-on path; it is not an official AWS training product.</p></header>" +
      '<div class="research-note"><strong>Research snapshot.</strong> Sources checked ' + esc(META.updated || "December 2026") + ". Code and offline labs verified against <code>strands-agents " + esc(META.sdkVersion || "1.72.0") + "</code>, <code>strands-agents-evals " + esc(META.evalsVersion || "1.14.1") + "</code>, and Python " + esc(META.pythonVersion || "3.14") + ". The ecosystem moves quickly: the docs rename or move pages, model IDs change, and experimental APIs evolve. Treat the linked pages as the source of truth and pin versions in production.</div>" +
      groups +
      '<div class="callout callout-note"><div class="callout-icon">READ</div><div class="callout-body"><strong class="callout-title">How to read the sources</strong><p>Start with the official Python quickstart, agent loop, tools, context management, and multi-agent overview. Then read the production guide and the one-year lessons blog. Use the changelog and release notes before upgrading a production agent.</p></div></div>' +
      "</div>";
  }

  function renderToolkit() {
    const setup = TOOLKIT.setup || {};
    const providerRows = (TOOLKIT.providers || []).map((row) => "<tr>" + row.map((cell) => "<td>" + esc(cell) + "</td>").join("") + "</tr>").join("");
    const commandRows = (TOOLKIT.commands || []).map((row) => "<tr>" + row.map((cell) => "<td>" + esc(cell) + "</td>").join("") + "</tr>").join("");
    const labRows = (TOOLKIT.labs || []).map((row) => "<tr>" + row.map((cell) => "<td>" + esc(cell) + "</td>").join("") + "</tr>").join("");
    const troubleshootingRows = (TOOLKIT.troubleshooting || []).map((row) => "<tr>" + row.map((cell) => "<td>" + esc(cell) + "</td>").join("") + "</tr>").join("");
    return '<div class="toolkit-page"><header class="page-header"><p class="eyebrow">Field kit</p><h1>Setup, commands, and troubleshooting</h1><p>Everything you need to run the course locally, switch from offline scripted models to live providers, and debug the usual setup failures.</p></header>' +
      '<div class="toolkit-grid">' +
      '<section class="toolkit-card"><h2>Run the course</h2><p>' + (setup.intro || "") + "</p>" + codeBlock("From the project root", "bash", setup.commands || "") +
      '<h3>Offline vs live</h3><p>' + (setup.offline || "") + "</p><p>" + (setup.live || "") + "</p></section>" +
      '<section class="toolkit-card"><h2>Choose a model provider</h2><p>The agent code is provider-agnostic. Pick one; swap later by replacing the model object.</p>' +
      '<div class="table-wrap"><table><thead><tr><th>Provider</th><th>Install / auth</th><th>Use when</th></tr></thead><tbody>' + providerRows + "</tbody></table></div>" +
      '<h3>Set a live model</h3>' + codeBlock("Environment examples (PowerShell / bash)", "bash", setup.liveEnv || "") + "</section>" +
      '<section class="toolkit-card wide"><h2>Commands you will use</h2><div class="table-wrap"><table class="toolkit-table"><thead><tr><th>Command</th><th>What it does</th></tr></thead><tbody>' + commandRows + "</tbody></table></div></section>" +
      '<section class="toolkit-card wide"><h2>Lab map</h2><div class="table-wrap"><table><thead><tr><th>Day</th><th>Lab</th><th>Command</th><th>What it proves</th></tr></thead><tbody>' + labRows + "</tbody></table></div></section>" +
      '<section class="toolkit-card wide"><h2>Troubleshooting</h2><div class="table-wrap"><table><thead><tr><th>Symptom</th><th>Likely cause</th><th>Fix</th></tr></thead><tbody>' + troubleshootingRows + "</tbody></table></div></section>" +
      "</div></div>";
  }

  function renderGlossary() {
    return '<div class="glossary-page"><header class="page-header"><p class="eyebrow">Glossary</p><h1>The words that matter</h1><p>Plain-language definitions for the harness concepts, patterns, and failure modes used across the four weeks.</p></header>' +
      '<div class="sidebar-search" style="max-width:420px;margin-bottom:18px;position:relative"><input id="glossary-search" type="search" placeholder="Filter terms…" aria-label="Filter glossary terms" autocomplete="off" style="background:var(--paper-2);border:1px solid var(--line-strong);color:var(--ink);padding:10px 12px"></div>' +
      '<dl class="glossary-list">' + GLOSSARY.map((item) => '<div class="glossary-item" data-glossary-text="' + esc((item.term + " " + item.definition).toLowerCase()) + '"><dt>' + esc(item.term) + "</dt><dd>" + esc(item.definition) + "</dd></div>").join("") + "</dl></div>";
  }

  /* ------------------------------------------------------------------------
     Interactivity: copy, complete, quiz, labs
     ------------------------------------------------------------------------ */

  async function copyText(text, button, successLabel) {
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (error) { /* fall through to legacy copy */ }
    if (!copied) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try { copied = document.execCommand("copy"); } catch (error) { copied = false; }
      document.body.removeChild(area);
    }
    if (!copied) {
      showToast("Could not copy automatically — select the text manually.");
      return;
    }
    if (button) {
      const original = button.textContent;
      button.classList.add("copied");
      button.textContent = successLabel || "Copied ✓";
      window.setTimeout(() => {
        button.classList.remove("copied");
        button.textContent = original;
      }, 1500);
    }
    showToast("Copied to clipboard");
  }

  function toggleComplete(dayId) {
    const day = DAY_MAP.get(dayId);
    if (!day) return;
    const next = !isComplete(dayId);
    if (next) state.completed[dayId] = true;
    else delete state.completed[dayId];
    saveState();
    renderSidebar();
    const button = document.getElementById("complete-btn");
    if (button) {
      button.classList.toggle("done", next);
      button.setAttribute("aria-pressed", String(next));
      button.textContent = next ? "✓ Completed — click to undo" : "Mark day complete";
    }
    const pill = document.getElementById("completion-pill");
    if (pill) {
      pill.className = "pill " + (next ? "pill-green" : "pill-gold");
      pill.textContent = next ? "Completed" : "In progress";
    }
    showToast(next ? "Day " + day.day + " marked complete." : "Day " + day.day + " marked incomplete.");
  }

  function handleQuizChange(event) {
    const input = event.target.closest("input[data-quiz-day]");
    if (!input) return;
    const dayId = input.dataset.quizDay;
    const qi = Number(input.dataset.quizQ);
    const option = Number(input.dataset.quizOpt);
    if (!state.quiz[dayId]) state.quiz[dayId] = {};
    state.quiz[dayId][qi] = { selected: option, checked: false };
    saveState();
    refreshQuizQuestion(dayId, qi);
  }

  function handleQuizCheck(event) {
    const button = event.target.closest("[data-quiz-check]");
    if (!button) return;
    const section = button.closest("[data-quiz-section]");
    if (!section) return;
    const dayId = section.dataset.quizDay;
    const qi = Number(button.dataset.quizCheck);
    const day = DAY_MAP.get(dayId);
    if (!day || !state.quiz[dayId] || !state.quiz[dayId][qi]) return;
    state.quiz[dayId][qi].checked = true;
    saveState();
    refreshQuizQuestion(dayId, qi);
    const score = quizScore(day);
    if (score.checked === score.total) {
      const text = quizScoreText(day);
      showToast("Quiz complete: " + text + (day.passing ? "" : " — answers are saved."));
    }
  }

  function labApiEndpoint() {
    const configured = window.COURSE_META && typeof window.COURSE_META.labApiUrl === "string" ? window.COURSE_META.labApiUrl.trim() : "";
    if (!configured) return "/api/run";
    const localHost = ["127.0.0.1", "localhost", "::1"].includes(location.hostname);
    return localHost ? "/api/run" : configured;
  }

  async function requestLabRun(labId) {
    const endpoint = labApiEndpoint();
    const configured = Boolean(window.COURSE_META && window.COURSE_META.labApiUrl);
    const staticPages = location.hostname.endsWith(".github.io") && !configured;
    const online = window.CourseOnlineLabs && typeof window.CourseOnlineLabs.run === "function";
    if (staticPages && online) return window.CourseOnlineLabs.run(labId);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lab: labId }),
      });
      const type = response.headers.get("content-type") || "";
      if (!type.includes("application/json")) throw new Error("No lab API at " + endpoint);
      const data = await response.json();
      if (!data || typeof data !== "object" || (typeof data.stdout !== "string" && typeof data.error !== "string")) throw new Error("Invalid lab API response");
      return Object.assign({}, data, { mode: data.mode || (endpoint === "/api/run" ? "server" : "cloud") });
    } catch (error) {
      if (online) return window.CourseOnlineLabs.run(labId);
      throw error;
    }
  }

  async function runLab(labId) {
    const button = document.getElementById("run-lab-btn");
    const output = document.getElementById("lab-output");
    const status = document.getElementById("lab-status");
    const statusText = document.getElementById("lab-status-text");
    if (!button || !output || !status || !statusText) return;
    const commandEl = document.querySelector("[data-lab-command]");
    const command = commandEl ? commandEl.textContent : "";

    button.disabled = true;
    button.textContent = "Running…";
    status.className = "lab-run-status running";
    statusText.textContent = "Running offline lab…";
    output.textContent = "Running " + labId + " with the deterministic ScriptedModel…";
    output.scrollTop = 0;

    try {
      const data = await requestLabRun(labId);
      const stdout = data.stdout || "";
      const stderr = data.stderr || "";
      const online = data.mode === "online";
      const cloud = data.mode === "cloud";
      const combined = [stdout.trim(), stderr.trim() ? "[stderr]\n" + stderr.trim() : ""].filter(Boolean).join("\n\n");
      const ok = !!data.ok;

      output.textContent = combined || (data.error ? data.error : "(no output)");
      output.scrollTop = 0;
      if (ok) {
        status.className = "lab-run-status ok";
        statusText.textContent = "Passed in " + (data.duration_ms || "?") + " ms — " + (online ? "online browser demo (Python harness runs locally)" : cloud ? "cloud Python function" : "offline ScriptedModel");
      } else {
        status.className = "lab-run-status error";
        statusText.textContent = data.error || ("Exited with code " + (data.exit_code == null ? "?" : data.exit_code) + " — see output");
      }

      state.labRuns[labId] = { ok: ok, stdout: stdout, stderr: stderr, duration_ms: data.duration_ms || null, mode: online ? "online" : cloud ? "cloud" : "server", ts: Date.now() };
      saveState();
      document.querySelectorAll("#lab-expected li").forEach((item) => {
        item.classList.toggle("hit", ok && stdout.includes(item.textContent));
      });
    } catch (error) {
      status.className = "lab-run-status error";
      statusText.textContent = "Lab runner API unavailable";
      output.textContent = "Could not reach /api/run.\n\nStart the course with:\n  uv run python tutorial.py\n\nThen either press Run again or execute the lab in your terminal:\n  " + command + "\n\n(If you opened site/index.html as a file, the API will not exist.)";
    } finally {
      button.disabled = false;
      button.textContent = "▶ Re-run offline lab";
    }
  }

  function resetProgress() {
    const ok = window.confirm("Reset all course progress: completed days, quiz answers, and saved lab output?");
    if (!ok) return;
    state = defaultState();
    saveState();
    renderSidebar();
    renderCurrentPage();
    showToast("Progress reset.");
  }

  function handleGlobalClick(event) {
    const copyCode = event.target.closest("[data-copy]");
    if (copyCode) {
      const block = copyCode.closest(".code-block");
      const code = block ? block.querySelector("pre code") : null;
      if (code) copyText(code.textContent || "", copyCode, "Copied ✓");
      return;
    }
    const copyCommand = event.target.closest("[data-copy-command]");
    if (copyCommand) {
      const command = document.querySelector("[data-lab-command]");
      if (command) copyText(command.textContent || "", copyCommand, "Copied ✓");
      return;
    }
    const complete = event.target.closest("#complete-btn");
    if (complete && route.name === "day") {
      toggleComplete(route.id);
      return;
    }
    const runButton = event.target.closest("#run-lab-btn");
    if (runButton) {
      runLab(runButton.dataset.lab);
      return;
    }
    const resetButton = event.target.closest("#reset-progress");
    if (resetButton) {
      resetProgress();
      return;
    }
    const scrollButton = event.target.closest("[data-scroll-weeks]");
    if (scrollButton) {
      const weeks = document.getElementById("weeks");
      if (weeks) weeks.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  /* ------------------------------------------------------------------------
     Render lifecycle
     ------------------------------------------------------------------------ */

  function initAfterRender() {
    if (route.name === "day") {
      const day = DAY_MAP.get(route.id);
      if (day && day.widget) {
        const root = document.querySelector('[data-widget="' + day.widget + '"]');
        if (root) widgetCleanup = WIDGETS.initWidget(day.widget, root);
      }
    }
    if (route.name === "glossary") {
      const input = document.getElementById("glossary-search");
      if (input) {
        input.addEventListener("input", () => {
          const needle = input.value.trim().toLowerCase();
          document.querySelectorAll(".glossary-item").forEach((item) => {
            item.style.display = !needle || (item.dataset.glossaryText || "").includes(needle) ? "" : "none";
          });
        });
      }
    }
  }

  function renderCurrentPage() {
    const main = document.getElementById("main");
    if (!main) return;
    if (widgetCleanup) {
      try { widgetCleanup(); } catch (error) { /* ignore cleanup errors */ }
      widgetCleanup = null;
    }
    if (route.name === "home") main.innerHTML = renderHome();
    else if (route.name === "day") {
      const day = DAY_MAP.get(route.id);
      if (!day) { window.location.hash = "#/home"; return; }
      main.innerHTML = renderDay(day);
    } else if (route.name === "sources") main.innerHTML = renderSources();
    else if (route.name === "toolkit") main.innerHTML = renderToolkit();
    else if (route.name === "glossary") main.innerHTML = renderGlossary();
    initAfterRender();
    updateMobileProgress();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function renderRoute() {
    route = parseRoute();
    if (route.name === "day") {
      const day = DAY_MAP.get(route.id);
      if (!day) { window.location.hash = "#/home"; return; }
      state.lastDay = day.id;
      saveState();
      document.title = "Day " + day.day + ": " + day.title + " — Strands in Four Weeks";
    } else if (route.name === "home") document.title = "Strands in Four Weeks — Interactive Field Course";
    else if (route.name === "sources") document.title = "Research sources — Strands in Four Weeks";
    else if (route.name === "toolkit") document.title = "Field kit — Strands in Four Weeks";
    else if (route.name === "glossary") document.title = "Glossary — Strands in Four Weeks";
    renderSidebar();
    renderCurrentPage();
    closeSidebar();
  }

  function init() {
    if (!WEEKS.length) {
      const main = document.getElementById("main");
      if (main) main.innerHTML = '<div class="page-header"><h1>Course data did not load</h1><p>Check that the files under <code>site/data/</code> exist and are loaded before <code>app.js</code>.</p></div>';
      return;
    }
    const menu = document.getElementById("menu-button");
    const backdrop = document.getElementById("sidebar-backdrop");
    if (menu) menu.addEventListener("click", toggleSidebar);
    if (backdrop) backdrop.addEventListener("click", closeSidebar);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeSidebar();
    });
    document.addEventListener("click", handleGlobalClick);
    document.addEventListener("change", handleQuizChange);
    document.addEventListener("click", handleQuizCheck);
    window.addEventListener("hashchange", renderRoute);
    if (!window.location.hash) window.location.replace("#/home");
    renderRoute();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
