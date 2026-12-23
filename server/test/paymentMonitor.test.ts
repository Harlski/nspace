import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { _flushPaymentAlertsForTests, _setPaymentAlertSinkForTests } from "../src/paymentAlerts.js";
import type { PublicPaymentIntent } from "../src/paymentIntentClient.js";
import type { ChainBackup, ChainBackupStatus, ChainTx } from "../src/paymentMonitorChain.js";

const SHAPER = "NQ0000000000000000000000000000000001";
const PAYER = "NQ1111111111111111111111111111111111";
const STRANGER = "NQ2222222222222222222222222222222222";

class FakeBackup implements ChainBackup {
  st: ChainBackupStatus = {
    enabled: true,
    consensus: true,
    headHeight: 1000,
    startedAtMs: 0,
    lastConsensusAtMs: 0,
    watching: 0,
    error: null,
  };
  addrs = new Set<string>();
  txs = new Map<string, ChainTx>();
  start(): void {}
  watch(a: readonly string[]): void {
    for (const x of a) this.addrs.add(x.replace(/\s+/g, "").toUpperCase());
  }
  watched(): string[] {
    return [...this.addrs];
  }
  status(): ChainBackupStatus {
    return { ...this.st, watching: this.addrs.size };
  }
  async history(): Promise<ChainTx[]> {
    return [...this.txs.values()];
  }
  async getTransaction(hash: string): Promise<ChainTx | null> {
    return this.txs.get(hash) ?? null;
  }
  onTransaction(): void {}
}

type Mod = typeof import("../src/paymentMonitor.js");

async function withMonitor(
  fn: (ctx: {
    mod: Mod;
    msgs: string[];
    clock: { t: number };
    backup: FakeBackup;
    piState: Map<string, PublicPaymentIntent>;
    flush: () => Promise<string[]>;
  }) => Promise<void>,
  opts: { level?: "all" | "issues" } = {}
): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-paymon-"));
  process.env.CAMPAIGN_STORE_SQLITE_PATH = path.join(dir, "campaigns.sqlite");
  if (opts.level) process.env.PAYMENT_ALERTS_LEVEL = opts.level;
  else delete process.env.PAYMENT_ALERTS_LEVEL;
  const campaign = await import("../src/campaignStore.js");
  campaign._resetCampaignStoreForTests();
  campaign.initCampaignStore();
  const mod = await import("../src/paymentMonitor.js");
  const msgs: string[] = [];
  _setPaymentAlertSinkForTests(async (t) => {
    msgs.push(t);
    return true;
  });
  const clock = { t: Date.parse("2026-12-20T12:00:00Z") };
  const backup = new FakeBackup();
  backup.st.startedAtMs = clock.t;
  backup.st.lastConsensusAtMs = clock.t;
  const piState = new Map<string, PublicPaymentIntent>();
  mod._resetPaymentMonitorForTests({
    now: () => clock.t,
    backup,
    getIntent: async (id) => {
      const i = piState.get(id);
      return i ? { ok: true, intent: i } : { ok: false, error: "not_found" };
    },
    checkIntent: async (id) => {
      const i = piState.get(id);
      return i ? { ok: true, intent: i } : { ok: false, error: "not_found" };
    },
  });
  const flush = async () => {
    await new Promise((r) => setTimeout(r, 5));
    await _flushPaymentAlertsForTests();
    return msgs.splice(0);
  };
  try {
    await fn({ mod, msgs, clock, backup, piState, flush });
  } finally {
    _setPaymentAlertSinkForTests(null);
    mod._resetPaymentMonitorForTests();
    campaign._resetCampaignStoreForTests();
    delete process.env.CAMPAIGN_STORE_SQLITE_PATH;
    delete process.env.PAYMENT_ALERTS_LEVEL;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function intent(id: string, clockMs: number, over: Partial<PublicPaymentIntent> = {}): PublicPaymentIntent {
  return {
    intentId: id,
    featureKind: "nspace.cosmetic.unlock",
    payerWallet: PAYER,
    amountLuna: "450000000",
    recipient: SHAPER,
    memo: `NSPACE:pi:${id}`,
    expiresAt: new Date(clockMs + 30 * 60_000).toISOString(),
    status: "pending",
    createdAt: new Date(clockMs).toISOString(),
    verifiedTxHash: null,
    failureReason: null,
    ...over,
  };
}

function tx(over: Partial<ChainTx> = {}): ChainTx {
  return {
    hash: "aa".repeat(32),
    sender: PAYER,
    recipient: SHAPER,
    valueLuna: 450_000_000n,
    memo: null,
    blockHeight: 1001,
    timestampMs: null,
    included: true,
    ...over,
  };
}

const MIN = 60_000;

test("a paid Shaper item: started, then complete once (with item name and tx)", async () => {
  await withMonitor(async ({ mod, clock, flush }) => {
    const obs = mod.paymentMonitorObserver();
    mod.registerPaymentFulfilment("nspace.cosmetic.unlock", async () => undefined);
    const i = intent("intent-aaaa1111", clock.t);
    obs.intent(i, "create");
    mod.notePaymentIntentLabel(i.intentId, "Shaper: Emberheart");
    let m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /Payment started/);
    assert.match(m[0]!, /Shaper: Emberheart · 4,500 NIM/);
    assert.match(m[0]!, /NQ11…1111/);

    obs.intent({ ...i, status: "confirmed", verifiedTxHash: "bb".repeat(32) }, "get");
    assert.deepEqual(await flush(), [], "cosmetic waits for delivery before 'complete'");
    mod.reportPaymentFulfilment(i.intentId, true);
    mod.reportPaymentFulfilment(i.intentId, true);
    m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /✅ Payment complete/);
    assert.match(m[0]!, new RegExp("bb".repeat(32)));
  });
});

