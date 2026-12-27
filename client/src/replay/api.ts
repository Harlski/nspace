import { apiUrl } from "../net/apiBase.js";
import type { DayNightState } from "../dayNight/sky.js";
import type { Game } from "../game/Game.js";
import type { mountHolidayDressing } from "../holiday/index.js";
import type { PlayerState } from "../types.js";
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
  | "refused"
  | "build"
  | "chat"
  | "whisper"
  | "arrive"
  | "gate"
  | "earn"
  | "play"
  | "other";

export type Mark = {
  t: number;
  k: MarkKind;
  roomId: string;
  x?: number;
  z?: number;
  y?: number;
  n?: number;
  /** Chat line, why the server said no, or what they did. */
  text?: string;
  kind?: string;
  luna?: string;
  /** Who said it, where that is not the player of the replay. */
  by?: string;
  fromRoomId?: string;
  /** `arrive` on a new connection in the same room: a reload, or the connection was lost. */
  again?: true;
};

/** Time in a room. `x`, `z`, `layer`: where they stood when it begins, if known. */
export type RoomPart = { roomId: string; t0: number; t1: number; x?: number; z?: number; layer?: number };

/** A run of the same kind of play. `n`: blocks, lines or clicks. */
export type Stretch = { k: "mine" | "build" | "play" | "talk" | "walk" | "idle"; roomId: string; t0: number; t1: number; n: number; snags?: number };

export type PlayerName = {
  displayName: string;
  username: string | null;
  profilePath: string | null;
  /** They agreed that videos show their name, picture and messages. */
  inVideos?: boolean;
};

/** How somebody looked, from a Room Recording. */
export type Look = Partial<Omit<PlayerState, "address" | "x" | "y" | "z" | "vx" | "vz">>;

/** One player in the room, for some time. */
export type Track = {
  parts: RoomPart[];
  walks: Walk[];
  marks: Mark[];
  look?: Look;
  poses?: number[];
  bot?: true;
  hidden?: true;
};

/** A gold block and when it was Spent: `[from, to, …]`. */
export type GoldBlock = { x: number; z: number; y: number; spent: number[] };

export type Around = {
  players: (PlayerName & { address: string })[];
  around: { tracks: Track[]; blocks: Record<string, GoldBlock[]>; truncated: boolean };
};

export type Change = [number, { type: string } & Record<string, unknown>];

/** Up to half an hour of a Room Recording. */
export type Recording = {
  roomId: string;
  t0: number;
  t1: number;
  players: (PlayerName & { address: string })[];
  recording: { layout: RoomLayout; world: Change[]; shown: Change[]; gaps: [number, number][]; tracks: Track[] };
};

/** Mouse, view and tab of the player. Times are ms after `start`. */
export type Trace = {
  start: number;
  pointer: number[];
  view: number[];
  away: number[];
  windows: (number | string)[];
  quality: number[];
};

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
  player: PlayerName;
  /** Still connected when this was read. */
  live: boolean;
  rooms: RoomPart[];
  roomNames: Record<string, string>;
  truncated: boolean;
  playback: {
    walks: Walk[];
    marks: Mark[];
    heat: Record<string, Heat>;
    stretches?: Stretch[];
    /** Times a Room Recording has of these rooms. */
    recorded?: { roomId: string; t0: number; t1: number }[];
  };
};

export type RoomLayout = Parameters<Game["applyRoomLayoutSnapshot"]>[0] & {
  displayName?: string;
  spatial?: boolean;
  /** Only from a Room Recording. */
  dayNight?: DayNightState | null;
  holiday?: Parameters<ReturnType<typeof mountHolidayDressing>["show"]>[0];
};

export class ReplayError extends Error {}

function readToken(): string {
  for (const k of AUTH_KEYS) {
    const t = sessionStorage.getItem(k);
    if (t) return t;
  }
  return "";
}

async function ask(path: string, body?: object): Promise<Response> {
  const token = readToken();
  if (!token) throw new ReplayError("You must be signed in. Open this page from Admin.");
  try {
    return await fetch(apiUrl(path), {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
    });
  } catch {
    throw new ReplayError("Network error. Reload to try again.");
  }
}

export async function get<T>(path: string): Promise<T | null> {
  const res = await ask(path);
  if (res.status === 404) return null;
  if (res.status === 401) throw new ReplayError("Your session has expired. Sign in again.");
  if (res.status === 403) throw new ReplayError("Access denied for this wallet.");
  if (res.status === 503) throw new ReplayError("The Analytics Service is not running, and it reads the logs for this page.");
  if (!res.ok) throw new ReplayError(`Could not load this (${res.status}).`);
  return (await res.json()) as T;
}

