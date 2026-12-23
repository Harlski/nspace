import assert from "node:assert/strict";
import test from "node:test";
import {
  getAdminSystemSnapshot,
  reportSlowWork,
  startAdminSystemMonitor,
} from "../src/adminSystemMonitor.js";

test("short stalls reach the admin report but only long ones reach the console", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  startAdminSystemMonitor();
  const pause = () => new Promise((resolve) => setTimeout(resolve, 30));
  const block = (label: string, ms: number) => {
    const started = performance.now();
    while (performance.now() - started < ms) { /* hold the event loop */ }
    reportSlowWork(label, started);
  };
  await pause();
  block("tiny", 5);
  await pause();
  block("short", 35);
  await pause();
  block("long", 90);
  await pause();

  const events = getAdminSystemSnapshot().logs.map((l) => l.msg).filter((m) => /^\[(slow-work|event-loop)\]/.test(m));
  const of = (lines: string[], start: string) => lines.filter((m) => m.startsWith(start)).length;
  assert.equal(of(events, "[slow-work] tiny"), 0);
  assert.equal(of(events, "[slow-work] short"), 1);
  assert.equal(of(events, "[slow-work] long"), 1);
  assert.ok(of(events, "[event-loop] stall") >= 2, events.join("\n"));

  const printed = warn.mock.calls.map((c) => String(c.arguments[0]));
  assert.equal(of(printed, "[slow-work] short"), 0);
  assert.equal(of(printed, "[slow-work] long"), 1);
});
