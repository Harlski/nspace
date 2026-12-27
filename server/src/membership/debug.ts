/** Admin menu, Membership tab: put your own membership in any state. Never in production. */
import type { Express, Request, RequestHandler } from "express";
import { getMembershipModeSetting } from "../adminRuntimeSettingsStore.js";
import { isAdmin } from "../config.js";
import { visitsLeft } from "./access.js";
import { FREE_VISITS_PER_DAY, MEMBERSHIP_LEVELS, MONTH_MS, parseOrder, type MembershipLevel } from "./levels.js";
import { grantRehearsedMembership } from "./payments.js";
import { freeItemsOf, membershipOf, overwriteMembership, overwriteVisits, visitsUsedToday } from "./store.js";

export const membershipDebugAllowed = (): boolean => (process.env.NODE_ENV || "development") !== "production";

export type MembershipDebugPatch = {
  /** null: no membership. Set together with `endsInMs`. */
  level?: MembershipLevel | null;
  endsInMs?: number;
  freeItems?: number;
  visitsUsed?: number;
};

const count = (v: unknown, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;

export function parseDebugPatch(raw: unknown): MembershipDebugPatch | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: MembershipDebugPatch = {};
  if (o.level !== undefined) {
    if (o.level === null) out.level = null;
    else {
      if (!MEMBERSHIP_LEVELS.includes(o.level as MembershipLevel) || !count(o.endsInMs, 12 * MONTH_MS) || !o.endsInMs) return null;
      out.level = o.level as MembershipLevel;
      out.endsInMs = o.endsInMs;
    }
  }
  if (o.freeItems !== undefined) {
    if (!count(o.freeItems, 99)) return null;
    out.freeItems = o.freeItems;
  }
  if (o.visitsUsed !== undefined) {
    if (!count(o.visitsUsed, FREE_VISITS_PER_DAY)) return null;
    out.visitsUsed = o.visitsUsed;
  }
  return Object.keys(out).length ? out : null;
}

export function applyDebugPatch(wallet: string, p: MembershipDebugPatch): void {
  if (p.level !== undefined || p.freeItems !== undefined) {
    overwriteMembership(wallet, {
      ...(p.level === undefined ? {} : { time: p.level === null ? null : { level: p.level, ms: p.endsInMs! } }),
      ...(p.freeItems === undefined ? {} : { items: p.freeItems }),
    });
  }
  if (p.visitsUsed !== undefined) overwriteVisits(wallet, p.visitsUsed);
}

const state = (wallet: string): Record<string, unknown> => ({
  mode: getMembershipModeSetting(),
  level: membershipOf(wallet)?.level ?? null,
  endsAt: membershipOf(wallet)?.endsAt ?? null,
  freeItems: freeItemsOf(wallet),
  visitsUsed: visitsUsedToday(wallet),
  visitsLeft: visitsLeft(wallet),
});

export function registerMembershipDebugRoutes(
  app: Express,
  deps: {
    requireJwt: RequestHandler;
    walletOf: (req: Request) => string | null;
    onChanged: (wallet: string, paid: boolean) => void;
  }
): void {
  if (!membershipDebugAllowed()) return;
  const admin =
    (run: (wallet: string, body: unknown) => Record<string, unknown> | null): RequestHandler =>
    (req, res) => {
      const wallet = deps.walletOf(req);
      if (!wallet || !isAdmin(wallet)) return void res.status(403).json({ error: "forbidden" });
      const out = run(wallet, req.body);
      if (!out) return void res.status(400).json({ error: "bad_request" });
      res.json(out);
    };

  app.get("/api/membership/debug", deps.requireJwt, admin(state));
  app.post(
    "/api/membership/debug",
    deps.requireJwt,
    admin((wallet, body) => {
      const patch = parseDebugPatch(body);
      if (!patch) return null;
      applyDebugPatch(wallet, patch);
      deps.onChanged(wallet, false);
      return state(wallet);
    })
  );
  /** A rehearsed payment that went through: handed over like a real one. */
  app.post(
    "/api/membership/debug/grant",
    deps.requireJwt,
    admin((wallet, body) => {
      const want = parseOrder(body);
      if (!want) return null;
      grantRehearsedMembership(wallet, want);
      deps.onChanged(wallet, true);
      return state(wallet);
    })
  );
}
