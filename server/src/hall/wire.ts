/** What the server tells players about the Experience Hall. The client has a copy (`connected/hallTypes.ts`). */
import type { HallGameId } from "./catalog.js";
import type { HallView } from "./game.js";
import type { Tile } from "./rooms.js";
import type { HallRules } from "./shared/rules.js";
import type { Standing } from "./store.js";

/** `alone`: another layout every time. `daily`: the one layout of the day, once. */
export type HallMode = "alone" | "daily" | "together";

/**
 * `gone`: the invite is not open any more. `full`: nobody else fits in. For guests, `signIn`: it takes an account.
 * `waitForHost`, `hostLeft`: only somebody with an account can invite to a game. `removed`: whoever invited took them
 * out. `begun`: the game of this link goes on already. `linkGone`: and that one is over. `noGuests`: the link leads
 * to a game that guests cannot be in. `noReplay`: it is not kept any more, or its day is not over.
 */
export type HallNote = "busy" | "gone" | "full" | "dailyDone" | "closed" | "gameClosed" | "failed" | "slowDown" | "signIn" | "waitForHost" | "hostLeft" | "removed" | "begun" | "linkGone" | "noGuests" | "noReplay";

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
  leader: { name: string; points: number; moves?: number } | null;
};

/** `moves`: the points are rooms, and with fewer moves one of two equal results is ahead (Slide, the layout of the day). */
export type HallRow = { name: string; points: number; moves?: number; me: boolean; /** How it went can be looked at. */ replay?: number };
/** `games`: the best games with others, by the points of whoever won, with how many were in it. */
export type HallBoards = Record<HallMode, HallRow[]> & { yesterday: HallRow | null; games: Array<HallRow & { replay: number; players: number }> };
/** A day that is over: its best, and how this player did if they are not one of them. `of`: so many played. */
export type HallDay = { day: string; rows: HallRow[]; me: Standing; of: number };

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
  /** Only for those who are in it: what a link to it says. */
  code?: string;
  /** What is not as usual. Then it counts for nothing. */
  rules?: HallRules;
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
export type HallResultRow = { address: string; name: string; place: number; points: number; moves?: number; left: boolean; me: boolean; steps: number; tile: number | null };

/** `own`: the best of this player so far. Null: there is nothing to beat, or guests, who are on no board. */
export type HallBeat = { own: number | null; top: number | null };
/** Up on the board. `from`: the place before, null without one. `rows`: whoever stands around them now, this player among them. */
export type HallClimb = { from: number | null; rows: Array<HallRow & { place: number }> };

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
  /** With others: what is not as usual. Then it counts for nothing. */
  rules?: HallRules;
  /** Alone: the points to beat, as they were when it began. `top`: the first on the board of this run. */
  beat?: HallBeat;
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
    /** Only when this run moved them on it, to a place that is worth a word. */
    climb?: HallClimb;
  };
};

/**
 * A run in a Room Recording, for session replay. Without names and without `me`: whoever looks at it
 * knows who was there, and through whose eyes they look.
 */
export type HallRecorded = { type: "hallRun"; run: HallRun };

/** What people who watch can send to those who play. A cheer is the number of one of them. */
export const HALL_CHEERS = ["👏", "🎉", "🔥", "😂", "😮", "❤️"] as const;

/**
 * How a game went. `code`: what a link to it says (`GET /api/hall/replays/:code`). `tape`: lines of a recording
 * (`tape.ts`), packed and in base64. `names`: by address, as they are now.
 */
export type HallReplay = { kind: "replay"; id: number; game: HallGameId; mode: HallMode; day?: string; code: string; at: number; names: Record<string, string>; tape: string };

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
  /** `more`: there are days before these. */
  | { kind: "history"; game: HallGameId; days: HallDay[]; more: boolean }
  | HallReplay
  | { kind: "note"; note: HallNote }
);
