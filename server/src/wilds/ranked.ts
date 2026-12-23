/**
 * Ranked runs: one per wallet per UTC day, played in the normal shared Wilds. A result is the
 * deepest zone reached and how long it took to get there (or to clear the summit). The board
 * keeps recent days in full and every wallet's best result ever.
 *
 * Ordering: cleared first, then deeper, then faster, then whoever finished first.
 */

export type RankedEnd = "cleared" | "knockout" | "left" | "abandoned";

export type RankedResult = {
  address: string;
  /** UTC day (YYYY-MM-DD) the run counted for: the day it started. */
  day: string;
  /** Deepest zone index reached. */
  depth: number;
  cleared: boolean;
  /** Time from the start to reaching `depth` (or to the summit when cleared). */
  timeMs: number;
  endedAt: number;
  end: RankedEnd;
};

export type RankedBoardSnapshot = {
  results: RankedResult[];
  best: Record<string, RankedResult>;
  /** Every day before this one (YYYY-MM-DD) has its podium. */
  settledBefore?: string | null;
};

/** Full results are kept this many days back (all-time bests are kept forever). */
export const RANKED_KEEP_DAYS = 30;
/**
 * A ranked run whose player is gone (not in any Wilds zone) this long after starting is
 * recorded as abandoned, so a run left open by a disconnect still lands on the board.
 */
export const RANKED_ABANDON_MS = 2 * 60 * 60 * 1000;

export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function compareResults(a: RankedResult, b: RankedResult): number {
  if (a.cleared !== b.cleared) return a.cleared ? -1 : 1;
  if (a.depth !== b.depth) return b.depth - a.depth;
  if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
  return a.endedAt - b.endedAt;
}

function sanitizeResult(raw: unknown): RankedResult | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const depth = Math.floor(Number(o.depth));
  const timeMs = Math.floor(Number(o.timeMs));
  const endedAt = Number(o.endedAt);
  const end = o.end;
  if (
    typeof o.address !== "string" ||
    typeof o.day !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(o.day) ||
    !Number.isFinite(depth) ||
    depth < 1 ||
    !Number.isFinite(timeMs) ||
    timeMs < 0 ||
    !Number.isFinite(endedAt) ||
    (end !== "cleared" && end !== "knockout" && end !== "left" && end !== "abandoned")
  ) {
    return null;
  }
  return { address: o.address, day: o.day, depth, cleared: o.cleared === true, timeMs, endedAt, end };
}

export class RankedBoard {
  private results: RankedResult[] = [];
  private readonly best = new Map<string, RankedResult>();
  settledBefore: string | null = null;

  constructor(snapshot?: RankedBoardSnapshot | null) {
    for (const r of snapshot?.results ?? []) {
      const s = sanitizeResult(r);
      if (s) this.results.push(s);
    }
    for (const r of Object.values(snapshot?.best ?? {})) {
      const s = sanitizeResult(r);
      if (s) this.best.set(s.address, s);
    }
    const settled = snapshot?.settledBefore;
    if (typeof settled === "string" && /^\d{4}-\d{2}-\d{2}$/.test(settled)) this.settledBefore = settled;
  }

  /** Adds a finished run. Returns its rank for that day and whether it beat the wallet's best. */
  record(r: RankedResult): { rankToday: number; personalBest: boolean } {
    this.results.push(r);
    const prev = this.best.get(r.address);
    const personalBest = !prev || compareResults(r, prev) < 0;
    if (personalBest) this.best.set(r.address, r);
    this.prune(r.endedAt);
    return { rankToday: this.rankOn(r.day, r.address) ?? 0, personalBest };
  }

  /** Results for a day, best first (one per wallet: there is one ranked run per day). */
  day(day: string, limit = 10): RankedResult[] {
    return this.results
      .filter((r) => r.day === day)
      .sort(compareResults)
      .slice(0, limit);
  }

  allTime(limit = 10): RankedResult[] {
    return [...this.best.values()].sort(compareResults).slice(0, limit);
  }

  /** 1-based rank of a wallet's result on a day, or null when it has none. */
  rankOn(day: string, address: string): number | null {
    const i = this.day(day, Number.MAX_SAFE_INTEGER).findIndex((r) => r.address === address);
    return i < 0 ? null : i + 1;
  }

  resultOn(day: string, address: string): RankedResult | null {
    return this.results.find((r) => r.day === day && r.address === address) ?? null;
  }

  /** Every result still kept for a wallet. */
  resultsOf(address: string): RankedResult[] {
    const kept = this.results.filter((r) => r.address === address);
    const best = this.best.get(address);
    return best && !kept.some((r) => r.day === best.day) ? [...kept, best] : kept;
  }

  /** Days that have results, oldest first. */
  days(): string[] {
    return [...new Set(this.results.map((r) => r.day))].sort();
  }

  bestOf(address: string): RankedResult | null {
    return this.best.get(address) ?? null;
  }

  rankAllTime(address: string): number | null {
    const i = this.allTime(Number.MAX_SAFE_INTEGER).findIndex((r) => r.address === address);
    return i < 0 ? null : i + 1;
  }

  private prune(now: number): void {
    const cutoff = utcDay(now - RANKED_KEEP_DAYS * 24 * 60 * 60 * 1000);
    this.results = this.results.filter((r) => r.day >= cutoff);
  }

  snapshot(): RankedBoardSnapshot {
    return {
      results: this.results.map((r) => ({ ...r })),
      best: Object.fromEntries([...this.best].map(([a, r]) => [a, { ...r }])),
      settledBefore: this.settledBefore,
    };
  }
}
