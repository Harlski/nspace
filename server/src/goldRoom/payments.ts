/** How a gold room gets paid for: the Payment Intent service, or a stand-in for trying it locally. */
import {
  checkPaymentIntent,
  createGoldRoomIntent,
  getPaymentIntent,
  isPaymentIntentClientConfigured,
} from "../paymentIntentClient.js";
import { notePaymentIntentLabel, registerPaymentFulfilment, reportPaymentFulfilment } from "../paymentMonitor.js";
import { goldTestPayments } from "./config.js";
import type { GoldGift } from "./store.js";

export type GoldPayments = {
  /** Stand-in payments: no wallet, no NIM, and nothing is paid out either. */
  readonly test: boolean;
  open(gift: GoldGift): Promise<{ intentId: string; recipient: string; memo: string; expiresAt: number } | { error: string }>;
  /** Asks the chain. "pending" also when nobody could be reached. */
  status(gift: GoldGift): Promise<"paid" | "pending" | "failed">;
  /** Tell the payment monitor the donor got what they paid for. */
  delivered(gift: GoldGift): void;
  /** `check` is called with an intent id when the monitor sees a payment first. */
  onSeen(check: (intentId: string) => Promise<void>): void;
  payTest?(id: string): void;
};

const KIND = "nspace.gold_room.gift";

const intentPayments: GoldPayments = {
  test: false,
  async open(gift) {
    if (!isPaymentIntentClientConfigured()) return { error: "payment_intent_not_configured" };
    const r = await createGoldRoomIntent({
      payerWallet: gift.donor,
      giftId: gift.id,
      minutes: gift.minutes,
      amountLuna: BigInt(gift.amountLuna),
    });
    if (!r.ok) return { error: r.error };
    const { intentId, recipient, memo, expiresAt } = r.intent;
    notePaymentIntentLabel(intentId, `Gold room: ${gift.minutes} min`);
    return { intentId, recipient, memo, expiresAt: Date.parse(expiresAt) || gift.payUntil };
  },
  async status(gift) {
    const got = await getPaymentIntent(gift.intentId!);
    if (!got.ok) return "pending";
    let { intent } = got;
    if (intent.status !== "confirmed") {
      const checked = await checkPaymentIntent(gift.intentId!);
      if (!checked.intent) return "pending";
      intent = checked.intent;
    }
    if (intent.status === "expired" || intent.status === "failed") return "failed";
    if (intent.status !== "confirmed") return "pending";
    const wallet = intent.payerWallet.replace(/\s+/g, "").toUpperCase();
    if (intent.featureKind !== KIND || wallet !== gift.donor || intent.amountLuna !== gift.amountLuna) {
      reportPaymentFulfilment(gift.intentId!, false, "does_not_match_order");
      return "failed";
    }
    return "paid";
  },
  delivered: (gift) => reportPaymentFulfilment(gift.intentId!, true),
  onSeen: (check) => registerPaymentFulfilment(KIND, check),
};

/** Pays when told to, after a moment, like a real confirmation. Forgets everything on restart. */
export function testGoldPayments(delayMs = 1500): GoldPayments {
  const due = new Map<string, number>();
  return {
    test: true,
    open: async (gift) => {
      due.set(gift.id, Infinity);
      return { intentId: gift.id, recipient: "TEST", memo: "TEST", expiresAt: gift.payUntil };
    },
    status: async (gift) => {
      const at = due.get(gift.id);
      return at === undefined ? "failed" : Date.now() >= at ? "paid" : "pending";
    },
    delivered: () => {},
    onSeen: () => {},
    payTest: (id) => {
      if (due.has(id)) due.set(id, Date.now() + delayMs);
    },
  };
}

export function goldPayments(): GoldPayments {
  if (!goldTestPayments(isPaymentIntentClientConfigured())) return intentPayments;
  console.warn("[gold-room] TEST PAYMENTS: gifts cost nothing and mined gold is not paid out");
  return testGoldPayments();
}
