/** What the server says about community games. Same shapes as `server/src/communityGames/engine.ts`. */
export type Ref = "p1" | "p2";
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

export type AddonListEntry = { id: string; version: string; icon: string; frontend: string; titles: Record<string, string> };
export type RoomGame = { gameId: string; addonId: string; phase: GamePhase; players: string[] };
export type WorldShow =
  | { stage: "choose"; locked: [boolean, boolean] }
  | { stage: "reveal"; choices: [string | null, string | null]; msAgo: number };
/** The endings that `finish.ts` draws. The server picks one. */
export const FINISHES = ["crown", "trophy", "flags", "rockets", "balloons"] as const;
export type Finish = (typeof FINISHES)[number];
export type FinishShow = { stage: "finish"; finish: Finish; winner: 0 | 1; msAgo: number };
export type GameShow = { gameId: string; players: [string, string]; show: WorldShow | FinishShow | null };
export type GamesWelcome = { list: AddonListEntry[]; games: RoomGame[]; shows: GameShow[]; mine: string | null };

export type GamesMsg =
  | ({ type: "addonState" } & GameState)
  | { type: "addonGone"; gameId: string; why: "over" | "cancelled" | "declined" | "expired" | "stopped" }
  | { type: "addonResult"; seq: number; ok: boolean; reason?: string }
  | { type: "addonRoom"; roomId: string; games: RoomGame[] }
  | ({ type: "addonShow"; roomId: string } & GameShow)
  | { type: "addonList"; roomId: string; addons: AddonListEntry[] };

export type AddonCall = { gameId?: string; seq: number; fn: string; turn?: unknown; args?: unknown };

/** Text of an addon in the player's language, `en` where it has none. */
export function localized<T>(all: Record<string, T>, lang: string): T | undefined {
  return all[lang] ?? all[lang.split("-")[0]!] ?? all.en;
}
