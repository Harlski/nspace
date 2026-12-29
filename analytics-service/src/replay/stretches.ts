/**
 * Says a visit in a few lines: runs of the same kind of play ("mined 14 blocks in 12 minutes")
 * instead of one line per action.
 */
import { isPitchRoom, type Walk } from "./motion.js";
import type { Mark } from "./sessionScan.js";

export type StretchKind = "mine" | "build" | "play" | "talk" | "walk" | "idle";

export type Stretch = {
  k: StretchKind;
  roomId: string;
  t0: number;
  t1: number;
  /** Blocks mined or built, things done in a game, lines said, or clicks to walk. */
  n: number;
  /** Snags on the way. */
  snags?: number;
};

/** The same kind of play goes on when it is taken up again this soon. */
const SAME_RUN_MS = 90_000;
/** Doing nothing for this long is worth a line. */
export const IDLE_MS = 60_000;
/** Shorter gaps between two runs belong to neither and are left out. */
const MIN_WALK_MS = 5000;

const DOING: Partial<Record<Mark["k"], "mine" | "build" | "play" | "talk">> = {
  mine_start: "mine",
  mine: "mine",
  mine_left: "mine",
  mine_empty: "mine",
  build: "build",
  play: "play",
  chat: "talk",
  whisper: "talk",
};
const SNAGS: ReadonlySet<string> = new Set(["blocked", "repeat", "mine_left", "mine_empty", "refused"]);
const COUNTS: ReadonlySet<string> = new Set(["mine", "build", "play", "chat", "whisper"]);

type Part = { roomId: string; t0: number; t1: number };

/** Mining, building or playing runs. Talking in the middle of one does not end it. */
function busyRuns(rooms: readonly Part[], marks: readonly Mark[]): Stretch[] {
  const runs: Stretch[] = [];
  const add = (m: Mark, k: "mine" | "build" | "play" | "talk"): void => {
    const last = runs[runs.length - 1];
    const n = COUNTS.has(m.k) ? 1 : 0;
    if (last && last.k === k && last.roomId === m.roomId && m.t - last.t1 <= SAME_RUN_MS) {
      last.t1 = m.t;
      last.n += n;
    } else runs.push({ k, roomId: m.roomId, t0: m.t, t1: m.t, n });
  };
  let began: number | null = null;
  for (const m of marks) {
    const k = DOING[m.k];
    if (!k || k === "talk") continue;
    if (m.kind === "community_game_start") began = m.t;
    if (m.kind === "community_game_end" && began !== null) {
      // The log has only the two ends of a game. In between they played.
      const part = rooms.find((r) => r.roomId === m.roomId && m.t >= r.t0 && m.t <= r.t1);
      const last = runs[runs.length - 1];
      if (last?.k !== "play" || last.roomId !== m.roomId) runs.push({ k: "play", roomId: m.roomId, t0: Math.max(began, part?.t0 ?? began), t1: m.t, n: 1 });
      else Object.assign(last, { t1: m.t, n: last.n + 1 });
      began = null;
    } else add(m, k);
  }
  const work = runs.splice(0);
  for (const m of marks) {
    if (DOING[m.k] === "talk" && !work.some((r) => m.t >= r.t0 && m.t <= r.t1)) add(m, "talk");
  }
  return [...work, ...runs].sort((a, b) => a.t0 - b.t0);
}

/** `rooms`, `walks` and `marks` of one visit, each in order. */
export function stretchesOf(rooms: readonly Part[], walks: readonly Walk[], marks: readonly Mark[]): Stretch[] {
  const out: Stretch[] = [];
  const runs = busyRuns(rooms, marks);
  const fill = (part: Part, t0: number, t1: number): void => {
    // Everything that happened in the gap, to find the quiet parts of it.
    const busy = [
      ...walks.filter((w) => w.t1 > t0 && w.t0 < t1).map((w) => ({ t0: w.t0, t1: w.t1 })),
      ...marks.filter((m) => m.t >= t0 && m.t < t1 && !DOING[m.k] && m.k !== "arrive").map((m) => ({ t0: m.t, t1: m.t })),
    ].sort((a, b) => a.t0 - b.t0);
    let from = t0;
    let walkFrom = t0;
    const walked = (until: number): void => {
      const n = marks.filter((m) => m.k === "click" && m.t >= walkFrom && m.t < until).length;
      if (until - walkFrom >= MIN_WALK_MS && n > 0) out.push({ k: isPitchRoom(part.roomId) ? "play" : "walk", roomId: part.roomId, t0: walkFrom, t1: until, n });
    };
    for (const b of [...busy, { t0: t1, t1 }]) {
      if (b.t0 - from >= IDLE_MS) {
        walked(from);
        out.push({ k: "idle", roomId: part.roomId, t0: from, t1: b.t0, n: 0 });
        walkFrom = b.t0;
      }
      from = Math.max(from, b.t1);
    }
    walked(t1);
  };
  for (const part of rooms) {
    let at = part.t0;
    for (const run of runs) {
      if (run.roomId !== part.roomId || run.t0 < part.t0 || run.t0 > part.t1) continue;
      if (run.t0 > at) fill(part, at, run.t0);
      out.push(run);
      at = Math.max(at, run.t1);
    }
    if (part.t1 > at) fill(part, at, part.t1);
  }
  out.sort((a, b) => a.t0 - b.t0);
  // Running after the ball and the goal at the end of it are one.
  for (let i = out.length - 1; i > 0; i--) {
    const [a, b] = [out[i - 1]!, out[i]!];
    if (a.k !== "play" || b.k !== "play" || a.roomId !== b.roomId || b.t0 - a.t1 > SAME_RUN_MS) continue;
    out.splice(i - 1, 2, { ...a, t1: Math.max(a.t1, b.t1), n: a.n + b.n });
  }
  for (const s of out) {
    if (s.k === "idle") continue;
    const snags = marks.reduce((n, m) => n + (SNAGS.has(m.k) && m.t >= s.t0 && m.t <= s.t1 && m.roomId === s.roomId ? 1 : 0), 0);
    if (snags > 0) s.snags = snags;
  }
  return out;
}
