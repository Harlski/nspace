/** What the server says about the Experience Hall. Must match `server/src/hall/wire.ts` (see `hall.test.ts`). */

import type { Meters } from "./hallMeter.js";
import type { EndScreen } from "./hallOver.js";
import type { Desk } from "./worlds/ear.js";
import type { HallRules } from "./worlds/shared/rules.js";

export type HallGameId = "color-call" | "crossfire" | "long-run" | "vault" | "slide" | "hidden-path" | "paint-rush" | "blend-in" | "skid" | "overboard";
export type HallMode = "alone" | "daily" | "together";
export const HALL_MODES: readonly HallMode[] = ["alone", "daily", "together"];
export type HallNote = "busy" | "gone" | "full" | "dailyDone" | "closed" | "gameClosed" | "failed" | "slowDown" | "signIn" | "waitForHost" | "hostLeft" | "removed" | "begun" | "linkGone" | "noGuests" | "noReplay" | "cannotAsk" | "notNow";
export type HallStanding = { points: number; moves?: number; place: number; of: number } | null;

export type HallLive = { id: HallGameId; waiting: number; playing: number };
export type HallCard = HallLive & {
  min: number;
  max: number;
  best: HallStanding;
  today: HallStanding;
  wins: HallStanding;
  dailyDone: boolean;
  leader: { name: string; points: number; moves?: number } | null;
};
export type HallDoorway = { game: HallGameId; at: { x: number; z: number }; front: { x: number; z: number } };
/** `moves`: the points are rooms, and with fewer moves one of two equal results is ahead (Slide, the layout of the day). */
export type HallRow = { name: string; points: number; moves?: number; me: boolean; /** How it went can be looked at. */ replay?: number };
/** `games`: the best games with others, by the points of whoever won, with how many were in it. */
export type HallBoards = Record<HallMode, HallRow[]> & { yesterday: HallRow | null; games: Array<HallRow & { replay: number; players: number }> };
/** A day that is over: its best, and how this player did if they are not one of them. `of`: so many played. */
export type HallDay = { day: string; rows: HallRow[]; me: HallStanding; of: number };
export type HallFace = { address: string; name: string };
/**
 * The first of `players` starts the game. `mine`: that is this player. `guests`: people without an account can come too.
 * `code`: only for those who are in it, what a link to it says. `rules`: what is not as usual. Then it counts for nothing.
 */
export type HallInvite = {
  id: number; players: HallFace[]; joined: boolean; mine: boolean; guests?: true; code?: string; rules?: HallRules;
  /** Only for those who are in it: who of them still looks at the results of the last game. */
  looks?: HallFace[];
  /** It begins by itself, as some of them have said "again" there. */
  startsInMs?: number;
};
/** An invite somewhere else, for people of other rooms. `by`: whoever asked just this player. */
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
export type HallLobby = {
  game: HallGameId;
  min: number;
  max: number;
  /** The banner that this player came through, and goes back out of. */
  door?: string;
  /** Whoever invites here can let guests in as well. */
  guests?: true;
  invites: HallInvite[];
  /** So many are in this game now, this player among them. */
  here: number;
  /** Everybody else in it, and friends who could come. Not all of them when there are many. */
  people: HallPerson[];
  /** Games with others that can be watched, in worlds of their own. */
  runs: Array<{ id: number; guests?: true; players: HallFace[] }>;
};
export type HallPlayer = { address: string; name: string; me: boolean; out: boolean; points: number; gained: number };
/** `steps`: how much of `trail` they got past. `tile`: the color they went down with. */
export type HallResultRow = { address: string; name: string; place: number; points: number; moves?: number; left: boolean; me: boolean; steps: number; tile: number | null };
/** Up on the board. `from`: the place before, null without one. `rows`: whoever stands around them now, this player among them. */
export type HallClimb = { from: number | null; rows: Array<HallRow & { place: number }> };
export type HallResults = { rows: HallResultRow[]; trail: number[]; dropped: boolean; /** Dropped: who else was in it. */ with?: HallFace[]; record: boolean; standing: HallStanding; climb?: HallClimb };
/** `own`: the best of this player so far. Null: there is nothing to beat, or guests, who are on no board. */
export type HallBeat = { own: number | null; top: number | null };

export type ColorCallView = {
  round: number;
  kind: "call" | "memory" | "cracks";
  /** `look`: what the floor shows is hidden again. `show`: nobody walks any more, and the colors are back. */
  step: "look" | "move" | "show" | "drop" | "back";
  leftMs: number;
  totalMs: number;
  call: number;
  /** Row by row: a digit is a color, `n` has none, `s` holds, `x` is cracked, `.` is not there. */
  cells: string;
  fell: string[];
  again: boolean;
  /** `left`: of each player. Whoever has none is out. Recordings from before there were lives do not have it. */
  lives?: { of: number; left: Record<string, number> };
};
export type HallView = ColorCallView;

