/**
 * Shared by the admin replay routes: asks the Analytics Service, which does all Event Log reading
 * (ADR 0016, ADR 0031), and adds the names it does not know.
 */
import { gzip } from "node:zlib";
import type { Request, RequestHandler, Response } from "express";
import { adminPlayerIdentity, resolveAdminPlayerTarget } from "../adminPlayerOps.js";
import { fetchReplayBytes, isAnalyticsServiceClientConfigured } from "../analyticsServiceClient.js";
import { COSMETIC_GALLERY_ROOM_ID } from "../cosmeticGallery.js";
import { INVITE_LOBBY_PREFIX } from "../directInvite/config.js";
import { isGameWorldRoomId } from "../gameWorlds.js";
import { isArcadeGuest } from "../guests/ids.js";
import { guestNameFor } from "../guests/names.js";
import { isHallRunRoomId } from "../hall/rooms.js";
import { playerChoices } from "../playerChoices.js";
import { OVERSPACE_ROOM_ID } from "../wilds/overspace.js";
import { MATCH_PITCH_PREFIX } from "../worldcup/config.js";

export type ReplayPlayer = { displayName: string; username: string | null; profilePath: string | null };

export function playerFor(address: string): ReplayPlayer {
  if (isArcadeGuest(address)) return { displayName: `${guestNameFor(address.slice("guest:".length))} (guest)`, username: null, profilePath: null };
  if (address.startsWith("guest:")) {
    return { displayName: `Guest ${address.slice(-4)}`, username: null, profilePath: null };
  }
  const { displayName, username, profilePath } = adminPlayerIdentity(address);
  return { displayName, username, profilePath };
}

/** Rooms made for one match or party, and those only a door leads to, are not in the room list. `…*` is all of a kind together. */
function unlistedRoomName(id: string): string | null {
  if (id === COSMETIC_GALLERY_ROOM_ID) return "The Shaper";
  if (id === OVERSPACE_ROOM_ID) return "Overspace";
  const s = id.endsWith("*") ? "s" : "";
  if (id.startsWith(MATCH_PITCH_PREFIX)) return s ? "Soccer matches" : "Soccer match";
  if (id.startsWith(INVITE_LOBBY_PREFIX)) return `Play Space${s}`;
  if (isGameWorldRoomId(id)) return s ? "Worlds of games" : "The world of a game";
  if (isHallRunRoomId(id)) return `Experience Hall game${s}`;
  return null;
}

/** Query names the Analytics Service takes; anything else is dropped here. */
const PASS_THROUGH = ["from", "to", "room", "device", "snag", "idle", "minMs", "sort", "offset", "limit", "day", "at", "stop", "new", "moment"];

export function passThrough(req: Request): URLSearchParams {
  const out = new URLSearchParams();
  for (const key of PASS_THROUGH) {
    const v = req.query[key];
    if (typeof v === "string" && v !== "") out.set(key, v.slice(0, 200));
  }
  return out;
}

/** Zipping runs off the game thread. */
export function sendJsonBytes(req: Request, res: Response, body: Buffer): void {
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

/** The Analytics Service's answer, or null after an error was sent. */
export async function read(res: Response, path: string, query: URLSearchParams): Promise<Buffer | null> {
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
export function handler(run: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res) => {
    run(req, res).catch((err: unknown) => {
      console.error("[admin/replay]", err);
      if (!res.headersSent) res.status(502).json({ error: "bad_analytics_response" });
    });
  };
}

/** `inVideos`: they agreed to be shown by name in videos. */
export function namePlayers<T extends { players: string[] }>(head: T): object {
  return {
    ...head,
    players: head.players.map((address) => ({ address, ...playerFor(address), inVideos: playerChoices(address).inVideos })),
  };
}

export function nameRooms(all: Record<string, string>, ids: Iterable<string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of ids) {
    const name = all[id] ?? unlistedRoomName(id);
    if (name) out[id] = name;
  }
  return out;
}

/** `player` (a name, username or wallet) as `address`. False after an error was sent. */
export function takePlayer(req: Request, res: Response, query: URLSearchParams): boolean {
  const target = String(req.query.player ?? "").trim();
  if (target.startsWith("guest:")) query.set("address", target);
  else if (target) {
    const resolved = resolveAdminPlayerTarget(target);
    if (!resolved.ok) {
      res.status(404).json({ error: "player_not_found" });
      return false;
    }
    query.set("address", resolved.wallet);
  }
  return true;
}

/**
 * Two JSON lines come in: the small first one gets names from `name`, and the big second one
 * goes on unparsed under `rest`.
 */
export function sendNamed(req: Request, res: Response, bytes: Buffer, rest: string, name: (head: never) => object): void {
  const cut = bytes.indexOf(0x0a);
  const named = JSON.stringify(name(JSON.parse(bytes.toString("utf8", 0, cut)) as never));
  sendJsonBytes(
    req,
    res,
    Buffer.concat([Buffer.from(`${named.slice(0, -1)},"${rest}":`), bytes.subarray(cut + 1), Buffer.from("}")])
  );
}
