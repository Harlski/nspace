/** Moments for the admin replay page and its viewer. */
import type { Express, Request, RequestHandler } from "express";
import { playerChoices } from "../playerChoices.js";
import { changeMoment, dropMoment, getMoment, listMoments, saveMoment, type Moment } from "./moments.js";
import { handler, nameRooms, passThrough, playerFor, read } from "./routeTools.js";

type Idea = { kind: string; roomId: string; t0: number; t1: number; address?: string } & Record<string, unknown>;

export function registerMomentRoutes(
  app: Express,
  deps: {
    requireSystemAdminWallet: RequestHandler;
    roomNames: () => Record<string, string>;
    /** The admin who is asking. */
    actor: (req: Request) => string;
  }
): void {
  const { requireSystemAdminWallet: admin, roomNames, actor } = deps;
  const named = (m: Moment): object => ({
    ...m,
    byName: playerFor(m.by).displayName,
    ...(m.player ? { who: { ...playerFor(m.player), inVideos: playerChoices(m.player).inVideos } } : {}),
  });

  app.get("/api/admin/replay/moments", admin, (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ moments: [...listMoments()].sort((a, b) => b.madeAt - a.madeAt).map(named) });
  });

  app.get("/api/admin/replay/moments/:id", admin, (req, res) => {
    const moment = getMoment(String(req.params.id));
    res.set("Cache-Control", "no-store");
    if (moment) res.json(named(moment));
    else res.status(404).json({ error: "not_found" });
  });

  app.post("/api/admin/replay/moments", admin, handler(async (req, res) => {
    const all = roomNames();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const moment = await saveMoment(actor(req), body, (id) => nameRooms(all, [id])[id] ?? id);
    if (moment) res.json(named(moment));
    else res.status(400).json({ error: "title_and_times_required" });
  }));

  app.put("/api/admin/replay/moments/:id", admin, (req, res) => {
    const moment = changeMoment(String(req.params.id), (req.body ?? {}) as Record<string, unknown>);
    if (moment) res.json(named(moment));
    else res.status(404).json({ error: "not_found" });
  });

  app.delete("/api/admin/replay/moments/:id", admin, handler(async (req, res) => {
    await dropMoment(String(req.params.id));
    res.json({ ok: true });
  }));

  /** Times in the recordings that may be worth a look. */
  app.get("/api/admin/replay/moment-ideas", admin, handler(async (req, res) => {
    const bytes = await read(res, "moment-ideas", passThrough(req));
    if (!bytes) return;
    const found = JSON.parse(bytes.toString("utf8")) as { ideas: Idea[] };
    res.set("Cache-Control", "no-store");
    res.json({
      ...found,
      ideas: found.ideas.map((i) => ({ ...i, ...(i.address ? { who: playerFor(i.address) } : {}) })),
      roomNames: nameRooms(roomNames(), new Set(found.ideas.map((i) => i.roomId))),
    });
  }));
}
