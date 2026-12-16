/**
 * Cosmetic Unlock checkout steps: create a Payment Intent → pay it in Nimiq Pay / Hub → wait
 * for the server to confirm it on chain and grant the Entitlement.
 *
 * Confirmation resolves on whichever comes first: our sync poll, or the server's
 * `cosmeticUnlockGranted` message (relayed as a window event by main.ts), since the server
 * also watches the intent in the background.
 */
import {
  createUnlockIntent,
  syncUnlockPayment,
  type UnlockIntentWire,
  type UnlockPhonePayWire,
} from "./api.js";
import {
  isPaymentIntentUserCancel,
  paymentIntentOpeningStatus,
  sendPaymentIntentCheckout,
} from "../pay/sendPaymentIntent.js";

/** Window event main.ts fires for a `cosmeticUnlockGranted` server message. */
export const COSMETIC_GRANTED_EVENT = "nspace:cosmetic-unlock-granted";
export type CosmeticGrantedDetail = { cosmeticSku: string; displayName: string; presetId: string };

export type CosmeticUnlockFailure = {
  ok: false;
  reason: "cancelled" | "timeout" | "error";
  message: string;
};

export type CosmeticUnlockCheckoutResult = { ok: true } | CosmeticUnlockFailure;

const ERROR_TEXT: Record<string, string> = {
  not_signed_in: "Sign in to buy.",
  shop_closed: "The shop is closed right now.",
  already_owned: "You already own this.",
  achievement_only: "This one is earned through Achievements.",
  not_published: "This item isn't for sale right now.",
  payment_intent_not_configured: "Payments aren't set up on this server.",
};

/** Step 1: ask the server for a Payment Intent for this item. */
export async function createCosmeticUnlockIntent(
  cosmeticSku: string
): Promise<
  { ok: true; intent: UnlockIntentWire; phonePay: UnlockPhonePayWire | null } | CosmeticUnlockFailure
> {
  try {
    const created = await createUnlockIntent(cosmeticSku);
    return { ok: true, intent: created.intent, phonePay: created.phonePay ?? null };
  } catch (e) {
    const code = String((e as Error)?.message ?? e);
    return { ok: false, reason: "error", message: ERROR_TEXT[code] ?? `Couldn't start checkout (${code}).` };
  }
}

/** Step 2: hand the intent to the wallet; resolves once the payment was sent. */
export async function payCosmeticUnlockIntent(
  intent: UnlockIntentWire
): Promise<{ ok: true } | CosmeticUnlockFailure> {
  try {
    await sendPaymentIntentCheckout(intent);
    return { ok: true };
  } catch (e) {
    if (isPaymentIntentUserCancel(e)) {
      return { ok: false, reason: "cancelled", message: "Payment cancelled." };
    }
    const err = String((e as Error)?.message ?? e);
    if (err === "missing_memo" || err === "missing_recipient" || err === "invalid_amount") {
      return { ok: false, reason: "error", message: "Could not open payment (invalid intent)." };
    }
    return { ok: false, reason: "error", message: "Could not open the wallet. Try again." };
  }
}

/**
 * Step 3: wait until the server has confirmed the payment and granted the item. Polls sync every
 * `intervalMs` and listens for the server push; gives up after `timeoutMs` (the server keeps
 * watching, so "Check again" later still works).
 */
export function waitForCosmeticUnlock(
  intentId: string,
  cosmeticSku: string,
  opts: { timeoutMs?: number; intervalMs?: number; signal?: AbortSignal } = {}
): Promise<CosmeticUnlockCheckoutResult> {
  const timeoutMs = opts.timeoutMs ?? 180_000;
  const intervalMs = opts.intervalMs ?? 3_000;
  return new Promise((resolve) => {
    let done = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = (r: CosmeticUnlockCheckoutResult): void => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener(COSMETIC_GRANTED_EVENT, onPush as EventListener);
      opts.signal?.removeEventListener("abort", onAbort);
      resolve(r);
    };
    const onPush = (e: CustomEvent<CosmeticGrantedDetail>): void => {
      if (e.detail?.cosmeticSku?.toLowerCase() === cosmeticSku.toLowerCase()) finish({ ok: true });
    };
    const onAbort = (): void =>
      finish({ ok: false, reason: "cancelled", message: "Stopped waiting." });
    window.addEventListener(COSMETIC_GRANTED_EVENT, onPush as EventListener);
    opts.signal?.addEventListener("abort", onAbort);
    const deadline = Date.now() + timeoutMs;
    const poll = async (): Promise<void> => {
      if (done) return;
      try {
        const synced = await syncUnlockPayment(intentId, cosmeticSku);
        if (synced.granted || synced.ok) return finish({ ok: true });
      } catch (e) {
        const code = String((e as Error)?.message ?? e);
        // Hard refusals will never turn into a grant: stop instead of spinning.
        if (/payer_mismatch|sku_mismatch|unknown_intent|amount_mismatch|payment_expired|payment_failed/.test(code)) {
          return finish({
            ok: false,
            reason: "error",
            message: code.includes("expired")
              ? "This payment request expired before it was paid."
              : "The payment couldn't be matched to this item. Nothing was unlocked.",
          });
        }
      }
      if (done) return;
      if (Date.now() >= deadline) {
        return finish({
          ok: false,
          reason: "timeout",
          message: "It will unlock as soon as the network confirms it, even if you close this.",
        });
      }
      timer = setTimeout(() => void poll(), intervalMs);
    };
    timer = setTimeout(() => void poll(), Math.min(intervalMs, 1500));
  });
}

/** One-call checkout (kept for callers that only need status text). */
export async function runCosmeticUnlockCheckout(
  cosmeticSku: string,
  onStatus?: (message: string) => void
): Promise<CosmeticUnlockCheckoutResult> {
  const created = await createCosmeticUnlockIntent(cosmeticSku);
  if (!created.ok) return created;
  onStatus?.(paymentIntentOpeningStatus());
  const paid = await payCosmeticUnlockIntent(created.intent);
  if (!paid.ok) return paid;
  onStatus?.("Confirming payment…");
  return waitForCosmeticUnlock(created.intent.intentId, cosmeticSku);
}
