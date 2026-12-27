import { randomUUID } from "node:crypto";
import { lunaToNimDecimal, withDevShopPrice } from "./cosmeticDevPrice.js";
import type Database from "better-sqlite3";
import { initCampaignStore, getCampaignDatabase, _resetCampaignStoreForTests } from "./campaignStore.js";
import {
  clampDeployParam,
  getCosmeticPreset,
  isPassiveSlot,
  listCosmeticPresets,
  resolveDeployRules,
  type CosmeticRarity,
  type CosmeticSlot,
  type DeployDefaults,
  type PassiveSlot,
} from "./cosmeticPresets.js";
import { memberDiscountPct, spendFreeItem } from "./membership/store.js";
import { getNimUsdRate, onNimUsdRate, seedNimUsdRate, type NimUsdRate } from "./nimUsdRate.js";
import { isShopPubliclyOpen } from "./shopAccess.js";
import { WalletReadCache } from "./walletReadCache.js";
import { canEnterShaper } from "./cosmeticGallery.js";
import {
  SHAPER_CATALOG,
  SHAPER_RETIRED_SKUS,
  SHAPER_COLLECTION,
  SHAPER_SEED_ACTOR,
  shaperPriceLuna,
  shaperSeedModeFromEnv,
  type ShaperSeedMode,
} from "./shaperCatalog.js";

export type CatalogStatus = "draft" | "published" | "archived";
export type ChangelogAction =
  | "created"
  | "updated"
  | "published"
  | "archived"
  | "granted";
export type EntitlementSource = "purchase" | "grant" | "achievement";

export type CatalogEntryPublic = {
  cosmeticSku: string;
  presetId: string;
  slot: CosmeticSlot;
  /** From the Preset; null for presets without a merchandising tier. */
  rarity: CosmeticRarity | null;
  status: CatalogStatus;
  displayName: string;
  description: string;
  collection: string;
  sortOrder: number;
  priceLuna: string;
  /** Set on today's Shaper deal and for members: the normal price before the discount. */
  listPriceLuna?: string;
  /** Set on today's Shaper deal: percent off `listPriceLuna`. */
  dealPct?: number;
  /** Set instead of `dealPct` when it is the membership that lowers the price. */
  memberPct?: number;
  cooldownSec: number | null;
  durationSec: number | null;
  roomCap: number | null;
  deployRange: number | null;
  createdAt: string;
  updatedAt: string;
};

