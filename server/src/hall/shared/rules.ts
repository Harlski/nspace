/**
 * What whoever invites can change about a game with others, and a seed that brings the same game again. The server
 * and the client have the same file (`server/test/hallRecords.test.ts`).
 */

export type RuleKey = "pace" | "time" | "lives" | "waves" | "crossings" | "crowd";
/** Only what is not as usual. `pace`: in percent. `time`: in seconds. */
export type HallRules = Partial<Record<RuleKey, number>> & { seed?: string };

type Choice = { of: readonly number[]; usual: number };
const PACE: Choice = { of: [60, 80, 100, 125, 150], usual: 100 };
const LIVES: Choice = { of: [1, 2, 3, 5], usual: 3 };
const TIME: Choice = { of: [60, 90, 120, 180], usual: 90 };

/** In the order they stand in. */
export const RULES: Readonly<Record<string, Partial<Record<RuleKey, Choice>>>> = {
  "color-call": { pace: PACE, lives: LIVES },
  crossfire: { pace: PACE, lives: LIVES, waves: { of: [3, 5, 8], usual: 5 } },
  "long-run": { pace: PACE, time: TIME },
  vault: { pace: PACE, time: TIME },
  slide: { time: TIME },
  "hidden-path": { pace: PACE, crossings: { of: [2, 3, 4, 5], usual: 3 } },
  "paint-rush": { time: { of: [45, 75, 120, 180], usual: 75 } },
  "blend-in": { time: TIME, crowd: { of: [8, 14, 20], usual: 14 } },
  skid: { time: TIME },
  overboard: { pace: PACE, lives: LIVES },
};

export const SEED_MAX = 24;
/** Letters of any language, digits, and what stands between them. */
export const plainSeed = (raw: string): string => raw.normalize("NFC").replace(/[^\p{L}\p{N} _-]/gu, "").replace(/\s+/g, " ").trimStart().slice(0, SEED_MAX);

/** What is left of what somebody asks for: only choices that this game has, and nothing that is as usual. */
export function readRules(game: string, raw: unknown): HallRules {
  const said = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const rules: HallRules = {};
  for (const [key, { of, usual }] of Object.entries(RULES[game] ?? {}) as Array<[RuleKey, Choice]>) {
    const v = said[key];
    if (typeof v === "number" && v !== usual && of.includes(v)) rules[key] = v;
  }
  const seed = typeof said.seed === "string" ? plainSeed(said.seed.slice(0, 4 * SEED_MAX)).trimEnd() : "";
  if (seed) rules.seed = seed;
  return rules;
}

/** Then it is no game like all the others, and counts for nothing. */
export const isCustom = (rules: HallRules): boolean => Object.keys(rules).length > 0;

export const ruleOf = (game: string, rules: HallRules, key: RuleKey): number => rules[key] ?? RULES[game]?.[key]?.usual ?? 0;
/** What a time becomes at this pace. */
export const atPace = (ms: number, game: string, rules: HallRules): number => (ms * 100) / (ruleOf(game, rules, "pace") || 100);
