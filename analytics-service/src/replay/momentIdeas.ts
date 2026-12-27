/**
 * Times that may be worth keeping as a Moment, found in Room Recordings by plain rules: two
 * players after the same block, a full room, a burst of chat, a goal, somebody's first NIM.
 * Somebody still has to watch them. Whether a thing is fun is not in the data.
 */
import fs from "node:fs";
import { compileSegment, listCoverage, listSegments, type RecordedSegment, type SegmentFile } from "./recording.js";
import { getFirstSteps } from "./firstSteps.js";

export const IDEA_KINDS = ["race", "crowd", "chat", "goal", "celebration", "party", "first_nim"] as const;
export type IdeaKind = (typeof IDEA_KINDS)[number];

export type MomentIdea = {
  kind: IdeaKind;
  roomId: string;
  t0: number;
  t1: number;
  /** Players, lines or goals, depending on the kind. */
  n: number;
  address?: string;
  sessionId?: string;
  day?: string;
};

/** The largest files are the busiest rooms. More than this and the first look takes too long. */
const MAX_FILES = 120;
const MAX_KEPT_FILES = 1000;
const PER_KIND = 8;

const RACE_TILES = 2.6;
/** Somebody who walks to the block this long before it is mined was after it. */
const RACE_MS = 6000;
const CROWD = 5;
const CHAT_WINDOW_MS = 20_000;
const CHAT_LINES = 6;
const CHAT_PEOPLE = 3;

type Found = Omit<MomentIdea, "roomId" | "sessionId" | "day">;

const byFile = new Map<string, MomentIdea[]>();

/** Test helper. */
export function clearIdeas(): void {
  byFile.clear();
}

/** Each kind's best first, and never two for the same few seconds. */
function best(list: Found[], keep: number): Found[] {
  const out: Found[] = [];
  for (const f of [...list].sort((a, b) => b.n - a.n || a.t0 - b.t0)) {
    if (out.length >= keep) break;
    if (!out.some((o) => o.t0 < f.t1 && f.t0 < o.t1)) out.push(f);
  }
  return out;
}

function races(seg: RecordedSegment): Found[] {
  const people = seg.tracks.filter((p) => !p.bot && !p.hidden);
  const out: Found[] = [];
  for (const winner of people) {
    for (const m of winner.marks) {
      if (m.k !== "mine" || m.x === undefined || m.z === undefined) continue;
      const after = people.filter(
        (p) =>
          p !== winner &&
          p.walks.some((w) => {
            const [x, z] = w.pts.slice(-3) as [number, number];
            return w.t1 > m.t - RACE_MS && w.t0 < m.t && Math.hypot(x - m.x!, z - m.z!) <= RACE_TILES;
          })
      );
      if (after.length > 0) out.push({ kind: "race", t0: m.t - RACE_MS, t1: m.t + 3000, n: after.length + 1, address: winner.address });
    }
  }
  return out;
}

function crowd(seg: RecordedSegment): Found[] {
  const steps = seg.tracks
    .filter((p) => !p.bot && !p.hidden)
    .flatMap((p) => p.parts.flatMap((q) => [[q.t0, 1], [q.t1, -1]] as [number, number][]))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let now = 0;
  let most = { n: 0, t: seg.t0 };
  for (const [t, d] of steps) {
    now += d;
    if (now > most.n) most = { n: now, t };
  }
  return most.n >= CROWD ? [{ kind: "crowd", t0: most.t, t1: Math.min(seg.t1, most.t + 15_000), n: most.n }] : [];
}

function talk(seg: RecordedSegment): Found[] {
  const lines = seg.tracks.flatMap((p) => p.marks.filter((m) => m.k === "chat").map((m) => ({ t: m.t, by: p.address }))).sort((a, b) => a.t - b.t);
  const out: Found[] = [];
  let from = 0;
  lines.forEach((l, i) => {
    while (l.t - lines[from]!.t > CHAT_WINDOW_MS) from++;
    const run = lines.slice(from, i + 1);
    if (run.length >= CHAT_LINES && new Set(run.map((r) => r.by)).size >= CHAT_PEOPLE) {
      out.push({ kind: "chat", t0: run[0]!.t - 1000, t1: l.t + 4000, n: run.length });
    }
  });
  return out;
}

const SHOWN: Record<string, IdeaKind> = { goalScored: "goal", achievementCelebration: "celebration", cosmeticDeployed: "party" };

function shown(seg: RecordedSegment): Found[] {
  return seg.shown.flatMap(([t, m]) => {
    const kind = SHOWN[m.type];
    if (!kind) return [];
    const address = typeof m.address === "string" ? m.address : undefined;
    return [{ kind, t0: t - (kind === "goal" ? 5000 : 2000), t1: t + 6000, n: 1, ...(address ? { address } : {}) }];
  });
}

export function ideasIn(seg: RecordedSegment): MomentIdea[] {
  return [races, crowd, talk, shown].flatMap((find) => best(find(seg), PER_KIND).map((f) => ({ ...f, roomId: seg.roomId })));
}

async function ideasOf(file: SegmentFile): Promise<MomentIdea[]> {
  const had = byFile.get(file.file);
  if (had) return had;
  const seg = await compileSegment(file);
  const found = seg ? ideasIn(seg) : [];
  if (!file.open) {
    byFile.set(file.file, found);
    if (byFile.size > MAX_KEPT_FILES) byFile.delete(byFile.keys().next().value!);
  }
  return found;
}

export async function getMomentIdeas(from: string, to: string): Promise<{ ideas: MomentIdea[]; recordings: number; looked: number }> {
  const t0 = Date.parse(`${from}T00:00:00Z`);
  const t1 = Date.parse(`${to}T00:00:00Z`) + 86_400_000 - 1;
  const files = await listSegments(t0, t1);
  const sized = await Promise.all(
    files.map(async (f) => ({ f, size: await fs.promises.stat(f.file).then((s) => s.size, () => 0) }))
  );
  const busiest = sized.sort((a, b) => b.size - a.size).slice(0, MAX_FILES).map((s) => s.f);
  const all: MomentIdea[] = [];
  for (const f of busiest) all.push(...(await ideasOf(f)));

  const covered = await listCoverage(t0, t1);
  for (const v of (await getFirstSteps(from, to)).visits) {
    if (v.steps.nim === undefined) continue;
    const t = v.startedAt + v.steps.nim;
    const room = covered.find((c) => v.rooms.includes(c.roomId) && t >= c.t0 && t < c.t1);
    if (room) all.push({ kind: "first_nim", roomId: room.roomId, t0: t - 8000, t1: t + 4000, n: 1, address: v.address, sessionId: v.sessionId, day: v.day });
  }
  const ideas = IDEA_KINDS.flatMap((kind) =>
    all.filter((i) => i.kind === kind).sort((a, b) => b.n - a.n || b.t0 - a.t0).slice(0, PER_KIND)
  );
  return { ideas, recordings: files.length, looked: busiest.length };
}
