import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const child = fileURLToPath(new URL("./fixtures/crashChild.ts", import.meta.url));

function lines(file: string): Record<string, unknown>[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);
}

const steps = [
  "before-persist",
  "before-broadcast",
  "after-broadcast",
  "after-confirmation",
  "after-history",
  // The send reports an error, without and with the transaction on the network.
  "throw-unsent",
  "throw-sent",
];

for (const action of ["single", "priority", "bulk", "autobulk", "flush"]) {
  for (const step of steps) {
    test(`${action}: stopped at ${step}, then restarted, pays exactly once`, (t) => {
      const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "payout-crash-"));
      t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
      const chainFile = path.join(dataDir, "fake-chain.jsonl");
      const life = (act: string, stopAt: string) =>
        spawnSync(
          process.execPath,
          ["--import", "tsx", child, dataDir, chainFile, act, stopAt],
          { encoding: "utf8", timeout: 30_000 }
        );

      const first = life(action, step);
      if (step.startsWith("throw")) assert.equal(first.status, 0, first.stderr);
      else assert.equal(first.signal, "SIGKILL", first.stderr);
      const second = life("resume", "none");
      assert.equal(second.status, 0, second.stderr);

      const jobs = action === "single" || action === "priority" ? 1 : 3;
      // The same transaction broadcast twice is still one transaction.
      const byHash = new Map(
        lines(chainFile).map((tx) => [tx.hash, Number(tx.amountLuna)])
      );
      const total = [...byHash.values()].reduce((a, b) => a + b, 0);
      assert.equal(total, jobs * 100, "each job paid exactly once");

      const sent = lines(path.join(dataDir, "nim-payout-sent.jsonl"));
      assert.equal(new Set(sent.map((r) => r.jobId)).size, jobs, "every job recorded");
      assert.equal(sent.length, jobs, "no duplicate history lines");
      assert.deepEqual(
        lines(path.join(dataDir, "nim-payout-pending.json"))[0],
        [],
        "queue is empty"
      );
    });
  }
}
