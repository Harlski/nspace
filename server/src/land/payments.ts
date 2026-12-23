/** How land gets paid for: the Payment Intent service, or a stand-in for trying the map locally. */
import {
  checkPaymentIntent,
  createLandIntent,
  getPaymentIntent,
  isPaymentIntentClientConfigured,
} from "../paymentIntentClient.js";
import {
  notePaymentIntentLabel,
  registerPaymentFulfilment,
  reportPaymentFulfilment,
} from "../paymentMonitor.js";
import { resolvePublicBaseUrl } from "../publicBaseUrl.js";
import { landTestPayments } from "./config.js";
import type { LandOrder } from "./store.js";

export type LandCheckout = { intentId: string; recipient: string; memo: string; expiresAt: number };
export type LandPaymentStatus = "paid" | "pending" | "failed";

export type LandPayments = {
  /** Stand-in payments: no wallet, no NIM. */
  readonly test: boolean;
  open(order: LandOrder): Promise<LandCheckout | { error: string }>;
  /** Asks the chain. "pending" also when nobody could be reached. */
  status(order: LandOrder): Promise<LandPaymentStatus>;
  /** Tell the payment monitor whether the buyer got what they paid for. */
  report(order: LandOrder, ok: boolean, reason?: string): void;
  /** `check` is called with an intent id when the monitor sees a payment first. */
  onSeen(check: (intentId: string) => Promise<void>): void;
  payTest?(intentId: string): void;
};

const KIND = "nspace.land.grant";
const checks: Array<(intentId: string) => Promise<void>> = [];

const intentPayments: LandPayments = {
  test: false,
  async open(order) {
    if (!isPaymentIntentClientConfigured()) return { error: "payment_intent_not_configured" };
    const r = await createLandIntent({
      payerWallet: order.owner,
      orderId: order.id,
      tiles: order.tiles,
      amountLuna: BigInt(order.amountLuna),
    });
    if (!r.ok) return { error: r.error };
    const { intentId, recipient, memo, expiresAt } = r.intent;
    notePaymentIntentLabel(intentId, `Land: ${order.tiles} tiles`);
    return { intentId, recipient, memo, expiresAt: Date.parse(expiresAt) || order.holdUntil };
  },
  async status(order) {
    const got = await getPaymentIntent(order.intentId!);
    if (!got.ok) return "pending";
    let { intent } = got;
    if (intent.status !== "confirmed") {
      const checked = await checkPaymentIntent(order.intentId!);
      if (!checked.intent) return "pending";
      intent = checked.intent;
    }
    if (intent.status === "expired" || intent.status === "failed") return "failed";
    if (intent.status !== "confirmed") return "pending";
    const wallet = intent.payerWallet.replace(/\s+/g, "").toUpperCase();
    if (intent.featureKind !== KIND || wallet !== order.owner || intent.amountLuna !== order.amountLuna) {
      reportPaymentFulfilment(order.intentId!, false, "does_not_match_order");
      return "failed";
    }
    return "paid";
  },
  report: (order, ok, reason) =>
    reportPaymentFulfilment(
      order.intentId!,
      ok,
      reason,
      `Refund it, then mark it done: ${resolvePublicBaseUrl(process.env.NODE_ENV || "development")}/admin/land?order=${order.id}`
    ),
  onSeen: (check) => {
    checks.push(check);
    registerPaymentFulfilment(KIND, async (intentId) => {
      // Every room that sells land has its own orders. Only the one whose order this is reacts.
      for (const c of checks) await c(intentId);
    });
  },
};

/** Pays when told to, after a moment, like a real confirmation. Forgets everything on restart. */
export function testPayments(delayMs = 1500): LandPayments {
  const due = new Map<string, number>();
  return {
    test: true,
    open: async (order) => {
      due.set(order.id, Infinity);
      return { intentId: order.id, recipient: "TEST", memo: "TEST", expiresAt: order.holdUntil };
    },
    status: async (order) => {
      const at = due.get(order.id);
      return at === undefined ? "failed" : Date.now() >= at ? "paid" : "pending";
    },
    report: () => {},
    onSeen: () => {},
    payTest: (id) => {
      if (due.has(id)) due.set(id, Date.now() + delayMs);
    },
  };
}

export function landPayments(): LandPayments {
  if (!landTestPayments(isPaymentIntentClientConfigured())) return intentPayments;
  console.warn("[land] TEST PAYMENTS: land is handed out without any NIM being paid");
  return testPayments();
}
