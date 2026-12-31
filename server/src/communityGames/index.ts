/** Community games as the server runs them: the addons on disk, the operator switch and the engine. */
import fs from "node:fs";
import path from "node:path";
import express, { type Express, type RequestHandler } from "express";
import { CommunityGames, type AddonListEntry, type GamesHost } from "./engine.js";
import { isPlaceKind } from "./kinds/types.js";
import { ADDONS_DIR, loadAddons } from "./manifest.js";
import { PlaceBook } from "./placeBook.js";
import { placeStore } from "./placeStore.js";
import { GameSwitches, parseSwitch } from "./switches.js";

export type { AddonListEntry, GamesHost, GamesMsg, GamesWelcome, LeapMsg } from "./engine.js";
export { flushPlaceStore } from "./placeStore.js";

/** Largest `addonCall` message. A move is a few dozen bytes. */
export const ADDON_CALL_MAX_BYTES = 2048;

const envFlag = (v: string | undefined): boolean => !/^(0|false|off|no)$/i.test(v?.trim() ?? "");

const addons = envFlag(process.env.COMMUNITY_GAMES_ENABLED) ? loadAddons() : new Map();
const hasWorld = (id: string): boolean => {
  const game = addons.get(id)?.game;
  return !!game && isPlaceKind(game);
};
const switches = new GameSwitches(process.env.NODE_ENV === "production" ? "off" : "all");
/** It is there, and switched on for everybody. */
export const communityGameIsOn = (id: string): boolean => addons.has(id) && switches.get(id).state === "all";

let games: CommunityGames | null = null;

/** `inThisRoom`: whether the room is one where players may start such a game at all. `hasWorld`: it has a world of its own, and people come in one by one. */
export function createCommunityGames(host: Omit<GamesHost, "allowed">, inThisRoom: (roomId: string, hasWorld: boolean) => boolean): CommunityGames {
  games = new CommunityGames({ ...host, allowed: (id, roomId) => addons.size > 0 && inThisRoom(roomId, hasWorld(id)) && switches.allows(id, roomId) }, addons, new PlaceBook(placeStore));
  return games;
}

/** The files of the frames. They carry a policy that closes them in, also when they are opened directly. */
export function serveAddonFiles(app: Express, dir: string): void {
  const headers = JSON.parse(fs.readFileSync(path.join(ADDONS_DIR, "sdk/frame-headers.json"), "utf8")) as Record<string, string>;
  app.use(
    "/addons",
    (_req, res, next) => {
      res.set(headers);
      next();
    },
    express.static(dir, { index: false, redirect: false }),
    // Never the game's own page inside a frame.
    (_req, res) => void res.status(404).type("text/plain").send("Not found")
  );
}

export type AdminGame = Pick<AddonListEntry, "id" | "version" | "icon"> & {
  title: string;
  kind: string;
  state: "off" | "room" | "all";
  roomId: string;
  running: number;
  started: number;
  finished: number;
  refused: number;
};

function adminList(): AdminGame[] {
  const running = games?.running() ?? [];
  return [...addons.values()].map((a) => {
    const s = switches.get(a.id);
    const c = games?.counts.get(a.id) ?? { started: 0, finished: 0, refused: 0 };
    return {
      id: a.id,
      version: a.version,
      icon: a.icon,
      title: a.strings.en!.title!,
      kind: a.kind,
      state: s.state,
      roomId: s.roomId ?? "",
      running: running.filter((g) => g.addonId === a.id).length,
      ...c,
    };
  });
}

export const communityGameStates = (): Array<{ state: AdminGame["state"] }> =>
  [...addons.keys()].map((id) => ({ state: switches.get(id).state }));

export function registerCommunityGameRoutes(app: Express, requireAdmin: RequestHandler, liveRoomIds: () => Iterable<string>): void {
  app.get("/api/admin/games", requireAdmin, (_req, res) => {
    res.json({ enabled: addons.size > 0, games: adminList() });
  });
  app.put("/api/admin/games/:id", requireAdmin, (req, res) => {
    const id = String(req.params.id);
    if (!addons.has(id)) return void res.status(404).json({ error: "unknown_game" });
    const value = parseSwitch(req.body);
    if (!value) return void res.status(400).json({ error: "invalid_switch" });
    try {
      switches.set(id, value);
    } catch (e) {
      console.error("[games] switch not saved", e);
      // Off must always work, even with a full disk.
      if (value.state !== "off") return void res.status(500).json({ error: "not_saved" });
      switches.setUnsaved(id, value);
      games?.switched(liveRoomIds());
      return void res.status(500).json({ error: "off_until_restart" });
    }
    console.log(`[games] ${id} ${value.state}`);
    games?.switched(liveRoomIds());
    res.json({ games: adminList() });
  });
}
