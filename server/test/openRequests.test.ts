import assert from "node:assert/strict";
import { test } from "node:test";
import { openRequestsInWindow, trackOpenRequest } from "../src/adminSystemMonitor.js";

test("names the requests open during a stall, including ones still waiting", async () => {
  const pause = () => new Promise((resolve) => setTimeout(resolve, 5));
  trackOpenRequest(() => "/api/before")();
  await pause();
  const from = performance.now();
  await pause();
  trackOpenRequest(() => "/api/done")();
  const close = trackOpenRequest(() => "/api/waiting");
  trackOpenRequest(() => "/api/done")();
  const to = performance.now();
  await pause();
  trackOpenRequest(() => "/api/after")();

  assert.deepEqual(openRequestsInWindow(from, to), ["/api/done", "/api/waiting"]);
  close();
  await pause();
  assert.deepEqual(openRequestsInWindow(performance.now(), performance.now()), []);
});
