/** Friends, requests and who may see or visit a player, in the shared `connected` database. */
import type Database from "better-sqlite3";
import { connectedDb } from "./database.js";

/**
 * - `open`: everybody sees them online and may come to them.
 * - `friends`: only friends do.
 * - `busy`: seen online, but nobody comes, invites or is announced to them.
 * - `hidden`: not shown as online to anybody.
 */
export type Availability = "open" | "friends" | "busy" | "hidden";
export type ArrivalAlerts = "off" | "favourites" | "all";
export type FriendsSettings = { availability: Availability; requests: boolean; arrivals: ArrivalAlerts };

export const AVAILABILITIES: readonly Availability[] = ["open", "friends", "busy", "hidden"];
export const ARRIVAL_ALERTS: readonly ArrivalAlerts[] = ["off", "favourites", "all"];
export const DEFAULT_SETTINGS: Readonly<FriendsSettings> = { availability: "open", requests: true, arrivals: "off" };

const DAY_MS = 24 * 60 * 60 * 1000;
export const REQUEST_LIFETIME_MS = 30 * DAY_MS;
/** After a no, or after being removed, the other one cannot ask again for this long. */
export const DECLINE_REST_MS = 7 * DAY_MS;

export type Link = { friend: string; favourite: boolean };

const ready = new WeakSet<Database.Database>();

function db(): Database.Database {
  const d = connectedDb();
  if (ready.has(d)) return d;
  d.exec(`
    CREATE TABLE IF NOT EXISTS friends_links (
      wallet TEXT NOT NULL,
      friend TEXT NOT NULL,
      favourite INTEGER NOT NULL DEFAULT 0,
      since_ms INTEGER NOT NULL,
      PRIMARY KEY (wallet, friend)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS friends_requests (
      from_wallet TEXT NOT NULL,
      to_wallet TEXT NOT NULL,
      at_ms INTEGER NOT NULL,
      PRIMARY KEY (from_wallet, to_wallet)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS friends_requests_to ON friends_requests (to_wallet);
    CREATE TABLE IF NOT EXISTS friends_declines (
      from_wallet TEXT NOT NULL,
      to_wallet TEXT NOT NULL,
      until_ms INTEGER NOT NULL,
      PRIMARY KEY (from_wallet, to_wallet)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS friends_settings (
      wallet TEXT PRIMARY KEY,
      availability TEXT NOT NULL,
      requests INTEGER NOT NULL,
      arrivals TEXT NOT NULL
    ) WITHOUT ROWID;
  `);
  ready.add(d);
  return d;
}

/** Compact wallet, or "" for anything that is not one (guests, NPCs, junk). */
export function friendKey(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > 64) return "";
  const key = raw.replace(/\s+/g, "").toUpperCase();
  return /^NQ[0-9]{2}[0-9A-Z]{32}$/.test(key) ? key : "";
}

/** `a` and `b` are compact wallets here and below. */
export function linked(a: string, b: string): boolean {
  return db().prepare("SELECT 1 FROM friends_links WHERE wallet = ? AND friend = ?").get(a, b) !== undefined;
}

export function linksOf(wallet: string): Link[] {
  return (
    db().prepare("SELECT friend, favourite FROM friends_links WHERE wallet = ?").all(wallet) as Array<{
      friend: string;
      favourite: number;
    }>
  ).map((r) => ({ friend: r.friend, favourite: r.favourite === 1 }));
}

export function countLinks(wallet: string): number {
  return (db().prepare("SELECT COUNT(*) AS n FROM friends_links WHERE wallet = ?").get(wallet) as { n: number }).n;
}

export function setFavourite(wallet: string, friend: string, on: boolean): boolean {
  return db().prepare("UPDATE friends_links SET favourite = ? WHERE wallet = ? AND friend = ?").run(on ? 1 : 0, wallet, friend).changes > 0;
}

export function isFavourite(wallet: string, friend: string): boolean {
  return db().prepare("SELECT 1 FROM friends_links WHERE wallet = ? AND friend = ? AND favourite = 1").get(wallet, friend) !== undefined;
}

