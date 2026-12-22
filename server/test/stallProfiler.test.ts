import assert from "node:assert/strict";
import test from "node:test";
import {
  cpuRecordingState,
  noteStall,
  recentStallProfiles,
  startCpuRecording,
  summarizeStalls,
} from "../src/stallProfiler.js";

test("CPU summary counts only each stall's window and strips paths and external frames", () => {
  function node(id: number, functionName: string, url: string, children: number[]) {
    return { id, children, callFrame: { functionName, url, lineNumber: 17, columnNumber: 3, scriptId: "1" } };
  }
  const result = summarizeStalls({
    startTime: 0, endTime: 200_000,
    nodes: [
      node(1, "route", "file:///PRIVATE/server/dist/index.js", [2]),
      node(2, "scan", "file:///PRIVATE/server/dist/nested/eventLog.js", [3]),
      node(3, "PRIVATE", "node:fs", []),
      node(4, "old", "file:///PRIVATE/server/dist/other.js", []),
    ],
    samples: [4, 3, 2, 3], timeDeltas: [20_000, 100_000, 30_000, 30_000],
  }, [{ from: 100_000, to: 200_000 }, { from: 0, to: 50_000 }]);
  assert.deepEqual(result, [
    { samples: 3, hotStacks: [{ stack: "scan@eventLog.js:18 ← route@index.js:18", samples: 3 }] },
    { samples: 1, hotStacks: [{ stack: "old@other.js:18", samples: 1 }] },
  ]);
});

function block(ms: number): void {
  const until = performance.now() + ms;
  while (performance.now() < until) { /* hold the event loop */ }
}

test("a stall never starts sampling, and a recording keeps only stalls inside it", async () => {
  noteStall(200, 250);
  assert.deepEqual(cpuRecordingState(), { endsAt: null, last: null });

  assert.equal(await startCpuRecording(300), true);
  assert.equal(await startCpuRecording(300), false, "one recording at a time");
  noteStall(300, 60_000); // The stall caused by turning sampling on opens before it.
  await new Promise((resolve) => setTimeout(resolve, 20));
  block(80);
  noteStall(75, 80);
  // The recording timer is unref'd, so hold the process open until it finishes.
  while (cpuRecordingState().endsAt !== null) await new Promise((resolve) => setTimeout(resolve, 20));

  assert.equal(cpuRecordingState().last?.stalls, 1);
  const [stall, ...rest] = recentStallProfiles();
  assert.equal(rest.length, 0);
  assert.equal(stall?.delayMs, 75);
  assert.ok(stall!.samples >= 5, `samples cover the stall (${stall!.samples})`);
});
