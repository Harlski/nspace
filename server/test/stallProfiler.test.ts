import assert from "node:assert/strict";
import test from "node:test";
import { summarizeStall } from "../src/stallProfiler.js";

test("CPU summary counts only the delayed window and strips paths and external frames", () => {
  function node(id: number, functionName: string, url: string, children: number[]) {
    return { id, children, callFrame: { functionName, url, lineNumber: 17, columnNumber: 3, scriptId: "1" } };
  }
  const result = summarizeStall({
    startTime: 0, endTime: 200_000,
    nodes: [
      node(1, "route", "file:///PRIVATE/server/dist/index.js", [2]),
      node(2, "scan", "file:///PRIVATE/server/dist/nested/eventLog.js", [3]),
      node(3, "PRIVATE", "node:fs", []),
      node(4, "old", "file:///PRIVATE/server/dist/other.js", []),
    ],
    samples: [4, 3, 2, 3], timeDeltas: [20_000, 100_000, 30_000, 30_000],
  }, 100);
  assert.deepEqual(result, {
    samples: 3,
    hotStacks: [{ stack: "scan@eventLog.js:18 ← route@index.js:18", samples: 3 }],
  });
});
