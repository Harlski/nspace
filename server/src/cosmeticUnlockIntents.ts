/**
 * Cosmetic Unlock intents we created: binds each Payment Intent id to exactly one wallet,
 * Catalog Entry and quoted amount, so a confirmed payment can only ever unlock what was bought
 * (the Payment Intent service does not echo the feature payload back).
 */
import type Database from "better-sqlite3";
import { getCampaignDatabase } from "./campaignStore.js";

export type UnlockIntentStatus = "pending" | "granted" | "failed";

export type UnlockIntentRecord = {
  intentId: string;
  wallet: string;
  cosmeticSku: string;
  amountLuna: string;
  status: UnlockIntentStatus;
  createdAtMs: number;
  expiresAtMs: number;
  updatedAtMs: number;
  txHash: string | null;
  failureReason: string | null;
};

type Row = {
  intent_id: string;
  wallet: string;
  cosmetic_sku: string;
  amount_luna: string;
  status: UnlockIntentStatus;
  created_at_ms: number;
  expires_at_ms: number;
  updated_at_ms: number;
  tx_hash: string | null;
  failure_reason: string | null;
};

let ready = false;

function db(): Database.Database {
  const d = getCampaignDatabase();
  if (!ready) {
    d.exec(`
      CREATE TABLE IF NOT EXISTS cosmetic_unlock_intents (
        intent_id TEXT PRIMARY KEY,
        wallet TEXT NOT NULL,
        cosmetic_sku TEXT NOT NULL,
        amount_luna TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at_ms INTEGER NOT NULL,
        expires_at_ms INTEGER NOT NULL,
        updated_at_ms INTEGER NOT NULL,
        tx_hash TEXT,
        failure_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS ix_cosmetic_unlock_intents_status
        ON cosmetic_unlock_intents(status, expires_at_ms);
    `);
    ready = true;
  }
  return d;
}

/** Test-only. */
export function _resetUnlockIntentsForTests(): void {
  ready = false;
}

function fromRow(r: Row): UnlockIntentRecord {
  return {
    intentId: r.intent_id,
    wallet: r.wallet,
    cosmeticSku: r.cosmetic_sku,
    amountLuna: r.amount_luna,
    status: r.status,
    createdAtMs: r.created_at_ms,
    expiresAtMs: r.expires_at_ms,
    updatedAtMs: r.updated_at_ms,
    txHash: r.tx_hash,
    failureReason: r.failure_reason,
  };
}

/**
 * Remember an intent we just created. Re-recording the same id (idempotent create) keeps the
 * original binding; a different wallet / sku / amount for a known id is refused.
 */
export function recordUnlockIntent(input: {
  intentId: string;
  wallet: string;
  cosmeticSku: string;
  amountLuna: bigint;
  expiresAtMs: number;
  nowMs?: number;
}): { ok: true; record: UnlockIntentRecord } | { ok: false; error: string } {
  const existing = getUnlockIntent(input.intentId);
  if (existing) {
    if (
      existing.wallet !== input.wallet ||
      existing.cosmeticSku !== input.cosmeticSku ||
      existing.amountLuna !== input.amountLuna.toString()
    ) {
      return { ok: false, error: "intent_binding_conflict" };
    }
    return { ok: true, record: existing };
  }
  const now = input.nowMs ?? Date.now();
  db()
    .prepare(
      `INSERT INTO cosmetic_unlock_intents
        (intent_id, wallet, cosmetic_sku, amount_luna, status, created_at_ms, expires_at_ms,
         updated_at_ms, tx_hash, failure_reason)
       VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, NULL, NULL)`
    )
    .run(
      input.intentId,
      input.wallet,
      input.cosmeticSku,
      input.amountLuna.toString(),
      now,
      input.expiresAtMs,
      now
    );
  return { ok: true, record: getUnlockIntent(input.intentId)! };
}

export function getUnlockIntent(intentId: string): UnlockIntentRecord | null {
  const r = db()
    .prepare(`SELECT * FROM cosmetic_unlock_intents WHERE intent_id = ?`)
    .get(intentId) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function markUnlockIntent(
  intentId: string,
  status: UnlockIntentStatus,
  opts: { txHash?: string | null; failureReason?: string | null; nowMs?: number } = {}
): void {
  db()
    .prepare(
      `UPDATE cosmetic_unlock_intents
       SET status = ?, tx_hash = COALESCE(?, tx_hash), failure_reason = ?, updated_at_ms = ?
       WHERE intent_id = ?`
    )
    .run(status, opts.txHash ?? null, opts.failureReason ?? null, opts.nowMs ?? Date.now(), intentId);
}

/** Pending intents still worth watching (not past expiry + grace). */
export function listWatchableUnlockIntents(nowMs: number, graceMs: number): UnlockIntentRecord[] {
  const rows = db()
    .prepare(
      `SELECT * FROM cosmetic_unlock_intents
       WHERE status = 'pending' AND expires_at_ms + ? > ?
       ORDER BY created_at_ms`
    )
    .all(graceMs, nowMs) as Row[];
  return rows.map(fromRow);
}
