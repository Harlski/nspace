/** How the Membership window pays: for real, or rehearsed from the Admin menu. */
import { sendPaymentIntentCheckout } from "../pay/sendPaymentIntent.js";
import {
  createMembershipOrder,
  grantRehearsal,
  membershipOrderDone,
  payMembershipTest,
  type MembershipOrder,
} from "./api.js";

export type MembershipPayments = {
  /** Nothing is paid; the window says so. */
  rehearsal?: true;
  create: (cents: number, months: number) => Promise<MembershipOrder>;
  /** Stand-in for paying, on a server without a payment service. */
  payTest: (intentId: string) => Promise<void>;
  checkout: (order: MembershipOrder) => Promise<unknown>;
  done: (intentId: string) => Promise<boolean>;
  /** The player pressed Cancel. */
  dropped?: () => void;
};

export const realPayments: MembershipPayments = {
  create: createMembershipOrder,
  payTest: payMembershipTest,
  checkout: sendPaymentIntentCheckout,
  done: membershipOrderDone,
};

export const REHEARSALS = {
  paid: "Goes through after 4 seconds",
  slow: "Goes through after 30 seconds",
  cancelled: "Cancelled in the wallet",
  expired: "Runs out of time",
  failed: "Wrong or failed payment",
  no_start: "Cannot be started",
  no_rate: "No NIM price",
  closed: "Membership switched off meanwhile",
} as const;
export type Rehearsal = keyof typeof REHEARSALS;

const START_ERRORS: Partial<Record<Rehearsal, string>> = {
  no_start: "payment_intent_not_configured",
  no_rate: "no_rate",
  closed: "membership_closed",
};
const ENDS: Partial<Record<Rehearsal, string>> = { expired: "payment_expired", failed: "payment_mismatch" };
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Goes on when the window is closed, as the server does with a real payment. */
export function rehearsePayments(how: Rehearsal, nimPerDollar: () => number | null): MembershipPayments {
  let timer = 0;
  let result: "waiting" | "paid" | "over" = "waiting";
  return {
    rehearsal: true,
    async create(cents, months) {
      await wait(500);
      if (START_ERRORS[how]) throw new Error(START_ERRORS[how]);
      window.clearTimeout(timer);
      result = "waiting";
      if (how !== "cancelled") {
        timer = window.setTimeout(
          () => {
            if (ENDS[how]) result = "over";
            else void grantRehearsal(cents, months).then(() => (result = "paid"), () => (result = "over"));
          },
          how === "slow" ? 30_000 : 4_000
        );
      }
      return {
        intentId: "rehearsal",
        amountLuna: "0",
        amountNimLabel: String(Math.round((cents * months * (nimPerDollar() ?? 0)) / 100)),
        recipient: "",
        memo: "",
        expiresAt: Date.now() + 60_000,
        test: false,
        requestLink: "Rehearsal: nothing to pay",
        payDeepLink: "#rehearsal",
      };
    },
    payTest: async () => {},
    async checkout() {
      await wait(1_500);
      if (how === "cancelled") throw new Error("cancelled");
    },
    async done() {
      if (result === "over") throw new Error(ENDS[how] ?? "payment_failed");
      return result === "paid";
    },
    dropped: () => window.clearTimeout(timer),
  };
}
