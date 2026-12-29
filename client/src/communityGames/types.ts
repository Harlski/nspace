import { getSharedTranslator, t } from "@nspace/i18n";

/** What the server says about community games. Same shapes as `server/src/communityGames/engine.ts`. */
export type Ref = "p1" | "p2";
/** Somebody in a world of a game. */
export type GuestRef = `p${number}`;
export type GamePhase = "inviting" | "starting" | "playing" | "result";
export type GameSeat = { ref: Ref; address: string; name: string; here: boolean };

export type GameState = {
  roomId: string;
  gameId: string;
  addonId: string;
  version: string;
  rev: number;
  phase: GamePhase;
  me: Ref | null;
  seats: GameSeat[];
  asked: { address: string; name: string } | null;
  msLeft: number;
  active: Ref[];
  scores: Record<Ref, number> | null;
  game: Record<string, unknown> | null;
  you: Record<string, unknown> | null;
  result: { winners: Ref[]; why: "line" | "full" | "stuck" | "score" | "timeout" | "left" } | null;
  wins: Record<Ref, number>;
  rematch: Ref[];
};

/** A game in a world of its own. As in `server/src/communityGames/places.ts`. */
export type PlaceGuest = { ref: GuestRef; address: string; name: string; here: boolean; points: number };
export type PlaceMark = { address: string; name: string; points: number; ever: boolean; ref?: GuestRef };
/** One of the halls that begin on the clock, and who waits in it. */
export type PlaceRoom = { startsAt: number; inMs: number; people: { address: string; name: string }[]; mine: boolean };
/** One way to play it, and who does so now. */
export type PlaceMode = { id: string; people: { address: string; name: string }[]; best: Omit<PlaceMark, "ref"> | null; mine: boolean };
export type PlaceState = {
  gameId: string;
  addonId: string;
  version: string;
  me: GuestRef;
  people: PlaceGuest[];
  game: Record<string, unknown>;
  marks: PlaceMark[];
  earlier: Array<{ address: string; name: string; points: number; days: number; run: unknown }>;
  best: { ever: number; today: number };
  visitors: number;
  /** While they can choose where they play: before it begins, and once it is over. */
  rooms?: PlaceRoom[];
  /** Only for a game that can be played in more than one way. */
  modes?: PlaceMode[];
  /** They have not chosen one of `modes` yet. */
  choose?: true;
  over?: true;
};
export type PlaceNews = { gameId: string; game?: Record<string, unknown>; people?: PlaceGuest[]; marks?: PlaceMark[]; /** Null once it has begun. */ rooms?: PlaceRoom[] | null; modes?: PlaceMode[]; over?: true };
/** Somebody of this room who is in a place, and where they stood. */
export type AwayGuest = { address: string; name: string; addonId: string; x: number; z: number; y?: number };
export type AwayState = { roomId: string; people: AwayGuest[]; playing: Record<string, number>; /** Only in a room with banners of games. */ boards?: PlaceBoard[] };
/** What the banner of a game shows: who plays it now, and the mark of today or of all time for each way to play it. */
export type PlaceBoard = { addonId: string; people: { address: string; name: string }[]; best: Omit<PlaceMark, "ref">[] };
export type AwayHop = { address: string; height: number; ms: number; turns: number };

export type AddonListEntry = {
  id: string;
  version: string;
  icon: string;
  frontend: string;
  titles: Record<string, string>;
  /** Only for a game in a world of its own: so many play together. */
  most?: number;
  /** Points are tenths: 342 is shown as 34.2. */
  tenths?: true;
  /** It has a `banner.webp`: so many pictures in a second, and where people stand in it, from its top down. */
  banner?: { fps: number; floor?: number };
};
const LIGHT_YEAR = 9.4607e15;
const raised = (n: number): string => [...String(n)].map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join("");

/** Points as people read them. Tenths are meters, and there is no end to how many. */
export function pointsText(points: number, addon: Pick<AddonListEntry, "tenths"> | undefined): string {
  if (!addon?.tenths) return String(points);
  const meters = points / 10;
  if (meters < 1000) return meters.toFixed(1);
  const [n, unit] = meters < LIGHT_YEAR ? [meters / 1000, "km"] : [meters / LIGHT_YEAR, t("games.lightYears")];
  const text = n < 1e15 ? new Intl.NumberFormat(getSharedTranslator().getLocale(), { notation: "compact", maximumSignificantDigits: 3 }).format(n) : `10${raised(Math.floor(Math.log10(n)))}`;
  return `${text} ${unit}`;
}

export type RoomGame = { gameId: string; addonId: string; phase: GamePhase; players: string[] };
export type WorldShow =
  | { stage: "choose"; locked: [boolean, boolean] }
  | { stage: "reveal"; choices: [string | null, string | null]; msAgo: number };
/** The endings that `finish.ts` draws. The server picks one. */
export const FINISHES = ["crown", "trophy", "flags", "rockets", "balloons"] as const;
export type Finish = (typeof FINISHES)[number];
export type FinishShow = { stage: "finish"; finish: Finish; winner: 0 | 1; msAgo: number };
export type GameShow = { gameId: string; players: [string, string]; show: WorldShow | FinishShow | null };
export type GamesWelcome = { list: AddonListEntry[]; games: RoomGame[]; shows: GameShow[]; mine: string | null; away?: AwayState };

export type GamesMsg =
  | ({ type: "addonState" } & GameState)
  | { type: "addonGone"; gameId: string; why: "over" | "cancelled" | "declined" | "expired" | "stopped" }
  | { type: "addonResult"; seq: number; ok: boolean; reason?: string }
  | { type: "addonRoom"; roomId: string; games: RoomGame[] }
  | ({ type: "addonShow"; roomId: string } & GameShow)
  | { type: "addonList"; roomId: string; addons: AddonListEntry[] }
  | ({ type: "addonPlace" } & PlaceState)
  | ({ type: "addonNews" } & PlaceNews)
  | ({ type: "addonAway" } & AwayState)
  | ({ type: "addonHop"; roomId: string } & AwayHop)
  | { type: "addonLeap"; roomId: string; address: string; banner: string; out: boolean };

/** Every message whose type begins so is one of the games. */
export const isGamesMsg = (msg: { type: string }): msg is GamesMsg => msg.type.startsWith("addon");

export type AddonCall = { gameId?: string; seq: number; fn: string; turn?: unknown; args?: unknown };

/** Text of an addon in the player's language, `en` where it has none. */
export function localized<T>(all: Record<string, T>, lang: string): T | undefined {
  return all[lang] ?? all[lang.split("-")[0]!] ?? all.en;
}

/** Rooms that exist only while somebody is in the world of a game. As in `server/src/gameWorlds.ts`. */
export const isGameWorldRoomId = (roomId: string): boolean => roomId.trim().toLowerCase().startsWith("game-world-");
