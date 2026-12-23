/** Land zones, their chat, and orders (SQLite, `server/data/land.sqlite`). Blocks and floor live in the room save. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { LAND_ROOM_ID } from "./config.js";
import { DEFAULT_LAND_PRICING, type LandPricing } from "./pricing.js";
import type { LandRect } from "./rules.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export type LandZone = {
  id: number;
  /** Compact wallet key. */
  owner: string;
  /** What the owner calls it, or "". */
  name: string;
  /** Its tiles, as rectangles that do not overlap. */
  parts: LandRect[];
  /** Rooms shown here live, oldest first. The owner builds on the rest of the zone directly. */
  links: LandLink[];
};

/** `x`, `z`: tile of the room's min corner. Fixed at link time so growing never shifts it. */
export type LandLink = { roomId: string; x: number; z: number };

/** What an owner decided about a player, for all of their zones. */
export type LandRestriction = "muted" | "blocked";

export type LandChatLine = { from: string; fromAddress: string; text: string; at: number };

/**
 * `open`: not paid yet. `granted`: paid and handed over. `ended`: never paid.
 * `owed`: paid after the hold ran out, and the land was gone. Someone has to refund it.
 */
export type LandOrderState = "open" | "granted" | "ended" | "owed";

export type LandOrder = {
  id: string;
  owner: string;
  parts: LandRect[];
  tiles: number;
  amountLuna: string;
  /** The zone being extended, or null for a new one. */
  zoneId: number | null;
  /** Room to show on the new zone. */
  roomId: string | null;
  /** Null until the payment service answered. */
  intentId: string | null;
  recipient: string;
  memo: string;
  /** The land is set aside until then; 0 once let go. */
  holdUntil: number;
  /** The payment request itself is good until then. */
  expiresAt: number;
  state: LandOrderState;
  createdAt: number;
};

type ZoneRow = { id: number; owner: string; name: string; parts: string };
type LinkRow = { zone_id: number; room_id: string; x: number; z: number };

type OrderRow = {
  id: string;
  owner: string;
  parts: string;
  tiles: number;
  amount_luna: string;
  zone_id: number | null;
  room_id: string | null;
  intent_id: string | null;
  recipient: string;
  memo: string;
  hold_until: number;
  expires_at: number;
  state: LandOrderState;
  created_at: number;
};

function toOrder(r: OrderRow): LandOrder {
  return {
  id: r.id,
  owner: r.owner,
  parts: JSON.parse(r.parts) as LandRect[],
  tiles: r.tiles,
  amountLuna: r.amount_luna,
  zoneId: r.zone_id,
  roomId: r.room_id,
  intentId: r.intent_id,
  recipient: r.recipient,
  memo: r.memo,
  holdUntil: r.hold_until,
  expiresAt: r.expires_at,
  state: r.state,
  createdAt: r.created_at,
  };
}

export class LandStore {
  private readonly db: Database.Database;

  /** The first Land map has `land.sqlite`; every other room that sells land has a file of its own beside it. */
  static pathFor(roomId: string): string {
    const file = LandStore.defaultPath();
    if (roomId === LAND_ROOM_ID || file === ":memory:") return file;
    return path.join(path.dirname(file), `land-${roomId.replace(/[^a-z0-9-]/gi, "_")}.sqlite`);
  }

