import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { Server } from "node:http";
import { createFakeChainClient } from "../src/chain/fakeClient.js";
import type { AppConfig } from "../src/config.js";
import { createPayoutApp } from "../src/app.js";
import { resetQueueForTests, stopPayoutProcessorForTests } from "../src/queue.js";
import {
  _resetEarningsIndexForTests,
  earningsSourceForTileKey,
  loadEarningsIndex,
  getWalletEarningsSummary,
} from "../src/earningsIndex.js";

const testRecipient = "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y";

function testCfg(dataDir: string): AppConfig {
  return {
    host: "127.0.0.1",
    port: 0,
    apiSecret: "unit-test-secret",
    gameServerInternalUrl: null,
    dataDir,
    nimNetwork: "testalbatross",
    defaultTxMessage: "test payout",
    processIntervalMs: 50_000,
    balanceCacheMs: 20_000,
    maxBackoffMs: 3_600_000,
    deadLetterAfterAttempts: 80,
    autoBulkAfterMs: 0,
    autoBulkCheckIntervalMs: 300_000,
    reconcileIntervalMs: 0,
    unconfirmedReviewMs: 10_800_000,
  };
}

async function withServer(
  t: test.TestContext,
  run: (ctx: { baseUrl: string; fake: ReturnType<typeof createFakeChainClient> }) => Promise<void>
): Promise<void> {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "payout-earnings-"));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  resetQueueForTests();
  const fake = createFakeChainClient();
  const { app } = createPayoutApp({
    cfg: testCfg(dataDir),
    chainClient: fake,
    startProcessor: false,
  });

  const server: Server = await new Promise((resolve, reject) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
    s.on("error", reject);
  });
  t.after(() => {
    server.close();
    stopPayoutProcessorForTests();
  });

  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("expected bound port");
  await run({ baseUrl: `http://127.0.0.1:${addr.port}`, fake });
}

async function authed(
  baseUrl: string,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      authorization: "Bearer unit-test-secret",
      "content-type": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}


type EarningsJson = {
  ready: boolean;
  totalLuna: string;
  rewardCount: number;
  bySource: Array<{ source: string; luna: string }>;
  daily: Array<{ day: string; luna: string }>;
  recent: Array<{ amountLuna: string; txHash: string }>;
  pending: { count: number; luna: string };
};

async function enqueue(baseUrl: string, claimId: string, amountLuna: string, tileKey: string) {
  const res = await authed(baseUrl, "/v1/pay-intents", {
    method: "POST",
    body: JSON.stringify({
      claimId,
      recipientAddress: testRecipient,
      amountLuna,
      roomId: "canvas",
      tileKey,
    }),
  });
  assert.equal(res.status, 201);
}

test("GET /v1/wallet/earnings shows pending, then lifetime totals after a send", async (t) => {
  await withServer(t, async ({ baseUrl }) => {
    await enqueue(baseUrl, "earn-a", "100000", "1,2,0");
    await enqueue(baseUrl, "earn-b", "250000", "wc-goal-3");

    const before = (await (
      await authed(baseUrl, `/v1/wallet/earnings?wallet=${encodeURIComponent(testRecipient)}`)
    ).json()) as EarningsJson;
    assert.equal(before.pending.count, 2);
    assert.equal(before.pending.luna, "350000");
    assert.equal(before.totalLuna, "0");
    assert.equal(before.daily.length, 30);

    const bulk = await authed(baseUrl, "/v1/manual-bulk-payout", {
      method: "POST",
      body: JSON.stringify({ recipient: testRecipient }),
    });
    assert.equal(bulk.status, 200);

    // Unspaced, lower-case lookup resolves to the same wallet.
    const lookup = testRecipient.replace(/\s+/g, "").toLowerCase();
    const after = (await (
      await authed(baseUrl, `/v1/wallet/earnings?wallet=${lookup}`)
    ).json()) as EarningsJson;
    assert.equal(after.ready, true);
    assert.equal(after.pending.count, 0);
    assert.equal(after.totalLuna, "350000");
    assert.equal(after.rewardCount, 2);
    assert.equal(after.daily[after.daily.length - 1]?.luna, "350000");
    // One bulk transaction is one recent row with the combined amount.
    assert.equal(after.recent.length, 1);
    assert.equal(after.recent[0]?.amountLuna, "350000");
    assert.deepEqual(
      after.bySource.map((s) => s.source).sort(),
      ["goals", "mining"]
    );
  });
});

test("GET /v1/wallet/earnings requires a wallet", async (t) => {
  await withServer(t, async ({ baseUrl }) => {
    const res = await authed(baseUrl, "/v1/wallet/earnings");
    assert.equal(res.status, 400);
  });
});

test("earnings index rebuilds from the sent log on startup", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "payout-earnings-load-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "nim-payout-sent.jsonl");
  const now = Date.now();
  const lines = [
    { sentAt: now - 40 * 86_400_000, recipient: testRecipient, amountLuna: "500000", txHash: "a".repeat(64), tileKey: "4,4" },
    { sentAt: now, recipient: testRecipient, amountLuna: "200000", txHash: "b".repeat(64), tileKey: "maze-first-place" },
  ];
  fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join("\n") + "\nnot json\n");
  _resetEarningsIndexForTests();
  await loadEarningsIndex(file);
  const s = getWalletEarningsSummary(testRecipient, now);
  assert.equal(s.totalLuna, "700000");
  assert.equal(s.rewardCount, 2);
  // The 40-day-old send counts toward lifetime but falls outside the 30-day chart.
  assert.equal(s.daily.reduce((n, d) => n + Number(d.luna), 0), 200000);
  _resetEarningsIndexForTests();
});

test("earnings sources follow tile keys", () => {
  assert.equal(earningsSourceForTileKey("12,-3,0"), "mining");
  assert.equal(earningsSourceForTileKey("wc-goal-7"), "goals");
  assert.equal(earningsSourceForTileKey("maze-first-place"), "maze");
  assert.equal(earningsSourceForTileKey("admin-reward"), "bonus");
  assert.equal(earningsSourceForTileKey("tutorial"), "other");
});
