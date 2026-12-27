/** Gold room gifts, saved as they go: a restart carries on where it stopped. */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** `open`: not paid yet. `ended`: never paid. */
export type GoldGiftState = "open" | "queued" | "soon" | "gold" | "done" | "ended";

export type GoldGift = {
  id: string;
  /** Wallet that gifts it, compact. */
  donor: string;
  /** Name on the banner. */
  by: string;
  roomId: string;
  zoneId: number;
  /** A tile of the Space, to find it again when two Spaces have become one. */
  anchor: { x: number; z: number };
  minutes: number;
  amountLuna: string;
  /** Pretend payment: nothing was paid, so nothing is paid out. */
  test: boolean;
  intentId: string | null;
  recipient: string;
  memo: string;
  payUntil: number;
  expiresAt: number;
  state: GoldGiftState;
  createdAt: number;
  paidAt: number | null;
  startedAt: number | null;
  endedAt: number | null;
  /** Left of `soon` or `gold`. Only runs while the game does. */
  msLeft: number;
  /** Only for a Twitch sub: what the house gives, in dollars. Nobody paid, so `donor` is empty. */
  subUsd?: number;
  /** A sub that has to wait for the payout wallet: since when. */
  waitsForFundsSince?: number | null;
  /** Sent to the public middle instead of the Space. */
  onPlaza: boolean;
  minedLuna: string;
  minedBlocks: number;
  /** Wallets that came to the Space while it was gold. */
  visitors: string[];
  /** Temporary blocks standing on the map right now. */
  extra: string[];
};

export type GoldBlockedSpace = { roomId: string; zoneId: number };

export class GoldRoomStore {
  private readonly db: Database.Database;

  static defaultPath(): string {
    const raw = process.env.GOLD_ROOMS_SQLITE_PATH?.trim();
    if (raw === ":memory:") return raw;
    return raw ? path.resolve(raw) : path.join(__dirname, "..", "..", "data", "gold-rooms.sqlite");
  }

  constructor(file = GoldRoomStore.defaultPath()) {
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new Database(file);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS gold_gifts (
        id TEXT PRIMARY KEY,
        intent_id TEXT UNIQUE,
        state TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        paid_at INTEGER,
        amount_luna INTEGER NOT NULL,
        mined_luna INTEGER NOT NULL,
        test INTEGER NOT NULL,
        gift TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS gold_gifts_state ON gold_gifts (state);
      CREATE TABLE IF NOT EXISTS gold_owner_off (owner TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS gold_blocked (
        room_id TEXT NOT NULL,
        zone_id INTEGER NOT NULL,
        PRIMARY KEY (room_id, zone_id)
      );
      CREATE TABLE IF NOT EXISTS gold_temporary (
        room_id TEXT NOT NULL,
        block TEXT NOT NULL,
        PRIMARY KEY (room_id, block)
      );
      CREATE TABLE IF NOT EXISTS gold_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
  }

  save(g: GoldGift): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO gold_gifts
          (id, intent_id, state, created_at, paid_at, amount_luna, mined_luna, test, gift)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(g.id, g.intentId, g.state, g.createdAt, g.paidAt, BigInt(g.amountLuna), BigInt(g.minedLuna), g.test ? 1 : 0, JSON.stringify(g));
  }

  private read(where: string, ...args: unknown[]): GoldGift[] {
    const rows = this.db.prepare(`SELECT gift FROM gold_gifts WHERE ${where}`).pluck().all(...args) as string[];
    return rows.map((r) => JSON.parse(r) as GoldGift);
  }

  /** Everything not finished yet, in the order it was paid. */
  live(): GoldGift[] {
    return this.read("state IN ('open', 'queued', 'soon', 'gold') ORDER BY paid_at IS NULL, paid_at, created_at");
  }

  byIntent(intentId: string): GoldGift | null {
    return this.read("intent_id = ?", intentId)[0] ?? null;
  }

  finished(max: number): GoldGift[] {
    return this.read("state = 'done' ORDER BY paid_at DESC LIMIT ?", max);
  }

  /** Gold paid for but not mined, kept for rooms the sponsors do not choose. */
  leftoverLuna(): number {
    return this.db
      .prepare("SELECT COALESCE(SUM(amount_luna - mined_luna), 0) FROM gold_gifts WHERE state = 'done' AND test = 0 AND json_extract(gift, '$.subUsd') IS NULL")
      .pluck()
      .get() as number;
  }

  /** What subs were given since then, in dollars. Those that never happened do not count. */
  subUsdSince(at: number): number {
    return this.db
      .prepare("SELECT COALESCE(SUM(json_extract(gift, '$.subUsd')), 0) FROM gold_gifts WHERE created_at >= ? AND state != 'ended'")
      .pluck()
      .get(at) as number;
  }

  /**
   * Temporary blocks that may still be in a room's file. Kept until a start finds them gone: the
   * room is written a moment after they are taken away, and a crash can come in between.
   */
  temporary(): Array<{ roomId: string; key: string }> {
    return this.db.prepare("SELECT room_id AS roomId, block AS key FROM gold_temporary").all() as Array<{ roomId: string; key: string }>;
  }

  addTemporary(roomId: string, keys: readonly string[]): void {
    const add = this.db.prepare("INSERT OR IGNORE INTO gold_temporary VALUES (?, ?)");
    this.db.transaction(() => keys.forEach((k) => add.run(roomId, k)))();
  }

  forgetTemporary(roomId: string, key: string): void {
    this.db.prepare("DELETE FROM gold_temporary WHERE room_id = ? AND block = ?").run(roomId, key);
  }

  ownersOff(): string[] {
    return this.db.prepare("SELECT owner FROM gold_owner_off").pluck().all() as string[];
  }

  setOwnerOff(owner: string, off: boolean): void {
    this.db.prepare(off ? "INSERT OR IGNORE INTO gold_owner_off VALUES (?)" : "DELETE FROM gold_owner_off WHERE owner = ?").run(owner);
  }

  blocked(): GoldBlockedSpace[] {
    return this.db.prepare("SELECT room_id AS roomId, zone_id AS zoneId FROM gold_blocked").all() as GoldBlockedSpace[];
  }

  setBlocked(roomId: string, zoneId: number, on: boolean): void {
    this.db
      .prepare(on ? "INSERT OR IGNORE INTO gold_blocked VALUES (?, ?)" : "DELETE FROM gold_blocked WHERE room_id = ? AND zone_id = ?")
      .run(roomId, zoneId);
  }

  setting(key: string): string | null {
    return (this.db.prepare("SELECT value FROM gold_settings WHERE key = ?").pluck().get(key) as string | undefined) ?? null;
  }

  setSetting(key: string, value: string): void {
    this.db.prepare("INSERT OR REPLACE INTO gold_settings VALUES (?, ?)").run(key, value);
  }

  close(): void {
    this.db.close();
  }
}
