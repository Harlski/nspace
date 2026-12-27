import { reportSlowWork } from "./adminSystemMonitor.js";
/**
 * Payment monitor: follows every Payment Intent from start to finish and raises a Telegram alert
 * ({@link paymentAlert}) the moment anything fails or looks wrong.
 *
 * Main path: the Payment Intent service (it scans the receiving wallet through a JSON-RPC node).
 * Every create / get / check / verify call this server makes is observed
 * (`setPaymentIntentObserver`), so status changes are seen as soon as any part of the server
 * learns about them; a sweep re-asks the service about anything still open.
 *
 * Backup path: a light client on the Nimiq peer-to-peer network ({@link ChainBackup}) watches the
 * receiving wallets directly. Its view is cross-checked against the main path both ways:
 * a payment it sees that the main path has not confirmed, and a confirmation the main path made
 * that it cannot find on chain.
 *
 * Health checks: Payment Intent service, its RPC node (reachable, not behind), the backup client.
 */
import type Database from "better-sqlite3";
import { getCampaignDatabase } from "./campaignStore.js";
import { paymentAlert, paymentAlertLevel, paymentAlertsEnabled } from "./paymentAlerts.js";
import {
  checkPaymentIntent,
  getPaymentIntent,
  isPaymentIntentClientConfigured,
  setPaymentIntentObserver,
  type PaymentIntentObserver,
  type PublicPaymentIntent,
} from "./paymentIntentClient.js";
import { probePaymentIntentService } from "./paymentIntentProbe.js";
import {
  chainBackupEnabledFromEnv,
  compactAddress,
  DisabledChainBackup,
  LightClientBackup,
  type ChainBackup,
  type ChainTx,
} from "./paymentMonitorChain.js";

export const INTENT_MEMO_PREFIX = "NSPACE:pi:";

// Mirror the intent service when Pay stores hex as literal message text.
function normalizeIntentMemo(memo: string): string {
  if (/^[0-9a-f]{64}$/i.test(memo)) {
    const decoded = Buffer.from(memo, "hex").toString("utf8");
    if (/^NSPACE:pi:[A-Za-z0-9_-]{22}$/.test(decoded)) return decoded;
  }
  return memo;
}

/** How long after expiry an open intent may stay unresolved before it is an issue. */
const EXPIRY_GRACE_MS = 5 * 60_000;
/** Confirmed on chain but the item/feature not delivered after this long: issue. */
const FULFIL_TIMEOUT_MS = 2 * 60_000;
/** Backup saw the payment but the main path has not confirmed after this long: issue. */
const MAIN_LAG_MS = 3 * 60_000;
/** Main path confirmed but the backup has not found the payment after this long: issue. */
const BACKUP_CONFIRM_MS = 10 * 60_000;
/** Started-message delay, so the feature can attach a label (e.g. the item name) first. */
const STARTED_DELAY_MS = 1_500;
const SWEEP_MS = 30_000;
const HEALTH_MS = 60_000;
const SCAN_MS = 2 * 60_000;
const SCAN_LIMIT = 50;
const RPC_BEHIND_BLOCKS = 120;
const BACKUP_DOWN_MS = 5 * 60_000;

// ---- Dependencies (swappable in tests) ------------------------------------------------------

type PiResult = { ok: true; intent: PublicPaymentIntent } | { ok: false; error: string };

type Deps = {
  now: () => number;
  startedDelayMs: number;
  getIntent: (id: string) => Promise<PiResult>;
  checkIntent: (id: string) => Promise<PiResult | { ok: false; error: string; intent?: PublicPaymentIntent }>;
  probeService: () => Promise<{ configured: boolean; ok: boolean; error?: string }>;
  rpcHeight: () => Promise<number | null>;
  backup: ChainBackup;
};

function defaultRpcUrl(): string | null {
  const explicit = String(process.env.PAYMENT_INTENT_NIM_RPC_URL ?? "").trim();
  if (explicit) return explicit;
  const n = String(process.env.NIM_NETWORK ?? "testalbatross").toLowerCase();
  if (n === "mainalbatross" || n === "main") return "https://rpc.nimiqwatch.com";
  if (n === "testalbatross" || n === "test") return "https://test.nimiqwatch.com";
  return null;
}

async function fetchRpcHeight(): Promise<number | null> {
  const url = defaultRpcUrl();
  if (!url) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8_000);
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBlockNumber", params: [] }),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`rpc_http_${r.status}`);
    const j = (await r.json()) as { result?: unknown; error?: { message?: string } };
    if (j.error) throw new Error(j.error.message || "rpc_error");
    const res = j.result as unknown;
    const h = typeof res === "number" ? res : Number((res as { data?: unknown })?.data);
    if (!Number.isFinite(h)) throw new Error("rpc_bad_shape");
    return h;
  } finally {
    clearTimeout(t);
  }
}