test("expired without payment sends one 'expired' event; issues-only level hides events", async () => {
  await withMonitor(async ({ mod, clock, flush }) => {
    const obs = mod.paymentMonitorObserver();
    const i = intent("intent-exp1", clock.t);
    obs.intent(i, "create");
    await flush();
    obs.intent({ ...i, status: "expired" }, "get");
    obs.intent({ ...i, status: "expired" }, "get");
    const m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /expired \(not paid\)/);
  });
  await withMonitor(
    async ({ mod, clock, flush }) => {
      const obs = mod.paymentMonitorObserver();
      const i = intent("intent-quiet", clock.t);
      obs.intent(i, "create");
      obs.intent({ ...i, status: "expired" }, "get");
      assert.deepEqual(await flush(), []);
      obs.intent({ ...i, intentId: "intent-bad", status: "failed", failureReason: "boom" }, "get");
      const m = await flush();
      assert.equal(m.length, 1);
      assert.match(m[0]!, /PAYMENT ISSUE: payment failed/);
    },
    { level: "issues" }
  );
});

test("checkout start failures alert, rate-limited per error", async () => {
  await withMonitor(async ({ mod, clock, flush }) => {
    const obs = mod.paymentMonitorObserver();
    obs.createFailed("nspace.cosmetic.unlock", "ECONNREFUSED", undefined);
    obs.createFailed("nspace.cosmetic.unlock", "ECONNREFUSED", undefined);
    let m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /checkout could not start/);
    clock.t += 6 * MIN;
    obs.createFailed("nspace.cosmetic.unlock", "ECONNREFUSED", undefined);
    m = await flush();
    assert.equal(m.length, 1);
    // A 404 on get is an answer, not an outage.
    obs.callFailed("get", "x", "not found", 404);
    assert.deepEqual(await flush(), []);
  });
});

