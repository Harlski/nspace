import assert from "node:assert/strict";
import test from "node:test";
import { featureRecipients, type AppConfig } from "../src/config.js";
import { registerBuiltinFeatureHandlers } from "../src/features/builtin.js";
import { createIntent, getIntent, isSenderAllowed, verifyIntentTx } from "../src/intents.js";
import { IntentStore } from "../src/store.js";

registerBuiltinFeatureHandlers();

const testRecipient = "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y";

const testCfg: AppConfig = {
  port: 3090,
  apiSecret: "unit-test-secret",
  sqlitePath: ":memory:",
  recipientAddress: testRecipient,
  nimNetwork: "testalbatross",
  nimRpcUrl: null,
  nimClientLogLevel: "error",
  recipientByFeature: {},
  intentTtlMs: 120_000,
  minConfirmations: 1,
};

test("createIntent persists row and returns memo with intent id", async () => {
  const store = new IntentStore(":memory:");
  const pub = await createIntent(store, testCfg, {
    featureKind: "nspace.test.min",
    payerWallet: testRecipient,
    featurePayload: { amountLuna: "200000" },
  });
  assert.match(pub.intentId, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(pub.memo, `NSPACE:pi:${pub.intentId}`);
  assert.equal(Buffer.byteLength(Buffer.from(pub.memo).toString("hex")), 64);
  assert.equal(pub.amountLuna, "200000");
  assert.equal(pub.recipient, testRecipient.replace(/\s+/g, "").toUpperCase());
  const again = getIntent(store, pub.intentId);
  assert.ok(again);
  assert.equal(again.status, "pending");
});

test("idempotency returns same intent when still pending", async () => {
  const store = new IntentStore(":memory:");
  const a = await createIntent(store, testCfg, {
    featureKind: "nspace.test.min",
    payerWallet: testRecipient,
    featurePayload: {},
    idempotencyKey: "idem-1",
  });
  const b = await createIntent(store, testCfg, {
    featureKind: "nspace.test.min",
    payerWallet: testRecipient,
    featurePayload: {},
    idempotencyKey: "idem-1",
  });
  assert.equal(a.intentId, b.intentId);
});

test("createIntent for unlock pad quotes amount from payload", async () => {
  const store = new IntentStore(":memory:");
  const pub = await createIntent(store, testCfg, {
    featureKind: "nspace.unlock_pad",
    payerWallet: testRecipient,
    featurePayload: {
      roomId: "hub",
      instanceId: "pad-1",
      amountLuna: "250000",
    },
  });
  assert.equal(pub.featureKind, "nspace.unlock_pad");
  assert.equal(pub.amountLuna, "250000");
});

test("cosmetic unlocks accept a payment from any wallet; other features need the payer", () => {
  const payer = "NQ0700000000000000000000000000000001";
  const stranger = "NQ52 BBBB BBBB BBBB BBBB BBBB BBBB BBBB BBBB";
  const cosmetic = { feature_kind: "nspace.cosmetic.unlock", payer_wallet: payer };
  assert.equal(isSenderAllowed(cosmetic, stranger), true);
  assert.equal(isSenderAllowed(cosmetic, payer), true);
  for (const kind of ["nspace.unlock_pad", "nspace.billboard.slot", "nspace.not-registered"]) {
    const row = { feature_kind: kind, payer_wallet: payer };
    assert.equal(isSenderAllowed(row, stranger), false, kind);
    assert.equal(isSenderAllowed(row, payer), true, kind);
  }
});

test("a scan that sees another intent's payment keeps waiting instead of failing", async () => {
  const store = new IntentStore(":memory:");
  const mk = (sku: string) =>
    createIntent(store, testCfg, {
      featureKind: "nspace.cosmetic.unlock",
      payerWallet: testRecipient,
      featurePayload: { cosmeticSku: sku, amountLuna: "100" },
    });
  const frost = await mk("frost");
  const prism = await mk("prism");
  store.updateStatus(frost.intentId, "confirmed", { verified_tx_hash: "tx-frost" });

  // Auto-scan (soft): the Frost payment is not Prism's, Prism stays payable.
  const soft = await verifyIntentTx(store, testCfg, prism.intentId, "tx-frost", { softMismatch: true });
  assert.equal(soft.ok, false);
  assert.equal(getIntent(store, prism.intentId)?.status, "pending");

  // Explicit verify with someone else's hash is still refused hard.
  const hard = await verifyIntentTx(store, testCfg, prism.intentId, "tx-frost");
  assert.equal(hard.ok, false);
  assert.equal(getIntent(store, prism.intentId)?.status, "failed");
});

test("cosmetic unlocks can pay to their own wallet; other features keep the default", async () => {
  const shaperWallet = "NQ25 0U3G E1Q7 0U3G E1Q7 0U3G E1Q7 0U3G E1Q7"; // bytes 0x07…, test only
  const store = new IntentStore(":memory:");
  const cfg = { ...testCfg, recipientByFeature: { "nspace.cosmetic.unlock": shaperWallet } };
  const cosmetic = await createIntent(store, cfg, {
    featureKind: "nspace.cosmetic.unlock",
    payerWallet: testRecipient,
    featurePayload: { cosmeticSku: "x", amountLuna: "100" },
  });
  assert.equal(cosmetic.recipient, shaperWallet.replace(/\s+/g, ""));
  const pad = await createIntent(store, cfg, {
    featureKind: "nspace.test.min",
    payerWallet: testRecipient,
    featurePayload: {},
  });
  assert.equal(pad.recipient, testRecipient.replace(/\s+/g, "").toUpperCase());
});

test("land orders are paid to the Shaper wallet, for the quoted amount, from any address", async () => {
  const store = new IntentStore(":memory:");
  const landWallet = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000";
  const before = process.env.PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS;
  process.env.PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS = landWallet;
  const cfg = { ...testCfg, recipientByFeature: featureRecipients() };
  if (before === undefined) delete process.env.PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS;
  else process.env.PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS = before;
  const order = { orderId: "o-1", tiles: 225, amountLuna: "22500000" };
  const make = (featurePayload: unknown) =>
    createIntent(store, cfg, {
      featureKind: "nspace.land.grant",
      payerWallet: testRecipient,
      featurePayload,
      idempotencyKey: "land:o-1",
    });
  const pub = await make(order);
  assert.equal(pub.amountLuna, "22500000");
  assert.equal(pub.recipient.replace(/\s/g, ""), landWallet.replace(/\s/g, ""));
  assert.equal((await make(order)).intentId, pub.intentId);
  assert.ok(isSenderAllowed({ feature_kind: "nspace.land.grant", payer_wallet: testRecipient }, landWallet));
  await assert.rejects(createIntent(store, cfg, { featureKind: "nspace.land.grant", payerWallet: testRecipient, featurePayload: { ...order, amountLuna: "0" } }));
  await assert.rejects(createIntent(store, cfg, { featureKind: "nspace.land.grant", payerWallet: testRecipient, featurePayload: { ...order, orderId: "" } }));
  await assert.rejects(createIntent(store, cfg, { featureKind: "nspace.land.grant", payerWallet: testRecipient }));
});

test("gold room gifts carry the game's price and go to their own wallet when one is set", async () => {
  const store = new IntentStore(":memory:");
  const wallet = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000";
  const before = process.env.PAYMENT_INTENT_GOLD_ROOM_RECIPIENT_ADDRESS;
  process.env.PAYMENT_INTENT_GOLD_ROOM_RECIPIENT_ADDRESS = wallet;
  const cfg = { ...testCfg, recipientByFeature: featureRecipients() };
  if (before === undefined) delete process.env.PAYMENT_INTENT_GOLD_ROOM_RECIPIENT_ADDRESS;
  else process.env.PAYMENT_INTENT_GOLD_ROOM_RECIPIENT_ADDRESS = before;
  const gift = { giftId: "g-1", minutes: 10, amountLuna: "1818200000" };
  const make = (featurePayload: unknown, c = cfg) =>
    createIntent(store, c, { featureKind: "nspace.gold_room.gift", payerWallet: testRecipient, featurePayload });
  const pub = await make(gift);
  assert.equal(pub.amountLuna, "1818200000");
  assert.equal(pub.recipient.replace(/\s/g, ""), wallet.replace(/\s/g, ""));
  assert.equal((await make(gift, testCfg)).recipient.replace(/\s/g, ""), testRecipient.replace(/\s/g, ""));
  assert.ok(isSenderAllowed({ feature_kind: "nspace.gold_room.gift", payer_wallet: testRecipient }, wallet));
  await assert.rejects(make({ ...gift, amountLuna: "0" }));
  await assert.rejects(make({ ...gift, giftId: "" }));
  await assert.rejects(make({ ...gift, minutes: 0 }));
});

test("nspace.membership: price from the game server, any sender, same wallet as the shop", async () => {
  const store = new IntentStore(":memory:");
  const make = (featurePayload: unknown) =>
    createIntent(store, testCfg, { featureKind: "nspace.membership", payerWallet: testRecipient, featurePayload });
  const order = { level: "member", months: 1, amountLuna: "900000000" };
  assert.equal((await make(order)).amountLuna, "900000000");
  assert.ok(isSenderAllowed({ feature_kind: "nspace.membership", payer_wallet: testRecipient }, "NQ00"));
  await assert.rejects(make({ ...order, level: "" }));
  await assert.rejects(make({ ...order, months: 0 }));
  await assert.rejects(make({ ...order, amountLuna: "0" }));
});
