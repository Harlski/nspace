/** What a kind of game has to provide. Add one here to open a new kind to addon makers. */

export type Ref = "p1" | "p2";
export const other = (ref: Ref): Ref => (ref === "p1" ? "p2" : "p1");

export type Outcome = { winners: Ref[]; why: "line" | "full" | "score" | "timeout" | "left" };

/** Why a move was refused. Shown to the front end, so the words are part of the contract. */
export type MoveRefusal = "not-your-turn" | "not-allowed" | "already" | "not-now";

/** Something Space draws in the world for everyone in the room. Never holds a hidden choice. */
export type WorldShow =
  | { stage: "choose"; locked: [boolean, boolean] }
  | { stage: "reveal"; choices: [string | null, string | null]; msAgo: number };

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
}

export interface GameKind {
  readonly capability: string;
  readonly calls: readonly string[];
  /** Problems in the `rules` of an addon.json, in words for its maker. Empty when it is fine. */
  problems(rules: Record<string, unknown>): string[];
  start(rules: Record<string, unknown>, o: { first: Ref; now: number }): Round;
}

/** Problems with the fields of `value`: missing, unknown, or refused by their check. */
export function fieldProblems(
  where: string,
  value: unknown,
  fields: Record<string, (v: unknown) => string | null>
): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [`${where} must be an object`];
  const o = value as Record<string, unknown>;
  const out = Object.keys(o)
    .filter((k) => !Object.hasOwn(fields, k))
    .map((k) => `${where}.${k} is not a known setting`);
  for (const [k, check] of Object.entries(fields)) {
    const problem = Object.hasOwn(o, k) ? check(o[k]) : "is missing";
    if (problem) out.push(`${where}.${k} ${problem}`);
  }
  return out;
}

export const whole = (min: number, max: number) => (v: unknown): string | null =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? null : `must be a whole number from ${min} to ${max}`;

export const oneOf = (...values: string[]) => (v: unknown): string | null =>
  values.includes(v as string) ? null : `must be ${values.map((x) => `"${x}"`).join(" or ")}`;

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
