import { loadCachedSession } from "../auth/session.js";
import { apiUrl } from "../net/apiBase.js";

export type MembershipLevel = "supporter" | "member" | "patron";

export type MembershipLevelInfo = {
  id: MembershipLevel;
  fromCents: number;
  rooms: number;
  discountPct: number;
  itemsPerMonth: number;
};

export type MembershipInfo = {
  /** On sale for this player. */
  open: boolean;
  you: { name: string; playerLevel: number };
  level: MembershipLevel | null;
  /** When everything paid for runs out (ms). */
  endsAt: number | null;
  /** When the current level does; a lower one that was paid for follows. */
  levelEndsAt: number | null;
  /** Trips left today from the Online menu; null for no limit. */
  visitsLeft: number | null;
  rooms: { owned: number; limit: number };
  freeItems: number;
  free: { rooms: number; visitsPerDay: number };
  levels: MembershipLevelInfo[];
  cents: { min: number; max: number; preset: number };
  months: number[];
  nimPerDollar: number | null;
  /** This player may see the banner. */
  nudge: boolean;
};

export type MembershipOrder = {
  intentId: string;
  amountLuna: string;
  amountNimLabel: string;
  recipient: string;
  memo: string;
  expiresAt: number;
  /** Local server without a payment service: nothing is paid. */
  test: boolean;
  requestLink: string | null;
  payDeepLink: string | null;
};

/** What the phone page pays; needs no sign-in. */
export type MembershipPayInfo = {
  level: MembershipLevel;
  months: number;
  amountLuna: string;
  amountNimLabel: string;
  recipient: string;
  memo: string;
  payerHint: string;
  status: "pending" | "granted" | "failed";
  expiresAt: string;
};

export async function fetchMembershipPayInfo(intentId: string): Promise<MembershipPayInfo> {
  const r = await fetch(apiUrl(`/api/membership/intent/${encodeURIComponent(intentId)}/pay`));
  const data = (await r.json().catch(() => ({}))) as MembershipPayInfo & { error?: string };
  if (!r.ok) throw new Error(data.error ?? `http_${r.status}`);
  return data;
}

async function call<T>(path: string, body?: unknown): Promise<{ status: number; data: T & { error?: string } }> {
  const token = loadCachedSession()?.token;
  if (!token) throw new Error("not_signed_in");
  const r = await fetch(apiUrl(`/api/membership/${path}`), {
    ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
  });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (r.status >= 400) throw new Error(data.error ?? `http_${r.status}`);
  return { status: r.status, data };
}

export const fetchMembership = async (): Promise<MembershipInfo> => (await call<MembershipInfo>("me")).data;

export const createMembershipOrder = async (cents: number, months: number): Promise<MembershipOrder> =>
  (await call<MembershipOrder>("intent", { cents, months })).data;

/** True once paid and active, false while it is still on its way; throws when it never will be. */
export const membershipOrderDone = async (intentId: string): Promise<boolean> =>
  (await call("sync", { intentId })).status === 200;

export const payMembershipTest = async (intentId: string): Promise<void> => void (await call("pay-test", { intentId }));

export const claimFreeItem = async (cosmeticSku: string): Promise<void> =>
  void (await call("claim-item", { cosmeticSku }));

// ---- Admin menu, not in production (server/src/membership/debug.ts) ------------------------

export type MembershipDebug = {
  mode: "off" | "admin" | "on";
  level: MembershipLevel | null;
  endsAt: number | null;
  freeItems: number;
  visitsUsed: number;
  visitsLeft: number | null;
};
export type MembershipDebugPatch = {
  level?: string | null;
  endsInMs?: number;
  freeItems?: number;
  visitsUsed?: number;
};

export const fetchMembershipDebug = async (): Promise<MembershipDebug> => (await call<MembershipDebug>("debug")).data;

export const patchMembershipDebug = async (patch: MembershipDebugPatch): Promise<void> => void (await call("debug", patch));

export const grantRehearsal = async (cents: number, months: number): Promise<void> =>
  void (await call("debug/grant", { cents, months }));
