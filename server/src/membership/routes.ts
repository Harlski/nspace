/** What the client asks about membership: what you have, what it costs, and paying for it. */
import type { Express, Request, RequestHandler } from "express";
import { totalPointsForWallet } from "../achievementStore.js";
import { buildNimiqPaymentLink } from "../cosmeticDevPrice.js";
import { claimFreeItem } from "../cosmeticStore.js";
import { playerLevelFromPoints } from "../playerLevel.js";
import { formatLunaAsNimLabel } from "../advertiseConfig.js";
import { getEffectivePlayerDisplayNames } from "../playerProfileStore.js";
import { buildQrPayLoginDeepLink } from "../qrPayLogin.js";
import { countRoomsOwnedBy } from "../roomRegistry.js";
import { membershipOpenTo, roomLimitFor, visitsLeft } from "./access.js";
import {
  DEFAULT_CENTS,
  FREE_ROOMS,
  FREE_VISITS_PER_DAY,
  MAX_CENTS,
  MEMBERSHIP_LEVELS,
  MEMBERSHIP_PERKS,
  MIN_CENTS,
  MONTHS_CHOICES,
  parseOrder,
} from "./levels.js";
import { confirmMembershipOrder, lunaForCents, membershipPayInfo, openMembershipOrder, payTestMembership } from "./payments.js";
import { freeItemsOf, membershipOf, patronWallets, walletKey } from "./store.js";

/** The banner waits until someone has played a little. */
const NUDGE_FROM_PLAYER_LEVEL = 2;
const PATRONS_SHOWN = 500;

function overview(wallet: string, roomsWhenOff: number): Record<string, unknown> {
  const open = membershipOpenTo(wallet);
  const now = membershipOf(wallet);
  const perDollar = lunaForCents(100);
  const playerLevel = playerLevelFromPoints(totalPointsForWallet(wallet));
  return {
    open,
    /** For showing the badge by their own name. */
    you: { name: getEffectivePlayerDisplayNames([wallet])[0] ?? "", playerLevel },
    level: now?.level ?? null,
    endsAt: now?.endsAt ?? null,
    levelEndsAt: now?.levelEndsAt ?? null,
    visitsLeft: visitsLeft(wallet),
    rooms: { owned: countRoomsOwnedBy(walletKey(wallet)), limit: roomLimitFor(wallet, roomsWhenOff) },
    freeItems: freeItemsOf(wallet),
    free: { rooms: FREE_ROOMS, visitsPerDay: FREE_VISITS_PER_DAY },
    levels: MEMBERSHIP_LEVELS.map((id) => ({ id, ...MEMBERSHIP_PERKS[id] })),
    cents: { min: MIN_CENTS, max: MAX_CENTS, preset: DEFAULT_CENTS },
    months: MONTHS_CHOICES,
    /** For showing about how much NIM an amount is; the payment request has the exact price. */
    nimPerDollar: perDollar ? Number(perDollar) / 1e5 : null,
    nudge: open && !now && playerLevel >= NUDGE_FROM_PLAYER_LEVEL,
  };
}

export function registerMembershipRoutes(
  app: Express,
  deps: {
    requireJwt: RequestHandler;
    walletOf: (req: Request) => string | null;
    /** Rooms everyone may own while membership is off. */
    roomsWhenOff: number;
    publicBaseUrl: () => string;
  }
): void {
  const { requireJwt } = deps;
  /** The signed-in wallet; guests have none. */
  const walletOf = (req: Request): string | null => {
    const w = deps.walletOf(req);
    return w && !w.startsWith("guest:") ? w : null;
  };

  /** For the Patrons board, which guests and the login screen see too. */
  app.get("/api/membership/patrons", (_req, res) => {
    const wallets = patronWallets().slice(0, PATRONS_SHOWN);
    const names = getEffectivePlayerDisplayNames(wallets);
    res.json({ patrons: wallets.map((wallet, i) => ({ wallet, name: names[i] })) });
  });

  app.get("/api/membership/me", requireJwt, (req, res) => {
    const wallet = walletOf(req);
    if (!wallet) return void res.status(401).json({ error: "unauthorized" });
    res.json(overview(wallet, deps.roomsWhenOff));
  });

  app.post("/api/membership/intent", requireJwt, async (req, res) => {
    const wallet = walletOf(req);
    if (!wallet) return void res.status(401).json({ error: "unauthorized" });
    if (!membershipOpenTo(wallet)) return void res.status(403).json({ error: "membership_closed" });
    const want = parseOrder(req.body);
    if (!want) return void res.status(400).json({ error: "bad_amount" });
    try {
      const made = await openMembershipOrder(wallet, want);
      if (!made.ok) return void res.status(503).json({ error: made.error });
      const { order, recipient, memo, test } = made.checkout;
      const luna = BigInt(order.amountLuna);
      res.json({
        intentId: order.intentId,
        level: order.level,
        amountLuna: order.amountLuna,
        amountNimLabel: formatLunaAsNimLabel(luna),
        recipient,
        memo,
        expiresAt: order.expiresAt,
        test,
        requestLink: test ? null : buildNimiqPaymentLink(recipient, luna, memo),
        /** Opens the payment page in Nimiq Pay, for a player who is on their phone already. */
        payDeepLink: test
          ? null
          : buildQrPayLoginDeepLink(
              `${deps.publicBaseUrl().replace(/\/$/, "")}/pay/membership/${encodeURIComponent(order.intentId)}`
            ),
      });
    } catch (e) {
      console.error("[api/membership/intent]", e);
      res.status(500).json({ error: "internal" });
    }
  });

  /** For the phone page (no sign-in). */
  app.get("/api/membership/intent/:intentId/pay", async (req, res) => {
    try {
      const r = await membershipPayInfo(String(req.params.intentId ?? ""));
      if (!r.ok) return void res.status(r.error === "unknown_intent" ? 404 : 502).json({ error: r.error });
      res.json({ ...r.pay, amountNimLabel: formatLunaAsNimLabel(BigInt(r.pay.amountLuna)) });
    } catch (e) {
      console.error("[api/membership/intent/pay]", e);
      res.status(500).json({ error: "internal" });
    }
  });

  app.post("/api/membership/sync", requireJwt, async (req, res) => {
    const wallet = walletOf(req);
    if (!wallet) return void res.status(401).json({ error: "unauthorized" });
    try {
      const r = await confirmMembershipOrder(String(req.body?.intentId ?? ""), wallet);
      res.status(r.ok ? 200 : r.pending ? 202 : 400).json(r);
    } catch (e) {
      console.error("[api/membership/sync]", e);
      res.status(500).json({ error: "internal" });
    }
  });

  /** Local only: see `membershipTestPayments`. */
  app.post("/api/membership/pay-test", requireJwt, (req, res) => {
    const wallet = walletOf(req);
    const ok = wallet !== null && payTestMembership(String(req.body?.intentId ?? ""), wallet);
    res.status(ok ? 200 : 404).json({ ok });
  });

  app.post("/api/membership/claim-item", requireJwt, (req, res) => {
    const wallet = walletOf(req);
    if (!wallet) return void res.status(401).json({ error: "unauthorized" });
    const r = claimFreeItem(wallet, String(req.body?.cosmeticSku ?? ""));
    if (!r.ok) return void res.status(400).json({ error: r.error });
    res.json({ ok: true, freeItems: freeItemsOf(wallet) });
  });
}
