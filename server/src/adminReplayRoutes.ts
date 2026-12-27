/**
 * Session replay for system admins: the page and thin proxies to the Analytics Service, which
 * does all Event Log reading (ADR 0016, ADR 0031). This side only adds names.
 */
import { gzip } from "node:zlib";
import type { Express, Request, RequestHandler, Response } from "express";
import { adminPlayerIdentity, resolveAdminPlayerTarget } from "./adminPlayerOps.js";
import { adminReplayPageHtml } from "./adminReplayPage.js";
import { fetchReplayBytes, isAnalyticsServiceClientConfigured } from "./analyticsServiceClient.js";
import { INVITE_LOBBY_PREFIX } from "./directInvite/config.js";
import { MATCH_PITCH_PREFIX } from "./worldcup/config.js";

type ReplayPlayer = { displayName: string; username: string | null; profilePath: string | null };

function playerFor(address: string): ReplayPlayer {
  if (address.startsWith("guest:")) {
    return { displayName: `Guest ${address.slice(-4)}`, username: null, profilePath: null };
  }
  const { displayName, username, profilePath } = adminPlayerIdentity(address);
  return { displayName, username, profilePath };
}

/** Rooms made for one match or party are not in the room list. `…*` is all of them together. */
function temporaryRoomName(id: string): string | null {
  const s = id.endsWith("*") ? "s" : "";
  if (id.startsWith(MATCH_PITCH_PREFIX)) return s ? "Soccer matches" : "Soccer match";
  if (id.startsWith(INVITE_LOBBY_PREFIX)) return `Play Space${s}`;
  return null;
}

/** Query names the Analytics Service takes; anything else is dropped here. */
const PASS_THROUGH = ["from", "to", "room", "device", "snag", "idle", "minMs", "sort", "offset", "limit", "day"];

function passThrough(req: Request): URLSearchParams {
  const out = new URLSearchParams();
  for (const key of PASS_THROUGH) {
    const v = req.query[key];
    if (typeof v === "string" && v !== "") out.set(key, v.slice(0, 200));
  }
  return out;
}

/** Zipping runs off the game thread. */
function sendJsonBytes(req: Request, res: Response, body: Buffer): void {
  res.set("Cache-Control", "no-store");
  res.vary("Accept-Encoding");
  res.type("application/json");
  if (body.length < 2048 || req.acceptsEncodings("gzip") !== "gzip") {
    res.send(body);
    return;
  }
  gzip(body, { level: 5 }, (err, zipped) => {
    if (!err) res.setHeader("Content-Encoding", "gzip");
    res.send(err ? body : zipped);
  });
}

export function registerAdminReplayRoutes(
  app: Express,
  deps: {
    requireSystemAdminWallet: RequestHandler;
    roomNames: () => Record<string, string>;
    connectedSessionIds: () => ReadonlySet<string>;
  }
): void {
  const { requireSystemAdminWallet, roomNames, connectedSessionIds } = deps;

  app.get("/admin/replay", (_req, res) => {
    res.type("html").send(adminReplayPageHtml());
  });

  /** The Analytics Service's answer, or null after an error was sent. */
  async function read(res: Response, path: string, query: URLSearchParams): Promise<Buffer | null> {
    if (isAnalyticsServiceClientConfigured()) {
      const r = await fetchReplayBytes(path, query);
      if (r.ok) return r.value;
      if (r.status === 400 || r.status === 404) {
        let error = "bad_request";
        try {
          error = String((JSON.parse(r.error) as { error?: unknown }).error ?? error);
        } catch {
          // An older Analytics Service answers unknown paths with an HTML page.
          if (r.status === 404) error = "not_found";
        }
        res.status(r.status).json({ error });
        return null;
      }
      console.error(`[admin/replay/${path.split("/")[0]}]`, r.error);
    }
    res.status(503).json({ error: "analytics_service_unavailable" });
    return null;
  }

  /** Express 4 does not catch what an async handler throws. */
  function handler(run: (req: Request, res: Response) => Promise<void>): RequestHandler {
    return (req, res) => {
      run(req, res).catch((err: unknown) => {
        console.error("[admin/replay]", err);
        if (!res.headersSent) res.status(502).json({ error: "bad_analytics_response" });
      });
    };
  }

  function nameRooms(ids: Iterable<string>): Record<string, string> {
    const all = roomNames();
    const out: Record<string, string> = {};
    for (const id of ids) {
      const name = all[id] ?? temporaryRoomName(id);
      if (name) out[id] = name;
    }
    return out;
  }

  app.get("/api/admin/replay/sessions", requireSystemAdminWallet, handler(async (req, res) => {
    const query = passThrough(req);
    const target = String(req.query.player ?? "").trim();
    if (target.startsWith("guest:")) query.set("address", target);
    else if (target) {
      const resolved = resolveAdminPlayerTarget(target);
      if (!resolved.ok) {
        res.status(404).json({ error: "player_not_found" });
        return;
      }
      query.set("address", resolved.wallet);
    }
    const bytes = await read(res, "sessions", query);
    if (!bytes) return;
    const list = JSON.parse(bytes.toString("utf8")) as {
      sessions: { lastSessionId: string; address: string; rooms: string[] }[];
    };
    const live = connectedSessionIds();
    res.set("Cache-Control", "no-store");
    res.json({
      ...list,
      sessions: list.sessions.map((s) => ({
        ...s,
        player: playerFor(s.address),
        live: live.has(s.lastSessionId),
      })),
      roomNames: nameRooms(new Set(list.sessions.flatMap((s) => s.rooms))),
    });
  }));

  app.get("/api/admin/replay/rooms", requireSystemAdminWallet, handler(async (req, res) => {
    const bytes = await read(res, "rooms", passThrough(req));
    if (!bytes) return;
    const { rooms } = JSON.parse(bytes.toString("utf8")) as { rooms: { roomId: string }[] };
    res.set("Cache-Control", "no-store");
    res.json({ rooms, roomNames: nameRooms(rooms.map((r) => r.roomId)) });
  }));

  app.get("/api/admin/replay/heat", requireSystemAdminWallet, handler(async (req, res) => {
    const bytes = await read(res, "heat", passThrough(req));
    if (bytes) sendJsonBytes(req, res, bytes);
  }));

  app.get("/api/admin/replay/session/:id", requireSystemAdminWallet, handler(async (req, res) => {
    const id = String(req.params.id ?? "");
    const bytes = await read(res, `session/${encodeURIComponent(id)}`, passThrough(req));
    if (!bytes) return;
    // Two JSON lines: names go on the small first one, the playback is passed on unparsed.
    const cut = bytes.indexOf(0x0a);
    const head = JSON.parse(bytes.toString("utf8", 0, cut)) as {
      session: { lastSessionId: string; address: string };
      rooms: { roomId: string }[];
    };
    const named = JSON.stringify({
      ...head,
      player: playerFor(head.session.address),
      live: connectedSessionIds().has(head.session.lastSessionId),
      roomNames: nameRooms(new Set(head.rooms.map((r) => r.roomId))),
    });
    sendJsonBytes(
      req,
      res,
      Buffer.concat([
        Buffer.from(`${named.slice(0, -1)},"playback":`),
        bytes.subarray(cut + 1),
        Buffer.from("}"),
      ])
    );
  }));
}
