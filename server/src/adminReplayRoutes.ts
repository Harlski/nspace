/**
 * Session replay for system admins: the page and thin proxies to the Analytics Service, which
 * does all Event Log reading (ADR 0016, ADR 0031). This side only adds names.
 */
import type { Express, RequestHandler } from "express";
import { adminReplayPageHtml } from "./adminReplayPage.js";
import {
  handler,
  namePlayers,
  nameRooms,
  passThrough,
  playerFor,
  read,
  sendJsonBytes,
  sendNamed,
  takePlayer,
} from "./replay/routeTools.js";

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

  /** The visit of a player at some moment, for links from elsewhere. */
  app.get("/api/admin/replay/find", requireSystemAdminWallet, handler(async (req, res) => {
    const query = passThrough(req);
    if (!takePlayer(req, res, query)) return;
    const bytes = await read(res, "find", query);
    if (bytes) sendJsonBytes(req, res, bytes);
  }));

  app.get("/api/admin/replay/sessions", requireSystemAdminWallet, handler(async (req, res) => {
    const query = passThrough(req);
    if (!takePlayer(req, res, query)) return;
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
      roomNames: nameRooms(roomNames(), new Set(list.sessions.flatMap((s) => s.rooms))),
    });
  }));

  app.get("/api/admin/replay/rooms", requireSystemAdminWallet, handler(async (req, res) => {
    const bytes = await read(res, "rooms", passThrough(req));
    if (!bytes) return;
    const { rooms } = JSON.parse(bytes.toString("utf8")) as { rooms: { roomId: string }[] };
    res.set("Cache-Control", "no-store");
    res.json({ rooms, roomNames: nameRooms(roomNames(), rooms.map((r) => r.roomId)) });
  }));

  app.get("/api/admin/replay/heat", requireSystemAdminWallet, handler(async (req, res) => {
    const bytes = await read(res, "heat", passThrough(req));
    if (bytes) sendJsonBytes(req, res, bytes);
  }));

  app.get("/api/admin/replay/session/:id", requireSystemAdminWallet, handler(async (req, res) => {
    const id = String(req.params.id ?? "");
    const bytes = await read(res, `session/${encodeURIComponent(id)}`, passThrough(req));
    if (!bytes) return;
    sendNamed(req, res, bytes, "playback", (head: { session: { lastSessionId: string; address: string }; rooms: { roomId: string }[] }) => ({
      ...head,
      player: playerFor(head.session.address),
      live: connectedSessionIds().has(head.session.lastSessionId),
      roomNames: nameRooms(roomNames(), new Set(head.rooms.map((r) => r.roomId))),
    }));
  }));

  /** Everybody else in the room during a visit, and when its gold blocks were Spent. */
  app.get("/api/admin/replay/session/:id/around", requireSystemAdminWallet, handler(async (req, res) => {
    const bytes = await read(res, `session/${encodeURIComponent(String(req.params.id ?? ""))}/around`, passThrough(req));
    if (bytes) sendNamed(req, res, bytes, "around", namePlayers);
  }));

  app.get("/api/admin/replay/session/:id/trace", requireSystemAdminWallet, handler(async (req, res) => {
    const bytes = await read(res, `session/${encodeURIComponent(String(req.params.id ?? ""))}/trace`, passThrough(req));
    if (bytes) sendJsonBytes(req, res, bytes);
  }));

  /** One stretch of a Room Recording. */
  app.get("/api/admin/replay/recording", requireSystemAdminWallet, handler(async (req, res) => {
    const bytes = await read(res, "recording", passThrough(req));
    if (bytes) sendNamed(req, res, bytes, "recording", namePlayers);
  }));

  app.get("/api/admin/replay/recordings", requireSystemAdminWallet, handler(async (req, res) => {
    const bytes = await read(res, "recordings", passThrough(req));
    if (!bytes) return;
    const { recordings } = JSON.parse(bytes.toString("utf8")) as { recordings: { roomId: string }[] };
    res.set("Cache-Control", "no-store");
    res.json({ recordings, roomNames: nameRooms(roomNames(), new Set(recordings.map((r) => r.roomId))) });
  }));
}
