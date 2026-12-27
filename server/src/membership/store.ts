/** Membership in SQLite: time paid for, free items left, visits today, and every payment. */
import type Database from "better-sqlite3";
import { getCampaignDatabase } from "../campaignStore.js";
import {
  addTime,
  currentMembership,
  MEMBERSHIP_PERKS,
  MONTH_MS,
  NO_TIME,
  type MembershipLevel,
  type MembershipTime,
} from "./levels.js";

export type MembershipOrderStatus = "pending" | "granted" | "failed";

export type MembershipOrder = {
  intentId: string;
  wallet: string;
  level: MembershipLevel;
  cents: number;
  months: number;
  amountLuna: string;
  status: MembershipOrderStatus;
  createdAt: number;
  expiresAt: number;
  txHash: string | null;
};

type Account = { time: MembershipTime; items: number };

let readyFor: Database.Database | null = null;
/** Every wallet that ever paid. Read on each player broadcast, so it stays in memory. */
const accounts = new Map<string, Account>();

export const walletKey = (v: string): string => String(v || "").replace(/\s+/g, "").toUpperCase();

function db(): Database.Database {
  const d = getCampaignDatabase();
  if (readyFor === d) return d;
  d.exec(`
    CREATE TABLE IF NOT EXISTS membership_accounts (
      wallet TEXT PRIMARY KEY,
      supporter_ms INTEGER NOT NULL,
      member_ms INTEGER NOT NULL,
      patron_ms INTEGER NOT NULL,
      as_of_ms INTEGER NOT NULL,
      items INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS membership_orders (
      intent_id TEXT PRIMARY KEY,
      wallet TEXT NOT NULL,
      level TEXT NOT NULL,
      cents INTEGER NOT NULL,
      months INTEGER NOT NULL,
      amount_luna TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      expires_at_ms INTEGER NOT NULL,
      tx_hash TEXT
    );
    CREATE INDEX IF NOT EXISTS ix_membership_orders_wallet ON membership_orders(wallet, status);
    CREATE TABLE IF NOT EXISTS membership_visits (
      wallet TEXT PRIMARY KEY,
      day TEXT NOT NULL,
      used INTEGER NOT NULL
    );
  `);
  accounts.clear();
  for (const r of d.prepare(`SELECT * FROM membership_accounts`).all() as Array<Record<string, number> & { wallet: string }>) {
    accounts.set(r.wallet, {
      time: { supporter: r.supporter_ms!, member: r.member_ms!, patron: r.patron_ms!, asOf: r.as_of_ms! },
      items: r.items!,
    });
  }
  readyFor = d;
  return d;
}

function saveAccount(wallet: string, a: Account): void {
  db()
    .prepare(
      `INSERT INTO membership_accounts (wallet, supporter_ms, member_ms, patron_ms, as_of_ms, items)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(wallet) DO UPDATE SET supporter_ms = excluded.supporter_ms, member_ms = excluded.member_ms,
         patron_ms = excluded.patron_ms, as_of_ms = excluded.as_of_ms, items = excluded.items`
    )
    .run(wallet, a.time.supporter, a.time.member, a.time.patron, a.time.asOf, a.items);
}

function account(wallet: string): Account | undefined {
  db();
  return accounts.get(walletKey(wallet));
}

export function membershipOf(wallet: string, now = Date.now()): ReturnType<typeof currentMembership> {
  const a = account(wallet);
  return a ? currentMembership(a.time, now) : null;
}

export function membershipLevelOf(wallet: string, now = Date.now()): MembershipLevel | null {
  return membershipOf(wallet, now)?.level ?? null;
}

/** Percent off shop items and land; 0 without a membership. */
export function memberDiscountPct(wallet: string, now = Date.now()): number {
  const level = membershipLevelOf(wallet, now);
  return level ? MEMBERSHIP_PERKS[level].discountPct : 0;
}

export function freeItemsOf(wallet: string): number {
  return account(wallet)?.items ?? 0;
}

/** Runs `give` and takes one free item off, or does neither. */
export function spendFreeItem(wallet: string, give: () => boolean): boolean {
  const w = walletKey(wallet);
  const a = account(w);
  if (!a || a.items < 1) return false;
  const next = { ...a, items: a.items - 1 };
  const ok = db().transaction(() => {
    if (!give()) return false;
    saveAccount(w, next);
    return true;
  })();
  if (ok) accounts.set(w, next);
  return ok;
}

/** Wallets with an active Patron level, for the thank-you list. */
export function patronWallets(now = Date.now()): string[] {
  db();
  return [...accounts].filter(([, a]) => currentMembership(a.time, now)?.level === "patron").map(([w]) => w);
}

// ---- visits -------------------------------------------------------------------------------

const utcDay = (now: number): string => new Date(now).toISOString().slice(0, 10);

