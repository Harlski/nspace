/**
 * Block a person: who does not want to hear from whom. The rules for each channel are in `rooms.ts`
 * and `communityGames/engine.ts`; this keeps the lists. A list goes to nobody but its owner.
 *
 * Only the lists of people in the game are in memory. Wallets are saved (SQLite); a guest has no
 * account, so a block by or of a guest is kept until that guest leaves, and never written down.
 */
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { DATA_FOLDER } from "./dataFolder.js";
import { compactWalletKey } from "./walletAddresses.js";

export const MAX_BLOCKED = 200;

const isGuest = (key: string): boolean => key.startsWith("GUEST:");
const canBeBlocked = (key: string): boolean => isGuest(key) || /^NQ[0-9A-Z]{34}$/.test(key);

type List = { people: Set<string>; here: boolean };

export class PlayerBlocks {
  /** Keys are compact addresses. */
  private readonly lists = new Map<string, List>();
  private db: Database.Database | null = null;

  constructor(private readonly file?: string) {}

  static defaultPath(): string {
    const raw = process.env.PLAYER_BLOCKS_SQLITE_PATH?.trim();
    if (raw === ":memory:") return raw;
    return raw ? path.resolve(raw) : path.join(DATA_FOLDER, "player-blocks.sqlite");
  }

  /** Opened when somebody needs it, so there is no file while nobody can block. */
  private store(): Database.Database {
    if (this.db) return this.db;
    const file = this.file ?? PlayerBlocks.defaultPath();
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    const db = new Database(file);
    db.pragma("journal_mode = WAL");
    db.exec(`
      CREATE TABLE IF NOT EXISTS player_blocks (
        by TEXT NOT NULL,
        who TEXT NOT NULL,
        at INTEGER NOT NULL,
        PRIMARY KEY (by, who)
      ) WITHOUT ROWID;
    `);
    return (this.db = db);
  }

  /** `address` came into the game. Returns their list, which stays up to date until they leave. */
  enter(address: string): ReadonlySet<string> {
    const by = compactWalletKey(address);
    let list = this.lists.get(by);
    if (!list) {
      const saved = isGuest(by)
        ? []
        : (this.store().prepare(`SELECT who FROM player_blocks WHERE by = ? ORDER BY at, who`).all(by) as { who: string }[]);
      this.lists.set(by, (list = { people: new Set(saved.map((r) => r.who)), here: true }));
    }
    list.here = true;
    return list.people;
  }

  /** They left the game. Returns the addresses of those who had blocked them, if they were a guest. */
  leave(address: string): string[] {
    const key = compactWalletKey(address);
    const hadBlocked: string[] = [];
    if (isGuest(key)) {
      this.lists.delete(key);
      for (const [by, list] of this.lists) {
        if (!list.people.delete(key)) continue;
        if (list.here) hadBlocked.push(by);
        else this.drop(by, list);
      }
      return hadBlocked;
    }
    const list = this.lists.get(key);
    if (!list) return hadBlocked;
    list.here = false;
    this.drop(key, list);
    return hadBlocked;
  }

  /** The guests on it are saved nowhere else: they still count when the owner comes back. */
  private drop(by: string, list: List): void {
    if (![...list.people].some(isGuest)) this.lists.delete(by);
  }

  /** `by` has `who` on their list. Only for people in the game. */
  has(by: string, who: string): boolean {
    return this.lists.get(compactWalletKey(by))?.people.has(compactWalletKey(who)) === true;
  }

  /** The same for somebody who may be away: what others leave for them has to ask this. */
  hasEvenAway(by: string, who: string): boolean {
    const [byKey, whoKey] = [compactWalletKey(by), compactWalletKey(who)];
    const list = this.lists.get(byKey);
    if (list || isGuest(byKey)) return list?.people.has(whoKey) === true;
    return this.store().prepare(`SELECT 1 FROM player_blocks WHERE by = ? AND who = ?`).get(byKey, whoKey) !== undefined;
  }

  /** Newest first. */
  people(by: string): string[] {
    return [...(this.lists.get(compactWalletKey(by))?.people ?? [])].reverse();
  }

  /** Throws when it could not be saved; then nothing changed. */
  set(byAddress: string, whoAddress: string, on: boolean, now = Date.now()): "ok" | "full" | "nobody" {
    const by = compactWalletKey(byAddress);
    const who = compactWalletKey(whoAddress);
    const list = this.lists.get(by);
    if (!list || who === by || !canBeBlocked(who)) return "nobody";
    if (on === list.people.has(who)) return "ok";
    if (on && list.people.size >= MAX_BLOCKED) return "full";
    if (!isGuest(by) && !isGuest(who)) {
      if (on) this.store().prepare(`INSERT OR IGNORE INTO player_blocks (by, who, at) VALUES (?, ?, ?)`).run(by, who, now);
      else this.store().prepare(`DELETE FROM player_blocks WHERE by = ? AND who = ?`).run(by, who);
    }
    if (on) list.people.add(who);
    else list.people.delete(who);
    return "ok";
  }

  /** Switched off: nobody has a list. What is saved stays for when it is switched on again. */
  clear(): void {
    this.lists.clear();
  }
}
