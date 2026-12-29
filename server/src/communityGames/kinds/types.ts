/** What a kind of game has to provide. Add one here to open a new kind to addon makers. */

export type Ref = "p1" | "p2";
export const other = (ref: Ref): Ref => (ref === "p1" ? "p2" : "p1");

export type Outcome = { winners: Ref[]; why: "line" | "full" | "stuck" | "score" | "timeout" | "left" };

/** Why a move was refused. Shown to the front end, so the words are part of the contract. */
export type MoveRefusal = "not-your-turn" | "not-allowed" | "already" | "not-now";

/** Something Space draws in the world for everyone in the room. Never holds a hidden choice. */
export type WorldShow =
  | { stage: "choose"; locked: [boolean, boolean] }
  | { stage: "reveal"; choices: [string | null, string | null]; msAgo: number };

/** How Space shows over the players' heads who won, in every game without an ending of its own. */
export const FINISHES = ["crown", "trophy", "flags", "rockets", "balloons"] as const;
export type Finish = (typeof FINISHES)[number];
export type FinishShow = { stage: "finish"; finish: Finish; winner: 0 | 1; msAgo: number };

/** One running game between two players. The server owns it; it changes only in here. */
export interface Round {
  readonly outcome: Outcome | null;
  /** `turn` is the turn or round the player saw when they made the move. */
  move(ref: Ref, fn: string, args: unknown, turn: unknown, now: number): MoveRefusal | null;
  /** When {@link expire} has to run next. */
  deadline(): number;
  expire(now: number): void;
  leave(ref: Ref): void;
  /** What everybody who watches may see. */
  view(): Record<string, unknown>;
  /** What only this player may see. */
  you(ref: Ref): Record<string, unknown> | null;
  /** Players the game is waiting for. */
  active(): Ref[];
  scores(): Record<Ref, number> | null;
  show(now: number): WorldShow | null;
  /** Whether this game's own show has already told who won. Otherwise Space shows one of {@link FINISHES}. */
  ownFinish(): boolean;
}

/** Somebody in a place: `p1`, `p2` and so on. While the place is there nobody else gets it. */
export type GuestRef = `p${number}`;

/**
 * A place in a world of its own: people come and go one by one, without an invitation. It has no turns
 * and no winner. What counts is how far each of them gets, in `points`. Most places have no end. One with
 * {@link PlaceKind.place `rooms`} begins on the clock, and is over at some time.
 */
export interface Place {
  /** They are here, and not in it yet: their screen may still be dark. */
  enter(ref: GuestRef, now: number): void;
  /** Lost the connection. {@link enter} is not called again when they are back. */
  away(ref: GuestRef, now: number): void;
  leave(ref: GuestRef, now: number): void;
  move(ref: GuestRef, fn: string, args: unknown, now: number): MoveRefusal | null;
  /** Ten times a second. */
  tick(now: number): void;
  /** What has happened since the last call, for everybody in it. Null: nothing. */
  news(): Record<string, unknown> | null;
  /** All of it, for somebody who comes in, and for a recording. */
  view(now: number): Record<string, unknown>;
  /** Only with `rooms`: it has come to its end. What there is to see stays. */
  over?(): boolean;
  /** Points made since the last call. `run`: how, once it is over, to be shown to others later on. */
  runs(): { ref: GuestRef; points: number; run: unknown }[];
  /** For the room they came from: up to `height` (0 to 1) and back, in `ms`. */
  hops(): { ref: GuestRef; height: number; ms: number; turns: number }[];
}

/** `startsAt`: only with `rooms`. People are in it before that, and warm up. `mode`: only with `modes`. */
export type PlaceOptions = { now: number; random: () => number; startsAt?: number; mode?: string };

/** What every kind has. Each is a {@link RoundKind} or a {@link PlaceKind}. */
export interface GameKind {
  readonly capability: string;
  readonly calls: readonly string[];
  /** The parts of `rules` in an addon.json, next to `lobby`. */
  readonly parts: readonly string[];
  /** Problems in the `rules` of an addon.json, in words for its maker. Empty when it is fine. */
  problems(rules: Record<string, unknown>): string[];
}

/** A game for two, beside everybody else in the room they are in. */
export interface RoundKind extends GameKind {
  start(rules: Record<string, unknown>, o: { first: Ref; now: number }): Round;
}

/**
 * A place in a world of its own, for `place.most` people at a time. Without `rooms` it is always open.
 * With them `count` rooms wait, and one begins every `everyMs`. `tenths`: points are tenths, 342 is 34.2.
 * `modes`: ways to play it, of which everybody chooses one when they come. Each has people and marks of its
 * own. The page of the game shows them and calls `place.mode`; until then they are in the first one.
 */
export interface PlaceKind extends GameKind {
  readonly place: { readonly most: number; readonly tenths?: true; readonly modes?: readonly string[]; readonly rooms?: { readonly count: number; readonly everyMs: number } };
  open(rules: Record<string, unknown>, o: PlaceOptions): Place;
}

export const isPlaceKind = (kind: GameKind): kind is PlaceKind => "place" in kind;

/** Problems with the fields of `value`: missing (unless `optional`), unknown, or refused by their check. */
export function fieldProblems(
  where: string,
  value: unknown,
  fields: Record<string, (v: unknown) => string | null>,
  optional: typeof fields = {}
): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [`${where} must be an object`];
  const o = value as Record<string, unknown>;
  // A problem further inside starts with its own `.field`.
  const say = (k: string, problem: string): void => void out.push(`${where}.${k}${problem.startsWith(".") ? "" : " "}${problem}`);
  const out = Object.keys(o)
    .filter((k) => !Object.hasOwn(fields, k) && !Object.hasOwn(optional, k))
    .map((k) => `${where}.${k} is not a known setting`);
  for (const [k, check] of Object.entries(fields)) {
    const problem = Object.hasOwn(o, k) ? check(o[k]) : "is missing";
    if (problem) say(k, problem);
  }
  for (const [k, check] of Object.entries(optional)) {
    const problem = Object.hasOwn(o, k) ? check(o[k]) : null;
    if (problem) say(k, problem);
  }
  return out;
}

export const whole = (min: number, max: number) => (v: unknown): string | null =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? null : `must be a whole number from ${min} to ${max}`;

export const oneOf = (...values: string[]) => (v: unknown): string | null =>
  values.includes(v as string) ? null : `must be ${values.map((x) => `"${x}"`).join(" or ")}`;

/** `rules.turns`, for the kinds in which the players take turns. */
export type Turns = { first: "random" | "inviter"; seconds: number; timeout: "forfeit" };

export const turnsProblems = (turns: unknown): string[] =>
  fieldProblems("rules.turns", turns, {
    first: oneOf("random", "inviter"),
    seconds: whole(10, 120),
    timeout: oneOf("forfeit"),
  });

/** The arguments of a call: exactly these keys, each a whole number from 0 to its limit. */
export function wholeArgs(args: unknown, limits: Record<string, number>): Record<string, number> | null {
  if (!args || typeof args !== "object" || Array.isArray(args)) return null;
  const o = args as Record<string, unknown>;
  const keys = Object.keys(limits);
  if (Object.keys(o).length !== keys.length) return null;
  for (const k of keys) {
    if (!Object.hasOwn(o, k) || !Number.isInteger(o[k]) || (o[k] as number) < 0 || (o[k] as number) >= limits[k]!) return null;
  }
  return o as Record<string, number>;
}
