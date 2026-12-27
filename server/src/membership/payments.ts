/** Paying for a membership: a Payment Intent per order, handed over once the chain confirms it. */
import { randomUUID } from "node:crypto";
import { maskWallet } from "../cosmeticFulfill.js";
import { usdToNimLuna } from "../cosmeticStore.js";
import { getNimUsdRate } from "../nimUsdRate.js";
import {
  checkPaymentIntent,
  createMembershipIntent,
  getPaymentIntent,
  isPaymentIntentClientConfigured,
} from "../paymentIntentClient.js";
import { notePaymentIntentLabel, reportPaymentFulfilment } from "../paymentMonitor.js";
import type { MembershipLevel } from "./levels.js";
import {
  closedOrderCount,
  failOrder,
  getOrder,
  grantOrder,
  pendingOrders,
  saveOrder,
  walletKey,
  type MembershipOrder,
} from "./store.js";

export const MEMBERSHIP_KIND = "nspace.membership";
const TEST_PREFIX = "test-";
const WATCH_MS = 6_000;
/** A payment sent just before the request ran out can still confirm. */
const GRACE_MS = 3 * 60_000;

/** Payment Intent service calls (swappable in tests). */
let pi = {
  isConfigured: isPaymentIntentClientConfigured,
  create: createMembershipIntent,
  get: getPaymentIntent,
  check: checkPaymentIntent,
};
export function _setMembershipPaymentsForTests(next: Partial<typeof pi>): void {
  pi = { ...pi, ...next };
}

/** Pretend payments, to try it without a wallet: never in production, only with no payment service. */
export function membershipTestPayments(): boolean {
  return (process.env.NODE_ENV || "development") !== "production" && !pi.isConfigured();
}

let onGranted: ((order: MembershipOrder) => void) | null = null;
export function setMembershipGrantedHandler(fn: typeof onGranted): void {
  onGranted = fn;
}

/** NIM (in luna) for an amount in US cents at the live rate, or null when no rate is known. */
export function lunaForCents(cents: number): bigint | null {
  const rate = getNimUsdRate();
  return rate ? usdToNimLuna(cents / 100, rate.usd) : null;
}

export type MembershipCheckout = { order: MembershipOrder; recipient: string; memo: string; test: boolean };

export async function openMembershipOrder(
  walletRaw: string,
  want: { cents: number; months: number; level: MembershipLevel }
): Promise<{ ok: true; checkout: MembershipCheckout } | { ok: false; error: string }> {
  const wallet = walletKey(walletRaw);
  const luna = lunaForCents(want.cents * want.months);
  if (!luna) return { ok: false, error: "no_rate" };
  const now = Date.now();
  const base = { wallet, ...want, amountLuna: luna.toString(), createdAt: now };
  if (membershipTestPayments()) {
    const order = saveOrder({ ...base, intentId: TEST_PREFIX + randomUUID(), expiresAt: now + 15 * 60_000 });
    return { ok: true, checkout: { order, recipient: "TEST", memo: "TEST", test: true } };
  }
  if (!pi.isConfigured()) return { ok: false, error: "payment_intent_not_configured" };
  const made = await pi.create({
    payerWallet: wallet,
    level: want.level,
    months: want.months,
    amountLuna: luna,
    idempotencyKey: `membership:${wallet}:${want.cents}:${want.months}:${luna}:${closedOrderCount(wallet)}`,
  });
  if (!made.ok) return { ok: false, error: made.error };
  const { intentId, recipient, memo, expiresAt } = made.intent;
  const order = saveOrder({ ...base, intentId, expiresAt: Date.parse(expiresAt) || now + 15 * 60_000 });
  notePaymentIntentLabel(intentId, `Membership: ${want.level}, ${want.months} mo`);
  watch(intentId);
  return { ok: true, checkout: { order, recipient, memo, test: false } };
}

