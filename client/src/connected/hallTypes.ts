/** What the server says about the Experience Hall. Must match `server/src/hall/wire.ts` (see `hall.test.ts`). */

export type HallGameId = "color-call";
export type HallMode = "alone" | "daily" | "together";
export const HALL_MODES: readonly HallMode[] = ["alone", "daily", "together"];
export type HallNote = "busy" | "missed" | "dailyDone" | "dropped" | "closed" | "gameClosed" | "failed" | "slowDown";
export type HallStanding = { points: number; place: number; of: number } | null;

export type HallLive = { id: HallGameId; waiting: number; startsInMs: number | null; playing: number };
export type HallCard = HallLive & {
  min: number;
  max: number;
  best: HallStanding;
  today: HallStanding;
  wins: HallStanding;
  dailyDone: boolean;
  leader: { name: string; points: number } | null;
};
export type HallDoorway = { game: HallGameId; at: { x: number; z: number } };
export type HallRow = { name: string; points: number; me: boolean };
export type HallBoards = Record<HallMode, HallRow[]> & { yesterday: HallRow | null };
export type HallLine = { game: HallGameId; names: string[]; min: number; max: number; startsInMs: number | null; joined: boolean };
export type HallPlayer = { address: string; name: string; me: boolean; out: boolean; points: number; gained: number };
/** `steps`: how much of `trail` they got past. `tile`: the color they went down with. */
export type HallResultRow = { address: string; name: string; place: number; points: number; left: boolean; me: boolean; steps: number; tile: number | null };
export type HallResults = { rows: HallResultRow[]; trail: number[]; dropped: boolean; record: boolean; standing: HallStanding };

export type ColorCallView = {
  round: number;
  kind: "call" | "memory" | "cracks" | "luck";
  /** `look`: what the floor shows is hidden again. `show`: nobody walks any more, and the colors are back. */
  step: "look" | "move" | "show" | "drop" | "back";
  leftMs: number;
  totalMs: number;
  call: number;
  /** Row by row: a digit is a color, `n` has none, `s` holds, `x` is cracked, `.` is not there. */
  cells: string;
  fell: string[];
  again: boolean;
};
export type HallView = ColorCallView;

export type HallRun = {
  id: number;
  game: HallGameId;
  mode: HallMode;
  /** `choose`: through a banner onto the floor of the game, and they have yet to say how they want to play. */
  phase: "choose" | "gather" | "ready" | "go" | "over";
  leftMs: number;
  players: HallPlayer[];
  view: HallView;
  results?: HallResults;
  /** The banner that this player came through, and goes back out of. */
  door?: string;
};

export type HallMessage = { type: "hall" } & (
  | { kind: "games"; games: HallCard[]; dayEndsInMs: number; doorways: HallDoorway[] }
  | { kind: "live"; games: HallLive[] }
  | { kind: "boards"; game: HallGameId; boards: HallBoards }
  | { kind: "line"; line: HallLine | null }
  | { kind: "run"; run: HallRun | null }
  | { kind: "note"; note: HallNote }
);

/** A run in a Room Recording: without names, and nobody in it is `me`. */
export type HallRecorded = { type: "hallRun"; run: HallRun };

/** The color of each game, on its card, its doorway and the way to it. */
export const GAME_COLORS: Record<HallGameId, string> = { "color-call": "#e5484d" };

/** The room with the doorways, and those that runs get for themselves. */
export const EXPERIENCE_HALL_ROOM_ID = "experiences";
export const isHallRunRoom = (roomId: string): boolean => roomId.startsWith("xp-");

/** What the bar of a run says, and in which tone. */
export type HallTask = { text: string; mark?: HTMLElement; tone?: "good" | "bad" };
export type HallCue = "call" | "fall" | "held" | "fell" | "won" | "step" | "land";

/** What each game brings to the screen. Everything around it is in `hall.ts`. */
export interface HallGameUi {
  /** News from the server, or null when the run is gone. `now` is when it came. */
  update(run: HallRun | null, now: number): void;
  /** Once per picture. Returns whether something moved. */
  frame(now: number): boolean;
  task(run: HallRun): HallTask;
  /** What to do now, large in the middle for a moment, when that has just been said. */
  ask?(run: HallRun): HallTask | null;
  /** How far the run is, such as the round. */
  progress(run: HallRun): string;
  /** The time that counts right now, for the bar. Null without one. */
  clock(run: HallRun): { leftMs: number; totalMs: number } | null;
  /** When this player is out of the picture, and only the result is missing. Null if that is not going to happen. */
  goneAt?(run: HallRun): number | null;
  /** Nobody can walk now. */
  held(run: HallRun): boolean;
  /** What has to be in view, or null while the camera follows the player. */
  stage(run: HallRun): { minX: number; maxX: number; minZ: number; maxZ: number } | null;
  dispose(): void;
}
