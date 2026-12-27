/**
 * Cosmetic Unlock payments: create a Payment Intent for one Catalog Entry, then grant the
 * Entitlement once the Payment Intent service confirms the NIM transaction on chain.
 *
 * Every intent we create is recorded with its wallet, sku and quoted amount
 * (`cosmeticUnlockIntents.ts`); confirmation only ever grants that binding. Two paths confirm:
 * the client's sync poll (fast feedback while the checkout is open) and a server-side watcher
 * that keeps checking pending intents until they expire, so a purchase still lands if the
 * player closes the checkout, reloads or the chain is slow. Whoever grants first notifies the
 * player via {@link setCosmeticUnlockGrantedHandler}.
 */
import {
  getCatalogEntry,
  grantEntitlementFromPurchase,
  validateUnlockIntent,
  type CatalogEntryPublic,
} from "./cosmeticStore.js";
import {
  checkPaymentIntent,
  createCosmeticUnlockIntent,
  getPaymentIntent,
  isPaymentIntentClientConfigured,
  type PublicPaymentIntent,
} from "./paymentIntentClient.js";
import { notePaymentIntentLabel, reportPaymentFulfilment } from "./paymentMonitor.js";
import {
  getUnlockIntent,
  listWatchableUnlockIntents,
  markUnlockIntent,
  recordUnlockIntent,
} from "./cosmeticUnlockIntents.js";

function normalizeWallet(v: string): string {
  return String(v || "").replace(/\s+/g, "").toUpperCase();
}

type PiResult = { ok: true; intent: PublicPaymentIntent } | { ok: false; error: string };

/** Payment Intent service calls (swappable in tests). */
let pi = {
  isConfigured: isPaymentIntentClientConfigured,
  create: createCosmeticUnlockIntent,
  get: getPaymentIntent as (id: string) => Promise<PiResult>,
  check: checkPaymentIntent as (id: string) => Promise<PiResult>,
};

/** Test-only: replace the Payment Intent service client. */
export function _setCosmeticPaymentIntentClientForTests(next: Partial<typeof pi> | null): void {
  pi = next
    ? { ...pi, ...next }
    : {
        isConfigured: isPaymentIntentClientConfigured,
        create: createCosmeticUnlockIntent,
        get: getPaymentIntent as (id: string) => Promise<PiResult>,
        check: checkPaymentIntent as (id: string) => Promise<PiResult>,
      };
}

export type CosmeticUnlockGranted = {
  wallet: string;
  cosmeticSku: string;
  intentId: string;
};

let onGranted: ((g: CosmeticUnlockGranted) => void) | null = null;

/** Called once per new Entitlement granted from a confirmed payment (sync or watcher). */
export function setCosmeticUnlockGrantedHandler(
  handler: ((g: CosmeticUnlockGranted) => void) | null
): void {
  onGranted = handler;
}

/** Fallback expiry when the service gives none (Payment Intents normally expire in ~15 min). */
const DEFAULT_INTENT_TTL_MS = 30 * 60_000;

export async function createCosmeticUnlockPaymentIntent(
  wallet: string,
  cosmeticSku: string
): Promise<
  | { ok: true; entry: CatalogEntryPublic; intent: PublicPaymentIntent }
  | { ok: false; error: string }
> {
  if (!pi.isConfigured()) {
    return { ok: false, error: "payment_intent_not_configured" };
  }
  const w = normalizeWallet(wallet);
  const validated = validateUnlockIntent(w, cosmeticSku);
  if (!validated.ok) return validated;

  const created = await pi.create({
    payerWallet: w,
    cosmeticSku: validated.entry.cosmeticSku,
    amountLuna: validated.amountLuna,
    // Amount in the key: a price change must not hand back an intent quoting the old price.
    idempotencyKey: `cosmetic:${validated.entry.cosmeticSku}:${w}:${validated.amountLuna}`,
  });
  if (!created.ok) return { ok: false, error: created.error };
  const parsedExpiry = Date.parse(created.intent.expiresAt);
  const bound = recordUnlockIntent({
    intentId: created.intent.intentId,
    wallet: w,
    cosmeticSku: validated.entry.cosmeticSku,
    amountLuna: validated.amountLuna,
    expiresAtMs: Number.isFinite(parsedExpiry) ? parsedExpiry : Date.now() + DEFAULT_INTENT_TTL_MS,
  });
  if (!bound.ok) return { ok: false, error: bound.error };
  notePaymentIntentLabel(created.intent.intentId, `Shaper: ${validated.entry.displayName}`);
  watchCosmeticUnlockIntent(created.intent.intentId);
  return { ok: true, entry: validated.entry, intent: created.intent };
}

