import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  SHAPER_CATALOG,
  SHAPER_COLLECTION,
  SHAPER_RARITY_PRICE_NIM,
  SHAPER_RETIRED_SKUS,
  shaperSeedModeFromEnv,
} from "../src/shaperCatalog.js";

async function withProductionStore(
  fn: (mod: typeof import("../src/cosmeticStore.js")) => void | Promise<void>
): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-shaper-"));
  process.env.CAMPAIGN_STORE_SQLITE_PATH = path.join(dir, "campaigns.sqlite");
  delete process.env.COSMETIC_STORE_TEST_PRESETS;
  // Shaper checkout needs The Shaper open (and an isolated runtime settings file).
  process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "admin-runtime.json");
  process.env.SHAPER_ENABLED = "1";
  const mod = await import("../src/cosmeticStore.js");
  mod._resetCosmeticStoreForTests();
  mod.initCosmeticStore();
  try {
    await fn(mod);
  } finally {
    mod._resetCosmeticStoreForTests();
    fs.rmSync(dir, { recursive: true, force: true });
    delete process.env.CAMPAIGN_STORE_SQLITE_PATH;
    delete process.env.ADMIN_RUNTIME_SETTINGS_FILE;
    delete process.env.SHAPER_ENABLED;
  }
}

test("catalog has at least five shop items in every Slot", () => {
  const bySlot = new Map<string, number>();
  for (const row of SHAPER_CATALOG) bySlot.set(row.slot, (bySlot.get(row.slot) ?? 0) + 1);
  for (const slot of ["aura", "trail", "nameplate", "chatBubble", "deployable"]) {
    assert.ok((bySlot.get(slot) ?? 0) >= 5, `${slot} has ${bySlot.get(slot) ?? 0}`);
  }
});

test("SKUs and presets are unique; usables carry deploy rules", () => {
  assert.equal(new Set(SHAPER_CATALOG.map((r) => r.cosmeticSku)).size, SHAPER_CATALOG.length);
  assert.equal(new Set(SHAPER_CATALOG.map((r) => r.presetId)).size, SHAPER_CATALOG.length);
  for (const row of SHAPER_CATALOG) {
    assert.equal(row.slot === "deployable", Boolean(row.deployDefaults), row.cosmeticSku);
  }
});

test("seed mode defaults to draft in production and publish elsewhere", () => {
  assert.equal(shaperSeedModeFromEnv(undefined, "production"), "draft");
  assert.equal(shaperSeedModeFromEnv(undefined, "development"), "publish");
  assert.equal(shaperSeedModeFromEnv("off", "development"), "off");
  assert.equal(shaperSeedModeFromEnv("PUBLISH", "production"), "publish");
});

test("seeding publishes every row once at its rarity price and keeps operator edits", async () => {
  await withProductionStore(({ seedShaperCatalog, listPublishedShop, getCatalogEntry, updateCatalogEntry, archiveCatalogEntry }) => {
    const created = seedShaperCatalog("publish");
    assert.equal(created.length, SHAPER_CATALOG.length);
    const shop = listPublishedShop();
    for (const row of SHAPER_CATALOG) {
      const entry = shop.find((e) => e.cosmeticSku === row.cosmeticSku);
      assert.ok(entry, `${row.cosmeticSku} published`);
      assert.equal(entry.collection, SHAPER_COLLECTION);
      assert.equal(entry.slot, row.slot);
      assert.equal(entry.rarity, row.rarity);
      // Today's Daily Deal shows its normal price as listPriceLuna.
      assert.equal(entry.listPriceLuna ?? entry.priceLuna, String(BigInt(SHAPER_RARITY_PRICE_NIM[row.rarity]) * 100_000n));
      if (row.deployDefaults) assert.equal(entry.cooldownSec, row.deployDefaults.cooldownSec);
    }

    const first = SHAPER_CATALOG[0]!;
    const edited = updateCatalogEntry(first.cosmeticSku, { priceLuna: 1n }, "NQ07 ADMIN");
    assert.equal(edited.ok, true);
    archiveCatalogEntry(SHAPER_CATALOG[1]!.cosmeticSku, "NQ07 ADMIN");

    assert.deepEqual(seedShaperCatalog("publish"), []);
    assert.equal(getCatalogEntry(first.cosmeticSku)?.priceLuna, "1");
    assert.equal(getCatalogEntry(SHAPER_CATALOG[1]!.cosmeticSku)?.status, "archived");
  });
});