export type ChangelogRowPublic = {
  id: string;
  cosmeticSku: string;
  at: string;
  actorWallet: string;
  action: ChangelogAction;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

export type EntitlementPublic = {
  cosmeticSku: string;
  grantedAt: string;
  source: EntitlementSource;
  intentId: string | null;
  txHash: string | null;
};

export type LoadoutPublic = {
  auraSku: string | null;
  nameplateSku: string | null;
  chatBubbleSku: string | null;
  trailSku: string | null;
};

type CatalogRow = {
  cosmetic_sku: string;
  preset_id: string;
  status: CatalogStatus;
  display_name: string;
  description: string;
  collection: string;
  sort_order: number;
  price_luna: string;
  cooldown_sec: number | null;
  duration_sec: number | null;
  room_cap: number | null;
  deploy_range: number | null;
  created_at_ms: number;
  updated_at_ms: number;
};

function normalizeWallet(v: string): string {
  return String(v || "").replace(/\s+/g, "").toUpperCase();
}

function normalizeSku(v: string): string {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

let cosmeticTablesReady = false;
let nimUsdRateHooked = false;

const COSMETICS_V2_HARD_RESET_KEY = "cosmetics_v2_hard_reset_v1";

function requireDb(): Database.Database {
  initCosmeticStore();
  return getCampaignDatabase();
}

function ensureCosmeticMetaTable(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS cosmetic_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

/** One-time v2 hard reset: wipe player cosmetic data and v1 catalog rows. Idempotent. */
export function runCosmeticsV2HardResetIfNeeded(): void {
  initCampaignStore();
  const database = getCampaignDatabase();
  ensureCosmeticMetaTable(database);
  const done = database
    .prepare(`SELECT 1 FROM cosmetic_meta WHERE key = ?`)
    .get(COSMETICS_V2_HARD_RESET_KEY);
  if (done) return;

  const countEntitlements = (
    database.prepare(`SELECT COUNT(*) AS c FROM cosmetic_entitlements`).get() as {
      c: number;
    }
  ).c;
  const countLoadouts = (
    database.prepare(`SELECT COUNT(*) AS c FROM cosmetic_loadouts`).get() as {
      c: number;
    }
  ).c;
  const countCatalog = (
    database.prepare(`SELECT COUNT(*) AS c FROM cosmetic_catalog`).get() as {
      c: number;
    }
  ).c;
  const countChangelog = (
    database.prepare(`SELECT COUNT(*) AS c FROM cosmetic_changelog`).get() as {
      c: number;
    }
  ).c;

  database.exec(`
    DELETE FROM cosmetic_entitlements;
    DELETE FROM cosmetic_loadouts;
    DELETE FROM cosmetic_catalog;
    DELETE FROM cosmetic_changelog;
  `);

  const marker = {
    at: new Date().toISOString(),
    cleared: {
      entitlements: countEntitlements,
      loadouts: countLoadouts,
      catalog: countCatalog,
      changelog: countChangelog,
    },
  };
  database
    .prepare(`INSERT INTO cosmetic_meta (key, value) VALUES (?, ?)`)
    .run(COSMETICS_V2_HARD_RESET_KEY, JSON.stringify(marker));

  console.log(
    "[cosmetic-store] cosmetics v2 hard reset applied",
    JSON.stringify(marker)
  );
}

export function initCosmeticStore(): void {
  initCampaignStore();
  const database = getCampaignDatabase();
  if (!cosmeticTablesReady) {
    database.exec(`
    CREATE TABLE IF NOT EXISTS cosmetic_catalog (
      cosmetic_sku TEXT PRIMARY KEY,
      preset_id TEXT NOT NULL,
      status TEXT NOT NULL,
      display_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      collection TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      price_luna TEXT NOT NULL,
      cooldown_sec INTEGER,
      duration_sec INTEGER,
      room_cap INTEGER,
      deploy_range INTEGER,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ix_cosmetic_catalog_status
      ON cosmetic_catalog(status);
    CREATE INDEX IF NOT EXISTS ix_cosmetic_catalog_collection
      ON cosmetic_catalog(collection);

    CREATE TABLE IF NOT EXISTS cosmetic_changelog (
      id TEXT PRIMARY KEY,
      cosmetic_sku TEXT NOT NULL,
      at_ms INTEGER NOT NULL,
      actor_wallet TEXT NOT NULL,
      action TEXT NOT NULL,
      before_json TEXT,
      after_json TEXT
    );
    CREATE INDEX IF NOT EXISTS ix_cosmetic_changelog_sku
      ON cosmetic_changelog(cosmetic_sku, at_ms DESC);

    CREATE TABLE IF NOT EXISTS cosmetic_entitlements (
      wallet TEXT NOT NULL,
      cosmetic_sku TEXT NOT NULL,
      granted_at_ms INTEGER NOT NULL,
      source TEXT NOT NULL,
      intent_id TEXT,
      tx_hash TEXT,
      PRIMARY KEY (wallet, cosmetic_sku)
    );
    CREATE INDEX IF NOT EXISTS ix_cosmetic_entitlements_wallet
      ON cosmetic_entitlements(wallet);

    CREATE TABLE IF NOT EXISTS cosmetic_loadouts (
      wallet TEXT PRIMARY KEY,
      aura_sku TEXT,
      nameplate_sku TEXT,
      chat_bubble_sku TEXT,
      trail_sku TEXT
    );
  `);
    runCosmeticsV2HardResetIfNeeded();
    publicLoadoutCache.watch(database, ["cosmetic_loadouts", "cosmetic_catalog"]);
    cosmeticTablesReady = true;
  }
  if (!nimUsdRateHooked) {
    nimUsdRateHooked = true;
    loadStoredNimUsdRate(database);
    onNimUsdRate(storeNimUsdRate);
  }
}

/** Test-only: reset module singletons so each temp SQLite file is isolated. */
export function _resetCosmeticStoreForTests(): void {
  cosmeticTablesReady = false;
  publicLoadoutCache.reset();
  nimUsdRateHooked = false;
  usdPricingCache = null;
  _resetCampaignStoreForTests();
}

function rowToPublic(row: CatalogRow): CatalogEntryPublic {
  const preset = getCosmeticPreset(row.preset_id);
  return {
    cosmeticSku: row.cosmetic_sku,
    presetId: row.preset_id,
    slot: preset?.slot ?? "aura",
    rarity: preset?.rarity ?? null,
    status: row.status,
    displayName: row.display_name,
    description: row.description,
    collection: row.collection,
    sortOrder: row.sort_order,
    priceLuna: row.price_luna,
    cooldownSec: row.cooldown_sec,
    durationSec: row.duration_sec,
    roomCap: row.room_cap,
    deployRange: row.deploy_range,
    createdAt: new Date(row.created_at_ms).toISOString(),
    updatedAt: new Date(row.updated_at_ms).toISOString(),
  };
}

function catalogSnapshot(entry: CatalogEntryPublic): Record<string, unknown> {
  return {
    cosmeticSku: entry.cosmeticSku,
    presetId: entry.presetId,
    status: entry.status,
    displayName: entry.displayName,
    description: entry.description,
    collection: entry.collection,
    sortOrder: entry.sortOrder,
    priceLuna: entry.priceLuna,
    cooldownSec: entry.cooldownSec,
    durationSec: entry.durationSec,
    roomCap: entry.roomCap,
    deployRange: entry.deployRange,
  };
}

function appendChangelog(
  cosmeticSku: string,
  actorWallet: string,
  action: ChangelogAction,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  extra?: Record<string, unknown>
): void {
  const afterMerged = after ? { ...after, ...extra } : extra ?? null;
  requireDb()
    .prepare(
      `INSERT INTO cosmetic_changelog
        (id, cosmetic_sku, at_ms, actor_wallet, action, before_json, after_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      randomUUID(),
      cosmeticSku,
      Date.now(),
      normalizeWallet(actorWallet),
      action,
      before ? JSON.stringify(before) : null,
      afterMerged ? JSON.stringify(afterMerged) : null
    );
}

export { listCosmeticPresets, getCosmeticPreset };

export function getCatalogEntry(
  cosmeticSku: string
): CatalogEntryPublic | null {
  const sku = normalizeSku(cosmeticSku);
  if (!sku) return null;
  const row = requireDb()
    .prepare(`SELECT * FROM cosmetic_catalog WHERE cosmetic_sku = ?`)
    .get(sku) as CatalogRow | undefined;
  return row ? rowToPublic(row) : null;
}

export function listAdminCatalog(): CatalogEntryPublic[] {
  const rows = requireDb()
    .prepare(
      `SELECT * FROM cosmetic_catalog ORDER BY collection COLLATE NOCASE, sort_order, display_name`
    )
    .all() as CatalogRow[];
  return rows.map(rowToPublic);
}

function listPublishedShopRows(): CatalogEntryPublic[] {
  const rows = requireDb()
    .prepare(
      `SELECT * FROM cosmetic_catalog WHERE status = 'published'
       AND LOWER(collection) != 'achievements'
       ORDER BY collection COLLATE NOCASE, sort_order, display_name`
    )
    .all() as CatalogRow[];
  return rows.map(rowToPublic);
}

/** Published, shop-purchasable entries at the price a player pays today (dev price, daily deal). */
export function listPublishedShop(dayKey: string = utcDayKey(), memberPct = 0): CatalogEntryPublic[] {
  const rows = listPublishedShopRows();
  const dealSku = pickShaperDealSku(rows, dayKey);
  return rows.map((e) => withShopPricing(e, dealSku, memberPct));
}

/** Percent off the Shaper Daily Deal. */
export const SHAPER_DEAL_PCT = 50;

function pickShaperDealSku(rows: readonly CatalogEntryPublic[], dayKey: string): string | null {
  const pool = rows.filter((e) => {
    if (e.collection !== SHAPER_COLLECTION) return false;
    try {
      return BigInt(e.priceLuna) > 0n;
    } catch {
      return false;
    }
  });
  return selectDailyFeatured(pool, `deal:${dayKey}`, 1)[0]?.cosmeticSku ?? null;
}

/**
 * The Shaper Daily Deal: one Published Shaper item per UTC day, the same for everyone, sold at
 * {@link SHAPER_DEAL_PCT}% off. Null when nothing in The Shaper is published.
 */
export function dailyShaperDealSku(dayKey: string = utcDayKey()): string | null {
  return pickShaperDealSku(listPublishedShopRows(), dayKey);
}

/** Today's Daily Deal as the Atelier pedestal wants it; null when there is none or the store is down. */
export function dailyShaperDealFeatured(): { presetId: string; listPriceNim: string; priceNim: string } | null {
  try {
    const deal = listPublishedShop().find((e) => e.dealPct && e.listPriceLuna);
    if (!deal) return null;
    return {
      presetId: deal.presetId,
      listPriceNim: lunaToNimDecimal(BigInt(deal.listPriceLuna!)),
      priceNim: lunaToNimDecimal(BigInt(deal.priceLuna)),
    };
  } catch {
    return null;
  }
}

/**
 * The price a player pays for `entry`: USD price by Rarity (when on and a rate is known), then the
 * dev override, then the daily deal or the member discount, whichever takes more off.
 */
function withShopPricing(
  entry: CatalogEntryPublic,
  dealSku: string | null,
  memberPct = 0
): CatalogEntryPublic {
  const priced = withDevShopPrice(withUsdPrice(entry));
  const isDeal = Boolean(dealSku) && entry.cosmeticSku === dealSku && SHAPER_DEAL_PCT >= memberPct;
  const off = isDeal ? SHAPER_DEAL_PCT : memberPct;
  if (off <= 0) return priced;
  let list: bigint;
  try {
    list = BigInt(priced.priceLuna);
  } catch {
    return priced;
  }
  if (list <= 0n) return priced;
  const pct = BigInt(off);
  const sale = (list * (100n - pct)) / 100n;
  return {
    ...priced,
    priceLuna: (sale < 1n ? 1n : sale).toString(),
    listPriceLuna: list.toString(),
    ...(isDeal ? { dealPct: SHAPER_DEAL_PCT } : { memberPct }),
  };
}

// ── USD pricing by Rarity ─────────────────────────────────────────────────────

const USD_PRICING_META_KEY = "pricing_usd_v1";
const NIM_USD_RATE_META_KEY = "nim_usd_rate_v1";
export const COSMETIC_RARITIES: readonly CosmeticRarity[] = ["common", "rare", "epic", "legendary"];
/** Launch USD price per Rarity. */
export const DEFAULT_USD_BY_RARITY: Readonly<Record<CosmeticRarity, number>> = {
  common: 0.25,
  rare: 0.5,
  epic: 0.75,
  legendary: 1,
};
export const USD_PRICE_MIN = 0.01;
export const USD_PRICE_MAX = 100;

export type UsdPricingSettings = {
  /** When on, every priced shop item with a Rarity costs its tier's USD in NIM at the live rate. */
  enabled: boolean;
  usdByRarity: Record<CosmeticRarity, number>;
  updatedAt: string | null;
  updatedBy: string | null;
};

let usdPricingCache: UsdPricingSettings | null = null;

function defaultUsdPricing(): UsdPricingSettings {
  return { enabled: true, usdByRarity: { ...DEFAULT_USD_BY_RARITY }, updatedAt: null, updatedBy: null };
}

function readMeta(database: Database.Database, key: string): unknown {
  ensureCosmeticMetaTable(database);
  const row = database.prepare(`SELECT value FROM cosmetic_meta WHERE key = ?`).get(key) as
    | { value: string }
    | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

function writeMeta(database: Database.Database, key: string, value: unknown): void {
  ensureCosmeticMetaTable(database);
  database
    .prepare(`INSERT INTO cosmetic_meta (key, value) VALUES (?, ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    .run(key, JSON.stringify(value));
}

function loadStoredNimUsdRate(database: Database.Database): void {
  const v = readMeta(database, NIM_USD_RATE_META_KEY) as { usd?: unknown; atMs?: unknown } | null;
  if (v && typeof v.usd === "number" && typeof v.atMs === "number") {
    seedNimUsdRate({ usd: v.usd, atMs: v.atMs });
  }
}

function storeNimUsdRate(rate: NimUsdRate): void {
  try {
    writeMeta(requireDb(), NIM_USD_RATE_META_KEY, { usd: rate.usd, atMs: rate.atMs });
  } catch (e) {
    console.error("[cosmetic-store] store NIM/USD rate", e);
  }
}

function validUsd(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= USD_PRICE_MIN && n <= USD_PRICE_MAX;
}

export function getUsdPricingSettings(): UsdPricingSettings {
  if (usdPricingCache) return usdPricingCache;
  const out = defaultUsdPricing();
  const v = readMeta(requireDb(), USD_PRICING_META_KEY) as Partial<UsdPricingSettings> | null;
  if (v) {
    if (typeof v.enabled === "boolean") out.enabled = v.enabled;
    for (const r of COSMETIC_RARITIES) {
      const usd = v.usdByRarity?.[r];
      if (validUsd(usd)) out.usdByRarity[r] = usd;
    }
    out.updatedAt = typeof v.updatedAt === "string" ? v.updatedAt : null;
    out.updatedBy = typeof v.updatedBy === "string" ? v.updatedBy : null;
  }
  usdPricingCache = out;
  return out;
}

export function setUsdPricingSettings(
  actorWallet: string,
  patch: { enabled?: unknown; usdByRarity?: unknown }
): { ok: true; settings: UsdPricingSettings } | { ok: false; error: string } {
  const next = { ...getUsdPricingSettings(), usdByRarity: { ...getUsdPricingSettings().usdByRarity } };
  if (patch.enabled !== undefined) {
    if (typeof patch.enabled !== "boolean") return { ok: false, error: "invalid_enabled" };
    next.enabled = patch.enabled;
  }
  if (patch.usdByRarity !== undefined) {
    if (!patch.usdByRarity || typeof patch.usdByRarity !== "object") {
      return { ok: false, error: "invalid_usd" };
    }
    const src = patch.usdByRarity as Record<string, unknown>;
    for (const r of COSMETIC_RARITIES) {
      if (src[r] === undefined) continue;
      const n = typeof src[r] === "string" ? Number(src[r]) : src[r];
      if (!validUsd(n)) return { ok: false, error: "invalid_usd" };
      next.usdByRarity[r] = Math.round(n * 100) / 100;
    }
  }
  next.updatedAt = new Date().toISOString();
  next.updatedBy = normalizeWallet(actorWallet);
  writeMeta(requireDb(), USD_PRICING_META_KEY, next);
  usdPricingCache = next;
  console.log(
    "[cosmetic-store] USD pricing updated",
    JSON.stringify({ enabled: next.enabled, usdByRarity: next.usdByRarity })
  );
  return { ok: true, settings: next };
}

/**
 * NIM (in luna) for `usd` at `usdPerNim`, rounded to two significant figures (e.g. 396.8 → 400,
 * 1587 → 1600) so prices stay tidy and don't change with every small move in the rate.
 */
export function usdToNimLuna(usd: number, usdPerNim: number): bigint {
  const nim = usd / usdPerNim;
  if (!Number.isFinite(nim) || nim <= 0) return 0n;
  const step = Math.pow(10, Math.floor(Math.log10(nim)) - 1);
  const tidy = Math.round(nim / step) * step;
  const luna = Math.round(tidy * 100_000);
  return BigInt(luna < 1 ? 1 : luna);
}

/** The USD-based price for `entry`, or null when USD pricing does not apply to it. */
export function usdPriceLunaFor(
  entry: Pick<CatalogEntryPublic, "rarity" | "priceLuna" | "collection">
): bigint | null {
  if (!entry.rarity) return null;
  if (entry.collection.trim().toLowerCase() === "achievements") return null;
  try {
    if (BigInt(entry.priceLuna) <= 0n) return null; // free stays free
  } catch {
    return null;
  }
  const settings = getUsdPricingSettings();
  if (!settings.enabled) return null;
  const rate = getNimUsdRate();
  if (!rate) return null;
  return usdToNimLuna(settings.usdByRarity[entry.rarity], rate.usd);
}

function withUsdPrice(entry: CatalogEntryPublic): CatalogEntryPublic {
  const luna = usdPriceLunaFor(entry);
  return luna == null ? entry : { ...entry, priceLuna: luna.toString() };
}

/** Per-Rarity summary for the pricing admin page. */
export function usdPricingOverview(): {
  settings: UsdPricingSettings;
  rate: NimUsdRate | null;
  dealPct: number;
  tiers: Array<{ rarity: CosmeticRarity; usd: number; nimLuna: string | null; publishedItems: number }>;
} {
  const settings = getUsdPricingSettings();
  const rate = getNimUsdRate();
  const counts = new Map<CosmeticRarity, number>();
  for (const e of listPublishedShopRows()) {
    if (e.rarity) counts.set(e.rarity, (counts.get(e.rarity) ?? 0) + 1);
  }
  return {
    settings,
    rate,
    dealPct: SHAPER_DEAL_PCT,
    tiers: COSMETIC_RARITIES.map((rarity) => {
      const usd = settings.usdByRarity[rarity];
      return {
        rarity,
        usd,
        nimLuna: rate ? usdToNimLuna(usd, rate.usd).toString() : null,
        publishedItems: counts.get(rarity) ?? 0,
      };
    }),
  };
}

/** Published achievement reward catalog — always visible in Wardrobe, never purchasable. */
export function listPublishedAchievementRewards(): CatalogEntryPublic[] {
  const rows = requireDb()
    .prepare(
      `SELECT * FROM cosmetic_catalog WHERE status = 'published'
       AND LOWER(collection) = 'achievements'
       ORDER BY sort_order, display_name`
    )
    .all() as CatalogRow[];
  return rows.map(rowToPublic);
}

/** FNV-1a 32-bit hash - small, dependency-free, stable across runs. */
function hashStringToUint32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Deterministically pick up to `count` entries from `entries` for a given `dayKey`
 * (e.g. `2026-06-29`). Pure: the same pool + day key always yields the same ordered
 * subset, while different day keys shuffle differently. Used for the global daily
 * featured shop shelf so every player sees the same items on a given UTC day.
 */
export function selectDailyFeatured<T extends { cosmeticSku: string }>(
  entries: readonly T[],
  dayKey: string,
  count: number
): T[] {
  if (count <= 0 || entries.length === 0) return [];
  const ranked = [...entries]
    .map((entry) => ({
      entry,
      rank: hashStringToUint32(`${dayKey}:${entry.cosmeticSku}`),
    }))
    .sort(
      (a, b) =>
        a.rank - b.rank || a.entry.cosmeticSku.localeCompare(b.entry.cosmeticSku)
    );
  return ranked.slice(0, count).map((r) => r.entry);
}

/** UTC day key (`YYYY-MM-DD`) for the global daily featured shelf. */
export function utcDayKey(at: Date = new Date()): string {
  return at.toISOString().slice(0, 10);
}

/**
 * Global daily featured shelf: up to `count` Published, shop-eligible Catalog Entries,
 * identical for every player on a given UTC day, annotated with per-wallet `owned`.
 */
export function listDailyFeaturedShop(
  wallet: string,
  count = 5,
  dayKey: string = utcDayKey()
): Array<CatalogEntryPublic & { owned: boolean }> {
  const shop = listPublishedShop(dayKey, memberDiscountPct(wallet));
  // Today's Shaper deal always leads the shelf.
  const deal = shop.find((e) => e.dealPct);
  const rest = selectDailyFeatured(
    shop.filter((e) => e !== deal),
    dayKey,
    deal ? count - 1 : count
  );
  const featured = deal && count > 0 ? [deal, ...rest] : rest;
  const ownedSkus = new Set(listEntitlements(wallet).map((e) => e.cosmeticSku));
  return featured.map((entry) => ({
    ...entry,
    owned: ownedSkus.has(entry.cosmeticSku),
  }));
}

/** Shop rows for wardrobe UI: purchasable catalog plus owned achievement (and other non-shop) passives. */
export function listWardrobeShop(
  wallet: string
): Array<CatalogEntryPublic & { owned: boolean }> {
  const ownedSkus = new Set(listEntitlements(wallet).map((e) => e.cosmeticSku));
  const bySku = new Map<string, CatalogEntryPublic & { owned: boolean }>();

  for (const entry of listPublishedShop(utcDayKey(), memberDiscountPct(wallet))) {
    bySku.set(entry.cosmeticSku, {
      ...entry,
      owned: ownedSkus.has(entry.cosmeticSku),
    });
  }

  for (const entry of listPublishedAchievementRewards()) {
    bySku.set(entry.cosmeticSku, {
      ...entry,
      owned: ownedSkus.has(entry.cosmeticSku),
    });
  }

  for (const sku of ownedSkus) {
    if (bySku.has(sku)) continue;
    const entry = getCatalogEntry(sku);
    if (!entry || entry.status !== "published") continue;
    if (!isPassiveSlot(entry.slot)) continue;
    bySku.set(sku, { ...entry, owned: true });
  }

  return [...bySku.values()].sort(
    (a, b) =>
      a.collection.localeCompare(b.collection, undefined, { sensitivity: "base" }) ||
      a.sortOrder - b.sortOrder ||
      a.displayName.localeCompare(b.displayName)
  );
}

export function getCatalogChangelog(
  cosmeticSku: string
): ChangelogRowPublic[] {
  const sku = normalizeSku(cosmeticSku);
  if (!sku) return [];
  const rows = requireDb()
    .prepare(
      `SELECT * FROM cosmetic_changelog WHERE cosmetic_sku = ?
       ORDER BY at_ms DESC`
    )
    .all(sku) as Array<{
    id: string;
    cosmetic_sku: string;
    at_ms: number;
    actor_wallet: string;
    action: ChangelogAction;
    before_json: string | null;
    after_json: string | null;
  }>;
  return rows.map((r) => ({
    id: r.id,
    cosmeticSku: r.cosmetic_sku,
    at: new Date(r.at_ms).toISOString(),
    actorWallet: r.actor_wallet,
    action: r.action,
    before: r.before_json ? (JSON.parse(r.before_json) as Record<string, unknown>) : null,
    after: r.after_json ? (JSON.parse(r.after_json) as Record<string, unknown>) : null,
  }));
}

export function createCatalogEntry(
  input: {
    cosmeticSku: string;
    presetId: string;
    displayName: string;
    description?: string;
    collection?: string;
    sortOrder?: number;
    priceLuna: bigint;
    cooldownSec?: number | null;
    durationSec?: number | null;
    roomCap?: number | null;
    deployRange?: number | null;
  },
  actorWallet: string
):
  | { ok: true; entry: CatalogEntryPublic }
  | { ok: false; error: string } {
  const sku = normalizeSku(input.cosmeticSku);
  if (!sku || sku.length < 2 || sku.length > 64) {
    return { ok: false, error: "invalid_sku" };
  }
  const preset = getCosmeticPreset(input.presetId);
  if (!preset) return { ok: false, error: "invalid_preset" };
  const displayName = String(input.displayName ?? "").trim();
  if (!displayName || displayName.length > 80) {
    return { ok: false, error: "invalid_display_name" };
  }
  const priceLuna = input.priceLuna;
  if (priceLuna < 0n) return { ok: false, error: "invalid_price" };

  let cooldownSec: number | null = null;
  let durationSec: number | null = null;
  let roomCap: number | null = null;
  let deployRange: number | null = null;
  if (preset.slot === "deployable") {
    if (input.cooldownSec != null) {
      cooldownSec = clampDeployParam("cooldownSec", input.cooldownSec);
      if (cooldownSec == null) return { ok: false, error: "invalid_deploy_param" };
    }
    if (input.durationSec != null) {
      durationSec = clampDeployParam("durationSec", input.durationSec);
      if (durationSec == null) return { ok: false, error: "invalid_deploy_param" };
    }
    if (input.roomCap != null) {
      roomCap = clampDeployParam("roomCap", input.roomCap);
      if (roomCap == null) return { ok: false, error: "invalid_deploy_param" };
    }
    if (input.deployRange != null) {
      deployRange = clampDeployParam("deployRange", input.deployRange);
      if (deployRange == null) return { ok: false, error: "invalid_deploy_param" };
    }
  }

  const now = Date.now();
  try {
    requireDb()
      .prepare(
        `INSERT INTO cosmetic_catalog
          (cosmetic_sku, preset_id, status, display_name, description, collection,
           sort_order, price_luna, cooldown_sec, duration_sec, room_cap, deploy_range,
           created_at_ms, updated_at_ms)
         VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sku,
        preset.presetId,
        displayName,
        String(input.description ?? "").trim().slice(0, 500),
        String(input.collection ?? "").trim().slice(0, 80),
        Math.floor(Number(input.sortOrder) || 0),
        priceLuna.toString(),
        cooldownSec,
        durationSec,
        roomCap,
        deployRange,
        now,
        now
      );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("UNIQUE")) return { ok: false, error: "sku_exists" };
    throw e;
  }

  const entry = getCatalogEntry(sku)!;
  appendChangelog(sku, actorWallet, "created", null, catalogSnapshot(entry));
  return { ok: true, entry };
}

export function updateCatalogEntry(
  cosmeticSku: string,
  patch: {
    displayName?: string;
    description?: string;
    collection?: string;
    sortOrder?: number;
    priceLuna?: bigint;
    cooldownSec?: number | null;
    durationSec?: number | null;
    roomCap?: number | null;
    deployRange?: number | null;
  },
  actorWallet: string
):
  | { ok: true; entry: CatalogEntryPublic }
  | { ok: false; error: string } {
  const before = getCatalogEntry(cosmeticSku);
  if (!before) return { ok: false, error: "not_found" };

  const displayName =
    patch.displayName !== undefined
      ? String(patch.displayName).trim()
      : before.displayName;
  if (!displayName || displayName.length > 80) {
    return { ok: false, error: "invalid_display_name" };
  }
  const priceLuna =
    patch.priceLuna !== undefined ? patch.priceLuna : BigInt(before.priceLuna);
  if (priceLuna < 0n) return { ok: false, error: "invalid_price" };

  let cooldownSec = before.cooldownSec;
  let durationSec = before.durationSec;
  let roomCap = before.roomCap;
  let deployRange = before.deployRange;
  if (before.slot === "deployable") {
    const applyField = (
      field: keyof DeployDefaults,
      current: number | null,
      next: number | null | undefined
    ): number | null | "invalid" => {
      if (next === undefined) return current;
      if (next === null) return null;
      const clamped = clampDeployParam(field, next);
      return clamped == null ? "invalid" : clamped;
    };
    const c = applyField("cooldownSec", cooldownSec, patch.cooldownSec);
    if (c === "invalid") return { ok: false, error: "invalid_deploy_param" };
    cooldownSec = c;
    const d = applyField("durationSec", durationSec, patch.durationSec);
    if (d === "invalid") return { ok: false, error: "invalid_deploy_param" };
    durationSec = d;
    const r = applyField("roomCap", roomCap, patch.roomCap);
    if (r === "invalid") return { ok: false, error: "invalid_deploy_param" };
    roomCap = r;
    const dr = applyField("deployRange", deployRange, patch.deployRange);
    if (dr === "invalid") return { ok: false, error: "invalid_deploy_param" };
    deployRange = dr;
  }

  const now = Date.now();
  requireDb()
    .prepare(
      `UPDATE cosmetic_catalog SET
        display_name = ?, description = ?, collection = ?, sort_order = ?,
        price_luna = ?, cooldown_sec = ?, duration_sec = ?, room_cap = ?,
        deploy_range = ?, updated_at_ms = ?
       WHERE cosmetic_sku = ?`
    )
    .run(
      displayName,
      patch.description !== undefined
        ? String(patch.description).trim().slice(0, 500)
        : before.description,
      patch.collection !== undefined
        ? String(patch.collection).trim().slice(0, 80)
        : before.collection,
      patch.sortOrder !== undefined
        ? Math.floor(Number(patch.sortOrder) || 0)
        : before.sortOrder,
      priceLuna.toString(),
      cooldownSec,
      durationSec,
      roomCap,
      deployRange,
      now,
      before.cosmeticSku
    );

  const after = getCatalogEntry(before.cosmeticSku)!;
  appendChangelog(
    before.cosmeticSku,
    actorWallet,
    "updated",
    catalogSnapshot(before),
    catalogSnapshot(after)
  );
  return { ok: true, entry: after };
}

export function publishCatalogEntry(
  cosmeticSku: string,
  actorWallet: string
):
  | { ok: true; entry: CatalogEntryPublic }
  | { ok: false; error: string } {
  const before = getCatalogEntry(cosmeticSku);
  if (!before) return { ok: false, error: "not_found" };
  if (before.status !== "draft") return { ok: false, error: "invalid_status" };
  const now = Date.now();
  const info = requireDb()
    .prepare(
      `UPDATE cosmetic_catalog SET status = 'published', updated_at_ms = ?
       WHERE cosmetic_sku = ? AND status = 'draft'`
    )
    .run(now, before.cosmeticSku);
  if (info.changes === 0) return { ok: false, error: "invalid_status" };
  const after = getCatalogEntry(before.cosmeticSku)!;
  appendChangelog(
    before.cosmeticSku,
    actorWallet,
    "published",
    catalogSnapshot(before),
    catalogSnapshot(after)
  );
  return { ok: true, entry: after };
}

export function archiveCatalogEntry(
  cosmeticSku: string,
  actorWallet: string
):
  | { ok: true; entry: CatalogEntryPublic }
  | { ok: false; error: string } {
  const before = getCatalogEntry(cosmeticSku);
  if (!before) return { ok: false, error: "not_found" };
  if (before.status !== "published") return { ok: false, error: "invalid_status" };
  const now = Date.now();
  const info = requireDb()
    .prepare(
      `UPDATE cosmetic_catalog SET status = 'archived', updated_at_ms = ?
       WHERE cosmetic_sku = ? AND status = 'published'`
    )
    .run(now, before.cosmeticSku);
  if (info.changes === 0) return { ok: false, error: "invalid_status" };
  const after = getCatalogEntry(before.cosmeticSku)!;
  appendChangelog(
    before.cosmeticSku,
    actorWallet,
    "archived",
    catalogSnapshot(before),
    catalogSnapshot(after)
  );
  return { ok: true, entry: after };
}

export function hasEntitlement(wallet: string, cosmeticSku: string): boolean {
  const w = normalizeWallet(wallet);
  const sku = normalizeSku(cosmeticSku);
  if (!w || !sku) return false;
  const row = requireDb()
    .prepare(
      `SELECT 1 FROM cosmetic_entitlements WHERE wallet = ? AND cosmetic_sku = ?`
    )
    .get(w, sku);
  return row != null;
}

export function listEntitlements(wallet: string): EntitlementPublic[] {
  const w = normalizeWallet(wallet);
  if (!w) return [];
  const rows = requireDb()
    .prepare(
      `SELECT * FROM cosmetic_entitlements WHERE wallet = ? ORDER BY granted_at_ms DESC`
    )
    .all(w) as Array<{
    cosmetic_sku: string;
    granted_at_ms: number;
    source: EntitlementSource;
    intent_id: string | null;
    tx_hash: string | null;
  }>;
  return rows.map((r) => ({
    cosmeticSku: r.cosmetic_sku,
    grantedAt: new Date(r.granted_at_ms).toISOString(),
    source: r.source,
    intentId: r.intent_id,
    txHash: r.tx_hash,
  }));
}

/** True when the wallet has at least one Cosmetics entitlement from a shop purchase. */
export function walletHasPurchaseEntitlement(wallet: string): boolean {
  const w = normalizeWallet(wallet);
  if (!w) return false;
  const row = requireDb()
    .prepare(
      `SELECT 1 FROM cosmetic_entitlements WHERE wallet = ? AND source = 'purchase' LIMIT 1`
    )
    .get(w);
  return row != null;
}

export function grantEntitlement(
  wallet: string,
  cosmeticSku: string,
  actorWallet: string,
  source: EntitlementSource,
  opts?: { intentId?: string; txHash?: string }
): { ok: true; created: boolean } | { ok: false; error: string } {
  const w = normalizeWallet(wallet);
  const sku = normalizeSku(cosmeticSku);
  if (!w || !sku) return { ok: false, error: "invalid_wallet" };
  const entry = getCatalogEntry(sku);
  if (!entry) return { ok: false, error: "not_found" };

  const now = Date.now();
  const existing = hasEntitlement(w, sku);
  if (!existing) {
    requireDb()
      .prepare(
        `INSERT INTO cosmetic_entitlements
          (wallet, cosmetic_sku, granted_at_ms, source, intent_id, tx_hash)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        w,
        sku,
        now,
        source,
        opts?.intentId ?? null,
        opts?.txHash ?? null
      );
  }

  appendChangelog(sku, actorWallet, "granted", null, null, {
    targetWallet: w,
    source,
    created: !existing,
  });
  return { ok: true, created: !existing };
}

export function grantEntitlementFromPurchase(
  wallet: string,
  cosmeticSku: string,
  opts: { intentId: string; txHash: string }
):
  | { ok: true; granted: boolean }
  | { ok: false; error: string } {
  const w = normalizeWallet(wallet);
  const sku = normalizeSku(cosmeticSku);
  if (!w || !sku) return { ok: false, error: "invalid_wallet" };
  const entry = getCatalogEntry(sku);
  if (!entry) return { ok: false, error: "not_found" };
  if (entry.status === "archived") return { ok: false, error: "archived" };

  if (hasEntitlement(w, sku)) {
    return { ok: true, granted: false };
  }

  const now = Date.now();
  requireDb()
    .prepare(
      `INSERT INTO cosmetic_entitlements
        (wallet, cosmetic_sku, granted_at_ms, source, intent_id, tx_hash)
       VALUES (?, ?, ?, 'purchase', ?, ?)`
    )
    .run(w, sku, now, opts.intentId, opts.txHash);
  return { ok: true, granted: true };
}

export function validateUnlockIntent(
  wallet: string,
  cosmeticSku: string
):
  | { ok: true; entry: CatalogEntryPublic; amountLuna: bigint }
  | { ok: false; error: string } {
  const skuNorm = normalizeSku(cosmeticSku);
  if (skuNorm.startsWith("ach-")) {
    return { ok: false, error: "achievement_only" };
  }
  const entry = getCatalogEntry(cosmeticSku);
  // Shaper items sell only to wallets allowed in The Shaper: everyone when it is public and
  // the Shop is open, admins alone in admin-only mode (even with the Shop closed, for testing).
  const isShaperItem = entry?.collection === SHAPER_COLLECTION;
  if (isShaperItem ? !canEnterShaper(wallet) : !isShopPubliclyOpen()) {
    return { ok: false, error: "shop_closed" };
  }
  if (!entry || entry.status !== "published") {
    return { ok: false, error: "not_published" };
  }
  if (entry.collection.trim().toLowerCase() === "achievements") {
    return { ok: false, error: "achievement_only" };
  }
  if (hasEntitlement(wallet, entry.cosmeticSku)) {
    return { ok: false, error: "already_owned" };
  }
  const priced = withShopPricing(entry, dailyShaperDealSku(), memberDiscountPct(wallet));
  let amountLuna: bigint;
  try {
    amountLuna = BigInt(priced.priceLuna);
  } catch {
    return { ok: false, error: "invalid_price" };
  }
  if (amountLuna < 1n) return { ok: false, error: "invalid_price" };
  return { ok: true, entry: priced, amountLuna };
}

/** Take a shop item with one of the free ones that come with a membership. */
export function claimFreeItem(
  wallet: string,
  cosmeticSku: string
): { ok: true; entry: CatalogEntryPublic } | { ok: false; error: string } {
  const valid = validateUnlockIntent(wallet, cosmeticSku);
  if (!valid.ok) return valid;
  const spent = spendFreeItem(wallet, () => {
    const r = grantEntitlementFromPurchase(wallet, valid.entry.cosmeticSku, { intentId: "membership", txHash: "" });
    return r.ok && r.granted;
  });
  return spent ? { ok: true, entry: valid.entry } : { ok: false, error: "no_free_item" };
}

export function getLoadout(wallet: string): LoadoutPublic {
  const w = normalizeWallet(wallet);
  if (!w) {
    return {
      auraSku: null,
      nameplateSku: null,
      chatBubbleSku: null,
      trailSku: null,
    };
  }
  const row = requireDb()
    .prepare(`SELECT * FROM cosmetic_loadouts WHERE wallet = ?`)
    .get(w) as
    | {
        aura_sku: string | null;
        nameplate_sku: string | null;
        chat_bubble_sku: string | null;
        trail_sku: string | null;
      }
    | undefined;
  if (!row) {
    return {
      auraSku: null,
      nameplateSku: null,
      chatBubbleSku: null,
      trailSku: null,
    };
  }
  return {
    auraSku: row.aura_sku,
    nameplateSku: row.nameplate_sku,
    chatBubbleSku: row.chat_bubble_sku,
    trailSku: row.trail_sku,
  };
}

const LOADOUT_COLUMN: Record<PassiveSlot, string> = {
  aura: "aura_sku",
  nameplate: "nameplate_sku",
  chatBubble: "chat_bubble_sku",
  trail: "trail_sku",
};

export function setLoadoutSlot(
  wallet: string,
  slot: PassiveSlot,
  cosmeticSku: string | null
): { ok: true } | { ok: false; error: string } {
  if (!isPassiveSlot(slot)) return { ok: false, error: "invalid_slot" };
  const w = normalizeWallet(wallet);
  if (!w) return { ok: false, error: "invalid_wallet" };

  if (cosmeticSku != null) {
    const sku = normalizeSku(cosmeticSku);
    const entry = getCatalogEntry(sku);
    if (!entry) return { ok: false, error: "not_found" };
    if (entry.slot !== slot) return { ok: false, error: "slot_mismatch" };
    if (!hasEntitlement(w, sku)) return { ok: false, error: "not_owned" };
    cosmeticSku = sku;
  }

  const col = LOADOUT_COLUMN[slot];
  requireDb()
    .prepare(
      `INSERT INTO cosmetic_loadouts (wallet, ${col})
       VALUES (?, ?)
       ON CONFLICT(wallet) DO UPDATE SET ${col} = excluded.${col}`
    )
    .run(w, cosmeticSku);
  return { ok: true };
}

export function getResolvedDeployRules(
  cosmeticSku: string
): DeployDefaults | null {
  const entry = getCatalogEntry(cosmeticSku);
  if (!entry || entry.slot !== "deployable") return null;
  return resolveDeployRules(entry.presetId, {
    cooldownSec: entry.cooldownSec ?? undefined,
    durationSec: entry.durationSec ?? undefined,
    roomCap: entry.roomCap ?? undefined,
    deployRange: entry.deployRange ?? undefined,
  });
}

type LoadoutWithPresets = LoadoutPublic & {
  presetIds: Partial<Record<PassiveSlot, string>>;
};

const publicLoadoutCache = new WalletReadCache<Readonly<LoadoutWithPresets>>("public_loadout");

export function getPublicLoadoutForWallet(wallet: string): Readonly<LoadoutWithPresets> {
  return publicLoadoutCache.get(normalizeWallet(wallet), () => readPublicLoadout(wallet));
}

function readPublicLoadout(wallet: string): LoadoutWithPresets {
  const loadout = getLoadout(wallet);
  const presetIds: Partial<Record<PassiveSlot, string>> = {};
  const slots: PassiveSlot[] = ["aura", "nameplate", "chatBubble", "trail"];
  for (const slot of slots) {
    const skuKey = `${slot}Sku` as keyof LoadoutPublic;
    const sku = loadout[skuKey] as string | null;
    if (sku) {
      const entry = getCatalogEntry(sku);
      if (entry) presetIds[slot] = entry.presetId;
    }
  }
  return { ...loadout, presetIds };
}

export function listOwnedDeployables(
  wallet: string
): Array<CatalogEntryPublic & { deployRules: DeployDefaults }> {
  const owned = listEntitlements(wallet);
  const out: Array<CatalogEntryPublic & { deployRules: DeployDefaults }> = [];
  for (const e of owned) {
    const entry = getCatalogEntry(e.cosmeticSku);
    if (!entry || entry.slot !== "deployable") continue;
    const rules = getResolvedDeployRules(entry.cosmeticSku);
    if (rules) out.push({ ...entry, deployRules: rules });
  }
  return out;
}

/** Main-menu dev login wallet (compact; input may include spaces). */
export const DEV_LOGIN_WALLET = "NQ07DEV0000000000000000000000000000000000";

function isDevCosmeticUnlockEnabled(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.DEV_AUTH_BYPASS === "1"
  );
}

export function isDevLoginWallet(wallet: string): boolean {
  return normalizeWallet(wallet) === DEV_LOGIN_WALLET;
}

function seedDevCosmeticCatalog(): void {
  const existingPresetIds = new Set(
    (
      requireDb()
        .prepare(`SELECT DISTINCT preset_id AS preset_id FROM cosmetic_catalog`)
        .all() as Array<{ preset_id: string }>
    ).map((row) => row.preset_id)
  );
  let sortOrder = 1000;
  for (const preset of listCosmeticPresets()) {
    if (existingPresetIds.has(preset.presetId)) continue;
    const sku = `dev-${preset.presetId}`;
    const created = createCatalogEntry(
      {
        cosmeticSku: sku,
        presetId: preset.presetId,
        displayName: preset.label,
        description: "Dev catalog seed.",
        collection: "Dev",
        sortOrder: sortOrder++,
        priceLuna: 0n,
        cooldownSec: preset.deployDefaults?.cooldownSec,
        durationSec: preset.deployDefaults?.durationSec,
        roomCap: preset.deployDefaults?.roomCap,
        deployRange: preset.deployDefaults?.deployRange,
      },
      DEV_LOGIN_WALLET
    );
    if (created.ok) {
      publishCatalogEntry(sku, DEV_LOGIN_WALLET);
    }
  }
}

/** Dev bypass only: ensure catalog coverage and grant every Catalog Entry to the dev login wallet. */
export function ensureDevWalletAllCosmeticEntitlements(wallet: string): void {
  if (!isDevCosmeticUnlockEnabled()) return;
  if (!isDevLoginWallet(wallet)) return;
  seedDevCosmeticCatalog();
  for (const entry of listAdminCatalog()) {
    grantEntitlement(wallet, entry.cosmeticSku, DEV_LOGIN_WALLET, "grant");
  }
}

/**
 * Create any missing Shaper Catalog Entry (idempotent). Existing rows are left untouched so
 * operator edits - price, copy, Archived - survive restarts. Returns the SKUs created.
 */
export function seedShaperCatalog(mode: ShaperSeedMode = shaperSeedModeFromEnv()): string[] {
  if (mode === "off") return [];
  const created: string[] = [];
  for (const row of SHAPER_CATALOG) {
    if (getCatalogEntry(row.cosmeticSku)) continue;
    const result = createCatalogEntry(
      {
        cosmeticSku: row.cosmeticSku,
        presetId: row.presetId,
        displayName: row.displayName,
        description: row.description,
        collection: SHAPER_COLLECTION,
        sortOrder: row.sortOrder,
        priceLuna: shaperPriceLuna(row.rarity),
        cooldownSec: row.deployDefaults?.cooldownSec,
        durationSec: row.deployDefaults?.durationSec,
        roomCap: row.deployDefaults?.roomCap,
        deployRange: row.deployDefaults?.deployRange,
      },
      SHAPER_SEED_ACTOR
    );
    if (!result.ok) {
      console.warn(`[cosmetic-store] shaper seed skipped ${row.cosmeticSku}: ${result.error}`);
      continue;
    }
    if (mode === "publish") publishCatalogEntry(row.cosmeticSku, SHAPER_SEED_ACTOR);
    created.push(row.cosmeticSku);
  }
  for (const sku of SHAPER_RETIRED_SKUS) {
    if (getCatalogEntry(sku)?.status === "published") {
      const archived = archiveCatalogEntry(sku, SHAPER_SEED_ACTOR);
      if (archived.ok) console.log(`[cosmetic-store] archived retired Shaper entry ${sku}`);
    }
  }
  if (created.length > 0) {
    console.log(
      `[cosmetic-store] seeded ${created.length} Shaper catalog entr${created.length === 1 ? "y" : "ies"} (${mode})`
    );
  }
  return created;
}