export type CosmeticUnlockConfirm =
  | { ok: true; granted: boolean; cosmeticSku: string; txHash: string | null }
  | { ok: false; error: string; pending?: boolean };

/**
 * Check one recorded intent with the Payment Intent service and grant its Entitlement when
 * confirmed. `wallet` / `cosmeticSku` (from a client) must match the recorded binding.
 */
export async function confirmRecordedCosmeticUnlock(
  intentId: string,
  expect?: { wallet?: string; cosmeticSku?: string }
): Promise<CosmeticUnlockConfirm> {
  const id = String(intentId ?? "").trim();
  if (!id) return { ok: false, error: "invalid_request" };
  if (!pi.isConfigured()) return { ok: false, error: "payment_intent_not_configured" };
  const rec = getUnlockIntent(id);
  if (!rec) return { ok: false, error: "unknown_intent" };
  if (expect?.wallet && normalizeWallet(expect.wallet) !== rec.wallet) {
    return { ok: false, error: "payer_mismatch" };
  }
  if (expect?.cosmeticSku && expect.cosmeticSku.trim().toLowerCase() !== rec.cosmeticSku.toLowerCase()) {
    return { ok: false, error: "sku_mismatch" };
  }
  if (rec.status === "granted") {
    reportPaymentFulfilment(id, true);
    return { ok: true, granted: false, cosmeticSku: rec.cosmeticSku, txHash: rec.txHash };
  }
  if (rec.status === "failed") {
    // Stable codes for clients (the stored reason is free text from the service).
    const expired = /expired|ttl/i.test(rec.failureReason ?? "");
    return { ok: false, error: expired ? "payment_expired" : "payment_failed" };
  }

  const got = await pi.get(id);
  if (!got.ok) return { ok: false, error: got.error, pending: true };
  let intent = got.intent;
  if (intent.status !== "confirmed") {
    const checked = await pi.check(id);
    if (!checked.ok) {
      return {
        ok: false,
        error: checked.error,
        pending: intent.status === "pending" || intent.status === "created",
      };
    }
    intent = checked.intent;
  }
  if (intent.status === "expired" || intent.status === "failed") {
    markUnlockIntent(id, "failed", { failureReason: intent.failureReason ?? intent.status });
    return { ok: false, error: intent.status === "expired" ? "payment_expired" : "payment_failed" };
  }
  if (intent.status !== "confirmed") {
    return { ok: false, error: "payment_pending", pending: true };
  }
  // Paid on chain from here on: any refusal is a paid-but-not-delivered case for the monitor.
  const refuse = (error: string): CosmeticUnlockConfirm => {
    reportPaymentFulfilment(id, false, error);
    return { ok: false, error };
  };
  if (intent.featureKind !== "nspace.cosmetic.unlock") return refuse("wrong_feature_kind");
  if (normalizeWallet(intent.payerWallet) !== rec.wallet) return refuse("payer_mismatch");
  // The payment must match what was quoted when the intent was made (not today's price).
  if (intent.amountLuna !== rec.amountLuna) return refuse("amount_mismatch");
  if (!getCatalogEntry(rec.cosmeticSku)) return refuse("not_found");

  const txHash = intent.verifiedTxHash ?? null;
  const granted = grantEntitlementFromPurchase(rec.wallet, rec.cosmeticSku, {
    intentId: id,
    txHash: txHash ?? "",
  });
  if (!granted.ok) return refuse(granted.error);
  markUnlockIntent(id, "granted", { txHash });
  reportPaymentFulfilment(id, true);
  if (granted.granted) {
    try {
      onGranted?.({ wallet: rec.wallet, cosmeticSku: rec.cosmeticSku, intentId: id });
    } catch (e) {
      console.error("[cosmetic-unlock] granted handler", e);
    }
  }
  return { ok: true, granted: granted.granted, cosmeticSku: rec.cosmeticSku, txHash };
}

/** Client sync poll: the caller must be the payer and name the sku the intent was made for. */
export async function confirmCosmeticUnlockPaymentForSku(
  wallet: string,
  intentId: string,
  cosmeticSku: string
): Promise<CosmeticUnlockConfirm> {
  const w = normalizeWallet(wallet);
  const sku = String(cosmeticSku ?? "").trim().toLowerCase();
  if (!w || !sku) return { ok: false, error: "invalid_request" };
  return confirmRecordedCosmeticUnlock(intentId, { wallet: w, cosmeticSku: sku });
}

