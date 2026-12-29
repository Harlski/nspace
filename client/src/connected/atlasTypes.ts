/** Mirrors `server/src/connected/atlas.ts`. */
import type { RoomBackgroundNeutral } from "../net/ws.js";

export type AtlasActivity = {
  kind: "tag" | "soccer" | "community" | "maze" | "gold" | "event";
  /** `open`: still waiting for players. `available`: nobody is at it, and anybody can start it. */
  phase: "open" | "live" | "available";
  players: number;
  icon?: string;
  /** By language, `en` always there. For `community` and `event`; the rest have a name here. */
  titles?: Record<string, string>;
};

export type AtlasRoom = {
  id: string;
  name: string;
  kind: "core" | "official" | "player";
  ownerAddress: string | null;
  ownerName: string;
  width: number;
  depth: number;
  hueDeg: number | null;
  neutral: RoomBackgroundNeutral | null;
  likes: number;
  /** False: this room has no picture to ask for. */
  preview: boolean;
  /** Lasting place on the map. Null for core rooms, whose places are fixed in `atlasLayout.ts`. */
  slot: number | null;
  builtAt: number | null;
  links: string[];
};

export type AtlasLiveRoom = { id: string; players: number; activities: AtlasActivity[] };

export type AtlasMessage =
  | {
      type: "atlas";
      rooms: AtlasRoom[];
      more: number;
      visited: string[];
      saved: string[];
      live: AtlasLiveRoom[];
      here: string | null;
      guest: boolean;
      serverNow: number;
    }
  | { type: "atlasLive"; live: AtlasLiveRoom[]; here: string | null }
  | { type: "atlasSaved"; roomId: string; saved: boolean; ok: boolean; reason?: "gone" | "full" | "guest" | "busy" };
