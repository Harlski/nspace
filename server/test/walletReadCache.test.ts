import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import Database from "better-sqlite3";
import type { WebSocket } from "ws";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-wallet-cache-"));
process.env.CAMPAIGN_STORE_SQLITE_PATH = path.join(dir, "campaigns.sqlite");

const { getCampaignDatabase } = await import("../src/campaignStore.js");
const { WalletReadCache } = await import("../src/walletReadCache.js");
const achievements = await import("../src/achievementStore.js");
const cosmetics = await import("../src/cosmeticStore.js");
const { playerLevelFromPoints } = await import("../src/playerLevel.js");
const { CHAMBER_ROOM_ID } = await import("../src/roomLayouts.js");
const { addClient } = await import("../src/rooms.js");
achievements.initAchievementStore();

const ADMIN = "NQ07ADMIN000000000000000000000000001";
const WALLET = "NQ07TEST0000000000000000000000000C01";
const [AURA, OTHER_AURA] = cosmetics
  .listCosmeticPresets()
  .filter((p) => p.slot === "aura")
  .map((p) => p.presetId) as [string, string];
const INSERT = `INSERT INTO achievement_completions
  (wallet, achievement_id, completed_at_ms, points_awarded, reward_sku) VALUES (?, ?, 1, ?, NULL)`;

test.after(() => {
  achievements._resetAchievementStoreForTests();
  fs.rmSync(dir, { recursive: true, force: true });
  // The world's own timers would keep this file running. The result is already out by then.
  setTimeout(() => process.exit(), 100);
});

function openDb(file: string): Database.Database {
  const db = new Database(file);
  db.exec(`CREATE TABLE IF NOT EXISTS t (wallet TEXT, n INTEGER)`);
  return db;
}

test("repeated reads are served from memory, and every kind of write shows at once", () => {
  const db = openDb(":memory:");
  const cache = new WalletReadCache<number>("t");
  let reads = 0;
  const sum = (w: string): number =>
    cache.get(w, () => {
      reads++;
      return (db.prepare(`SELECT COALESCE(SUM(n), 0) AS s FROM t WHERE wallet = ?`).get(w) as { s: number }).s;
    });
  sum("a");
  sum("a");
  assert.equal(reads, 2, "nothing is cached before the tables are watched");

  cache.watch(db, ["t"]);
  const steps: [string, number][] = [
    [`INSERT INTO t VALUES ('a', 1), ('b', 9)`, 1],
    [`INSERT OR REPLACE INTO t(rowid, wallet, n) VALUES (1, 'a', 4)`, 4],
    [`UPDATE t SET n = 5 WHERE wallet = 'a'`, 5],
    [`DELETE FROM t`, 0],
  ];
  for (const [sql, expected] of steps) {
    db.exec(sql);
    reads = 0;
    assert.deepEqual([sum("a"), sum("a"), sum("a")], [expected, expected, expected], sql);
    assert.equal(reads, 1, sql);
  }
  db.close();
});

test("a rolled back write leaves no trace", () => {
  const db = openDb(":memory:");
  const cache = new WalletReadCache<number>("t");
  cache.watch(db, ["t"]);
  const count = (): number =>
    cache.get("a", () => (db.prepare(`SELECT COUNT(*) AS c FROM t`).get() as { c: number }).c);
  assert.equal(count(), 0);
  assert.throws(() =>
    db.transaction(() => {
      db.exec(`INSERT INTO t VALUES ('a', 1)`);
      assert.equal(count(), 1);
      throw new Error("undo");
    })()
  );
  assert.equal(count(), 0);
  db.close();
});

test("a write through another connection shows once the entry is too old", async () => {
  const file = path.join(dir, "shared.sqlite");
  const db = openDb(file);
  const other = openDb(file);
  const cache = new WalletReadCache<number>("t", 40);
  cache.watch(db, ["t"]);
  const count = (): number =>
    cache.get("a", () => (db.prepare(`SELECT COUNT(*) AS c FROM t`).get() as { c: number }).c);
  assert.equal(count(), 0);
  other.exec(`INSERT INTO t VALUES ('a', 1)`);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(count(), 1);
  db.close();
  other.close();
});