function defaultDeps(): Deps {
  return {
    now: () => Date.now(),
    startedDelayMs: STARTED_DELAY_MS,
    getIntent: getPaymentIntent,
    checkIntent: checkPaymentIntent,
    probeService: async () => {
      const p = await probePaymentIntentService();
      if (!p.configured) return { configured: false, ok: true };
      return { configured: true, ok: Boolean(p.health?.ok), error: p.health?.error };
    },
    rpcHeight: fetchRpcHeight,
    backup: chainBackupEnabledFromEnv() ? new LightClientBackup() : new DisabledChainBackup(),
  };
}

let deps: Deps | null = null;
function d(): Deps {
  if (!deps) deps = defaultDeps();
  return deps;
}

// ---- Store ----------------------------------------------------------------------------------

type Row = {
  intent_id: string;
  feature_kind: string;
  label: string | null;
  payer_wallet: string;
  amount_luna: string;
  recipient: string;
  memo: string;
  created_at_ms: number;
  expires_at_ms: number;
  pi_status: string;
  pi_status_at_ms: number;
  verified_tx_hash: string | null;
  failure_reason: string | null;
  outcome: string | null;
  outcome_reason: string | null;
  outcome_at_ms: number | null;
  backup_tx_hash: string | null;
  backup_value_luna: string | null;
  backup_seen_at_ms: number | null;
  sent_keys: string;
  resolved: number;
  updated_at_ms: number;
};

let tablesReady = false;

function db(): Database.Database {
  const database = getCampaignDatabase();
  if (!tablesReady) {
    database.exec(`
      CREATE TABLE IF NOT EXISTS payment_monitor_intents (
        intent_id TEXT PRIMARY KEY,
        feature_kind TEXT NOT NULL,
        label TEXT,
        payer_wallet TEXT NOT NULL,
        amount_luna TEXT NOT NULL,
        recipient TEXT NOT NULL,
        memo TEXT NOT NULL,
        created_at_ms INTEGER NOT NULL,
        expires_at_ms INTEGER NOT NULL,
        pi_status TEXT NOT NULL,
        pi_status_at_ms INTEGER NOT NULL,
        verified_tx_hash TEXT,
        failure_reason TEXT,
        outcome TEXT,
        outcome_reason TEXT,
        outcome_at_ms INTEGER,
        backup_tx_hash TEXT,
        backup_value_luna TEXT,
        backup_seen_at_ms INTEGER,
        sent_keys TEXT NOT NULL DEFAULT '[]',
        resolved INTEGER NOT NULL DEFAULT 0,
        updated_at_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS ix_payment_monitor_open
        ON payment_monitor_intents(resolved, created_at_ms);
      CREATE TABLE IF NOT EXISTS payment_monitor_txs (
        tx_hash TEXT PRIMARY KEY,
        recipient TEXT NOT NULL,
        sender TEXT NOT NULL,
        value_luna TEXT NOT NULL,
        memo TEXT,
        intent_id TEXT,
        block_height INTEGER,
        seen_at_ms INTEGER NOT NULL,
        source TEXT NOT NULL
      );
    `);
    tablesReady = true;
  }
  return database;
}

function getRow(id: string): Row | null {
  return (db().prepare(`SELECT * FROM payment_monitor_intents WHERE intent_id = ?`).get(id) as Row) ?? null;
}

function patchRow(id: string, patch: Partial<Row>): void {
  const keys = Object.keys(patch);
  if (!keys.length) return;
  const sets = keys.map((k) => `${k} = @${k}`).join(", ");
  db()
    .prepare(`UPDATE payment_monitor_intents SET ${sets}, updated_at_ms = @__now WHERE intent_id = @__id`)
    .run({ ...patch, __now: d().now(), __id: id });
}

function sentKeys(row: Row): Set<string> {
  try {
    return new Set(JSON.parse(row.sent_keys) as string[]);
  } catch {
    return new Set();
  }
}

/** Send at most once per intent and key. */
function once(row: Row, key: string, send: () => void): void {
  const keys = sentKeys(row);
  if (keys.has(key)) return;
  keys.add(key);
  patchRow(row.intent_id, { sent_keys: JSON.stringify([...keys]) });
  row.sent_keys = JSON.stringify([...keys]);
  send();
}

// ---- Formatting -----------------------------------------------------------------------------

