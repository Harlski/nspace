/**
 * Automation Review: clues that a player's mining may be done by a program, next to each other
 * for everybody who mined enough to compare. It says how unusual somebody is among the others,
 * never whether they are a program: careful people can look the same. A person decides, and the
 * limits an admin chooses are kept on the game server, not here.
 *
 *  - `steady`: always the same pause between getting a block and walking on
 *  - `route`: after each block, always the same next one
 *  - `longest`: hours of play without a five-minute break
 *  - `still`: blocks mined on a desktop without the mouse having moved to them
 *  - `silent`: blocks mined while the game page sent no screen details at all
 */
import fs from "node:fs";
import { readLines } from "./logFile.js";
import { BREAK_MS, type SessionFacts } from "./playFacts.js";
import { daysBetween, walletKey, type DayIndex } from "./replayIndex.js";
import { traceFile } from "./trace.js";

/** Fewer than this says nothing about a rhythm. */
const MIN_PAUSES = 50;
/** Moving the mouse to another block leaves at least this many points. A jump leaves one or two. */
const MOVED_POINTS = 3;
/** Blocks further apart in time are not one after the other. */
const NEXT_BLOCK_MS = 120_000;
const MIN_STILL = 30;
/** Today's traces are looked at again this often. */
const TRACE_FRESH_MS = 60_000;
const MAX_PLAYERS = 300;

export const CLUES = ["steady", "route", "longest", "still", "silent"] as const;
export type Clue = (typeof CLUES)[number];

export type AutomationRow = {
  address: string;
  mined: number;
  activeMs: number;
  days: number;
  chats: number;
  /** Typical pause after a block, in ms. */
  pauseMs: number | null;
  /** How far the middle half of the pauses is spread, as a share of the typical one. 0 = a clock. */
  steady: number | null;
  /** Share of blocks followed by the block that usually follows. */
  route: number;
  /** Longest play without a break, in ms, and when it began. */
  longest: number;
  longestFrom: number;
  /** Share of desktop blocks mined without moving the mouse there; null when not known. */
  still: number | null;
  silent: number;
  /** For each clue: the share of the others who are less unusual, 0–1. */
  ahead: Partial<Record<Clue, number>>;
};

type MouseFacts = { desktop: number; still: number; silent: number };

const mouseDays = new Map<string, { size: number; at: number; found: Map<string, MouseFacts> }>();

/** Test helper. */
export function clearAutomationCache(): void {
  mouseDays.clear();
}

/** What the traces of one day say about the sessions that mined. */
async function mouseFacts(day: DayIndex): Promise<Map<string, MouseFacts>> {
  const file = traceFile(day.day);
  const size = await fs.promises.stat(file).then((s) => s.size, () => 0);
  const had = mouseDays.get(day.day);
  if (had && (had.size === size || Date.now() - had.at < TRACE_FRESH_MS)) return had.found;
  const found = new Map<string, MouseFacts>();
  if (size > 0) {
    const points = new Map<string, number[]>();
    let first = Infinity;
    let last = 0;
    await readLines(file, 0, size, (line) => {
      const head = /^\{"t":(\d+),"s":"([^"\\]*)"/.exec(line.toString("latin1", 0, 120));
      if (!head) return;
      const t = Number(head[1]);
      first = Math.min(first, t);
      last = Math.max(last, t);
      if (!day.facts.get(head[2]!)?.minedAt.length) return;
      let list = points.get(head[2]!);
      if (!list) points.set(head[2]!, (list = []));
      try {
        const p = (JSON.parse(line.toString("utf8")) as { p?: number[] }).p;
        for (let i = 0; p && i < p.length; i += 3) list.push(t - p[i]!);
      } catch {
        /* cut off */
      }
    });
    for (const [id, s] of day.facts) {
      const mined = s.minedAt.filter((t) => t >= first && t <= last);
      if (mined.length === 0) continue;
      const list = points.get(id);
      if (!list) found.set(id, { desktop: 0, still: 0, silent: mined.length });
      else if (day.slice(id)?.row.device === "desktop") found.set(id, stillOnes(s, list, first));
    }
  }
  mouseDays.set(day.day, { size, at: Date.now(), found });
  return found;
}

function stillOnes(s: SessionFacts, points: number[], from: number): MouseFacts {
  points.sort((a, b) => a - b);
  const out: MouseFacts = { desktop: 0, still: 0, silent: 0 };
  let next = 0;
  for (let i = 1; i < s.minedAt.length; i++) {
    const [a, b] = [s.minedAt[i - 1]!, s.minedAt[i]!];
    if (a < from || b - a > NEXT_BLOCK_MS || s.blocks[i] === s.blocks[i - 1]) continue;
    while (next < points.length && points[next]! <= a) next++;
    let n = 0;
    while (next + n < points.length && points[next + n]! <= b) n++;
    out.desktop += 1;
    if (n < MOVED_POINTS) out.still += 1;
  }
  return out;
}

