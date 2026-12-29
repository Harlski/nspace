import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "../src/config.js";

const NAMES = [
  "PAYOUT_SERVICE_API_SECRET",
  "NIM_PAYOUT_RECONCILE_INTERVAL_MS",
  "NIM_PAYOUT_DEAD_LETTER_ATTEMPTS",
  "NIM_PAYOUT_PROCESS_INTERVAL_MS",
] as const;

test("an empty or mistyped number counts as not set, a real one is kept above its minimum", () => {
  const before = NAMES.map((name) => process.env[name]);
  const warn = console.warn;
  const warnings: string[] = [];
  console.warn = (line: string) => void warnings.push(line);
  try {
    process.env.PAYOUT_SERVICE_API_SECRET = "test-secret";
    process.env.NIM_PAYOUT_RECONCILE_INTERVAL_MS = "60s";
    process.env.NIM_PAYOUT_DEAD_LETTER_ATTEMPTS = "";
    process.env.NIM_PAYOUT_PROCESS_INTERVAL_MS = "10";
    const cfg = loadConfig();
    assert.equal(cfg.reconcileIntervalMs, 60_000);
    assert.equal(cfg.deadLetterAfterAttempts, 80);
    assert.equal(cfg.processIntervalMs, 500);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0]!, /NIM_PAYOUT_RECONCILE_INTERVAL_MS/);

    process.env.NIM_PAYOUT_RECONCILE_INTERVAL_MS = "0";
    assert.equal(loadConfig().reconcileIntervalMs, 0);
  } finally {
    console.warn = warn;
    NAMES.forEach((name, i) => {
      if (before[i] === undefined) delete process.env[name];
      else process.env[name] = before[i];
    });
  }
});
