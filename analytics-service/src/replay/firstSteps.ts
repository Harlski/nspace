/**
 * The first ten minutes of new players: how many walk, start mining, get their first NIM, and
 * where the others stop. New means the wallet never signed in before the range.
 */
import { addressesSeenBefore } from "../eventLogAnalytics.js";
import { STEPS, type Step } from "./playFacts.js";
import { daysBetween, visitsBetween, walletKey, type VisitRow } from "./replayIndex.js";

export const FIRST_MS = 10 * 60_000;
/** One after the other; `talk` is only counted. */
const WAY = ["walk", "mine", "nim"] as const;
/** Where somebody stopped: the last thing they did get to. */
export const STOPS = ["arrive", ...WAY] as const;
export type Stop = (typeof STOPS)[number];
const MAX_VISITS = 200;

export type FirstVisit = VisitRow & {
  stop: Stop;
  /** Ms after signing in, for what they got to in the first ten minutes. */
  steps: Partial<Record<Step, number>>;
  cameBack: boolean;
};

export type FirstSteps = {
  players: number;
  cameBack: number;
  /** Players who got there in the first ten minutes, and how long the typical one took. */
  steps: Record<Step, { players: number; typicalMs: number | null }>;
  stops: Record<Stop, number>;
  /** Newest first. */
  total: number;
  visits: FirstVisit[];
};

export async function getFirstSteps(from: string, to: string, opts: { device?: string; stop?: Stop } = {}): Promise<FirstSteps> {
  const old = new Set([...(await addressesSeenBefore(from))].map(walletKey));
  const facts = new Map<string, Partial<Record<Step, number>>>();
  for (const day of await daysBetween(from, to)) {
    for (const [id, s] of day.facts) facts.set(id, { ...s.first, ...facts.get(id) });
  }
  const found = new Map<string, FirstVisit>();
  for (const visit of await visitsBetween(from, to)) {
    const row = visit.row();
    const key = walletKey(row.address);
    // A guest is somebody new every time.
    if (old.has(key) || key.startsWith("guest:")) continue;
    const had = found.get(key);
    if (had) {
      had.cameBack = true;
      continue;
    }
    const steps: FirstVisit["steps"] = {};
    for (const { sessionId } of visit.parts) {
      for (const step of STEPS) {
        const t = (facts.get(sessionId)?.[step] ?? Infinity) - row.startedAt;
        if (t <= FIRST_MS && steps[step] === undefined) steps[step] = Math.max(0, t);
      }
    }
    // Mining somewhere needs no walk first, so the furthest one counts.
    const stop = [...WAY].reverse().find((s) => steps[s] !== undefined) ?? "arrive";
    found.set(key, { ...row, stop, steps, cameBack: false });
  }
  const all = [...found.values()].filter((v) => !opts.device || v.device === opts.device);
  const reached = (step: Step): FirstSteps["steps"][Step] => {
    const at = WAY.indexOf(step as (typeof WAY)[number]);
    const times = all.flatMap((v) => v.steps[step] ?? []).sort((a, b) => a - b);
    return {
      players: at < 0 ? times.length : all.filter((v) => STOPS.indexOf(v.stop) > at).length,
      typicalMs: times[Math.floor(times.length / 2)] ?? null,
    };
  };
  const visits = all.filter((v) => !opts.stop || v.stop === opts.stop).sort((a, b) => b.startedAt - a.startedAt);
  return {
    players: all.length,
    cameBack: all.filter((v) => v.cameBack).length,
    steps: { walk: reached("walk"), mine: reached("mine"), nim: reached("nim"), talk: reached("talk") },
    stops: Object.fromEntries(STOPS.map((s) => [s, all.filter((v) => v.stop === s).length])) as Record<Stop, number>,
    total: visits.length,
    visits: visits.slice(0, MAX_VISITS),
  };
}
