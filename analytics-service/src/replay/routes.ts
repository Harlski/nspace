import { Router, type Request, type Response } from "express";
import { isUtcDayString } from "../statsV2.js";
import { getSurroundings } from "./around.js";
import { getAutomationReview } from "./automation.js";
import { getManyDigests, getVisitDigest } from "./digest.js";
import { getFirstSteps, STOPS, type Stop } from "./firstSteps.js";
import { getMomentIdeas } from "./momentIdeas.js";
import { getRecordedSegment, listCoverage } from "./recording.js";
import { getTrace } from "./trace.js";
import {
  findVisitAt,
  getRoomHeat,
  getSessionReplay,
  listReplayRooms,
  listReplaySessions,
  MAX_RANGE_DAYS,
  SESSION_SORTS,
  SNAG_FILTERS,
  type SessionQuery,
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

function visitFilters(q: Request["query"]): Omit<SessionQuery, "from" | "to"> {
  const snag = String(q.snag ?? "") as SnagFilter;
  return {
    address: text(q.address, 120),
    roomId: text(q.room, 120),
    device: text(q.device, 20),
    minMs: whole(q.minMs, 0, 0, 86_400_000),
    includeIdle: q.idle === "1",
    snag: SNAG_FILTERS.includes(snag) ? snag : undefined,
  };
}

/** `/v1/replay/*`: visits, one visit's playback, rooms and their tile heat, new players, unusual miners. */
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
      res.json(
        await listReplaySessions({
          ...range,
          ...visitFilters(req.query),
          sort: SESSION_SORTS.includes(sort) ? sort : "recent",
          offset: whole(req.query.offset, 0, 0, 1_000_000),
          limit: whole(req.query.limit, 50, 1, 200),
        })
      );
    })
  );

  /** Many visits in a few lines each, for an AI service to read. */
  r.get("/digests", (req, res) =>
    handle("digests", res, async () => {
      const range = dayRange(req.query, res);
      if (range) res.json(await getManyDigests({ ...range, ...visitFilters(req.query), newOnly: req.query.new === "1" }));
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

  r.get("/automation", (req, res) =>
    handle("automation", res, async () => {
      const range = dayRange(req.query, res);
      if (range) res.json(await getAutomationReview(range.from, range.to, whole(req.query.minMined, 300, 50, 100_000)));
    })
  );

  r.get("/first-steps", (req, res) =>
    handle("first-steps", res, async () => {
      const range = dayRange(req.query, res);
      if (!range) return;
      const stop = STOPS.find((s) => s === req.query.stop) as Stop | undefined;
      res.json(await getFirstSteps(range.from, range.to, { device: text(req.query.device, 20), stop }));
    })
  );

  r.get("/moment-ideas", (req, res) =>
    handle("moment-ideas", res, async () => {
      const range = dayRange(req.query, res);
      if (range) res.json(await getMomentIdeas(range.from, range.to));
    })
  );

  r.get("/find", (req, res) =>
    handle("find", res, async () => {
      const address = text(req.query.address, 120);
      const at = Number(req.query.at);
      if (!address || !Number.isFinite(at) || at <= 0 || at > 8e15) {
        res.status(400).json({ error: "address and at required" });
        return;
      }
      const found = await findVisitAt(address, at);
      if (found) res.json(found);
      else res.status(404).json({ error: "not_found" });
    })
  );

  /** `/session/:id/…`: an id and maybe a day, checked. */
  const session = (name: string, path: string, run: (id: string, day: string | undefined, res: Response) => Promise<void>): void => {
    r.get(path, (req, res) =>
      handle(name, res, async () => {
        const id = String(req.params.id);
        const day = req.query.day;
        if (!/^[\w-]{1,64}$/.test(id) || (day !== undefined && !isUtcDayString(day))) {
          res.status(400).json({ error: "bad session" });
          return;
        }
        await run(id, day as string | undefined, res);
      })
    );
  };

  /**
   * Two JSON lines: the small first one names the players and rooms, so the game server can add
   * display names to it and pass the big second one on without parsing it on the game thread.
   */
  const send = (res: Response, head: object | null, body: () => object): void => {
    if (!head) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.type("application/x-ndjson");
    res.write(`${JSON.stringify(head)}\n`);
    res.end(JSON.stringify(body()));
  };

  session("session", "/session/:id", async (id, day, res) => {
    const replay = await getSessionReplay(id, day);
    if (!replay) return send(res, null, () => ({}));
    const { session: row, rooms, truncated, ...playback } = replay;
    const from = row.startedAt;
    const recorded = await listCoverage(from, Math.max(from, ...rooms.map((p) => p.t1)));
    send(res, { session: row, rooms, truncated }, () => ({
      ...playback,
      recorded: recorded.filter((c) => rooms.some((p) => p.roomId === c.roomId)),
    }));
  });

  session("around", "/session/:id/around", async (id, day, res) => {
    const around = await getSurroundings(id, day);
    if (!around) return send(res, null, () => ({}));
    const { players, ...rest } = around;
    send(res, { players: players.map((p) => p.address) }, () => ({
      ...rest,
      tracks: players.map(({ address: _address, ...track }) => track),
    }));
  });

  session("digest", "/session/:id/digest", async (id, day, res) => {
    const digest = await getVisitDigest(id, day);
    if (digest) res.json(digest);
    else res.status(404).json({ error: "not_found" });
  });

  session("trace", "/session/:id/trace", async (id, day, res) => {
    const trace = await getTrace(id, day);
    if (trace) res.json(trace);
    else res.status(404).json({ error: "not_found" });
  });

  r.get("/recordings", (req, res) =>
    handle("recordings", res, async () => {
      const range = dayRange(req.query, res);
      if (!range) return;
      const from = Date.parse(`${range.from}T00:00:00Z`);
      const to = Date.parse(`${range.to}T00:00:00Z`) + 86_400_000 - 1;
      res.json({ recordings: await listCoverage(from, to, text(req.query.room, 120)) });
    })
  );

  r.get("/recording", (req, res) =>
    handle("recording", res, async () => {
      const roomId = text(req.query.room, 120);
      const at = Number(req.query.at);
      const moment = text(req.query.moment, 20);
      if (!roomId || !Number.isFinite(at) || (moment && !/^[0-9a-f]{12}$/.test(moment))) {
        res.status(400).json({ error: "room and at required" });
        return;
      }
      const seg = await getRecordedSegment(roomId, at, moment);
      if (!seg) return send(res, null, () => ({}));
      const { tracks, roomId: room, t0, t1, ...rest } = seg;
      send(res, { roomId: room, t0, t1, players: tracks.map((p) => p.address) }, () => ({
        ...rest,
        tracks: tracks.map(({ address: _address, ...track }) => track),
      }));
    })
  );

  return r;
}
