import { apiUrl } from "../net/apiBase.js";
import type { Game } from "../game/Game.js";
import { FIELD_ROOM_ID, isMatchPitchRoomId } from "../worldcup/config.js";

/** Same session-token keys the admin pages use (shared per origin). */
const AUTH_KEYS = ["nspace_analytics_auth_token", "nspace_pending_payouts_token"];

/** `[x, z, layer, …]` */
export type Walk = {
  t0: number;
  t1: number;
  roomId: string;
  /** `route`: logged route. `free`: straight line on a pitch. `guess`: only the ends are known. */
  source: "route" | "free" | "guess";
  pts: number[];
  auto?: true;
  cut?: true;
};

export type MarkKind =
  | "click"
  | "blocked"
  | "repeat"
  | "mine_start"
  | "mine"
  | "mine_left"
  | "mine_empty"
  | "build"
  | "chat"
  | "whisper"
  | "arrive"
  | "gate"
  | "earn"
  | "other";

export type Mark = {
  t: number;
  k: MarkKind;
  roomId: string;
  x?: number;
  z?: number;
  n?: number;
  text?: string;
  kind?: string;
  luna?: string;
  fromRoomId?: string;
  /** `arrive` on a new connection in the same room: a reload, or the connection was lost. */
  again?: true;
};

export type RoomPart = { roomId: string; t0: number; t1: number };

/** Tiles as `[x, z, amount, players, …]` per metric. */
export type Heat = { walks: number; guessedWalks: number; cells: Record<string, number[]> };

export type SessionReplay = {
  session: {
    sessionId: string;
    address: string;
    startedAt: number;
    endedAt: number | null;
    lastAt: number;
    device: string | null;
    nimiqPay: boolean;
    activeMs: number;
  };
  player: { displayName: string; username: string | null; profilePath: string | null };
  /** Still connected when this was read. */
  live: boolean;
  rooms: RoomPart[];
  roomNames: Record<string, string>;
  truncated: boolean;
  playback: { walks: Walk[]; marks: Mark[]; heat: Record<string, Heat> };
};

export type RoomLayout = Parameters<Game["applyRoomLayoutSnapshot"]>[0] & {
  displayName?: string;
  spatial?: boolean;
};

export class ReplayError extends Error {}

function readToken(): string {
  for (const k of AUTH_KEYS) {
    const t = sessionStorage.getItem(k);
    if (t) return t;
  }
  return "";
}

async function get<T>(path: string): Promise<T | null> {
  const token = readToken();
  if (!token) throw new ReplayError("You must be signed in. Open this page from Admin.");
  let res: Response;
  try {
    res = await fetch(apiUrl(path), { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  } catch {
    throw new ReplayError("Network error. Reload to try again.");
  }
  if (res.status === 404) return null;
  if (res.status === 401) throw new ReplayError("Your session has expired. Sign in again.");
  if (res.status === 403) throw new ReplayError("Access denied for this wallet.");
  if (res.status === 503) throw new ReplayError("The Analytics Service is not running, and it reads the logs for this page.");
  if (!res.ok) throw new ReplayError(`Could not load this (${res.status}).`);
  return (await res.json()) as T;
}

export function fetchSession(id: string, day: string | null): Promise<SessionReplay | null> {
  return get(`/api/admin/replay/session/${encodeURIComponent(id)}${day ? `?day=${encodeURIComponent(day)}` : ""}`);
}

export async function fetchHeat(room: string, from: string, to: string): Promise<Heat> {
  const heat = await get<Heat>(`/api/admin/replay/heat?${new URLSearchParams({ room, from, to })}`);
  if (!heat) throw new ReplayError("There is no heatmap for this room.");
  return heat;
}

const layouts = new Map<string, Promise<RoomLayout | null>>();

/** The room as it is now. Null for rooms that no longer exist or never had a stored layout. */
export function fetchLayout(id: string): Promise<RoomLayout | null> {
  // Every match is played on a copy of the field.
  const roomId = isMatchPitchRoomId(id) ? FIELD_ROOM_ID : id;
  let p = layouts.get(roomId);
  if (!p) {
    p = get<RoomLayout>(`/api/admin/rooms/${encodeURIComponent(roomId)}/layout`);
    // A failed load may be tried again.
    p.catch(() => layouts.delete(roomId));
    layouts.set(roomId, p);
  }
  return p;
}

export async function fetchIdenticon(address: string): Promise<string | null> {
  try {
    const res = await fetch(apiUrl(`/api/identicon/${encodeURIComponent(address)}`));
    const body = (await res.json()) as { identicon?: string };
    return res.ok && body.identicon ? body.identicon : null;
  } catch {
    return null;
  }
}