type Player = {
  address: string;
  activeMs: number;
  chats: number;
  days: Set<string>;
  pauses: number[];
  mined: { t: number; block: number }[];
  stretches: [number, number][];
  mouse: MouseFacts;
};

function quantile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
}

function sameRoute(blocks: number[]): number {
  const after = new Map<number, Map<number, number>>();
  for (let i = 1; i < blocks.length; i++) {
    let m = after.get(blocks[i - 1]!);
    if (!m) after.set(blocks[i - 1]!, (m = new Map()));
    m.set(blocks[i]!, (m.get(blocks[i]!) ?? 0) + 1);
  }
  let usual = 0;
  for (const m of after.values()) usual += Math.max(...m.values());
  return blocks.length > 1 ? usual / (blocks.length - 1) : 0;
}

function longestStretch(stretches: [number, number][]): { longest: number; longestFrom: number } {
  stretches.sort((a, b) => a[0] - b[0]);
  let [from, to] = stretches[0] ?? [0, 0];
  let best = { longest: to - from, longestFrom: from };
  for (const [a, b] of stretches) {
    if (a - to > BREAK_MS) from = a;
    to = Math.max(to, b);
    if (to - from > best.longest) best = { longest: to - from, longestFrom: from };
  }
  return best;
}

function toRow(p: Player): AutomationRow {
  const pauses = p.pauses.sort((a, b) => a - b);
  const typical = quantile(pauses, 0.5);
  const enough = pauses.length >= MIN_PAUSES;
  return {
    address: p.address,
    mined: p.mined.length,
    activeMs: p.activeMs,
    days: p.days.size,
    chats: p.chats,
    pauseMs: enough ? typical : null,
    steady: enough ? (quantile(pauses, 0.75) - quantile(pauses, 0.25)) / Math.max(1, typical) : null,
    route: sameRoute(p.mined.sort((a, b) => a.t - b.t).map((m) => m.block)),
    ...longestStretch(p.stretches),
    still: p.mouse.desktop >= MIN_STILL ? p.mouse.still / p.mouse.desktop : null,
    silent: p.mouse.silent,
    ahead: {},
  };
}

/** Fills in `ahead`: how many of the others are less unusual, clue by clue. */
function compare(rows: AutomationRow[]): void {
  for (const clue of CLUES) {
    // A smaller spread is the unusual one; with the others it is a bigger number.
    const unusual = (r: AutomationRow): number | null => (clue === "steady" ? (r.steady === null ? null : -r.steady) : r[clue]);
    const known = rows.filter((r) => unusual(r) !== null);
    const values = known.map((r) => unusual(r)!).sort((a, b) => a - b);
    if (values.length < 2 || values[0] === values[values.length - 1]) continue;
    for (const r of known) {
      const v = unusual(r)!;
      let less = 0;
      while (less < values.length && values[less]! < v) less++;
      r.ahead[clue] = less / (values.length - 1);
    }
  }
}

export type AutomationReview = {
  /** Players with enough blocks to compare. */
  compared: number;
  miners: number;
  /** Days that had traces, so the mouse clues are known. */
  traceDays: number;
  players: AutomationRow[];
};

export async function getAutomationReview(from: string, to: string, minMined: number): Promise<AutomationReview> {
  const players = new Map<string, Player>();
  let traceDays = 0;
  for (const day of await daysBetween(from, to)) {
    const mouse = await mouseFacts(day);
    if (mouseDays.get(day.day)?.size) traceDays += 1;
    for (const { row } of day.slices()) {
      const key = walletKey(row.address);
      let p = players.get(key);
      if (!p) {
        p = { address: row.address, activeMs: 0, chats: 0, days: new Set(), pauses: [], mined: [], stretches: [], mouse: { desktop: 0, still: 0, silent: 0 } };
        players.set(key, p);
      }
      p.activeMs += row.activeMs;
      p.chats += row.chats;
      const s = day.facts.get(row.sessionId);
      if (!s) continue;
      if (s.minedAt.length > 0) p.days.add(day.day);
      for (const ms of s.pauses) p.pauses.push(ms);
      s.minedAt.forEach((t, i) => p.mined.push({ t, block: s.blocks[i]! }));
      for (let i = 0; i < s.stretches.length; i += 2) p.stretches.push([s.stretches[i]!, s.stretches[i + 1]!]);
      const m = mouse.get(row.sessionId);
      if (m) for (const k of ["desktop", "still", "silent"] as const) p.mouse[k] += m[k];
    }
  }
  const miners = [...players.values()].filter((p) => p.mined.length > 0);
  const rows = miners.filter((p) => p.mined.length >= minMined).map(toRow);
  compare(rows);
  const unusual = (r: AutomationRow): number => {
    const known = CLUES.flatMap((c) => r.ahead[c] ?? []);
    return known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  };
  rows.sort((a, b) => unusual(b) - unusual(a) || b.mined - a.mined);
  return { compared: rows.length, miners: miners.length, traceDays, players: rows.slice(0, MAX_PLAYERS) };
}
