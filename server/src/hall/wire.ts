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
 * to a game that guests cannot be in. `noReplay`: it is not kept any more, or its day is not over. `cannotAsk`: whoever
 * they asked cannot come now.
 */
export type HallNote = "busy" | "gone" | "full" | "dailyDone" | "closed" | "gameClosed" | "failed" | "slowDown" | "signIn" | "waitForHost" | "hostLeft" | "removed" | "begun" | "linkGone" | "noGuests" | "noReplay" | "cannotAsk" | "notNow";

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
  /** Only for those who are in it: who of them still looks at the results of the last game. */
  looks?: HallFace[];
  /** It begins by itself, as some of them have said "again" there. */
  startsInMs?: number;
};

/** For people who are asked. `by`: whoever asked just them. */
export type HallInviteAway = HallInvite & { game: HallGameId; max: number; by?: HallFace };

/**
 * Somebody a player could play with. `looks`: they are in this game and have not decided. `waits`: for others.
 * `away`: a friend who is somewhere else. `near`: in the hall, or in the room this player came from.
 */
export type HallPerson = HallFace & {
  does: "looks" | "waits" | "plays" | "away" | "near";
  friend?: true;
  /** They can be asked, or were a moment ago. `no`: they said "not now". */
  ask?: "can" | "asked" | "no";
  /** In the middle of another game. They see it right after that. */
  busy?: true;
  /** A friend who has said that they want to be left alone. */
  quiet?: true;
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
  /** So many are in this game now, this player among them. */
  here: number;
  /** Everybody else in it, and friends who could come. Not all of them when there are many. */
  people: HallPerson[];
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
  /**
   * Wait until everybody sees the room, count down, play, results. `choose`: nobody plays on this floor. It is that of a
   * lobby. `wait`: they walk about in the world of the game until somebody starts it.
   */
  phase: "choose" | "wait" | "gather" | "ready" | "go" | "over";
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
    /** Too many left, so it does not count. `with`: who else was in it, for whoever is still there. */
    dropped: boolean;
    with?: HallFace[];
    /** A new personal best. */
    record: boolean;
    /** On the board that this run counts for. */
    standing: Standing;
    /** Only when this run moved them on it, to a place that is worth a word. */
    climb?: HallClimb;
  };
  after?: HallAfter;
};

/** While people look at how a game with others ended. */
export type HallAfter = {
  /** Who wants to play again, the first one first. Also whoever waits for it on the floor of the game by now. */
  again: string[];
  /** Who has gone away from the results, or was gone already when it ended. */
  gone: string[];
  /** Others who have joined them from somewhere else. */
  more: HallFace[];
  /** Until the next game begins with those who want to. Null: too few of them yet. */
  startsInMs: number | null;
  /** Too few of them: so long they wait here for the others, and then where anybody can come to them. */
  waitsMs?: number;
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
  | { kind: "invite"; invite: HallInviteAway | null }
  /** Somebody who watches sends an emoji (`HALL_CHEERS`) to the ones who play. */
  | ({ kind: "cheer"; cheer: number } & HallFace)
  /** `at`: the clock of the server. News that took longer than others are about an earlier moment. */
  | { kind: "run"; run: HallRun | null; at?: number }
  /** The floor they wait on, until their game begins. Null: they do not wait any more. */
  | { kind: "wait"; run: HallRun | null }
  /** `more`: there are days before these. */
  | { kind: "history"; game: HallGameId; days: HallDay[]; more: boolean }
  | HallReplay
  | { kind: "note"; note: HallNote }
);