// ---- Server-side watcher ------------------------------------------------------------------

const WATCH_INTERVAL_MS = 6_000;
/** Keep checking a little past expiry: a tx sent just before expiry can confirm after it. */
const WATCH_GRACE_MS = 3 * 60_000;
const watching = new Map<string, ReturnType<typeof setTimeout>>();

/** Poll one recorded intent in the background until it is granted, failed or stale. */
export function watchCosmeticUnlockIntent(intentId: string): void {
  if (watching.has(intentId) || !pi.isConfigured()) return;
  const tick = async (): Promise<void> => {
    const rec = getUnlockIntent(intentId);
    if (!rec || rec.status !== "pending" || Date.now() > rec.expiresAtMs + WATCH_GRACE_MS) {
      watching.delete(intentId);
      return;
    }
    try {
      const r = await confirmRecordedCosmeticUnlock(intentId);
      if (!r.ok && !r.pending && getUnlockIntent(intentId)?.status === "pending") {
        // Confirmed on chain but not grantable (wrong amount / payer / item gone): stop and log.
        console.warn(`[cosmetic-unlock] ${intentId}: ${r.error}`);
        markUnlockIntent(intentId, "failed", { failureReason: r.error });
      }
      if (getUnlockIntent(intentId)?.status !== "pending") {
        watching.delete(intentId);
        return;
      }
    } catch (e) {
      console.error("[cosmetic-unlock] watch", e);
    }
    const t = setTimeout(() => void tick(), WATCH_INTERVAL_MS);
    t.unref?.();
    watching.set(intentId, t);
  };
  const t = setTimeout(() => void tick(), WATCH_INTERVAL_MS);
  t.unref?.();
  watching.set(intentId, t);
}

/** On boot: resume watching intents that were still pending when the server stopped. */
export function resumeCosmeticUnlockWatchers(nowMs = Date.now()): number {
  if (!pi.isConfigured()) return 0;
  const pending = listWatchableUnlockIntents(nowMs, WATCH_GRACE_MS);
  for (const rec of pending) watchCosmeticUnlockIntent(rec.intentId);
  return pending.length;
}

/** Test-only: stop all watchers. */
export function _stopCosmeticUnlockWatchersForTests(): void {
  for (const t of watching.values()) clearTimeout(t);
  watching.clear();
}

export type CosmeticUnlockPayInfo = {
  intentId: string;
  cosmeticSku: string;
  displayName: string;
  presetId: string;
  amountLuna: string;
  recipient: string;
  memo: string;
  /** First / last groups of the wallet the item unlocks for (any wallet may pay). */
  payerHint: string;
  /** Binding status: pending until the watcher grants (or the intent fails). */
  status: "pending" | "granted" | "failed";
  expiresAt: string;
};

export function maskWallet(w: string): string {
  const groups = normalizeWallet(w).match(/.{1,4}/g) ?? [];
  if (groups.length <= 3) return groups.join(" ");
  return `${groups.slice(0, 2).join(" ")} … ${groups[groups.length - 1]}`;
}

/**
 * What the phone checkout page needs to pay one recorded intent (public: the intent id is
 * the capability; any wallet may pay, the item unlocks for the bound wallet).
 */
export async function getCosmeticUnlockPayInfo(
  intentId: string
): Promise<{ ok: true; pay: CosmeticUnlockPayInfo } | { ok: false; error: string }> {
  const id = String(intentId ?? "").trim();
  if (!id) return { ok: false, error: "unknown_intent" };
  const rec = getUnlockIntent(id);
  if (!rec) return { ok: false, error: "unknown_intent" };
  if (!pi.isConfigured()) return { ok: false, error: "payment_intent_not_configured" };
  const got = await pi.get(id);
  if (!got.ok) return { ok: false, error: got.error };
  const entry = getCatalogEntry(rec.cosmeticSku);
  return {
    ok: true,
    pay: {
      intentId: id,
      cosmeticSku: rec.cosmeticSku,
      displayName: entry?.displayName ?? rec.cosmeticSku,
      presetId: entry?.presetId ?? "",
      amountLuna: rec.amountLuna,
      recipient: got.intent.recipient,
      memo: got.intent.memo,
      payerHint: maskWallet(rec.wallet),
      status: rec.status === "granted" ? "granted" : rec.status === "failed" ? "failed" : "pending",
      expiresAt: new Date(rec.expiresAtMs).toISOString(),
    },
  };
}
