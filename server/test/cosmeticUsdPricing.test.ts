import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { SHAPER_CATALOG, SHAPER_RARITY_PRICE_NIM } from "../src/shaperCatalog.js";
import { _resetNimUsdRateForTests, getNimUsdRate } from "../src/nimUsdRate.js";

async function withStore(
  fn: (mod: typeof import("../src/cosmeticStore.js")) => void | Promise<void>
): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-usd-pricing-"));
  process.env.CAMPAIGN_STORE_SQLITE_PATH = path.join(dir, "campaigns.sqlite");
  delete process.env.COSMETIC_STORE_TEST_PRESETS;
  delete process.env.COSMETIC_DEV_PRICE_NIM;
  delete process.env.NIM_USD_RATE_OVERRIDE;
  // Checkout of Shaper items needs The Shaper open (and an isolated settings file).
  process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "admin-runtime.json");
  process.env.SHAPER_ENABLED = "1";
  _resetNimUsdRateForTests();
  const mod = await import("../src/cosmeticStore.js");
  mod._resetCosmeticStoreForTests();
  mod.initCosmeticStore();
  try {
    await fn(mod);
  } finally {
    mod._resetCosmeticStoreForTests();
    _resetNimUsdRateForTests();
    delete process.env.NIM_USD_RATE_OVERRIDE;
    fs.rmSync(dir, { recursive: true, force: true });
    delete process.env.CAMPAIGN_STORE_SQLITE_PATH;
    delete process.env.ADMIN_RUNTIME_SETTINGS_FILE;
    delete process.env.SHAPER_ENABLED;
  }
}

const NIM = 100_000n;

test("USD converts to NIM rounded to two significant figures", async () => {
  await withStore(({ usdToNimLuna }) => {
    assert.equal(usdToNimLuna(0.25, 0.0005), 500n * NIM);
    assert.equal(usdToNimLuna(0.25, 0.00063), 400n * NIM); // 396.8
    assert.equal(usdToNimLuna(1, 0.00063), 1600n * NIM); // 1587.3
    assert.equal(usdToNimLuna(0.75, 0.00063), 1200n * NIM); // 1190.5
    assert.equal(usdToNimLuna(0.5, 0.02), 25n * NIM);
    assert.equal(usdToNimLuna(0.25, 3), 8_300n); // 0.0833 NIM
  });
});

test("with a rate, shop and checkout charge each Rarity's USD price; without one, the catalog price", async () => {
  await withStore((mod) => {
    mod.seedShaperCatalog("publish");
    const day = "2026-12-19";
    const dealSku = mod.dailyShaperDealSku(day);
    const pick = (rarity: string) =>
      SHAPER_CATALOG.find((r) => r.rarity === rarity && r.cosmeticSku !== dealSku && r.cosmeticSku !== mod.dailyShaperDealSku())!;

    // No rate known yet: catalog NIM prices.
    const common = pick("common");
    let entry = mod.listPublishedShop(day).find((e) => e.cosmeticSku === common.cosmeticSku)!;
    assert.equal(entry.priceLuna, String(BigInt(SHAPER_RARITY_PRICE_NIM.common) * NIM));

    process.env.NIM_USD_RATE_OVERRIDE = "0.0005";
    const shop = mod.listPublishedShop(day);
    const expected: Record<string, bigint> = { common: 500n, rare: 1000n, epic: 1500n, legendary: 2000n };
    for (const rarity of ["common", "rare", "epic", "legendary"]) {
      const row = pick(rarity);
      entry = shop.find((e) => e.cosmeticSku === row.cosmeticSku)!;
      assert.equal(entry.priceLuna, String(expected[rarity]! * NIM), rarity);
    }
    const deal = shop.find((e) => e.cosmeticSku === dealSku)!;
    assert.equal(BigInt(deal.listPriceLuna!), expected[deal.rarity!]! * NIM);
    assert.equal(BigInt(deal.priceLuna) * 2n, BigInt(deal.listPriceLuna!));

    const v = mod.validateUnlockIntent("NQ07 BUYER", pick("epic").cosmeticSku);
    assert.ok(v.ok);
    assert.equal(v.amountLuna, 1500n * NIM);

    // The stored catalog price is untouched (admin list shows what operators set).
    assert.equal(mod.getCatalogEntry(pick("epic").cosmeticSku)?.priceLuna, String(BigInt(SHAPER_RARITY_PRICE_NIM.epic) * NIM));
  });
});