function nim(luna: string | bigint | null | undefined): string {
  let v: bigint;
  try {
    v = BigInt(String(luna ?? "0"));
  } catch {
    return `${luna} luna`;
  }
  const whole = v / 100_000n;
  const frac = (v % 100_000n).toString().padStart(5, "0").replace(/0+$/, "");
  return `${whole.toLocaleString("en-US")}${frac ? "." + frac : ""} NIM`;
}

function shortWallet(w: string): string {
  const c = compactAddress(w);
  return c.length > 10 ? `${c.slice(0, 4)}…${c.slice(-4)}` : c || "?";
}

function shortId(id: string): string {
  return id.slice(0, 8);
}

const FEATURE_LABELS: Record<string, string> = {
  "nspace.cosmetic.unlock": "Shaper item",
  "nspace.billboard.slot": "Billboard ad",
  "nspace.unlock_pad": "Unlock pad",
  "nspace.land.grant": "Land",
  "nspace.gold_room.gift": "Gold room",
  "nspace.membership": "Membership",
};

function what(row: Row): string {
  return row.label || FEATURE_LABELS[row.feature_kind] || row.feature_kind;
}

function summary(row: Row): string {
  return `${what(row)} · ${nim(row.amount_luna)}\nWallet ${shortWallet(row.payer_wallet)} · intent ${shortId(row.intent_id)}`;
}

function issue(title: string, body: string, action?: string): void {
  paymentAlert("issue", `🔴 PAYMENT ISSUE: ${title}\n${body}${action ? `\n→ ${action}` : ""}`);
}

// ---- Fulfilment hooks (features register how to deliver / re-check) -------------------------

const fulfilment = new Map<string, (intentId: string) => Promise<unknown>>();

/**
 * A feature that delivers something after payment (e.g. Cosmetic Unlock) registers here; the
 * monitor then waits for {@link reportPaymentFulfilment} and calls `nudge` to retry delivery when
 * it is late or when the backup sees a payment first.
 */
export function registerPaymentFulfilment(
  featureKind: string,
  nudge: (intentId: string) => Promise<unknown>
): void {
  fulfilment.set(featureKind, nudge);
}

/** Attach a human label (e.g. "Shaper: Emberheart") to an intent for alerts. */
export function notePaymentIntentLabel(intentId: string, label: string): void {
  try {
    if (getRow(intentId)) patchRow(intentId, { label: label.slice(0, 80) });
  } catch (e) {
    console.error("[payment-monitor] label", e);
  }
}

/** Transaction that paid an intent, once known. */
export function paymentTxHash(intentId: string): string | null {
  return getRow(intentId)?.verified_tx_hash ?? null;
}

/**
 * The feature delivered (or could not deliver) what was paid for. `action` tells whoever reads
 * the alert what to do about it.
 */
export function reportPaymentFulfilment(
  intentId: string,
  ok: boolean,
  reason?: string,
  action = "Check the payment and grant manually or refund."
): void {
  try {
    const row = getRow(intentId);
    if (!row) return;
    if (ok) {
      if (row.outcome === "fulfilled") return;
      patchRow(intentId, { outcome: "fulfilled", outcome_reason: null, outcome_at_ms: d().now() });
      const fresh = getRow(intentId)!;
      once(fresh, "completed", () =>
        paymentAlert(
          "event",
          `✅ Payment complete\n${summary(fresh)}${fresh.verified_tx_hash ? `\nTx ${fresh.verified_tx_hash}` : ""}`
        )
      );
      maybeResolve(getRow(intentId)!);
    } else {
      patchRow(intentId, { outcome: "fulfil_failed", outcome_reason: reason ?? null, outcome_at_ms: d().now() });
      const fresh = getRow(intentId)!;
      once(fresh, `fulfil_failed:${reason ?? ""}`, () =>
        issue(
          "paid but not delivered",
          `${summary(fresh)}\nReason: ${reason ?? "unknown"}${fresh.verified_tx_hash ? `\nTx ${fresh.verified_tx_hash}` : ""}`,
          action
        )
      );
    }
  } catch (e) {
    console.error("[payment-monitor] fulfilment", e);
  }
}

// ---- Main path: observed intents ------------------------------------------------------------

const TERMINAL = new Set(["confirmed", "expired", "failed"]);