test("backup sees the payment first: main path is nudged and the item delivered", async () => {
  await withMonitor(async ({ mod, clock, backup, piState, flush }) => {
    const obs = mod.paymentMonitorObserver();
    const i = intent("intent-nudge", clock.t);
    obs.intent(i, "create");
    await flush();
    let delivered = 0;
    mod.registerPaymentFulfilment("nspace.cosmetic.unlock", async (id) => {
      delivered++;
      mod.reportPaymentFulfilment(id, true);
    });
    piState.set(i.intentId, { ...i, status: "confirmed", verifiedTxHash: "aa".repeat(32) });
    mod.handleBackupTransaction(tx({ memo: i.memo }), "live");
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(delivered, 1);
    const m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /✅ Payment complete/);
    // Same tx again (scan) is ignored.
    mod.handleBackupTransaction(tx({ memo: i.memo }), "scan");
    assert.deepEqual(await flush(), []);
    assert.equal(backup.watched().length, 1);
  });
});

test("backup flags: paid after expiry, underpaid, unknown checkout, missing message, outgoing ignored", async () => {
  await withMonitor(async ({ mod, clock, flush }) => {
    const obs = mod.paymentMonitorObserver();
    const late = intent("0123456789abcdefghij-_", clock.t);
    obs.intent(late, "create");
    obs.intent({ ...late, status: "expired" }, "get");
    await flush();
    mod.handleBackupTransaction(tx({ hash: "01".repeat(32), memo: Buffer.from(late.memo).toString("hex") }), "live");
    let m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /payment arrived but the checkout expired/);

    const cheap = intent("intent-cheap", clock.t);
    obs.intent(cheap, "create");
    await flush();
    mod.handleBackupTransaction(tx({ hash: "02".repeat(32), memo: cheap.memo, valueLuna: 100n }), "live");
    m = await flush();
    assert.ok(m.some((x) => /underpaid/.test(x)), m.join("\n"));

    mod.handleBackupTransaction(tx({ hash: "03".repeat(32), memo: "NSPACE:pi:nobody" }), "live");
    m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /payment for an unknown checkout/);

    const open = intent("intent-open", clock.t, { amountLuna: "300000000" });
    obs.intent(open, "create");
    await flush();
    mod.handleBackupTransaction(tx({ hash: "04".repeat(32), valueLuna: 300_000_000n, memo: null }), "live");
    m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /payment without its message/);

    mod.handleBackupTransaction(tx({ hash: "05".repeat(32), sender: SHAPER, recipient: STRANGER }), "live");
    mod.handleBackupTransaction(tx({ hash: "06".repeat(32), memo: open.memo, included: false }), "live");
    assert.deepEqual(await flush(), []);
  });
});

test("sweep: confirmed but not delivered, and confirmed but not on chain per backup", async () => {
  await withMonitor(async ({ mod, clock, backup, flush }) => {
    const obs = mod.paymentMonitorObserver();
    let tries = 0;
    mod.registerPaymentFulfilment("nspace.cosmetic.unlock", async () => {
      tries++;
    });
    const i = intent("intent-stuck", clock.t);
    obs.intent(i, "create");
    obs.intent({ ...i, status: "confirmed", verifiedTxHash: "cc".repeat(32) }, "get");
    await flush();
    clock.t += 3 * MIN;
    await mod.sweepPaymentMonitor();
    assert.equal(tries, 1, "delivery retried");
    let m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /paid but not delivered/);

    clock.t += 8 * MIN;
    await mod.sweepPaymentMonitor();
    m = await flush();
    assert.ok(m.some((x) => /confirmed payment not found on chain by backup/.test(x)), m.join("\n"));
    await mod.sweepPaymentMonitor();
    assert.ok(!(await flush()).some((x) => /not found on chain/.test(x)), "only once");

    // A confirmation the backup can see is accepted quietly.
    const ok = intent("intent-good", clock.t, { featureKind: "nspace.billboard.slot", memo: "NSPACE:pi:intent-good" });
    obs.intent(ok, "create");
    obs.intent({ ...ok, status: "confirmed", verifiedTxHash: "dd".repeat(32) }, "get");
    backup.txs.set("dd".repeat(32), tx({ hash: "dd".repeat(32), memo: ok.memo }));
    m = await flush();
    assert.equal(m.length, 2, "billboard: started + complete on confirm");
    clock.t += 11 * MIN;
    await mod.sweepPaymentMonitor();
    assert.deepEqual(await flush(), []);
    assert.equal(mod.paymentMonitorSnapshot().recent.find((r) => r.intentId === "intent-good")?.backupSeen, true);
  });
});