  constructor(file = LandStore.defaultPath()) {
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new Database(file);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS land_zones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        parts TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS land_chat (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        zone_id INTEGER NOT NULL,
        from_address TEXT NOT NULL,
        from_name TEXT NOT NULL,
        text TEXT NOT NULL,
        at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS land_chat_zone_at ON land_chat (zone_id, at);
      CREATE INDEX IF NOT EXISTS land_chat_from_at ON land_chat (from_address, at);
      CREATE TABLE IF NOT EXISTS land_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_id TEXT NOT NULL UNIQUE,
        zone_id INTEGER NOT NULL,
        x INTEGER NOT NULL,
        z INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS land_orders (
        id TEXT PRIMARY KEY,
        owner TEXT NOT NULL,
        parts TEXT NOT NULL,
        tiles INTEGER NOT NULL,
        amount_luna TEXT NOT NULL,
        zone_id INTEGER,
        room_id TEXT,
        intent_id TEXT UNIQUE,
        recipient TEXT NOT NULL,
        memo TEXT NOT NULL,
        hold_until INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        state TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS land_pricing (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        pricing TEXT NOT NULL,
        changed_by TEXT NOT NULL,
        changed_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS land_refunds (
        order_id TEXT PRIMARY KEY,
        by_address TEXT NOT NULL,
        at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS land_restricted (
        owner TEXT NOT NULL,
        address TEXT NOT NULL,
        state TEXT NOT NULL,
        at INTEGER NOT NULL,
        PRIMARY KEY (owner, address)
      );
      CREATE INDEX IF NOT EXISTS land_orders_state ON land_orders (state);
    `);
  }

  static defaultPath(): string {
    const raw = process.env.LAND_SQLITE_PATH?.trim();
    if (raw === ":memory:") return raw;
    return raw ? path.resolve(raw) : path.join(__dirname, "..", "..", "data", "land.sqlite");
  }

  zones(): LandZone[] {
    const links = this.db.prepare("SELECT * FROM land_links ORDER BY id").all() as LinkRow[];
    return (this.db.prepare("SELECT * FROM land_zones ORDER BY id").all() as ZoneRow[]).map((r) => ({
      id: r.id,
      owner: r.owner,
      name: r.name,
      parts: JSON.parse(r.parts) as LandRect[],
      links: links.filter((l) => l.zone_id === r.id).map((l) => ({ roomId: l.room_id, x: l.x, z: l.z })),
    }));
  }

  /** Orders that may still be paid. */
  openOrders(): LandOrder[] {
    return (this.db.prepare("SELECT * FROM land_orders WHERE state = 'open' ORDER BY created_at").all() as OrderRow[]).map(toOrder);
  }

  /** Paid too late, newest first, with when an admin marked them refunded. */
  lateOrders(): Array<LandOrder & { refundedAt: number | null }> {
    const rows = this.db
      .prepare(
        `SELECT o.*, r.at AS refunded_at FROM land_orders o LEFT JOIN land_refunds r ON r.order_id = o.id
         WHERE o.state = 'owed' ORDER BY r.at IS NOT NULL, o.created_at DESC LIMIT 200`
      )
      .all() as Array<OrderRow & { refunded_at: number | null }>;
    return rows.map((r) => ({ ...toOrder(r), refundedAt: r.refunded_at }));
  }

  /** When each zone was first bought. */
  zoneDates(): Map<number, number> {
    const rows = this.db.prepare("SELECT id, created_at AS at FROM land_zones").all() as Array<{ id: number; at: number }>;
    return new Map(rows.map((r) => [r.id, r.at]));
  }

  /** Paid orders: totals, and the newest `max`. */
  sales(max: number): { count: number; luna: number; latest: LandOrder[] } {
    const total = this.db
      .prepare("SELECT COUNT(*) AS count, COALESCE(SUM(CAST(amount_luna AS INTEGER)), 0) AS luna FROM land_orders WHERE state = 'granted'")
      .get() as { count: number; luna: number };
    const rows = this.db.prepare("SELECT * FROM land_orders WHERE state = 'granted' ORDER BY created_at DESC LIMIT ?").all(max) as OrderRow[];
    return { ...total, latest: rows.map(toOrder) };
  }

  setRefunded(orderId: string, by: string, at: number): boolean {
    const res = this.db
      .prepare("INSERT OR IGNORE INTO land_refunds SELECT id, ?, ? FROM land_orders WHERE id = ? AND state = 'owed'")
      .run(by, at, orderId);
    return res.changes > 0;
  }

  restricted(): Array<{ owner: string; address: string; state: LandRestriction }> {
    return this.db.prepare("SELECT owner, address, state FROM land_restricted ORDER BY at").all() as Array<{
      owner: string;
      address: string;
      state: LandRestriction;
    }>;
  }

  setRestricted(owner: string, address: string, state: LandRestriction | null, at: number): void {
    if (state) {
      this.db.prepare("INSERT OR REPLACE INTO land_restricted (owner, address, state, at) VALUES (?, ?, ?, ?)").run(owner, address, state, at);
    } else this.db.prepare("DELETE FROM land_restricted WHERE owner = ? AND address = ?").run(owner, address);
  }

  /** Who spoke in these zones since `since`, latest first. */
  speakers(zoneIds: readonly number[], since: number, max: number): string[] {
    return this.db
      .prepare(
        `SELECT from_address FROM land_chat WHERE zone_id IN (SELECT value FROM json_each(?)) AND at >= ?
         GROUP BY from_address ORDER BY MAX(at) DESC LIMIT ?`
      )
      .pluck()
      .all(JSON.stringify(zoneIds), since, max) as string[];
  }

  saveOrder(o: LandOrder): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO land_orders
          (id, owner, parts, tiles, amount_luna, zone_id, room_id, intent_id, recipient, memo,
           hold_until, expires_at, state, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        o.id,
        o.owner,
        JSON.stringify(o.parts),
        o.tiles,
        o.amountLuna,
        o.zoneId,
        o.roomId,
        o.intentId,
        o.recipient,
        o.memo,
        o.holdUntil,
        o.expiresAt,
        o.state,
        o.createdAt
      );
  }

  /** `own` is null while the room follows the default price; only the time of the last sale is kept then. */
  pricing(): { own: LandPricing | null; since: number } {
    const row = this.db.prepare("SELECT pricing FROM land_pricing WHERE id = 1").get() as { pricing: string } | undefined;
    const saved = row ? (JSON.parse(row.pricing) as Partial<LandPricing>) : {};
    return { own: saved.priceLuna === undefined ? null : { ...DEFAULT_LAND_PRICING, ...saved }, since: saved.since ?? 0 };
  }

  setPricing(p: LandPricing | { since: number }, by: string, now: number): void {
    this.db
      .prepare("INSERT OR REPLACE INTO land_pricing (id, pricing, changed_by, changed_at) VALUES (1, ?, ?, ?)")
      .run(JSON.stringify(p), by, now);
  }

  /**
   * Hand over paid land in one step and return the zone's id. `parts` is everything it holds from
   * now on; the zones in `joined` become part of it, chat included.
   */
  grant(order: LandOrder, parts: LandRect[], joined: readonly number[], now: number): number {
    return this.db.transaction(() => {
      let id = order.zoneId;
      if (id === null) {
        const res = this.db
          .prepare("INSERT INTO land_zones (owner, parts, created_at) VALUES (?, ?, ?)")
          .run(order.owner, JSON.stringify(parts), now);
        id = Number(res.lastInsertRowid);
      } else {
        this.db.prepare("UPDATE land_zones SET parts = ? WHERE id = ?").run(JSON.stringify(parts), id);
      }
      for (const old of joined) {
        this.db.prepare("UPDATE land_links SET zone_id = ? WHERE zone_id = ?").run(id, old);
        this.db.prepare("UPDATE land_orders SET zone_id = ? WHERE zone_id = ?").run(id, old);
        this.db.prepare("UPDATE land_chat SET zone_id = ? WHERE zone_id = ?").run(id, old);
        this.db.prepare("DELETE FROM land_zones WHERE id = ?").run(old);
      }
      this.saveOrder(order);
      this.db
        .prepare(
          `INSERT INTO land_pricing (id, pricing, changed_by, changed_at) VALUES (1, json_object('since', @now), '', @now)
           ON CONFLICT (id) DO UPDATE SET pricing = json_set(pricing, '$.since', @now)`
        )
        .run({ now });
      return id;
    })();
  }

  setName(zoneId: number, name: string): void {
    this.db.prepare("UPDATE land_zones SET name = ? WHERE id = ?").run(name, zoneId);
  }

  addChat(zoneId: number, l: LandChatLine): void {
    this.db
      .prepare("INSERT INTO land_chat (zone_id, from_address, from_name, text, at) VALUES (?, ?, ?, ?, ?)")
      .run(zoneId, l.fromAddress, l.from, l.text, l.at);
  }

  /** The newest `max` lines since `since`, oldest first. Older ones are kept, as an archive nobody reads yet. */
  chat(zoneId: number, since: number, max: number): LandChatLine[] {
    return this.chatLines("zone_id = ?", zoneId, since, max);
  }

  /** What one wallet said in any zone, for reports. */
  chatFrom(address: string, since: number, max: number): LandChatLine[] {
    return this.chatLines("from_address = ?", address, since, max);
  }

  private chatLines(where: "zone_id = ?" | "from_address = ?", value: number | string, since: number, max: number): LandChatLine[] {
    return (
      this.db
        .prepare(
          `SELECT from_name AS "from", from_address AS fromAddress, text, at FROM land_chat
           WHERE ${where} AND at >= ? ORDER BY at DESC, id DESC LIMIT ?`
        )
        .all(value, since, max) as LandChatLine[]
    ).reverse();
  }

  addLink(zoneId: number, l: LandLink): void {
    this.db.prepare("INSERT INTO land_links (room_id, zone_id, x, z) VALUES (?, ?, ?, ?)").run(l.roomId, zoneId, l.x, l.z);
  }

  removeLink(roomId: string): void {
    this.db.prepare("DELETE FROM land_links WHERE room_id = ?").run(roomId);
  }

  close(): void {
    this.db.close();
  }
}