/** What the phone page needs to pay one order. Public: the intent id is the capability, any wallet may pay. */
export async function membershipPayInfo(intentId: string) {
  const order = getOrder(intentId);
  if (!order || !pi.isConfigured()) return { ok: false as const, error: "unknown_intent" };
  const got = await pi.get(intentId);
  if (!got.ok) return { ok: false as const, error: got.error };
  return {
    ok: true as const,
    pay: {
      level: order.level,
      months: order.months,
      amountLuna: order.amountLuna,
      recipient: got.intent.recipient,
      memo: got.intent.memo,
      payerHint: maskWallet(order.wallet),
      status: order.status,
      expiresAt: new Date(order.expiresAt).toISOString(),
    },
  };
}

export type MembershipConfirm = { ok: true } | { ok: false; error: string; pending: boolean };

/** Ask the chain about one order and hand it over if it is paid. Safe to call any number of times. */
export async function confirmMembershipOrder(intentId: string, wallet?: string): Promise<MembershipConfirm> {
  const order = getOrder(intentId);
  if (!order || (wallet && walletKey(wallet) !== order.wallet)) return { ok: false, error: "unknown_intent", pending: false };
  if (order.status === "granted") {
    if (!intentId.startsWith(TEST_PREFIX)) reportPaymentFulfilment(intentId, true);
    return { ok: true };
  }
  if (intentId.startsWith(TEST_PREFIX)) return { ok: false, error: "payment_pending", pending: true };
  const got = await pi.get(intentId);
  if (!got.ok) return { ok: false, error: got.error, pending: true };
  let { intent } = got;
  if (intent.status !== "confirmed") {
    const checked = await pi.check(intentId);
    if (checked.intent) intent = checked.intent;
  }
  if (intent.status === "expired" || intent.status === "failed") {
    failOrder(intentId);
    return { ok: false, error: `payment_${intent.status}`, pending: false };
  }
  if (intent.status !== "confirmed") return { ok: false, error: "payment_pending", pending: true };
  if (
    intent.featureKind !== MEMBERSHIP_KIND ||
    walletKey(intent.payerWallet) !== order.wallet ||
    intent.amountLuna !== order.amountLuna
  ) {
    reportPaymentFulfilment(intentId, false, "does_not_match_order");
    failOrder(intentId);
    return { ok: false, error: "payment_mismatch", pending: false };
  }
  handOver(intentId, intent.verifiedTxHash ?? null);
  reportPaymentFulfilment(intentId, true);
  return { ok: true };
}

function handOver(intentId: string, txHash: string | null): void {
  if (!grantOrder(intentId, txHash)) return;
  try {
    onGranted?.(getOrder(intentId)!);
  } catch (e) {
    console.error("[membership] granted handler", e);
  }
}

/** Local stand-in for paying. */
export function payTestMembership(intentId: string, wallet: string): boolean {
  const order = getOrder(intentId);
  if (!membershipTestPayments() || !intentId.startsWith(TEST_PREFIX) || order?.wallet !== walletKey(wallet)) return false;
  handOver(intentId, null);
  return true;
}

/** Admin menu rehearsal (see `debug.ts`): an order that counts as paid at once. */
export function grantRehearsedMembership(
  wallet: string,
  want: { cents: number; months: number; level: MembershipLevel }
): void {
  const now = Date.now();
  const intentId = TEST_PREFIX + randomUUID();
  saveOrder({
    intentId,
    wallet: walletKey(wallet),
    ...want,
    amountLuna: (lunaForCents(want.cents * want.months) ?? 0n).toString(),
    createdAt: now,
    expiresAt: now,
  });
  handOver(intentId, null);
}

const watching = new Set<string>();

/** Keep asking until the order is settled, also when the player closed the game. */
function watch(intentId: string): void {
  if (watching.has(intentId)) return;
  watching.add(intentId);
  const again = (): void => {
    setTimeout(() => {
      const o = getOrder(intentId);
      if (!o || o.status !== "pending" || Date.now() > o.expiresAt + GRACE_MS) return void watching.delete(intentId);
      confirmMembershipOrder(intentId)
        .catch((e) => console.error("[membership] watch", e))
        .finally(again);
    }, WATCH_MS).unref();
  };
  again();
}

/** After a restart: pick up payments that were still on their way. */
export function resumeMembershipOrders(): void {
  if (!pi.isConfigured()) return;
  for (const o of pendingOrders(Date.now() - GRACE_MS)) watch(o.intentId);
}
