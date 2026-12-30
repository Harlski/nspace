/** What the server tells players about the Experience Hall. The client has a copy (`connected/hallTypes.ts`). */
import type { HallGameId } from "./catalog.js";
import type { HallView } from "./game.js";
import type { Tile } from "./rooms.js";
import type { Standing } from "./store.js";

/** `alone`: another layout every time. `daily`: the one layout of the day, once. */
export type HallMode = "alone" | "daily" | "together";

/**
 * `gone`: the invite is not open any more. `full`: nobody else fits in. For guests, `signIn`: it takes an account.
 * `waitForHost`, `hostLeft`: only somebody with an account can invite to a game.
 */
export type HallNote = "busy" | "gone" | "full" | "dailyDone" | "closed" | "gameClosed" | "failed" | "slowDown" | "signIn" | "waitForHost" | "hostLeft";

export type HallLive = {
  id: HallGameId;
  /** People in open invites. */
  waiting: number;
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

export type HallFace = { address: string; name: string };
/** An open invite to a game with others. */
export type HallInvite = {
  id: number;
  /** Everybody who is in. The first one raised it, or took it over, and starts the game. */
  players: HallFace[];
  /** This player is in it, and may start it. */
  joined: boolean;
  mine: boolean;
  /** Guests can come too. */
  guests?: true;
};

/** Where the people of a game meet: they wait there, watch, and choose how to play. */
export type HallLobby = {
  game: HallGameId;
  min: number;
  max: number;
  /** The banner this player came through, and goes back out of. */
  door?: string;
  /** Whoever invites here can let guests in as well. */
  guests?: true;
  /** Of all lobbies of this game, the oldest first. */
  invites: HallInvite[];
  /** Games with others that can be watched. Those on the floor of the lobby itself are not in it: everybody sees them. */
  runs: Array<{ id: number; guests?: true; players: HallFace[] }>;
};

export type HallPlayer = { address: string; name: string; me: boolean; out: boolean; points: number; gained: number };
/** `steps`: how much of `trail` they got past. `tile`: the color they went down with. */
export type HallResultRow = { address: string; name: string; place: number; points: number; left: boolean; me: boolean; steps: number; tile: number | null };

export type HallRun = {
  id: number;
  game: HallGameId;
  mode: HallMode;
  /** Wait until everybody sees the room, count down, play, results. `choose`: nobody plays on this floor. It is that of a lobby. */
  phase: "choose" | "gather" | "ready" | "go" | "over";
  /** The banner they came through, and go back out of. */
  door?: string;
  /** They are not in it: they see it from the lobby. */
  watching?: true;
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

/** What people who watch can send to those who play. A cheer is the number of one of them. */
export const HALL_CHEERS = ["👏", "🎉", "🔥", "😂", "😮", "❤️"] as const;

export type HallMessage = { type: "hall" } & (
  | { kind: "games"; games: HallCard[]; dayEndsInMs: number; doorways: Array<{ game: HallGameId; at: Tile; front: Tile }> }
  | { kind: "live"; games: HallLive[] }
  | { kind: "boards"; game: HallGameId; boards: HallBoards }
  /** Null: they are in no lobby any more. */
  | { kind: "lobby"; lobby: HallLobby | null }
  /** For people of other rooms. Null: there is none to show any more. */
  | { kind: "invite"; invite: (HallInvite & { game: HallGameId; max: number }) | null }
  /** Somebody who watches sends an emoji (`HALL_CHEERS`) to the ones who play. */
  | ({ kind: "cheer"; cheer: number } & HallFace)
  | { kind: "run"; run: HallRun | null }
  | { kind: "note"; note: HallNote }
);
