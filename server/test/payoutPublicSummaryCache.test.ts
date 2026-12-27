import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import {
  getPendingSnapshotForWallet,
  getPublicPendingAdminPanelSnapshot,
  getPublicPendingSnapshot,
  getPublicPendingSummary,
} from "../src/payoutGateway.js";

const WALLET = "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y";
const requests: string[] = [];
let down = false;
const service = createServer((req, res) => {
  requests.push(req.url!);
  if (down) {
    res.writeHead(500).end();
    return;
  }
  const url = new URL(req.url!, "http://localhost");
  const summary = url.pathname === "/v1/pending/summary";
  res.end(
    JSON.stringify({
      mode: summary ? "summary" : url.searchParams.get("wallet") ? "wallet" : undefined,
      pendingTotal: requests.length,
      processedToday: 3,
      allSent: false,
      message: null,
      ...(summary ? {} : { rows: [], historyRows: [] }),
    })
  );
});

test.before(async () => {
  await new Promise<void>((resolve) => service.listen(0, "127.0.0.1", resolve));
  process.env.PAYOUT_SERVICE_URL = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
  process.env.PAYOUT_SERVICE_API_SECRET = "test";
});
test.after(() => service.close());

let now = 1_800_000_000_000;
test.beforeEach((t) => {
  requests.length = 0;
  down = false;
  now += 60_000;
  (t as test.TestContext).mock.timers.enable({ apis: ["Date"], now });
});

test("signed-out totals are read once per five seconds", async (t) => {
  const first = await Promise.all(Array.from({ length: 20 }, () => getPublicPendingSummary()));
  assert.deepEqual(new Set(first.map((s) => s.pendingTotal)), new Set([1]));
  t.mock.timers.tick(4_999);
  assert.equal((await getPublicPendingSummary()).pendingTotal, 1);
  assert.equal(requests.length, 1);
  t.mock.timers.tick(1);
  assert.equal((await getPublicPendingSummary()).pendingTotal, 2);
  assert.equal(requests.length, 2);
});

test("signed-in answers neither use nor fill the shared totals", async () => {
  await getPublicPendingSummary();
  for (let i = 0; i < 2; i++) {
    const wallet = await getPendingSnapshotForWallet(WALLET);
    assert.equal(wallet.mode, "wallet");
    await getPublicPendingAdminPanelSnapshot();
    await getPublicPendingSnapshot();
  }
  assert.equal(requests.length, 7);
  assert.deepEqual(await getPublicPendingSummary(), {
    mode: "summary",
    pendingTotal: 1,
    processedToday: 3,
    allSent: false,
    message: null,
  });
  assert.equal(requests.length, 7);
});

test("a failure is shared by the waiting callers but not kept", async () => {
  down = true;
  const failed = await Promise.allSettled([getPublicPendingSummary(), getPublicPendingSummary()]);
  assert.deepEqual(failed.map((r) => r.status), ["rejected", "rejected"]);
  assert.equal(requests.length, 1);
  down = false;
  assert.equal((await getPublicPendingSummary()).pendingTotal, 2);
});

test("old totals are not shown when payouts are down", async (t) => {
  await getPublicPendingSummary();
  down = true;
  t.mock.timers.tick(5_000);
  await assert.rejects(getPublicPendingSummary());
});
