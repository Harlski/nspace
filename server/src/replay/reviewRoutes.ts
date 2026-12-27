/** Automation Review, new players and saved filters for the admin replay page. */
import type { Express, Request, RequestHandler } from "express";
import { resolveAdminPlayerTarget } from "../adminPlayerOps.js";
import { listOpenMiningChallengeWallets } from "../miningChallenge.js";
import { isMiningBanned } from "../moderationStore.js";
import {
  dropFilter,
  reviewDecision,
  reviewLimits,
  savedFilters,
  saveFilter,
  setReviewDecision,
  setReviewLimits,
  type Decision,
} from "./reviewStore.js";
import { handler, nameRooms, passThrough, playerFor, read } from "./routeTools.js";

type Row = { address: string } & Record<string, unknown>;

const key = (wallet: string): string => wallet.replace(/\s+/g, "").toUpperCase();

/** A decision with the name of who took it. */
function named(d: Decision | null): object | null {
  return d && { ...d, byName: playerFor(d.by).displayName };
}

export function registerReviewRoutes(
  app: Express,
  deps: {
    requireSystemAdminWallet: RequestHandler;
    roomNames: () => Record<string, string>;
    /** The admin who is asking. */
    actor: (req: Request) => string;
  }
): void {
  const { requireSystemAdminWallet: admin, roomNames, actor } = deps;

  app.get("/api/admin/replay/automation", admin, handler(async (req, res) => {
    const query = passThrough(req);
    const limits = reviewLimits();
    if (limits.minMined !== undefined) query.set("minMined", String(limits.minMined));
    const bytes = await read(res, "automation", query);
    if (!bytes) return;
    const review = JSON.parse(bytes.toString("utf8")) as { players: Row[] };
    const open = new Set(listOpenMiningChallengeWallets().map(key));
    res.set("Cache-Control", "no-store");
    res.json({
      ...review,
      limits,
      players: review.players.map((p) => ({
        ...p,
        player: playerFor(p.address),
        restricted: isMiningBanned(p.address),
        challenged: open.has(key(p.address)),
        decision: named(reviewDecision(p.address)),
      })),
    });
  }));

  app.put("/api/admin/replay/automation/limits", admin, (req, res) => {
    res.json({ limits: setReviewLimits((req.body ?? {}) as Record<string, unknown>) });
  });

  app.put("/api/admin/replay/automation/decision", admin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.verdict !== null && body.verdict !== "person" && body.verdict !== "watch") {
      res.status(400).json({ error: "verdict_required" });
      return;
    }
    const target = resolveAdminPlayerTarget(String(body.player ?? ""));
    if (!target.ok) {
      res.status(404).json({ error: "player_not_found" });
      return;
    }
    res.json({ decision: named(setReviewDecision(target.wallet, actor(req), body.verdict, body.note)) });
  });

  app.get("/api/admin/replay/first-steps", admin, handler(async (req, res) => {
    const bytes = await read(res, "first-steps", passThrough(req));
    if (!bytes) return;
    const found = JSON.parse(bytes.toString("utf8")) as { visits: (Row & { rooms: string[] })[] };
    res.set("Cache-Control", "no-store");
    res.json({
      ...found,
      visits: found.visits.map((v) => ({ ...v, player: playerFor(v.address) })),
      roomNames: nameRooms(roomNames(), new Set(found.visits.flatMap((v) => v.rooms))),
    });
  }));

  app.get("/api/admin/replay/filters", admin, (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ filters: savedFilters() });
  });

  app.post("/api/admin/replay/filters", admin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const filter = saveFilter(actor(req), body.name, body.query);
    if (filter) res.json({ filter, filters: savedFilters() });
    else res.status(400).json({ error: "name_and_filter_required" });
  });

  app.delete("/api/admin/replay/filters/:id", admin, (req, res) => {
    dropFilter(String(req.params.id));
    res.json({ filters: savedFilters() });
  });
}