function observeIntent(intent: PublicPaymentIntent, via: string): void {
  const now = d().now();
  let row = getRow(intent.intentId);
  const created = Date.parse(intent.createdAt);
  const expires = Date.parse(intent.expiresAt);
  if (!row) {
    db()
      .prepare(
        `INSERT INTO payment_monitor_intents
          (intent_id, feature_kind, label, payer_wallet, amount_luna, recipient, memo,
           created_at_ms, expires_at_ms, pi_status, pi_status_at_ms, verified_tx_hash, failure_reason,
           sent_keys, resolved, updated_at_ms)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 0, ?)`
      )
      .run(
        intent.intentId,
        intent.featureKind,
        compactAddress(intent.payerWallet),
        intent.amountLuna,
        compactAddress(intent.recipient),
        intent.memo,
        Number.isFinite(created) ? created : now,
        Number.isFinite(expires) ? expires : now + 30 * 60_000,
        intent.status,
        now,
        intent.verifiedTxHash,
        intent.failureReason,
        now
      );
    row = getRow(intent.intentId)!;
    if (intent.recipient) d().backup.watch([intent.recipient]);
    if (via === "create" || intent.status === "pending" || intent.status === "created") {
      const id = intent.intentId;
      const t = setTimeout(() => {
        const r = getRow(id);
        if (r) once(r, "started", () => paymentAlert("event", `🟡 Payment started\n${summary(r)}`));
      }, d().startedDelayMs);
      t.unref?.();
    }
  }

  const prev = row.pi_status;
  if (prev !== intent.status || (intent.verifiedTxHash && intent.verifiedTxHash !== row.verified_tx_hash)) {
    patchRow(row.intent_id, {
      pi_status: intent.status,
      pi_status_at_ms: prev !== intent.status ? now : row.pi_status_at_ms,
      verified_tx_hash: intent.verifiedTxHash,
      failure_reason: intent.failureReason,
    });
    row = getRow(row.intent_id)!;
  }
  if (prev === intent.status && !TERMINAL.has(intent.status)) return;
  onStatus(row);
}

function onStatus(row: Row): void {
  if (row.pi_status === "confirmed") {
    if (!fulfilment.has(row.feature_kind)) {
      once(row, "completed", () =>
        paymentAlert(
          "event",
          `✅ Payment complete\n${summary(row)}${row.verified_tx_hash ? `\nTx ${row.verified_tx_hash}` : ""}`
        )
      );
    }
    if (row.backup_tx_hash && row.verified_tx_hash && row.backup_tx_hash !== row.verified_tx_hash) {
      once(row, "tx_mismatch", () =>
        issue(
          "main and backup disagree on the transaction",
          `${summary(row)}\nMain: ${row.verified_tx_hash}\nBackup: ${row.backup_tx_hash}`,
          "Check both transactions on chain."
        )
      );
    }
    maybeResolve(row);
    return;
  }
  if (row.pi_status === "expired") {
    if (row.backup_tx_hash) {
      once(row, "paid_after_expiry", () =>
        issue(
          "payment arrived but the checkout expired",
          `${summary(row)}\nTx ${row.backup_tx_hash} (${nim(row.backup_value_luna)})`,
          "Grant manually or refund."
        )
      );
    } else {
      once(row, "expired", () => paymentAlert("event", `⚪ Payment expired (not paid)\n${summary(row)}`));
    }
    maybeResolve(row);
    return;
  }
  if (row.pi_status === "failed") {
    once(row, "failed", () =>
      issue(
        "payment failed",
        `${summary(row)}\nReason: ${row.failure_reason ?? "unknown"}`,
        row.backup_tx_hash ? "NIM was received - grant manually or refund." : undefined
      )
    );
    maybeResolve(row);
  }
}

function maybeResolve(row: Row): void {
  if (row.resolved) return;
  const backupOn = d().backup.status().enabled;
  const backupDone = !backupOn || Boolean(row.backup_tx_hash) || sentKeys(row).has("backup_missing");
  let done = false;
  if (row.pi_status === "confirmed") {
    const delivered = !fulfilment.has(row.feature_kind) || row.outcome === "fulfilled";
    done = delivered && backupDone;
  } else if (row.pi_status === "expired" || row.pi_status === "failed") {
    done = true;
  }
  if (done) patchRow(row.intent_id, { resolved: 1 });
}

const cooldowns = new Map<string, number>();
function withCooldown(key: string, ms: number, fn: () => void): void {
  const now = d().now();
  const last = cooldowns.get(key) ?? 0;
  if (now - last < ms) return;
  cooldowns.set(key, now);
  fn();
}

function onCreateFailed(featureKind: string, error: string, status?: number): void {
  withCooldown(`create:${featureKind}:${error}`, 5 * 60_000, () =>
    issue(
      "checkout could not start",
      `${FEATURE_LABELS[featureKind] ?? featureKind}\nError: ${error}${status ? ` (HTTP ${status})` : ""}`,
      "Players can't pay right now. Check the payment-intent service."
    )
  );
}

