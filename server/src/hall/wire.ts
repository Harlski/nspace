/** What the server tells players about the Experience Hall. The client has a copy (`connected/hallTypes.ts`). */
import type { HallGameId } from "./catalog.js";
import type { HallView } from "./game.js";
import type { Tile } from "./rooms.js";
import type { Standing } from "./store.js";

/** `alone`: another layout every time. `daily`: the one layout of the day, once. */
export type HallMode = "alone" | "daily" | "together";

export type HallNote = "busy" | "missed" | "dailyDone" | "dropped" | "closed" | "gameClosed" | "failed" | "slowDown";

export type HallLive = {
  id: HallGameId;
  /** In line, and how long until they start. Null while there are too few. */
  waiting: number;
  startsInMs: number | null;
  playing: number;
};

export type HallCard = HallLive & {
  min: number;
  max: number;
  /** Their own standing on each board. */
  best: Standing;
  today: Standing;
  wins: Standing;
  /** The run of today is used up. */
  dailyDone: boolean;
  /** First on the layout of the day so far. */
  leader: { name: string; points: number } | null;
};

export type HallRow = { name: string; points: number; me: boolean };
export type HallBoards = Record<HallMode, HallRow[]> & { yesterday: HallRow | null };

export type HallLine = {
  game: HallGameId;
  names: string[];
  min: number;
  max: number;
  startsInMs: number | null;
  joined: boolean;
};

export type HallPlayer = { address: string; name: string; me: boolean; out: boolean; points: number; gained: number };
/** `steps`: how much of `trail` they got past. `tile`: the color they went down with. */
export type HallResultRow = { address: string; name: string; place: number; points: number; left: boolean; me: boolean; steps: number; tile: number | null };

export type HallRun = {
  id: number;
  game: HallGameId;
  mode: HallMode;
  /** Wait until everybody sees the room, count down, play, results. `choose`: they came through a banner, and stand on the floor of the game until they choose how to play. */
  phase: "choose" | "gather" | "ready" | "go" | "over";
  /** The banner they came through, and go back out of. */
  door?: string;
  /** Until the phase ends. 0 while the game itself decides. */
  leftMs: number;
  players: HallPlayer[];
  view: HallView;
  results?: {
    rows: HallResultRow[];
    /** A color for every step that somebody got past. */
    trail: number[];
    /** Too many left, so it does not count. */
    dropped: boolean;
    /** A new personal best. */
    record: boolean;
    /** On the board that this run counts for. */
    standing: Standing;
  };
};

/**
 * A run in a Room Recording, for session replay. Without names and without `me`: whoever looks at it
 * knows who was there, and through whose eyes they look.
 */
export type HallRecorded = { type: "hallRun"; run: HallRun };

export type HallMessage = { type: "hall" } & (
  | { kind: "games"; games: HallCard[]; dayEndsInMs: number; doorways: Array<{ game: HallGameId; at: Tile }> }
  | { kind: "live"; games: HallLive[] }
  | { kind: "boards"; game: HallGameId; boards: HallBoards }
  /** Null: there is no line to show any more. */
  | { kind: "line"; line: HallLine | null }
  | { kind: "run"; run: HallRun | null }
  | { kind: "note"; note: HallNote }
);
