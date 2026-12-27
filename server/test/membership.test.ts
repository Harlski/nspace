import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { addTime, currentMembership, levelForCents, MONTH_MS, NO_TIME, parseOrder } from "../src/membership/levels.js";

const NOW = 2_000_000_000_000;

test("levels follow the amount; only amounts and lengths on offer are taken", () => {
  assert.deepEqual([99, 100, 499, 500, 999, 1000, 9999].map(levelForCents), [
    null, "supporter", "supporter", "member", "member", "patron", "patron",
  ]);
  assert.deepEqual(parseOrder({ cents: 750, months: 12 }), { cents: 750, months: 12, level: "member" });
  for (const bad of [null, {}, { cents: 99, months: 1 }, { cents: 10_001, months: 1 }, { cents: 500.5, months: 1 }, { cents: 500, months: 2 }, { cents: "500", months: 1 }]) {
    assert.equal(parseOrder(bad), null);
  }
});

test("the highest level runs first and the lower one waits", () => {
  let time = addTime(NO_TIME, "supporter", MONTH_MS, NOW);
  time = addTime(time, "member", MONTH_MS, NOW + MONTH_MS / 2);
  const at = (months: number) => currentMembership(time, NOW + months * MONTH_MS);
  assert.deepEqual(at(0.5), { level: "member", levelEndsAt: NOW + 1.5 * MONTH_MS, endsAt: NOW + 2 * MONTH_MS });
  assert.equal(at(1.4)?.level, "member");
  assert.deepEqual(at(1.6), { level: "supporter", levelEndsAt: NOW + 2 * MONTH_MS, endsAt: NOW + 2 * MONTH_MS });
  assert.equal(at(2), null);
  // Paying again after a gap starts from that day, not from the old end.
  assert.equal(currentMembership(addTime(time, "member", MONTH_MS, NOW + 5 * MONTH_MS), NOW + 5 * MONTH_MS)?.endsAt, NOW + 6 * MONTH_MS);
});

const WALLET = "NQ07 TEST 0000 0000 0000 0000 0000 0000 0001";

