import assert from "node:assert/strict";
import fs from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createPayoutApp } from "../../payout-service/src/app.js";
import { createFakeChainClient } from "../../payout-service/src/chain/fakeClient.js";
import type { AppConfig } from "../../payout-service/src/config.js";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "payout-backfill-gaps-"));
const eventDir = path.join(root, "events");
const syncDir = path.join(root, "sync");
const historyFile = path.join(root, "payout", "nim-payout-sent.jsonl");
const journal = path.join(syncDir, "synced-claim-ids.jsonl");
Object.assign(process.env, {
  EVENT_LOG_DIR: eventDir,
  PAYOUT_ANALYTICS_SYNC_DIR: syncDir,
  PAYOUT_ANALYTICS_BACKFILL_SINCE_MS: "0",
  PAYOUT_SERVICE_API_SECRET: "test",
});
const { backfillPayoutAnalyticsFromServiceOnce, initPayoutAnalyticsBridgeForRuntime } =
  await import("../src/payoutAnalyticsBridge.js");

let server: Server;
test.before(async () => {
  fs.mkdirSync(path.dirname(historyFile));
  const { app } = createPayoutApp({
    cfg: { dataDir: path.dirname(historyFile), apiSecret: "test" } as AppConfig,
    chainClient: createFakeChainClient(),
    startProcessor: false,
  });
  await new Promise<void>((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
  process.env.PAYOUT_SERVICE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.after(() => {
  server.close();
  fs.rmSync(root, { recursive: true, force: true });
});
test.beforeEach(() => {
  for (const dir of [eventDir, syncDir]) fs.rmSync(dir, { recursive: true, force: true });
});

const T0 = Date.parse("2026-07-01T00:00:00.000Z");

function writeSends(sends: { sentAt: number; claimId?: string }[]): void {
  const lines = sends.map((send, i) =>
    JSON.stringify({
      enqueuedAt: send.sentAt - 5,
      recipient: "synthetic",
      amountLuna: "1",
      txHash: `tx-${i}`,
      roomId: "hub",
      tileKey: "1,2",
      ...send,
    })
  );
  fs.writeFileSync(historyFile, `${lines.join("\n")}\n`);
}

function sends(n: number, sentAt: (i: number) => number, prefix = "claim"): {
  sentAt: number;
  claimId: string;
}[] {
  return Array.from({ length: n }, (_, i) => ({ sentAt: sentAt(i), claimId: `${prefix}-${i}` }));
}

/** Loads the state from disk, as a server start does. */
function start(): ReturnType<typeof backfillPayoutAnalyticsFromServiceOnce> {
  initPayoutAnalyticsBridgeForRuntime();
  return backfillPayoutAnalyticsFromServiceOnce();
}

function recorded(): { ts: number; payload: { claimId: string; sentAt: number } }[] {
  if (!fs.existsSync(eventDir)) return [];
  return fs.readdirSync(eventDir).flatMap((name) =>
    fs
      .readFileSync(path.join(eventDir, name), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line))
  );
}

function assertEachOnce(expected: { sentAt: number; claimId?: string }[]): void {
  assert.deepEqual(
    recorded().map((r) => `${r.payload.claimId}@${r.payload.sentAt}`).sort(),
    expected.map((s) => `${s.claimId}@${s.sentAt}`).sort()
  );
}

test("sends that share one time across a page edge are all recorded, once", async () => {
  for (const all of [
    sends(700, () => T0),
    sends(500, () => T0),
    [...sends(300, (i) => T0 + i, "a"), ...sends(900, () => T0 + 300, "b"), ...sends(700, (i) => T0 + 301 + i, "c")],
    sends(1300, (i) => T0 + Math.floor(i / 7)),
  ]) {
    for (const dir of [eventDir, syncDir]) fs.rmSync(dir, { recursive: true, force: true });
    writeSends(all);
    assert.equal((await start()).sentRecorded, all.length);
    assertEachOnce(all);
    assert.equal((await start()).sentRecorded, 0);
    assertEachOnce(all);
  }
});

test("more sends at one time than the largest page do not stop the ones after them", async () => {
  const same = sends(5100, () => T0, "same");
  const later = sends(20, (i) => T0 + 1 + i, "later");
  writeSends([...same, ...later]);
  assert.equal((await start()).sentRecorded, 5020);
  assertEachOnce([...same.slice(0, 5000), ...later]);
});

test("a row that cannot be recorded does not end the backfill", async () => {
  const good = sends(1200, (i) => T0 + i * 2);
  writeSends([...good, { sentAt: T0 + 3 }, { sentAt: T0 + 1001, claimId: "" }]);
  await start();
  assertEachOnce(good);
});

test("a page without any usable row does not end the backfill", async () => {
  const good = sends(10, (i) => T0 + 1000 + i);
  writeSends([...sends(600, (i) => T0 + i).map(({ sentAt }) => ({ sentAt })), ...good]);
  await start();
  assertEachOnce(good);
});

test("a stop between writing an event and its ID does not record it twice", async () => {
  const all = sends(20, (i) => T0 + i);
  writeSends(all);
  await start();
  const ids = fs.readFileSync(journal, "utf8").trim().split("\n");
  for (const lost of [1, 5, 20]) {
    fs.writeFileSync(journal, ids.slice(0, -lost).map((id) => `${id}\n`).join(""));
    // Other events, an unfinished line and a damaged one after the last payout.
    fs.appendFileSync(
      path.join(eventDir, fs.readdirSync(eventDir)[0]!),
      `${JSON.stringify({ ts: 1, kind: "chat", payload: {} })}\nnull\n{"ts":\n`
    );
    assert.equal((await start()).sentRecorded, 0, `${lost} lost`);
    assert.equal(fs.readFileSync(journal, "utf8").trim().split("\n").length, 20);
  }
  const events = fs.readFileSync(path.join(eventDir, fs.readdirSync(eventDir)[0]!), "utf8");
  assert.equal(events.split("nim_payout_sent").length - 1, 20);
});

test("sends missed before are added with their own send time; earlier events stay as they are", async () => {
  const all = sends(700, () => T0);
  writeSends(all.slice(0, 500));
  await start();
  const file = path.join(eventDir, fs.readdirSync(eventDir)[0]!);
  const before = fs.readFileSync(file, "utf8");
  writeSends(all);
  const startedAt = Date.now();
  assert.equal((await start()).sentRecorded, 200);
  assertEachOnce(all);
  const added = recorded().slice(500);
  assert.ok(added.every((r) => r.payload.sentAt === T0 && r.ts >= startedAt));
  assert.ok(fs.readFileSync(file, "utf8").startsWith(before));
});
