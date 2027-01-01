/* Validate the static course dataset without a browser. Run: node tests/test_course_data.mjs */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const context = { window: {} };
vm.createContext(context);
for (const file of [
  "site/data/meta.js",
  "site/data/week1.js",
  "site/data/week2.js",
  "site/data/week3.js",
  "site/data/week4.js",
  "site/data/sources.js",
]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}

const w = context.window;
const weeks = w.COURSE_WEEKS || [];
const sources = w.COURSE_SOURCES || [];
const days = weeks.flatMap((week) => week.days);
const widgets = ["agent-loop", "provider-switch", "stream-console", "triage-widget", "context-budget", "pattern-picker", "safety-gate"];

const failures = [];
function check(condition, message) {
  if (!condition) failures.push(message);
}

check(weeks.length === 4, `expected 4 weeks, got ${weeks.length}`);
check(days.length === 28, `expected 28 days, got ${days.length}`);
check(sources.length >= 35, `expected a substantial source catalog, got ${sources.length}`);
check((w.COURSE_GLOSSARY || []).length >= 20, "expected at least 20 glossary terms");
check(w.COURSE_META && w.COURSE_META.sdkVersion && w.COURSE_TOOLKIT, "missing meta or toolkit data");

const sourceIds = new Set();
for (const source of sources) {
  check(!sourceIds.has(source.id), `duplicate source id ${source.id}`);
  sourceIds.add(source.id);
  check(/^https:\/\//.test(source.url), `source ${source.id} is not https`);
  check(source.title && source.note && source.publisher && source.category, `source ${source.id} missing fields`);
}
const categories = new Set(["Official documentation", "Guides & courses", "Blogs & announcements", "Release & ecosystem"]);
for (const source of sources) check(categories.has(source.category), `source ${source.id} has unknown category ${source.category}`);

const dayIds = new Set();
let quizTotal = 0;
const typeCounts = {};
for (const [index, day] of days.entries()) {
  check(day.day === index + 1, `${day.id}: expected global day ${index + 1}, got ${day.day}`);
  check(!dayIds.has(day.id), `duplicate day id ${day.id}`);
  dayIds.add(day.id);
  typeCounts[day.type] = (typeCounts[day.type] || 0) + 1;
  check(day.id === `w${day.week}d${(index % 7) + 1}`, `${day.id}: id does not match week/day position`);
  check(day.title && day.navTitle && day.summary && day.kicker && day.duration, `${day.id}: missing display fields`);
  check(Array.isArray(day.sources) && day.sources.length >= 1, `${day.id}: no sources`);
  for (const sourceId of day.sources || []) check(sourceIds.has(sourceId), `${day.id}: unknown source ${sourceId}`);
  if (day.widget) check(widgets.includes(day.widget), `${day.id}: unknown widget ${day.widget}`);
  check(Array.isArray(day.takeaways) && day.takeaways.length >= 2, `${day.id}: missing takeaways`);
  if (day.type === "lesson") {
    check(Array.isArray(day.objectives) && day.objectives.length >= 3, `${day.id}: lesson objectives too thin`);
    check(Array.isArray(day.sections) && day.sections.length >= 3, `${day.id}: lesson sections too thin`);
  }
  if (day.type === "lab") {
    check(day.lab && day.lab.id && day.lab.command && day.lab.file, `${day.id}: lab metadata incomplete`);
    check(day.lab.command.includes("--offline"), `${day.id}: lab command should be offline by default`);
    check(Array.isArray(day.lab.expected) && day.lab.expected.length >= 3, `${day.id}: lab expected outputs too thin`);
  }
  if (day.type === "review") {
    check(Array.isArray(day.quiz) && day.quiz.length >= 8, `${day.id}: review needs at least 8 questions`);
    check(Number.isInteger(day.passing), `${day.id}: review needs a passing score`);
  }
  for (const [qi, q] of (day.quiz || []).entries()) {
    quizTotal += 1;
    check(typeof q.q === "string" && q.q.length > 12, `${day.id} q${qi}: missing question text`);
    check(Array.isArray(q.options) && q.options.length === 4, `${day.id} q${qi}: expected 4 options`);
    check(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `${day.id} q${qi}: invalid answer index`);
    check(typeof q.explain === "string" && q.explain.length > 20, `${day.id} q${qi}: missing explanation`);
    check(new Set(q.options).size === q.options.length, `${day.id} q${qi}: duplicate options`);
  }
}

check(typeCounts.lesson === 19, `expected 19 lessons, got ${typeCounts.lesson}`);
check(typeCounts.workshop === 1, `expected 1 workshop, got ${typeCounts.workshop}`);
check(typeCounts.lab === 4, `expected 4 labs, got ${typeCounts.lab}`);
check(typeCounts.review === 4, `expected 4 reviews, got ${typeCounts.review}`);
check(quizTotal >= 80, `expected 80+ quiz questions, got ${quizTotal}`);
check(days.find((d) => d.id === "w4d7").quiz.length === 12, "final exam must have 12 questions");

// Verify every lab command in the course points at a real module file.
for (const day of days.filter((d) => d.lab)) {
  const module = day.lab.command.match(/labs\.([a-z0-9_]+)/);
  check(!!module, `${day.id}: could not parse lab module`);
  if (module) {
    const file = path.join(root, "labs", `${module[1]}.py`);
    check(fs.existsSync(file), `${day.id}: lab file ${file} does not exist`);
  }
}

if (failures.length) {
  console.error(`Course data check failed (${failures.length}):`);
  for (const failure of failures) console.error(" - " + failure);
  process.exit(1);
}
console.log(
  `Course data OK: ${weeks.length} weeks, ${days.length} days, ${typeCounts.lesson} lessons, ` +
  `${typeCounts.workshop} workshop, ${typeCounts.lab} labs, ${typeCounts.review} reviews, ` +
  `${quizTotal} quiz questions, ${sources.length} sources, ${(w.COURSE_GLOSSARY || []).length} glossary terms.`
);