function onCallFailed(op: string, intentId: string | null, error: string, status?: number): void {
  if (status && status > 0 && status < 500) return; // 4xx: answered, not an outage
  withCooldown(`call:${op}`, 10 * 60_000, () =>
    issue(
      "payment service call failed",
      `${op}${intentId ? ` · intent ${shortId(intentId)}` : ""}\nError: ${error.slice(0, 200)}${status ? ` (HTTP ${status})` : ""}`,
      "Confirmations may be delayed. The monitor keeps retrying."
    )
  );
}

// ---- Backup path: chain transactions --------------------------------------------------------

let monitorStartedAtMs = 0;

/** Handle one transaction the backup saw on a watched wallet. Exported for tests. */
export function handleBackupTransaction(tx: ChainTx, source: "live" | "scan"): void {
  if (!tx.included || !tx.hash) return;
  const watched = new Set(d().backup.watched().map(compactAddress));
  if (!watched.has(tx.recipient)) return; // outgoing or unrelated
  const exists = db().prepare(`SELECT 1 FROM payment_monitor_txs WHERE tx_hash = ?`).get(tx.hash);
  if (exists) return;
  const memo = normalizeIntentMemo(tx.memo ?? "");
  const intentId = memo.startsWith(INTENT_MEMO_PREFIX) ? memo.slice(INTENT_MEMO_PREFIX.length).trim() : null;
  db()
    .prepare(
      `INSERT INTO payment_monitor_txs
        (tx_hash, recipient, sender, value_luna, memo, intent_id, block_height, seen_at_ms, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(tx.hash, tx.recipient, tx.sender, tx.valueLuna.toString(), tx.memo, intentId, tx.blockHeight, d().now(), source);

  // History from before the monitor started is a baseline, not news.
  if (tx.timestampMs != null && tx.timestampMs < monitorStartedAtMs - 10 * 60_000) return;

  if (intentId) {
    const row = getRow(intentId);
    if (!row) {
      issue(
        "payment for an unknown checkout",
        `${nim(tx.valueLuna)} from ${shortWallet(tx.sender)}\nMemo ${memo}\nTx ${tx.hash}`,
        "No intent with this id was created by this server. Check the payment-intent service."
      );
      return;
    }
    patchRow(intentId, {
      backup_tx_hash: tx.hash,
      backup_value_luna: tx.valueLuna.toString(),
      backup_seen_at_ms: d().now(),
    });
    const fresh = getRow(intentId)!;
    if (tx.valueLuna < BigInt(fresh.amount_luna)) {
      once(fresh, "underpaid", () =>
        issue(
          "underpaid",
          `${summary(fresh)}\nReceived ${nim(tx.valueLuna)} (expected ${nim(fresh.amount_luna)})\nTx ${tx.hash}`,
          "Won't unlock automatically. Refund or grant manually."
        )
      );
    }
    if (fresh.pi_status === "expired" || fresh.pi_status === "failed") {
      onStatus(fresh);
    } else if (fresh.pi_status === "confirmed") {
      onStatus(fresh);
    } else {
      // Main path hasn't confirmed yet: ask it to look now.
      void nudge(fresh);
    }
    return;
  }

  // No intent memo: a payment someone sent without the message can't be matched automatically.
  const open = db()
    .prepare(
      `SELECT * FROM payment_monitor_intents
        WHERE recipient = ? AND amount_luna = ? AND pi_status IN ('pending', 'created', 'expired')
          AND expires_at_ms > ?`
    )
    .all(tx.recipient, tx.valueLuna.toString(), d().now() - 60 * 60_000) as Row[];
  if (open.length) {
    issue(
      "payment without its message",
      `${nim(tx.valueLuna)} from ${shortWallet(tx.sender)} matches an open checkout (${open
        .map((r) => `${what(r)} · intent ${shortId(r.intent_id)}`)
        .join("; ")})\nTx ${tx.hash}`,
      "Can't unlock automatically. Confirm the payer and grant manually."
    );
  }
}

async function nudge(row: Row): Promise<void> {
  try {
    const r = await d().checkIntent(row.intent_id);
    if ("intent" in r && r.intent) observeIntent(r.intent, "check");
    const fresh = getRow(row.intent_id);
    if (fresh && fresh.pi_status === "confirmed") {
      const deliver = fulfilment.get(fresh.feature_kind);
      if (deliver && fresh.outcome !== "fulfilled") await deliver(fresh.intent_id);
    }
  } catch (e) {
    console.error("[payment-monitor] nudge", e);
  }
}

// ---- Sweep ----------------------------------------------------------------------------------

/** One pass over open intents. Exported for tests. */
export async function sweepPaymentMonitor(): Promise<void> {
  const scanStarted = performance.now();
  const now = d().now();
  const open = db()
    .prepare(`SELECT * FROM payment_monitor_intents WHERE resolved = 0 AND created_at_ms > ?`)
    .all(now - 3 * 24 * 3_600_000) as Row[];
  reportSlowWork("payment monitor open intent query", scanStarted);
  for (let row of open) {
    try {
      // 1. Still open well after expiry: ask the service for the final word.
      if (!TERMINAL.has(row.pi_status) && now > row.expires_at_ms + EXPIRY_GRACE_MS) {
        const r = await d().getIntent(row.intent_id);
        if (r.ok) observeIntent(r.intent, "get");
        row = getRow(row.intent_id)!;
        if (!TERMINAL.has(row.pi_status)) {
          once(row, "unresolved", () =>
            issue(
              "still unresolved after expiry",
              `${summary(row)}\nStatus: ${row.pi_status}${r.ok ? "" : ` · service error: ${r.error.slice(0, 120)}`}`,
              "The payment-intent service hasn't settled this checkout."
            )
          );
        }
      }

      // 2. Backup saw the payment, main path still hasn't confirmed.
      if (row.backup_seen_at_ms && !TERMINAL.has(row.pi_status) && now - row.backup_seen_at_ms > MAIN_LAG_MS) {
        await nudge(row);
        row = getRow(row.intent_id)!;
        if (!TERMINAL.has(row.pi_status)) {
          once(row, "main_lag", () =>
            issue(
              "payment on chain but not confirmed",
              `${summary(row)}\nBackup saw tx ${row.backup_tx_hash} ${Math.round((now - row.backup_seen_at_ms!) / 60_000)} min ago`,
              "Main confirmation path is stuck. Grant manually if it doesn't recover."
            )
          );
        }
      }

      // 3. Confirmed, but the feature hasn't delivered.
      const deliver = fulfilment.get(row.feature_kind);
      if (row.pi_status === "confirmed" && deliver && row.outcome !== "fulfilled" && now - row.pi_status_at_ms > FULFIL_TIMEOUT_MS) {
        await deliver(row.intent_id).catch((e) => console.error("[payment-monitor] deliver", e));
        row = getRow(row.intent_id)!;
        if (row.outcome !== "fulfilled") {
          once(row, "not_delivered", () =>
            issue(
              "paid but not delivered",
              `${summary(row)}${row.outcome_reason ? `\nReason: ${row.outcome_reason}` : ""}${row.verified_tx_hash ? `\nTx ${row.verified_tx_hash}` : ""}`,
              "Grant manually."
            )
          );
        }
      }

      // 4. Main path confirmed; make sure the backup can see that payment on chain.
      const backup = d().backup;
      if (row.pi_status === "confirmed" && !row.backup_tx_hash && backup.status().enabled && now - row.pi_status_at_ms > BACKUP_CONFIRM_MS) {
        if (backup.status().consensus) {
          let found: ChainTx | null = null;
          if (row.verified_tx_hash) found = await backup.getTransaction(row.verified_tx_hash).catch(() => null);
          const good =
            found &&
            found.included &&
            found.recipient === compactAddress(row.recipient) &&
            found.valueLuna >= BigInt(row.amount_luna) &&
            normalizeIntentMemo(found.memo ?? "") === row.memo;
          if (good && found) {
            patchRow(row.intent_id, {
              backup_tx_hash: found.hash,
              backup_value_luna: found.valueLuna.toString(),
              backup_seen_at_ms: now,
            });
          } else {
            once(row, "backup_missing", () =>
              issue(
                "confirmed payment not found on chain by backup",
                `${summary(row)}\nMain says tx ${row.verified_tx_hash ?? "(none)"}${found ? `\nBackup sees: ${nim(found.valueLuna)} to ${shortWallet(found.recipient)}, memo ${found.memo ?? "(none)"}` : ""}`,
                "Possible false confirmation. Check the transaction before trusting it."
              )
            );
          }
          row = getRow(row.intent_id)!;
        }
      }

      maybeResolve(row);
    } catch (e) {
      console.error("[payment-monitor] sweep", row.intent_id, e);
    }
  }
}

// ---- Health ---------------------------------------------------------------------------------

type HealthKey = "service" | "rpc" | "rpc_behind" | "backup";
const activeHealth = new Map<HealthKey, string>();
const failStreak = new Map<HealthKey, number>();

const HEALTH_TITLES: Record<HealthKey, string> = {
  service: "payment-intent service unreachable",
  rpc: "main RPC node unreachable",
  rpc_behind: "main RPC node is behind the chain",
  backup: "backup monitor (light client) down",
};

function healthState(key: HealthKey, bad: boolean, detail: string, streakNeeded = 2): void {
  if (bad) {
    const n = (failStreak.get(key) ?? 0) + 1;
    failStreak.set(key, n);
    if (n >= streakNeeded && !activeHealth.has(key)) {
      activeHealth.set(key, detail);
      issue(HEALTH_TITLES[key], detail, key === "backup" ? "Main path still runs; no second check until this recovers." : "Payments may not confirm until this recovers.");
    }
  } else {
    failStreak.set(key, 0);
    if (activeHealth.has(key)) {
      activeHealth.delete(key);
      paymentAlert("recovery", `🟢 Recovered: ${HEALTH_TITLES[key]}`);
    }
  }
}

let lastRpcHeight: number | null = null;
let lastRpcError: string | null = null;

/** One health pass. Exported for tests. */
export async function checkPaymentMonitorHealth(): Promise<void> {
  const deps0 = d();
  try {
    const s = await deps0.probeService();
    if (s.configured) healthState("service", !s.ok, s.error ?? "health check failed");
  } catch (e) {
    healthState("service", true, e instanceof Error ? e.message : String(e));
  }

  let rpcH: number | null = null;
  try {
    rpcH = await deps0.rpcHeight();
    lastRpcHeight = rpcH;
    lastRpcError = null;
    healthState("rpc", false, "");
  } catch (e) {
    lastRpcError = e instanceof Error ? e.message : String(e);
    healthState("rpc", true, `${defaultRpcUrl() ?? "RPC"}: ${lastRpcError}`);
  }

  const b = deps0.backup.status();
  if (b.enabled) {
    const now = deps0.now();
    const since = b.lastConsensusAtMs ?? b.startedAtMs ?? now;
    const down = (!b.consensus || now - since > BACKUP_DOWN_MS) && now - (b.startedAtMs ?? now) > BACKUP_DOWN_MS;
    healthState("backup", down, b.error ?? (b.consensus ? "no new blocks" : "no consensus with the network"), 1);
    if (rpcH != null && b.consensus && b.headHeight != null) {
      const behind = b.headHeight - rpcH;
      healthState("rpc_behind", behind > RPC_BEHIND_BLOCKS, `RPC at #${rpcH}, network at #${b.headHeight} (${behind} blocks behind)`);
    }
  }
}

