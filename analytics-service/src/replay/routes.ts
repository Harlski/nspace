import { Router, type Response } from "express";
import { isUtcDayString } from "../statsV2.js";
import {
  getRoomHeat,
  getSessionReplay,
  listReplayRooms,
  listReplaySessions,
  MAX_RANGE_DAYS,
  SESSION_SORTS,
  SNAG_FILTERS,
  type SessionSort,
  type SnagFilter,
} from "./replayIndex.js";

function dayRange(q: { from?: unknown; to?: unknown }, res: Response): { from: string; to: string } | null {
  const { from, to } = q;
  if (!isUtcDayString(from) || !isUtcDayString(to) || from > to) {
    res.status(400).json({ error: "from and to must be YYYY-MM-DD, from <= to" });
    return null;
  }
  if (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) >= MAX_RANGE_DAYS * 86_400_000) {
    res.status(400).json({ error: `range must be within ${MAX_RANGE_DAYS} days` });
    return null;
  }
  return { from, to };
}

function text(v: unknown, max: number): string | undefined {
  const t = typeof v === "string" ? v.trim() : "";
  return t && t.length <= max ? t : undefined;
}

function whole(v: unknown, fallback: number, min: number, max: number): number {
  const n = Number(v);
  return v === undefined || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, Math.floor(n)));
}

/** `/v1/replay/*`: visits, one visit's playback, rooms and their tile heat. */
export function replayRouter(): Router {
  const r = Router();
  const handle = (name: string, res: Response, run: () => Promise<void>): void => {
    run().catch((err: unknown) => {
      console.error(`[analytics-service] replay ${name}`, err);
      if (!res.headersSent) res.status(500).json({ error: "internal" });
    });
  };

  r.get("/sessions", (req, res) =>
    handle("sessions", res, async () => {
      const range = dayRange(req.query, res);
      if (!range) return;
      const sort = String(req.query.sort ?? "recent") as SessionSort;
      const snag = String(req.query.snag ?? "") as SnagFilter;
      res.json(
        await listReplaySessions({
          ...range,
          address: text(req.query.address, 120),
          roomId: text(req.query.room, 120),
          device: text(req.query.device, 20),
          minMs: whole(req.query.minMs, 0, 0, 86_400_000),
          includeIdle: req.query.idle === "1",
          snag: SNAG_FILTERS.includes(snag) ? snag : undefined,
          sort: SESSION_SORTS.includes(sort) ? sort : "recent",
          offset: whole(req.query.offset, 0, 0, 1_000_000),
          limit: whole(req.query.limit, 50, 1, 200),
        })
      );
    })
  );

  r.get("/rooms", (req, res) =>
    handle("rooms", res, async () => {
      const range = dayRange(req.query, res);
      if (range) res.json({ rooms: await listReplayRooms(range.from, range.to) });
    })
  );

  r.get("/heat", (req, res) =>
    handle("heat", res, async () => {
      const range = dayRange(req.query, res);
      if (!range) return;
      const roomId = text(req.query.room, 120);
      if (!roomId) {
        res.status(400).json({ error: "room required" });
        return;
      }
      res.json(await getRoomHeat(roomId, range.from, range.to));
    })
  );

  r.get("/session/:id", (req, res) =>
    handle("session", res, async () => {
      const id = req.params.id;
      const day = req.query.day;
      if (!/^[\w-]{1,64}$/.test(id) || (day !== undefined && !isUtcDayString(day))) {
        res.status(400).json({ error: "bad session" });
        return;
      }
      const replay = await getSessionReplay(id, day as string | undefined);
      if (!replay) {
        res.status(404).json({ error: "not_found" });
        return;
      }
      // Two JSON lines: the small half names the player and rooms, so the game server can add
      // display names to it and pass the big half on without parsing it on the game thread.
      const { session, rooms, truncated, ...playback } = replay;
      res.type("application/x-ndjson");
      res.write(`${JSON.stringify({ session, rooms, truncated })}\n`);
      res.end(JSON.stringify(playback));
    })
  );

  return r;
}