export function visitsUsedToday(wallet: string, now = Date.now()): number {
  const r = db().prepare(`SELECT used FROM membership_visits WHERE wallet = ? AND day = ?`).get(walletKey(wallet), utcDay(now)) as
    | { used: number }
    | undefined;
  return r?.used ?? 0;
}

export function countVisit(wallet: string, now = Date.now()): void {
  db()
    .prepare(
      `INSERT INTO membership_visits (wallet, day, used) VALUES (?, ?, 1)
       ON CONFLICT(wallet) DO UPDATE SET used = CASE WHEN day = excluded.day THEN used + 1 ELSE 1 END, day = excluded.day`
    )
    .run(walletKey(wallet), utcDay(now));
}

// ---- payments -----------------------------------------------------------------------------

type OrderRow = {
  intent_id: string;
  wallet: string;
  level: MembershipLevel;
  cents: number;
  months: number;
  amount_luna: string;
  status: MembershipOrderStatus;
  created_at_ms: number;
  expires_at_ms: number;
  tx_hash: string | null;
};

const fromRow = (r: OrderRow): MembershipOrder => ({
  intentId: r.intent_id,
  wallet: r.wallet,
  level: r.level,
  cents: r.cents,
  months: r.months,
  amountLuna: r.amount_luna,
  status: r.status,
  createdAt: r.created_at_ms,
  expiresAt: r.expires_at_ms,
  txHash: r.tx_hash,
});

export function getOrder(intentId: string): MembershipOrder | null {
  const r = db().prepare(`SELECT * FROM membership_orders WHERE intent_id = ?`).get(intentId) as OrderRow | undefined;
  return r ? fromRow(r) : null;
}

/** Remembers a new payment request. An id already known keeps what it was made for. */
export function saveOrder(o: Omit<MembershipOrder, "status" | "txHash">): MembershipOrder {
  db()
    .prepare(
      `INSERT INTO membership_orders (intent_id, wallet, level, cents, months, amount_luna, status, created_at_ms, expires_at_ms, tx_hash)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, NULL) ON CONFLICT(intent_id) DO NOTHING`
    )
    .run(o.intentId, o.wallet, o.level, o.cents, o.months, o.amountLuna, o.createdAt, o.expiresAt);
  return getOrder(o.intentId)!;
}

/** Orders that are done with. Part of the idempotency key, so buying the same again is a new payment. */
export function closedOrderCount(wallet: string): number {
  return (
    db().prepare(`SELECT COUNT(*) AS n FROM membership_orders WHERE wallet = ? AND status != 'pending'`).get(walletKey(wallet)) as {
      n: number;
    }
  ).n;
}

export function failOrder(intentId: string): void {
  db().prepare(`UPDATE membership_orders SET status = 'failed' WHERE intent_id = ? AND status = 'pending'`).run(intentId);
}

export function pendingOrders(expiresAfter: number): MembershipOrder[] {
  return (
    db().prepare(`SELECT * FROM membership_orders WHERE status = 'pending' AND expires_at_ms > ?`).all(expiresAfter) as OrderRow[]
  ).map(fromRow);
}

/** Hands over what an order paid for. False when that was already done. */
export function grantOrder(intentId: string, txHash: string | null, now = Date.now()): boolean {
  const o = getOrder(intentId);
  if (!o || o.status === "granted") return false;
  const cur = account(o.wallet) ?? { time: NO_TIME, items: 0 };
  const next: Account = {
    time: addTime(cur.time, o.level, o.months * MONTH_MS, now),
    items: cur.items + o.months * MEMBERSHIP_PERKS[o.level].itemsPerMonth,
  };
  const done = db().transaction(() => {
    const r = db()
      .prepare(`UPDATE membership_orders SET status = 'granted', tx_hash = ? WHERE intent_id = ? AND status != 'granted'`)
      .run(txHash, intentId);
    if (r.changes !== 1) return false;
    saveAccount(o.wallet, next);
    return true;
  })();
  if (done) accounts.set(o.wallet, next);
  return done;
}

// ---- debug (Admin menu, never in production) ----------------------------------------------

/** Replaces the paid time and/or the free items. */
export function overwriteMembership(
  wallet: string,
  to: { time?: { level: MembershipLevel; ms: number } | null; items?: number },
  now = Date.now()
): void {
  const w = walletKey(wallet);
  const cur = account(w) ?? { time: NO_TIME, items: 0 };
  const next: Account = {
    time: to.time === undefined ? cur.time : to.time ? addTime(NO_TIME, to.time.level, to.time.ms, now) : NO_TIME,
    items: to.items ?? cur.items,
  };
  saveAccount(w, next);
  accounts.set(w, next);
}

export function overwriteVisits(wallet: string, used: number, now = Date.now()): void {
  db().prepare(`INSERT OR REPLACE INTO membership_visits (wallet, day, used) VALUES (?, ?, ?)`).run(walletKey(wallet), utcDay(now), used);
}
