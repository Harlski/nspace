/**
 * Reads Pointer Trails and Player Views (written by `server/src/replay/playTrace.ts`): where the
 * mouse was, what was on screen, when the tab was in the background, which windows were opened.
 */
import fs from "node:fs";
import path from "node:path";
import { utcDay } from "../statsV2.js";
import { readLines } from "./logFile.js";
import { findVisit } from "./replayIndex.js";

const DAY_MS = 86_400_000;
/** Longest list sent, in numbers. */
const MAX_NUMBERS = 600_000;

type Batch = { t: number; s: string; r: string; p?: number[]; v?: number[]; a?: number[]; w?: (number | string)[]; q?: number[] };

/** Times are ms after `start`; places are in tiles. */
export type Trace = {
  start: number;
  /** `[ms, x, z, …]` */
  pointer: number[];
  /** `[ms, x, z, tiles high, tiles wide, degrees turned, …]` */
  view: number[];
  /** Tab in the background: `[from ms, to ms, …]` */
  away: number[];
  /** `[ms, name, …]` */
  windows: (number | string)[];
  /** `[ms, frames per second, slowest frame ms, ms to the server, …]` */
  quality: number[];
};

export function traceFile(day: string): string {
  return path.join(path.resolve(process.env.EVENT_LOG_DIR ?? "server/data/events"), "trace", `trace-${day}.jsonl`);
}

/** Every batch of these sessions between two moments, in the order they came. */
export async function readTraceBatches(sessions: ReadonlySet<string>, from: number, to: number, visit: (b: Batch) => void): Promise<void> {
  for (let day = Date.parse(`${utcDay(from)}T00:00:00Z`); day <= to + 60_000; day += DAY_MS) {
    const file = traceFile(utcDay(day));
    const size = await fs.promises.stat(file).then((s) => s.size, () => 0);
    if (size === 0) continue;
    await readLines(file, 0, size, (line) => {
      const head = /^\{"t":\d+,"s":"([^"\\]*)"/.exec(line.toString("latin1", 0, 120));
      if (!head || !sessions.has(head[1]!)) return;
      try {
        visit(JSON.parse(line.toString("utf8")) as Batch);
      } catch {
        /* cut off */
      }
    });
  }
}

/** Rows of `width` with their time first, turned from "ms ago" into ms after `start`, in order. */
function rows(list: readonly number[] | undefined, width: number, sent: number, start: number, out: number[], scale: (row: number[]) => number[]): void {
  if (!list || out.length > MAX_NUMBERS) return;
  const add: number[][] = [];
  for (let i = 0; i + width <= list.length; i += width) {
    add.push([sent - list[i]! - start, ...scale(list.slice(i + 1, i + width))]);
  }
  add.sort((a, b) => a[0]! - b[0]!);
  for (const row of add) out.push(...row);
}

const tiles = (n: number): number => n / 10;

export async function getTrace(sessionId: string, dayHint?: string): Promise<Trace | null> {
  const visit = await findVisit(sessionId, dayHint);
  if (!visit) return null;
  const start = visit.startedAt;
  const out: Trace = { start, pointer: [], view: [], away: [], windows: [], quality: [] };
  const tab: number[] = [];
  await readTraceBatches(new Set(visit.parts.map((p) => p.sessionId)), start, visit.endsAt, (b) => {
    rows(b.p, 3, b.t, start, out.pointer, ([x, z]) => [tiles(x!), tiles(z!)]);
    rows(b.v, 6, b.t, start, out.view, ([x, z, h, w, yaw]) => [tiles(x!), tiles(z!), tiles(h!), tiles(w!), yaw!]);
    rows(b.a, 2, b.t, start, tab, (r) => r);
    for (let i = 0; b.w && i < b.w.length; i += 2) out.windows.push(b.t - Number(b.w[i]) - start, String(b.w[i + 1]));
    if (b.q) out.quality.push(b.t - start, ...b.q);
  });
  for (let i = 0; i < tab.length; i += 2) {
    const [t, away] = [tab[i]!, tab[i + 1]!];
    const open = out.away.length % 2 === 1;
    if (away === 1 && !open) out.away.push(t);
    else if (away === 0 && open) out.away.push(t);
  }
  if (out.away.length % 2 === 1) out.away.push(visit.endsAt - start);
  return out;
}