// ---- Scan (catch-up for anything the live listener missed) ----------------------------------

/** Exported for tests. */
export async function scanBackupHistory(): Promise<void> {
  const backup = d().backup;
  if (!backup.status().consensus) return;
  for (const addr of backup.watched()) {
    try {
      const txs = await backup.history(addr, SCAN_LIMIT);
      for (const tx of txs) handleBackupTransaction(tx, "scan");
    } catch (e) {
      console.warn("[payment-monitor] scan", e instanceof Error ? e.message : e);
    }
  }
}

// ---- Lifecycle ------------------------------------------------------------------------------

const timers: Array<ReturnType<typeof setInterval>> = [];
let started = false;

function envAddresses(): string[] {
  return [
    process.env.PAYMENT_MONITOR_ADDRESSES ?? "",
    process.env.PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS ?? "",
    process.env.PAYMENT_INTENT_GOLD_ROOM_RECIPIENT_ADDRESS ?? "",
  ]
    .join(",")
    .split(",")
    .map((s) => compactAddress(s))
    .filter(Boolean);
}

export function startPaymentMonitor(): void {
  if (started) return;
  if (!isPaymentIntentClientConfigured()) {
    console.log("[payment-monitor] payment-intent service not configured; monitor off");
    return;
  }
  started = true;
  monitorStartedAtMs = d().now();
  attachPaymentMonitorObserver();

  const backup = d().backup;
  const recent = db()
    .prepare(`SELECT DISTINCT recipient FROM payment_monitor_intents WHERE created_at_ms > ?`)
    .all(d().now() - 30 * 24 * 3_600_000) as Array<{ recipient: string }>;
  backup.watch([...envAddresses(), ...recent.map((r) => r.recipient)]);
  backup.onTransaction((tx) => handleBackupTransaction(tx, "live"));
  backup.start();

  const every = (ms: number, fn: () => Promise<void>) => {
    let busy = false;
    const t = setInterval(() => {
      if (busy) return;
      busy = true;
      const started = performance.now();
      const work = fn();
      reportSlowWork("payment monitor " + fn.name + " synchronous start", started);
      void work
        .catch((e) => console.error("[payment-monitor]", e))
        .finally(() => (busy = false));
    }, ms);
    t.unref?.();
    timers.push(t);
  };
  every(SWEEP_MS, sweepPaymentMonitor);
  every(HEALTH_MS, checkPaymentMonitorHealth);
  every(SCAN_MS, scanBackupHistory);

  const hello = setTimeout(() => {
    void checkPaymentMonitorHealth().finally(() => {
      const b = backup.status();
      paymentAlert(
        "event",
        `💳 Payment monitor running\nMain: ${activeHealth.has("service") ? "service DOWN" : "service ok"}, RPC ${lastRpcError ? `DOWN (${lastRpcError})` : `#${lastRpcHeight ?? "?"}`}\nBackup: ${
          !b.enabled ? "off" : b.consensus ? `synced #${b.headHeight ?? "?"}` : "syncing"
        }, watching ${b.watching} wallet(s)\nAlerts: ${paymentAlertLevel() === "all" ? "every payment (hypercare)" : "issues only"}`
      );
    });
  }, 90_000);
  hello.unref?.();
  console.log(
    `[payment-monitor] started (alerts ${paymentAlertsEnabled() ? paymentAlertLevel() : "off"}, backup ${backup.status().enabled ? "on" : "off"})`
  );
}

export function attachPaymentMonitorObserver(): void {
  setPaymentIntentObserver(paymentMonitorObserver());
}

/** The observer the monitor installs on the Payment Intent client (exported for tests). */
export function paymentMonitorObserver(): PaymentIntentObserver {
  return {
    intent: (intent, via) => {
      try {
        observeIntent(intent, via);
      } catch (e) {
        console.error("[payment-monitor] observe", e);
      }
    },
    createFailed: (featureKind, error, status) => onCreateFailed(featureKind, error, status),
    callFailed: (op, intentId, error, status) => onCallFailed(op, intentId, error, status),
  };
}

export type PaymentMonitorSnapshot = {
  alerts: { enabled: boolean; level: "all" | "issues" };
  activeIssues: Array<{ key: string; title: string; detail: string }>;
  rpc: { url: string | null; height: number | null; error: string | null };
  backup: ReturnType<ChainBackup["status"]>;
  open: number;
  recent: Array<{
    intentId: string;
    what: string;
    amount: string;
    status: string;
    outcome: string | null;
    backupSeen: boolean;
    createdAt: string;
  }>;
};

export function paymentMonitorSnapshot(): PaymentMonitorSnapshot {
  const rows = db()
    .prepare(`SELECT * FROM payment_monitor_intents ORDER BY created_at_ms DESC LIMIT 25`)
    .all() as Row[];
  const open = db().prepare(`SELECT COUNT(*) AS n FROM payment_monitor_intents WHERE resolved = 0`).get() as { n: number };
  return {
    alerts: { enabled: paymentAlertsEnabled(), level: paymentAlertLevel() },
    activeIssues: [...activeHealth.entries()].map(([key, detail]) => ({ key, title: HEALTH_TITLES[key], detail })),
    rpc: { url: defaultRpcUrl(), height: lastRpcHeight, error: lastRpcError },
    backup: d().backup.status(),
    open: open.n,
    recent: rows.map((r) => ({
      intentId: r.intent_id,
      what: what(r),
      amount: nim(r.amount_luna),
      status: r.pi_status,
      outcome: r.outcome,
      backupSeen: Boolean(r.backup_tx_hash),
      createdAt: new Date(r.created_at_ms).toISOString(),
    })),
  };
}

/** Send a test message regardless of level (admin button). */
export function sendPaymentMonitorTestAlert(): boolean {
  return paymentAlert("issue", "🧪 Payment monitor test alert. If you can read this, payment alerts reach this chat.");
}

/** Test-only. */
export function _resetPaymentMonitorForTests(next: Partial<Deps> | null = null): void {
  for (const t of timers) clearInterval(t);
  timers.length = 0;
  started = false;
  tablesReady = false;
  activeHealth.clear();
  failStreak.clear();
  cooldowns.clear();
  fulfilment.clear();
  lastRpcHeight = null;
  lastRpcError = null;
  monitorStartedAtMs = 0;
  deps = next ? { ...defaultDepsForTests(), ...next } : null;
}

function defaultDepsForTests(): Deps {
  return {
    now: () => Date.now(),
    startedDelayMs: 0,
    getIntent: async () => ({ ok: false, error: "not_mocked" }),
    checkIntent: async () => ({ ok: false, error: "not_mocked" }),
    probeService: async () => ({ configured: false, ok: true }),
    rpcHeight: async () => null,
    backup: new DisabledChainBackup(),
  };
}
