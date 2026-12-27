import assert from "node:assert/strict";
import fs from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { peekPayoutBalanceCacheLuna } from "../src/payoutGateway.js";
import { resolvePayoutBalanceApi } from "../src/payoutBalanceApi.js";
import {
  pullBalanceFromService,
  resetPulledBalanceCacheForTests,
  startPayoutBalancePullLoop,
} from "../src/payoutBalancePull.js";

const HOUR = 60 * 60_000;
const NOW = 1_800_000_000_000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "payout-balance-memory-"));
const file = path.join(dir, "last-balance.json");

/** Balance the stub service answers with; null: the service is down. */
let serviceLuna: string | null = null;
const service = createServer((_req, res) => {
  res.statusCode = serviceLuna === null ? 503 : 200;
  res.end(JSON.stringify({ balanceLuna: serviceLuna }));
});

test.before(async () => {
  await new Promise<void>((resolve) => service.listen(0, "127.0.0.1", resolve));
  process.env.PAYOUT_SERVICE_URL = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
  process.env.PAYOUT_SERVICE_API_SECRET = "test";
  process.env.PAYOUT_OUTBOX_DIR = dir;
  delete process.env.NIM_PAYOUT_DEV_FAKE_BALANCE;
});
test.after(() => {
  resetPulledBalanceCacheForTests();
  service.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
test.beforeEach((t) => {
  resetPulledBalanceCacheForTests();
  serviceLuna = null;
  fs.rmSync(file, { force: true });
  (t as test.TestContext).mock.timers.enable({ apis: ["Date"], now: NOW });
});

function restart(): void {
  resetPulledBalanceCacheForTests();
  startPayoutBalancePullLoop();
}

test("a restart during an outage keeps the last known balance, marked stale", async (t) => {
  serviceLuna = "750000";
  await pullBalanceFromService();
  serviceLuna = null;
  t.mock.timers.tick(HOUR);

  const running = [peekPayoutBalanceCacheLuna(), await resolvePayoutBalanceApi()];
  restart();
  assert.deepEqual(peekPayoutBalanceCacheLuna(), { luna: 750_000n, cachedAtMs: NOW });
  assert.deepEqual([peekPayoutBalanceCacheLuna(), await resolvePayoutBalanceApi()], running);
  assert.deepEqual((await resolvePayoutBalanceApi()).body, {
    configured: true,
    hasNim: true,
    balanceNim: "7.5000",
    stale: true,
  });

  // The next answer of the service replaces it.
  serviceLuna = "900000";
  assert.equal((await resolvePayoutBalanceApi()).body.stale, undefined);
  assert.equal(peekPayoutBalanceCacheLuna()?.luna, 900_000n);
});

test("an empty wallet stays empty after a restart", async (t) => {
  serviceLuna = "5000";
  await pullBalanceFromService();
  serviceLuna = "0";
  await pullBalanceFromService();
  serviceLuna = null;
  t.mock.timers.tick(HOUR);
  restart();
  assert.equal(peekPayoutBalanceCacheLuna()?.luna, 0n);
  assert.equal((await resolvePayoutBalanceApi()).body.hasNim, false);
});

test("a balance older than a day is not used, also after several restarts in one outage", async (t) => {
  serviceLuna = "5000";
  await pullBalanceFromService();
  serviceLuna = null;
  for (let i = 0; i < 3; i++) {
    t.mock.timers.tick(8 * HOUR);
    restart();
    await resolvePayoutBalanceApi();
    assert.equal(peekPayoutBalanceCacheLuna()?.luna, 5000n);
  }
  t.mock.timers.tick(1);
  restart();
  assert.equal(peekPayoutBalanceCacheLuna(), null);
  assert.equal((await resolvePayoutBalanceApi()).status, 503);
});

test("a missing, damaged or future-dated file leaves the balance unknown", () => {
  restart();
  assert.equal(peekPayoutBalanceCacheLuna(), null);
  for (const raw of [
    "",
    "null",
    "[]",
    '{"balanceLuna":"50',
    `{"balanceLuna":"-5","at":${NOW}}`,
    `{"balanceLuna":5000,"at":${NOW}}`,
    '{"balanceLuna":"5000"}',
    `{"balanceLuna":"5000","at":${NOW + HOUR}}`,
  ]) {
    fs.writeFileSync(file, raw);
    restart();
    assert.equal(peekPayoutBalanceCacheLuna(), null, raw);
  }
});

test("the file is written when the balance changes, not on every refresh", async (t) => {
  const rename = t.mock.method(fs, "renameSync");
  serviceLuna = "5000";
  for (let i = 0; i < 10; i++) {
    await pullBalanceFromService();
    t.mock.timers.tick(45_000);
  }
  assert.equal(rename.mock.callCount(), 1);
  serviceLuna = "4000";
  await pullBalanceFromService();
  assert.equal(rename.mock.callCount(), 2);
  assert.deepEqual(fs.readdirSync(dir), ["last-balance.json"]);
  // Now and then an unchanged balance is written too, so that its age stays about right.
  t.mock.timers.tick(10 * 60_000);
  await pullBalanceFromService();
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).at, Date.now());
});

test("a balance that cannot be saved is still used", async (t) => {
  t.mock.method(fs, "writeFileSync", () => {
    throw new Error("ENOSPC");
  });
  serviceLuna = "5000";
  assert.equal(await pullBalanceFromService(), 5000n);
  assert.equal(peekPayoutBalanceCacheLuna()?.luna, 5000n);
});