test("operators can change tiers or turn USD pricing off; bad values are refused", async () => {
  await withStore((mod) => {
    mod.seedShaperCatalog("publish");
    process.env.NIM_USD_RATE_OVERRIDE = "0.001";
    const legendary = SHAPER_CATALOG.find(
      (r) => r.rarity === "legendary" && r.cosmeticSku !== mod.dailyShaperDealSku()
    )!;
    const price = () => mod.validateUnlockIntent("NQ07 BUYER", legendary.cosmeticSku);

    let v = price();
    assert.ok(v.ok);
    assert.equal(v.amountLuna, 1000n * NIM);

    assert.ok(mod.setUsdPricingSettings("NQ07 ADMIN", { usdByRarity: { legendary: 2 } }).ok);
    v = price();
    assert.ok(v.ok);
    assert.equal(v.amountLuna, 2000n * NIM);
    assert.equal(mod.getUsdPricingSettings().usdByRarity.common, 0.25, "other tiers keep their price");

    assert.ok(mod.setUsdPricingSettings("NQ07 ADMIN", { enabled: false }).ok);
    v = price();
    assert.ok(v.ok);
    assert.equal(v.amountLuna, BigInt(SHAPER_RARITY_PRICE_NIM.legendary) * NIM);

    assert.deepEqual(mod.setUsdPricingSettings("NQ07 ADMIN", { usdByRarity: { rare: 0 } }), { ok: false, error: "invalid_usd" });
    assert.deepEqual(mod.setUsdPricingSettings("NQ07 ADMIN", { usdByRarity: { rare: 1000 } }), { ok: false, error: "invalid_usd" });
    assert.deepEqual(mod.setUsdPricingSettings("NQ07 ADMIN", { enabled: "yes" }), { ok: false, error: "invalid_enabled" });

    // Settings survive a restart.
    mod._resetCosmeticStoreForTests();
    mod.initCosmeticStore();
    const s = mod.getUsdPricingSettings();
    assert.equal(s.enabled, false);
    assert.equal(s.usdByRarity.legendary, 2);
    assert.equal(s.updatedBy, "NQ07ADMIN");
  });
});

test("the last fetched rate is reloaded at boot", async () => {
  await withStore(async (mod) => {
    const rateMod = await import("../src/nimUsdRate.js");
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ "nimiq-2": { usd: 0.0008 } }), { status: 200 })) as typeof fetch;
    try {
      const r = await rateMod.refreshNimUsdRate();
      assert.equal(r?.usd, 0.0008);
      assert.equal(r?.source, "coingecko");
    } finally {
      globalThis.fetch = realFetch;
    }
    // Restart: the in-memory rate is gone, the stored one comes back.
    _resetNimUsdRateForTests();
    mod._resetCosmeticStoreForTests();
    mod.initCosmeticStore();
    assert.equal(getNimUsdRate()?.usd, 0.0008);
    assert.equal(getNimUsdRate()?.source, "stored");

    // A failed refresh keeps the last rate.
    globalThis.fetch = (async () => new Response("nope", { status: 429 })) as typeof fetch;
    try {
      const r = await rateMod.refreshNimUsdRate();
      assert.equal(r?.usd, 0.0008);
      assert.equal(rateMod.nimUsdRateLastError(), "coingecko_429");
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

test("admin-only Shaper: only admins can check out Shaper items, even with the Shop closed", async () => {
  await withStore(async (mod) => {
    const { ADMIN_ADDRESSES } = await import("../src/config.js");
    const { patchAdminRuntimeSettings } = await import("../src/adminRuntimeSettingsStore.js");
    const admin = [...ADMIN_ADDRESSES][0]!;
    mod.seedShaperCatalog("publish");
    const sku = SHAPER_CATALOG[0]!.cosmeticSku;

    patchAdminRuntimeSettings({ shaperMode: "admin" });
    assert.deepEqual(mod.validateUnlockIntent("NQ07 BUYER", sku), { ok: false, error: "shop_closed" });
    assert.ok(mod.validateUnlockIntent(admin, sku).ok);

    patchAdminRuntimeSettings({ shaperMode: "admin", shopEnabled: false });
    assert.ok(mod.validateUnlockIntent(admin, sku).ok);

    patchAdminRuntimeSettings({ shaperMode: "off", shopEnabled: true });
    assert.equal(mod.validateUnlockIntent(admin, sku).ok, false);

    patchAdminRuntimeSettings({ shaperMode: "on" });
    assert.ok(mod.validateUnlockIntent("NQ07 BUYER", sku).ok);
  });
});
