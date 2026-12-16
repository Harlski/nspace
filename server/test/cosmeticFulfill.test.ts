import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-cosmetic-fulfill-"));
process.env.CAMPAIGN_STORE_SQLITE_PATH = path.join(dir, "campaigns.sqlite");
process.env.COSMETIC_STORE_TEST_PRESETS = "1";
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "admin-runtime.json");

const store = await import("../src/cosmeticStore.js");
const fulfill = await import("../src/cosmeticFulfill.js");
const intents = await import("../src/cosmeticUnlockIntents.js");
const devPrice = await import("../src/cosmeticDevPrice.js");
import type { PublicPaymentIntent } from "../src/paymentIntentClient.js";

const ACTOR = "NQ07 ADMIN000000000000000000000000001";
const BUYER = "NQ07BUYER0000000000000000000000000001";
const OTHER = "NQ07OTHER0000000000000000000000000001";

store.initCosmeticStore();
for (const [sku, presetId, price] of [
  ["aura-a", "test-aura", 500_000n],
  ["aura-b", "test-aura-gold", 500_000n],
] as const) {
  const c = store.createCatalogEntry(
    {
      cosmeticSku: sku,
      presetId,
      displayName: sku,
      description: "",
      collection: "Test",
      sortOrder: 1,
      priceLuna: price,
    },
    ACTOR
  );
  assert.ok(c.ok, JSON.stringify(c));
  assert.ok(store.publishCatalogEntry(sku, ACTOR).ok);
}

/** In-memory Payment Intent service. */
const service = new Map<string, PublicPaymentIntent>();
let nextId = 1;
fulfill._setCosmeticPaymentIntentClientForTests({
  isConfigured: () => true,
  create: async (opts) => {
    const intentId = `pi_${nextId++}`;
    const intent: PublicPaymentIntent = {
      intentId,
      featureKind: "nspace.cosmetic.unlock",
      payerWallet: opts.payerWallet,
      amountLuna: opts.amountLuna.toString(),
      recipient: "NQ00RECIPIENT",
      memo: `nspace:${intentId}`,
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      status: "created",
      createdAt: new Date().toISOString(),
      verifiedTxHash: null,
      failureReason: null,
    };
    service.set(intentId, intent);
    return { ok: true, intent };
  },
  get: async (id) => {
    const i = service.get(id);
    return i ? { ok: true, intent: { ...i } } : { ok: false, error: "not_found" };
  },
  check: async (id) => {
    const i = service.get(id);
    return i ? { ok: true, intent: { ...i } } : { ok: false, error: "not_found" };
  },
});
const granted: string[] = [];
fulfill.setCosmeticUnlockGrantedHandler((g) => granted.push(`${g.wallet}:${g.cosmeticSku}`));

function pay(intentId: string): void {
  const i = service.get(intentId)!;
  service.set(intentId, { ...i, status: "confirmed", verifiedTxHash: "tx-" + intentId });
}

test.after(() => {
  fulfill._stopCosmeticUnlockWatchersForTests();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a paid intent unlocks exactly the item it was created for, once", async () => {
  const created = await fulfill.createCosmeticUnlockPaymentIntent(BUYER, "aura-a");
  assert.ok(created.ok, JSON.stringify(created));
  if (!created.ok) return;
  const id = created.intent.intentId;

  const early = await fulfill.confirmCosmeticUnlockPaymentForSku(BUYER, id, "aura-a");
  assert.equal(early.ok, false);
  if (!early.ok) assert.equal(early.pending, true);

  pay(id);
  // Same price, different item: refused (the intent is bound to aura-a).
  const swapped = await fulfill.confirmCosmeticUnlockPaymentForSku(BUYER, id, "aura-b");
  assert.deepEqual(swapped, { ok: false, error: "sku_mismatch" });
  // Someone else polling the buyer's intent: refused.
  const stranger = await fulfill.confirmCosmeticUnlockPaymentForSku(OTHER, id, "aura-a");
  assert.deepEqual(stranger, { ok: false, error: "payer_mismatch" });

  const ok = await fulfill.confirmCosmeticUnlockPaymentForSku(BUYER, id, "aura-a");
  assert.ok(ok.ok && ok.granted, JSON.stringify(ok));
  assert.ok(store.hasEntitlement(BUYER, "aura-a"));
  assert.ok(!store.hasEntitlement(BUYER, "aura-b"));

  const again = await fulfill.confirmCosmeticUnlockPaymentForSku(BUYER, id, "aura-a");
  assert.ok(again.ok && !again.granted);
  assert.deepEqual(granted, [`${BUYER}:aura-a`]);
  assert.equal(intents.getUnlockIntent(id)?.status, "granted");
});

test("intents we did not create are refused", async () => {
  const r = await fulfill.confirmCosmeticUnlockPaymentForSku(BUYER, "pi_forged", "aura-b");
  assert.deepEqual(r, { ok: false, error: "unknown_intent" });
});

test("the server grants a confirmed payment without the client polling", async () => {
  const created = await fulfill.createCosmeticUnlockPaymentIntent(OTHER, "aura-b");
  assert.ok(created.ok);
  if (!created.ok) return;
  pay(created.intent.intentId);
  // What the background watcher runs on each tick.
  const r = await fulfill.confirmRecordedCosmeticUnlock(created.intent.intentId);
  assert.ok(r.ok && r.granted);
  assert.ok(store.hasEntitlement(OTHER, "aura-b"));
  assert.ok(granted.includes(`${OTHER}:aura-b`));
});