/** Both sides at once, and whatever they had asked each other is done with. */
export function link(a: string, b: string, now: number): void {
  const d = db();
  d.transaction(() => {
    const add = d.prepare("INSERT OR IGNORE INTO friends_links (wallet, friend, since_ms) VALUES (?, ?, ?)");
    for (const [x, y] of [[a, b], [b, a]] as const) {
      add.run(x, y, now);
      deleteRequest(x, y);
      clearDecline(x, y);
    }
  })();
}

export function unlink(a: string, b: string): boolean {
  const d = db();
  return d.transaction(() => {
    const cut = d.prepare("DELETE FROM friends_links WHERE wallet = ? AND friend = ?");
    return cut.run(a, b).changes + cut.run(b, a).changes > 0;
  })();
}

export function requestsTo(wallet: string, now: number): string[] {
  return (
    db()
      .prepare("SELECT from_wallet AS w FROM friends_requests WHERE to_wallet = ? AND at_ms > ? ORDER BY at_ms DESC")
      .all(wallet, now - REQUEST_LIFETIME_MS) as Array<{ w: string }>
  ).map((r) => r.w);
}

export function requestsFrom(wallet: string, now: number): string[] {
  return (
    db()
      .prepare("SELECT to_wallet AS w FROM friends_requests WHERE from_wallet = ? AND at_ms > ? ORDER BY at_ms DESC")
      .all(wallet, now - REQUEST_LIFETIME_MS) as Array<{ w: string }>
  ).map((r) => r.w);
}

export function hasRequest(from: string, to: string, now: number): boolean {
  return (
    db()
      .prepare("SELECT 1 FROM friends_requests WHERE from_wallet = ? AND to_wallet = ? AND at_ms > ?")
      .get(from, to, now - REQUEST_LIFETIME_MS) !== undefined
  );
}

export function addRequest(from: string, to: string, now: number): void {
  const d = db();
  d.transaction(() => {
    d.prepare("DELETE FROM friends_requests WHERE at_ms <= ?").run(now - REQUEST_LIFETIME_MS);
    d.prepare("INSERT OR REPLACE INTO friends_requests (from_wallet, to_wallet, at_ms) VALUES (?, ?, ?)").run(from, to, now);
  })();
}

export function deleteRequest(from: string, to: string): boolean {
  return db().prepare("DELETE FROM friends_requests WHERE from_wallet = ? AND to_wallet = ?").run(from, to).changes > 0;
}

/** `to` does not want to be asked by `from` for a while. */
export function decline(from: string, to: string, now: number): void {
  const d = db();
  d.prepare("DELETE FROM friends_declines WHERE until_ms <= ?").run(now);
  d.prepare("INSERT OR REPLACE INTO friends_declines (from_wallet, to_wallet, until_ms) VALUES (?, ?, ?)").run(from, to, now + DECLINE_REST_MS);
}

export function clearDecline(from: string, to: string): void {
  db().prepare("DELETE FROM friends_declines WHERE from_wallet = ? AND to_wallet = ?").run(from, to);
}

export function isDeclined(from: string, to: string, now: number): boolean {
  return (
    db()
      .prepare("SELECT 1 FROM friends_declines WHERE from_wallet = ? AND to_wallet = ? AND until_ms > ?")
      .get(from, to, now) !== undefined
  );
}

export function settingsOf(wallet: string): FriendsSettings {
  const row = db().prepare("SELECT availability, requests, arrivals FROM friends_settings WHERE wallet = ?").get(wallet) as
    | { availability: Availability; requests: number; arrivals: ArrivalAlerts }
    | undefined;
  return row ? { availability: row.availability, requests: row.requests === 1, arrivals: row.arrivals } : { ...DEFAULT_SETTINGS };
}

export function saveSettings(wallet: string, s: FriendsSettings): void {
  db()
    .prepare("INSERT OR REPLACE INTO friends_settings (wallet, availability, requests, arrivals) VALUES (?, ?, ?, ?)")
    .run(wallet, s.availability, s.requests ? 1 : 0, s.arrivals);
}