async function withStores(fn: () => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-membership-"));
  Object.assign(process.env, {
    CAMPAIGN_STORE_SQLITE_PATH: path.join(dir, "campaigns.sqlite"),
    ADMIN_RUNTIME_SETTINGS_FILE: path.join(dir, "admin-runtime.json"),
    NIM_USD_RATE_OVERRIDE: "0.0005",
    SHAPER_ENABLED: "1",
  });
  const cosmetics = await import("../src/cosmeticStore.js");
  cosmetics._resetCosmeticStoreForTests();
  cosmetics.initCosmeticStore();
  try {
    await fn();
  } finally {
    cosmetics._resetCosmeticStoreForTests();
    for (const k of ["CAMPAIGN_STORE_SQLITE_PATH", "ADMIN_RUNTIME_SETTINGS_FILE", "NIM_USD_RATE_OVERRIDE", "SHAPER_ENABLED"]) delete process.env[k];
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** A Payment Intent service that says whatever the test wants. */
async function fakePayments() {
  const payments = await import("../src/membership/payments.js");
  const made = new Map<string, Record<string, unknown>>();
  const keys = new Map<string, string>();
  payments._setMembershipPaymentsForTests({
    isConfigured: () => true,
    create: (async (o: { payerWallet: string; amountLuna: bigint; idempotencyKey: string }) => {
      const intentId = keys.get(o.idempotencyKey) ?? `i-${made.size + 1}`;
      keys.set(o.idempotencyKey, intentId);
      if (!made.has(intentId)) {
        made.set(intentId, {
          intentId, featureKind: "nspace.membership", payerWallet: o.payerWallet, amountLuna: o.amountLuna.toString(),
          recipient: "NQSHOP", memo: `memo-${intentId}`, status: "pending", expiresAt: new Date(Date.now() + 60_000).toISOString(),
        });
      }
      return { ok: true, intent: made.get(intentId) };
    }) as never,
    get: (async (id: string) => ({ ok: true, intent: made.get(id) })) as never,
    check: (async (id: string) => ({ ok: true, intent: made.get(id) })) as never,
  });
  return { payments, made };
}

test("a payment is handed over once, and buying the same again is a new payment", async () => {
  await withStores(async () => {
    const { payments, made } = await fakePayments();
    const store = await import("../src/membership/store.js");
    const granted: string[] = [];
    payments.setMembershipGrantedHandler((o) => granted.push(o.intentId));
    const order = { cents: 500, months: 1, level: "member" as const };

    const first = await payments.openMembershipOrder(WALLET, order);
    assert.ok(first.ok);
    const id = first.checkout.order.intentId;
    assert.equal(first.checkout.order.amountLuna, String(10_000n * 100_000n)); // $5 at $0.0005
    const again = await payments.openMembershipOrder(WALLET, order);
    assert.equal(again.ok && again.checkout.order.intentId, id, "an open request is reused");

    assert.deepEqual(await payments.confirmMembershipOrder(id, WALLET), { ok: false, error: "payment_pending", pending: true });
    assert.equal(store.membershipOf(WALLET), null);
    assert.equal((await payments.confirmMembershipOrder(id, "NQ07 SOMEONE ELSE")).ok, false);

    const pay = await payments.membershipPayInfo(id);
    assert.ok(pay.ok);
    assert.equal(pay.pay.memo, `memo-${id}`);
    assert.equal(pay.pay.status, "pending");
    assert.equal(pay.pay.payerHint.replace(/\s/g, "").includes(WALLET.replace(/\s/g, "")), false, "the wallet is masked");
    assert.equal((await payments.membershipPayInfo("nope")).ok, false);

    made.get(id)!.status = "confirmed";
    assert.ok((await payments.confirmMembershipOrder(id, WALLET)).ok);
    assert.ok((await payments.confirmMembershipOrder(id)).ok);
    assert.deepEqual(granted, [id]);
    assert.equal(store.membershipLevelOf(WALLET), "member");
    assert.equal(store.freeItemsOf(WALLET), 1);

    const next = await payments.openMembershipOrder(WALLET, order);
    assert.notEqual(next.ok && next.checkout.order.intentId, id);
    if (next.ok) {
      Object.assign(made.get(next.checkout.order.intentId)!, { status: "confirmed", amountLuna: "1" });
      assert.deepEqual(await payments.confirmMembershipOrder(next.checkout.order.intentId), { ok: false, error: "payment_mismatch", pending: false });
    }
    assert.equal(store.freeItemsOf(WALLET), 1);
  });
});

test("rooms and visits: limited without a membership, but only while it is open", async () => {
  await withStores(async () => {
    const { payments, made } = await fakePayments();
    const { patchAdminRuntimeSettings } = await import("../src/adminRuntimeSettingsStore.js");
    const { noteVisit, roomLimitFor, visitsLeft } = await import("../src/membership/access.js");
    noteVisit(WALLET);
    assert.equal(visitsLeft(WALLET), null, "off until an admin opens it");
    assert.equal(roomLimitFor(WALLET, 10), 10);

    patchAdminRuntimeSettings({ membershipMode: "admin" });
    assert.equal(visitsLeft(WALLET), null);
    patchAdminRuntimeSettings({ membershipMode: "on" });
    assert.equal(visitsLeft("guest:1"), null);
    assert.equal(roomLimitFor(WALLET, 10), 3);
    assert.equal(visitsLeft(WALLET), 3);
    for (let i = 0; i < 4; i++) noteVisit(WALLET);
    assert.equal(visitsLeft(WALLET), 0);

    const o = await payments.openMembershipOrder(WALLET, { cents: 100, months: 1, level: "supporter" });
    assert.ok(o.ok);
    made.get(o.checkout.order.intentId)!.status = "confirmed";
    await payments.confirmMembershipOrder(o.checkout.order.intentId);
    assert.equal(visitsLeft(WALLET), null);
    assert.equal(roomLimitFor(WALLET, 10), 5);
    patchAdminRuntimeSettings({ membershipMode: "off" });
    assert.equal(roomLimitFor(WALLET, 2), 5, "what was paid for stays");
  });
});

test("shop: members pay less, the better of deal and membership counts, and free items run out", async () => {
  await withStores(async () => {
    const { payments, made } = await fakePayments();
    const shop = await import("../src/cosmeticStore.js");
    const store = await import("../src/membership/store.js");
    shop.seedShaperCatalog("publish");
    const dealSku = shop.dailyShaperDealSku()!;
    const other = shop.listPublishedShop().find((e) => e.cosmeticSku !== dealSku && e.rarity === "legendary")!;
    const price = (sku: string): bigint => {
      const v = shop.validateUnlockIntent(WALLET, sku);
      assert.ok(v.ok);
      return v.amountLuna;
    };
    const full = price(other.cosmeticSku);
    const deal = price(dealSku);
    assert.deepEqual(shop.claimFreeItem(WALLET, other.cosmeticSku), { ok: false, error: "no_free_item" });

    const o = await payments.openMembershipOrder(WALLET, { cents: 500, months: 1, level: "member" });
    assert.ok(o.ok);
    made.get(o.checkout.order.intentId)!.status = "confirmed";
    await payments.confirmMembershipOrder(o.checkout.order.intentId);
    assert.equal(price(other.cosmeticSku), (full * 80n) / 100n);
    assert.equal(price(dealSku), deal);
    const row = shop.listWardrobeShop(WALLET).find((e) => e.cosmeticSku === other.cosmeticSku)!;
    assert.deepEqual([row.memberPct, row.dealPct, row.listPriceLuna], [20, undefined, full.toString()]);
    assert.equal(shop.listDailyFeaturedShop(WALLET)[0]!.cosmeticSku, dealSku);

    assert.ok(shop.claimFreeItem(WALLET, other.cosmeticSku).ok);
    assert.deepEqual(shop.claimFreeItem(WALLET, other.cosmeticSku), { ok: false, error: "already_owned" });
    assert.deepEqual(shop.claimFreeItem(WALLET, dealSku), { ok: false, error: "no_free_item" });
    assert.equal(store.freeItemsOf(WALLET), 0);
  });
});

test("debug: any state for testing, and a rehearsed payment counts like a real one", async () => {
  await withStores(async () => {
    const { applyDebugPatch, parseDebugPatch } = await import("../src/membership/debug.js");
    const { grantRehearsedMembership } = await import("../src/membership/payments.js");
    const store = await import("../src/membership/store.js");
    for (const bad of [null, {}, { level: "member" }, { level: "king", endsInMs: 1 }, { freeItems: -1 }, { visitsUsed: 4 }]) {
      assert.equal(parseDebugPatch(bad), null);
    }
    applyDebugPatch(WALLET, parseDebugPatch({ level: "patron", endsInMs: 60_000, freeItems: 2, visitsUsed: 3 })!);
    assert.equal(store.membershipLevelOf(WALLET), "patron");
    assert.equal(store.membershipLevelOf(WALLET, Date.now() + 61_000), null);
    assert.deepEqual([store.freeItemsOf(WALLET), store.visitsUsedToday(WALLET)], [2, 3]);
    applyDebugPatch(WALLET, { level: null });
    assert.equal(store.membershipOf(WALLET), null);
    assert.equal(store.freeItemsOf(WALLET), 2, "the rest stays");
    grantRehearsedMembership(WALLET, { cents: 500, months: 12, level: "member" });
    assert.equal(store.membershipLevelOf(WALLET), "member");
    assert.equal(store.freeItemsOf(WALLET), 14);
  });
});