test("a payment for a different amount than quoted is not granted", async () => {
  const W = "NQ07AMOUNT000000000000000000000000001";
  const created = await fulfill.createCosmeticUnlockPaymentIntent(W, "aura-a");
  assert.ok(created.ok);
  if (!created.ok) return;
  const i = service.get(created.intent.intentId)!;
  service.set(i.intentId, { ...i, status: "confirmed", amountLuna: "1" });
  const r = await fulfill.confirmCosmeticUnlockPaymentForSku(W, i.intentId, "aura-a");
  assert.deepEqual(r, { ok: false, error: "amount_mismatch" });
  assert.ok(!store.hasEntitlement(W, "aura-a"));
});

test("expired intents are marked failed", async () => {
  const W = "NQ07EXPIRE000000000000000000000000001";
  const created = await fulfill.createCosmeticUnlockPaymentIntent(W, "aura-a");
  assert.ok(created.ok);
  if (!created.ok) return;
  const i = service.get(created.intent.intentId)!;
  service.set(i.intentId, { ...i, status: "expired" });
  const r = await fulfill.confirmCosmeticUnlockPaymentForSku(W, i.intentId, "aura-a");
  assert.deepEqual(r, { ok: false, error: "payment_expired" });
  assert.equal(intents.getUnlockIntent(i.intentId)?.status, "failed");
});

test("dev price override: shop and intents use it, production ignores it", async () => {
  assert.equal(devPrice.parseNimToLuna("0.001"), 100n);
  assert.equal(devPrice.parseNimToLuna("1.5"), 150_000n);
  assert.equal(devPrice.parseNimToLuna("abc"), null);
  const prevEnv = process.env.NODE_ENV;
  process.env.COSMETIC_DEV_PRICE_NIM = "0.001";
  try {
    process.env.NODE_ENV = "development";
    const shopRow = store.listPublishedShop().find((e) => e.cosmeticSku === "aura-a");
    assert.equal(shopRow?.priceLuna, "100");
    const W = "NQ07DEVPRICE00000000000000000000000001";
    const created = await fulfill.createCosmeticUnlockPaymentIntent(W, "aura-a");
    assert.ok(created.ok);
    if (created.ok) assert.equal(created.intent.amountLuna, "100");
    // The catalog itself keeps the real price.
    assert.equal(store.getCatalogEntry("aura-a")?.priceLuna, "500000");
    process.env.NODE_ENV = "production";
    assert.equal(
      store.listPublishedShop().find((e) => e.cosmeticSku === "aura-a")?.priceLuna,
      "500000"
    );
  } finally {
    delete process.env.COSMETIC_DEV_PRICE_NIM;
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
  }
});

test("phone pay info: what to send, who must send it, and the live status", async () => {
  const PHONE = "NQ07PHONE0000000000000000000000000001";
  assert.deepEqual(await fulfill.getCosmeticUnlockPayInfo("pi_nope"), { ok: false, error: "unknown_intent" });
  const created = await fulfill.createCosmeticUnlockPaymentIntent(PHONE, "aura-b");
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.intent.intentId;
  const info = await fulfill.getCosmeticUnlockPayInfo(id);
  assert.ok(info.ok, JSON.stringify(info));
  assert.equal(info.pay.recipient, "NQ00RECIPIENT");
  assert.equal(info.pay.memo, `nspace:${id}`);
  assert.equal(info.pay.amountLuna, created.intent.amountLuna);
  assert.equal(info.pay.displayName, "aura-b");
  assert.equal(info.pay.status, "pending");
  assert.ok(info.pay.payerHint.startsWith("NQ07 PHON"), info.pay.payerHint);
  assert.ok(!info.pay.payerHint.includes(PHONE), "full payer address is not exposed");
  pay(id);
  assert.ok((await fulfill.confirmRecordedCosmeticUnlock(id)).ok);
  const after = await fulfill.getCosmeticUnlockPayInfo(id);
  assert.ok(after.ok && after.pay.status === "granted");
});

test("phone QR is a standard Nimiq payment link carrying the exact intent memo", () => {
  assert.equal(devPrice.lunaToNimDecimal(100n), "0.001");
  assert.equal(devPrice.lunaToNimDecimal(1_000_000n), "10");
  assert.equal(devPrice.lunaToNimDecimal(1_250_000n), "12.5");
  const link = devPrice.buildNimiqPaymentLink("NQ07 ABCD EFGH", 100n, "NSPACE:pi:1234-abcd");
  assert.equal(link, "nimiq:NQ07ABCDEFGH?amount=0.001&message=NSPACE%3Api%3A1234-abcd");
  const u = new URL(link);
  assert.equal(u.protocol, "nimiq:");
  assert.equal(u.searchParams.get("message"), "NSPACE:pi:1234-abcd");
});

test("a failed intent reports a stable error code, not the service's reason text", async () => {
  const W = "NQ07FAILD0000000000000000000000000001";
  const created = await fulfill.createCosmeticUnlockPaymentIntent(W, "aura-b");
  assert.ok(created.ok, JSON.stringify(created));
  intents.markUnlockIntent(created.intent.intentId, "failed", {
    failureReason: "This transaction hash is already bound to another intent",
  });
  const r = await fulfill.confirmRecordedCosmeticUnlock(created.intent.intentId);
  assert.deepEqual(r, { ok: false, error: "payment_failed" });
});