test("sweep: still pending well after expiry asks the service and alerts once", async () => {
  await withMonitor(async ({ mod, clock, piState, flush }) => {
    const obs = mod.paymentMonitorObserver();
    const i = intent("intent-hang", clock.t);
    obs.intent(i, "create");
    await flush();
    piState.set(i.intentId, i); // service still says pending
    clock.t += 40 * MIN;
    await mod.sweepPaymentMonitor();
    await mod.sweepPaymentMonitor();
    const m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /still unresolved after expiry/);
  });
});

test("health: service down twice alerts once, recovery is announced; backup down alerts", async () => {
  await withMonitor(async ({ mod, clock, backup, flush }) => {
    let serviceUp = false;
    let rpcUp = true;
    mod._resetPaymentMonitorForTests({
      now: () => clock.t,
      backup,
      probeService: async () => ({ configured: true, ok: serviceUp, error: "ECONNREFUSED" }),
      rpcHeight: async () => {
        if (!rpcUp) throw new Error("rpc_http_502");
        return 1000;
      },
    });
    await mod.checkPaymentMonitorHealth();
    assert.deepEqual(await flush(), [], "one blip is not an alert");
    await mod.checkPaymentMonitorHealth();
    await mod.checkPaymentMonitorHealth();
    let m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /payment-intent service unreachable/);
    serviceUp = true;
    await mod.checkPaymentMonitorHealth();
    m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /Recovered: payment-intent service unreachable/);

    rpcUp = false;
    await mod.checkPaymentMonitorHealth();
    await mod.checkPaymentMonitorHealth();
    m = await flush();
    assert.equal(m.length, 1);
    assert.match(m[0]!, /main RPC node unreachable/);
    rpcUp = true;

    backup.st.consensus = false;
    backup.st.startedAtMs = clock.t;
    backup.st.lastConsensusAtMs = clock.t;
    clock.t += 6 * MIN;
    await mod.checkPaymentMonitorHealth();
    m = await flush();
    assert.ok(m.some((x) => /backup monitor \(light client\) down/.test(x)), m.join("\n"));

    backup.st.consensus = true;
    backup.st.lastConsensusAtMs = clock.t;
    backup.st.headHeight = 1500; // RPC stuck at 1000
    await mod.checkPaymentMonitorHealth();
    await mod.checkPaymentMonitorHealth();
    m = await flush();
    assert.ok(m.some((x) => /Recovered: backup monitor/.test(x)), m.join("\n"));
    assert.ok(m.some((x) => /main RPC node is behind/.test(x)), m.join("\n"));
  });
});

test("land paid too late: the alert links to the order on the admin page", async () => {
  await withMonitor(async ({ mod, clock, flush }) => {
    const { landPayments } = await import("../src/land/payments.js");
    process.env.PUBLIC_BASE_URL = "https://game.example";
    process.env.LAND_TEST_PAYMENTS = "0";
    try {
      const i = intent("intent-land", clock.t, { featureKind: "nspace.land.grant" });
      mod.paymentMonitorObserver().intent(i, "create");
      await flush();
      landPayments().report({ id: "order-1", intentId: i.intentId } as never, false, "land_gone");
      const [msg] = await flush();
      assert.match(msg!, /paid but not delivered/);
      assert.ok(msg!.endsWith("https://game.example/admin/land?order=order-1"), msg);
    } finally {
      delete process.env.PUBLIC_BASE_URL;
      delete process.env.LAND_TEST_PAYMENTS;
    }
  });
});