function sessionPath(id: string, day: string | null, more = ""): string {
  return `/api/admin/replay/session/${encodeURIComponent(id)}${more}${day ? `?day=${encodeURIComponent(day)}` : ""}`;
}

export function fetchSession(id: string, day: string | null): Promise<SessionReplay | null> {
  return get(sessionPath(id, day));
}

export function fetchAround(id: string, day: string | null): Promise<Around | null> {
  return get(sessionPath(id, day, "/around"));
}

export function fetchTrace(id: string, day: string | null): Promise<Trace | null> {
  return get(sessionPath(id, day, "/trace"));
}

/** The recorded stretch of a room that `at` falls into. `moment`: from what is kept with that Moment. */
export function fetchRecording(room: string, at: number, moment?: string): Promise<Recording | null> {
  return get(`/api/admin/replay/recording?${new URLSearchParams({ room, at: String(Math.floor(at)), ...(moment ? { moment } : {}) })}`);
}

/** Where the camera is: what it looks at, from which side and how much it shows. */
export type View = { x: number; z: number; yaw: number; tilt: number; size: number };

export type Moment = {
  id: string;
  title: string;
  note: string;
  roomId: string;
  roomName: string;
  t0: number;
  t1: number;
  sessionId?: string;
  day?: string;
  player?: string;
  who?: PlayerName;
  view?: View;
  recorded: boolean;
  unnamedAt?: number;
};

export type NewMoment = Pick<Moment, "title" | "note" | "roomId" | "t0" | "t1"> & Partial<Pick<Moment, "sessionId" | "day" | "player" | "view">>;

export function fetchMoment(id: string): Promise<Moment | null> {
  return get(`/api/admin/replay/moments/${encodeURIComponent(id)}`);
}

export async function saveMoment(moment: NewMoment): Promise<Moment> {
  const res = await ask("/api/admin/replay/moments", moment);
  if (!res.ok) throw new ReplayError(res.status === 400 ? "It needs a title, and at most 10 minutes." : `Could not save this (${res.status}).`);
  return (await res.json()) as Moment;
}

export type VisitSummary = { summary: string; moments: { at: number; what: string; kind: "good" | "trouble" | "notable" }[]; improve: string };

/** Whether the AI can be asked: `off`, `no_key` or `ready`. */
export async function aiIsReady(): Promise<boolean> {
  const ai = await get<{ state: string }>("/api/admin/replay/ai").catch(() => null);
  return ai?.state === "ready";
}

const AI_ERRORS: Record<string, string> = {
  ai_daily_limit: "The AI has answered as often as it may today.",
  ai_busy: "The AI service is busy. Try again in a minute.",
  ai_refused: "The AI service did not want to answer this.",
};

export async function askAboutVisit(session: string, day: string | null): Promise<VisitSummary> {
  const res = await ask("/api/admin/replay/ai/visit", { session, day });
  const body = (await res.json().catch(() => ({}))) as VisitSummary & { error?: string };
  if (!res.ok) throw new ReplayError(AI_ERRORS[body.error ?? ""] ?? "The AI service did not answer. Try again.");
  return body;
}

/** The visit of a player that was going on at `at`, or the last one before it. */
export function findVisit(player: string, at: number): Promise<{ sessionId: string; day: string } | null> {
  return get(`/api/admin/replay/find?${new URLSearchParams({ player, at: String(Math.floor(at)) })}`);
}

/** One line of the list of visits. */
export type VisitRow = {
  sessionId: string;
  day: string;
  startedAt: number;
  activeMs: number;
  rooms: string[];
  clicks: number;
  mined: number;
  built: number;
  chats: number;
  snags: number;
  live: boolean;
};

/** Days before and after a visit whose visits are listed with it. The server takes at most 92. */
const AROUND_DAYS = 45;
const MAX_LISTED = 200;

/** The visits of a player around `at`, newest first. */
export async function fetchVisitsOf(player: string, at: number): Promise<{ visits: VisitRow[]; roomNames: Record<string, string> }> {
  const day = (t: number): string => new Date(t).toISOString().slice(0, 10);
  const span = AROUND_DAYS * 86_400_000;
  const query = { player, from: day(at - span), to: day(Math.min(at + span, performance.timeOrigin + performance.now())), idle: "1", limit: String(MAX_LISTED) };
  const list = await get<{ sessions: VisitRow[]; roomNames: Record<string, string> }>(`/api/admin/replay/sessions?${new URLSearchParams(query)}`);
  return { visits: list?.sessions ?? [], roomNames: list?.roomNames ?? {} };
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
