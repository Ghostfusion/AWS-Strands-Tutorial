/* Validate the static-host online lab demo against every expected lab marker.
 * Run: node tests/test_online_labs.mjs
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const context = { window: {}, performance: { now: () => 1 } };
vm.createContext(context);
for (const file of [
  "site/data/meta.js",
  "site/data/week1.js",
  "site/data/week2.js",
  "site/data/week3.js",
  "site/data/week4.js",
  "site/data/sources.js",
  "site/online_labs.js",
]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}

const days = context.window.COURSE_WEEKS.flatMap((week) => week.days);
const labDays = days.filter((day) => day.lab);
const online = context.window.CourseOnlineLabs;
const failures = [];
function check(condition, message) {
  if (!condition) failures.push(message);
}

check(online && typeof online.run === "function", "CourseOnlineLabs.run is missing");
check(labDays.length === 5, `expected 5 runnable lab pages, got ${labDays.length}`);
check(online && online.labs.length === 5, `expected 5 online labs, got ${online && online.labs.length}`);

for (const day of labDays) {
  const lab = day.lab;
  const result = await online.run(lab.id);
  check(result.ok === true, `${lab.id}: online run did not succeed`);
  check(result.mode === "online", `${lab.id}: mode should be online`);
  check(result.exit_code === 0, `${lab.id}: exit_code should be 0`);
  check(typeof result.stdout === "string" && result.stdout.length > 200, `${lab.id}: stdout too short`);
  check(result.stdout.includes("ONLINE DEMO"), `${lab.id}: missing online demo disclosure`);
  check(result.stdout.includes(lab.command), `${lab.id}: missing local Python command`);
  for (const expected of lab.expected || []) {
    check(result.stdout.includes(expected), `${lab.id}: stdout missing expected marker ${JSON.stringify(expected)}`);
  }
}

let rejected = false;
try {
  await online.run("not-a-lab");
} catch {
  rejected = true;
}
check(rejected, "unknown lab id should reject");

const indexHtml = fs.readFileSync(path.join(root, "site/index.html"), "utf8");
check(/src="online_labs\.js(\?[^"]*)?"/.test(indexHtml), "index.html does not load online_labs.js");
check(indexHtml.indexOf("online_labs.js") < indexHtml.indexOf("app.js"), "online_labs.js must load before app.js");

if (failures.length) {
  console.error(`Online lab check failed (${failures.length}):`);
  for (const failure of failures) console.error(" - " + failure);
  process.exit(1);
}
console.log(`Online lab runner OK: ${labDays.length} labs, all expected markers present in browser-demo output.`);