export type HallRun = {
  id: number;
  game: HallGameId;
  mode: HallMode;
  /** `choose`: nobody plays on this floor. It is that of a lobby. `wait`: they walk about in the world of the game until somebody starts it. */
  phase: "choose" | "wait" | "gather" | "ready" | "go" | "over";
  leftMs: number;
  players: HallPlayer[];
  view: HallView;
  /** With others: what is not as usual. Then it counts for nothing. */
  rules?: HallRules;
  /** Alone: the points to beat, as they were when it began. `top`: the first on the board of this run. */
  beat?: HallBeat;
  results?: HallResults;
  /** The banner that this player came through, and goes back out of. */
  door?: string;
  /** They are not in it: they see it from the lobby. */
  watching?: true;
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

/** What people who watch can send to those who play. A cheer is the number of one of them. */
export const HALL_CHEERS = ["👏", "🎉", "🔥", "😂", "😮", "❤️"] as const;

export type HallMessage = { type: "hall" } & (
  | { kind: "games"; games: HallCard[]; dayEndsInMs: number; doorways: HallDoorway[] }
  | { kind: "live"; games: HallLive[] }
  | { kind: "boards"; game: HallGameId; boards: HallBoards }
  | { kind: "lobby"; lobby: HallLobby | null }
  | { kind: "invite"; invite: HallInviteAway | null }
  | ({ kind: "cheer"; cheer: number } & HallFace)
  | { kind: "run"; run: HallRun | null; at?: number }
  | { kind: "wait"; run: HallRun | null }
  | { kind: "history"; game: HallGameId; days: HallDay[]; more: boolean }
  | HallReplay
  | { kind: "note"; note: HallNote }
);

/** How a game went (`hallReplay.ts`). `tape`: its lines, packed and in base64. `names`: by address, as they are now. */
export type HallReplay = { kind: "replay"; id: number; game: HallGameId; mode: HallMode; day?: string; /** What a link to it says. */ code: string; at: number; names: Record<string, string>; tape: string };

/** A run in a Room Recording: without names, and nobody in it is `me`. */
export type HallRecorded = { type: "hallRun"; run: HallRun };

/** The color of each game, on its card, its doorway and the way to it. */
export const GAME_COLORS: Record<HallGameId, string> = {
  "color-call": "#e5484d", crossfire: "#22d3ee", "long-run": "#fb923c", vault: "#d4a017", slide: "#93c5fd", "hidden-path": "#2dd4bf", "paint-rush": "#f472b6", "blend-in": "#e9c46a", skid: "#7c8cff", overboard: "#2f8df0",
};

/** The room with the doorways, and those of lobbies and runs. */
export const EXPERIENCE_HALL_ROOM_ID = "experiences";
export const isHallRunRoom = (roomId: string): boolean => roomId.startsWith("xp-");

/** What the bar of a run says, and in which tone. `wordless`: the mark says it all, and the text is for whoever does not see it. */
export type HallTask = { text: string; mark?: HTMLElement; tone?: "good" | "bad"; wordless?: boolean };
/** At the results. A game makes its other sounds itself (`worlds/ear.ts`). */
export type HallCue = "won" | "step" | "land";
/** How a replay is heard, as `WorldHost` has it for whoever plays. */
export type HallSound = {
  desk(): Desk | null;
  cue(what: HallCue): void;
  /** 3, 2, 1, go. Null: called off. */
  countIn(key: string, leftMs: number | null): void;
};

export type HallArea = { minX: number; maxX: number; minZ: number; maxZ: number };
/** What each game brings to the screen. Everything around it is in `hall.ts`. */
export interface HallGameUi {
  /** It has a window of its own over all of Space, with an end of its own. Nothing else is on screen then. */
  readonly world?: { readonly over: EndScreen; readonly picture: HTMLCanvasElement | null };
  /** News from the server, or null when the run is gone. `now` is when it came. */
  update(run: HallRun | null, now: number): void;
  /** Once per picture. Returns whether something moved. */
  frame(now: number): boolean;
  task(run: HallRun): HallTask;
  /** `task` says something else now, although nothing came from the server. */
  turned?(run: HallRun): boolean;
  /** What stands at the upper edge while they play. A game with a world of its own shows it itself. */
  meters?(run: HallRun): Meters;
  /** How far the run is, such as the round, for session replay. */
  progress(run: HallRun): string;
  /** The time that counts right now, for the line. Null without one. */
  clock(run: HallRun): { leftMs: number; totalMs: number } | null;
  /** When this player is out of the picture, and only the result is missing. Null if that is not going to happen. */
  goneAt?(run: HallRun): number | null;
  /** Nobody can walk now. */
  held(run: HallRun): boolean;
  /** What has to be in view, or null while the camera follows the player. */
  stage(run: HallRun): HallArea | null;
  dispose(): void;
}