test("draft mode creates rows without offering them", async () => {
  await withProductionStore(({ seedShaperCatalog, listPublishedShop, getCatalogEntry }) => {
    seedShaperCatalog("draft");
    assert.equal(listPublishedShop().length, 0);
    assert.equal(getCatalogEntry(SHAPER_CATALOG[0]!.cosmeticSku)?.status, "draft");
  });
});

test("retired rows are not in the catalog and seeding archives a published copy", async () => {
  for (const sku of SHAPER_RETIRED_SKUS) {
    assert.ok(!SHAPER_CATALOG.some((r) => r.cosmeticSku === sku), sku);
  }
  await withProductionStore((mod) => {
    // A database from before the retirement still sells Royal Scroll.
    const old = mod.createCatalogEntry(
      {
        cosmeticSku: "shaper-bubble-royal-scroll",
        presetId: "bubble-shaper-starlit",
        displayName: "Royal Scroll",
        description: "",
        collection: SHAPER_COLLECTION,
        sortOrder: 420,
        priceLuna: 5_000_000n,
      },
      "SYSTEM:SHAPER"
    );
    assert.ok(old.ok, JSON.stringify(old));
    assert.ok(mod.publishCatalogEntry("shaper-bubble-royal-scroll", "SYSTEM:SHAPER").ok);
    mod.seedShaperCatalog("publish");
    assert.equal(mod.getCatalogEntry("shaper-bubble-royal-scroll")?.status, "archived");
  });
});

test("the Daily Deal is one Shaper item per UTC day, half price in the shop and at checkout", async () => {
  await withProductionStore((mod) => {
    mod.seedShaperCatalog("publish");
    const day = "2026-12-19";
    const sku = mod.dailyShaperDealSku(day);
    assert.ok(sku, "a deal is picked");
    assert.equal(mod.dailyShaperDealSku(day), sku, "stable within the day");
    const picks = new Set(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"].map((d) => mod.dailyShaperDealSku(d)));
    assert.ok(picks.size > 1, "rotates across days");

    const shop = mod.listPublishedShop(day);
    const deals = shop.filter((e) => e.dealPct);
    assert.equal(deals.length, 1);
    const deal = deals[0]!;
    assert.equal(deal.cosmeticSku, sku);
    assert.equal(deal.dealPct, mod.SHAPER_DEAL_PCT);
    assert.equal(BigInt(deal.priceLuna) * 2n, BigInt(deal.listPriceLuna!));

    const featured = mod.listDailyFeaturedShop("NQ07 BUYER", 5, day);
    assert.equal(featured[0]?.cosmeticSku, sku, "deal leads the featured shelf");
    assert.equal(featured.length, 5);
    assert.equal(new Set(featured.map((e) => e.cosmeticSku)).size, 5);

    // Checkout charges the discounted price for today's deal only.
    const today = mod.dailyShaperDealSku()!;
    const v = mod.validateUnlockIntent("NQ07 BUYER", today);
    assert.ok(v.ok);
    const full = BigInt(mod.getCatalogEntry(today)!.priceLuna);
    assert.equal(v.amountLuna, full / 2n);
    const other = SHAPER_CATALOG.find((r) => r.cosmeticSku !== today)!;
    const w = mod.validateUnlockIntent("NQ07 BUYER", other.cosmeticSku);
    assert.ok(w.ok);
    assert.equal(w.amountLuna, BigInt(mod.getCatalogEntry(other.cosmeticSku)!.priceLuna));
  });
});
