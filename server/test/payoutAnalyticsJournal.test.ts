import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("analytics loads legacy IDs and appends only new IDs across restarts", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "analytics-journal-"));
  const env = { ...process.env };
  process.env.PAYOUT_ANALYTICS_SYNC_DIR = root;
  process.env.EVENT_LOG_DIR = root;
  t.after(() => {
    for (const key of ["PAYOUT_ANALYTICS_SYNC_DIR", "EVENT_LOG_DIR"]) {
      if (env[key] === undefined) delete process.env[key];
      else process.env[key] = env[key];
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  const legacy = path.join(root, "synced-claim-ids.json");
  fs.writeFileSync(legacy, '["legacy"]');
  const bridge = await import("../src/payoutAnalyticsBridge.js");
  const record = (claimId: string) => bridge.recordPayoutSentAnalyticsEvent({
    claimId, txHash: "test", recipientAddress: "test", amountLuna: "1",
    roomId: "hub", tileKey: "1,2", sentAt: 100, enqueuedAt: 50,
  });
  bridge.initPayoutAnalyticsBridgeForRuntime();
  assert.ok(record("legacy").duplicate);
  assert.ok(record("new").recorded);
  assert.equal(fs.readFileSync(legacy, "utf8"), '["legacy"]');
  const journal = legacy + "l";
  assert.equal(fs.readFileSync(journal, "utf8").trim(), '"new"');
  fs.appendFileSync(journal, '"torn');
  bridge.initPayoutAnalyticsBridgeForRuntime();
  assert.ok(record("new").duplicate);
  assert.ok(record("after").recorded);
  const dead = () => bridge.recordPayoutDeadLetterAnalyticsEvent({
    claimId: "new", recipientAddress: "test", amountLuna: "1", roomId: "hub",
    tileKey: "1,2", error: "test", attempts: 1,
  });
  assert.ok(dead().recorded);
  bridge.initPayoutAnalyticsBridgeForRuntime();
  assert.ok(record("after").duplicate);
  assert.ok(dead().duplicate);
  assert.ok(record("legacy").duplicate);
});