test("memory stays bounded however many wallets are read", () => {
  const db = openDb(":memory:");
  const cache = new WalletReadCache<number>("t");
  cache.watch(db, ["t"]);
  for (let i = 0; i < 5_000; i++) cache.get(`w${i}`, () => i);
  const kept = (cache as unknown as { entries: Map<string, unknown> }).entries.size;
  assert.ok(kept > 0 && kept <= 1_000, String(kept));
  db.close();
});

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: { type: string; [k: string]: unknown }[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
}

function join(address: string): FakeSocket {
  const sock = new FakeSocket();
  addClient(CHAMBER_ROOM_ID, sock as unknown as WebSocket, address);
  return sock;
}

test("room snapshots follow unlocks, level ups, equip, unequip and admin changes", () => {
  let player = join(WALLET);
  let observers = 0;
  /** What somebody who joins now is told about the player. */
  const seen = (): { level: unknown; aura: unknown; trail: unknown } => {
    const sock = join(`NQ07TEST0000000000000000000000000D${String(observers++).padStart(2, "0")}`);
    const welcome = sock.sent.find((m) => m.type === "welcome")!;
    const p = (welcome.others as Record<string, unknown>[]).find((o) => o.address === WALLET)!;
    sock.close();
    return { level: p.playerLevel, aura: p.cosmeticAura ?? null, trail: p.cosmeticTrail ?? null };
  };
  const levelNow = (): number => {
    const row = getCampaignDatabase()
      .prepare(`SELECT COALESCE(SUM(points_awarded), 0) AS s FROM achievement_completions WHERE wallet = ?`)
      .get(WALLET) as { s: number };
    return playerLevelFromPoints(row.s);
  };
  const first = seen();
  assert.deepEqual(first, { level: levelNow(), aura: null, trail: null });

  // Unlocks through the game, with a reward that can be worn.
  for (let i = 0; i < 100; i++) achievements.recordBlockPlaced(WALLET, "hub");
  const placed = seen();
  assert.equal(placed.level, levelNow());
  // Level up from any other statement on the same database.
  getCampaignDatabase().prepare(INSERT).run(WALLET, "seed-ap", 900);
  assert.equal(seen().level, levelNow());
  assert.ok(levelNow() > (placed.level as number));

  assert.ok(cosmetics.setLoadoutSlot(WALLET, "trail", "ach-trail-spark-cyan").ok);
  assert.equal(seen().trail, "trail-ref-spark-cyan");

  // An admin makes an item, grants it, and the player wears it; archiving keeps it on.
  const made = cosmetics.createCatalogEntry(
    {
      cosmeticSku: "aura-cache", presetId: AURA, displayName: "Aura", description: "",
      collection: "Test", sortOrder: 1, priceLuna: 1n,
    },
    ADMIN
  );
  assert.ok(made.ok);
  assert.ok(cosmetics.publishCatalogEntry("aura-cache", ADMIN).ok);
  assert.ok(cosmetics.grantEntitlement(WALLET, "aura-cache", ADMIN, "grant").ok);
  assert.equal(seen().aura, null);
  assert.ok(cosmetics.setLoadoutSlot(WALLET, "aura", "aura-cache").ok);
  assert.equal(seen().aura, AURA);
  assert.ok(cosmetics.archiveCatalogEntry("aura-cache", ADMIN).ok);
  assert.equal(seen().aura, AURA);
  getCampaignDatabase().prepare(`UPDATE cosmetic_catalog SET preset_id = ? WHERE cosmetic_sku = ?`)
    .run(OTHER_AURA, "aura-cache");
  assert.equal(seen().aura, OTHER_AURA);

  assert.ok(cosmetics.setLoadoutSlot(WALLET, "trail", null).ok);
  assert.deepEqual(seen(), { level: levelNow(), aura: OTHER_AURA, trail: null });

  player.close();
  assert.ok(cosmetics.setLoadoutSlot(WALLET, "aura", null).ok);
  player = join(WALLET);
  assert.deepEqual(seen(), { level: levelNow(), aura: null, trail: null });
  player.close();
});
