/**
 * What went on around a visit, worked out from everybody's Event Log lines: who else was in the
 * room (Co-presence) and which gold blocks were Spent when. Older logs say nothing about a block
 * coming back, but it always does after its cooldown, so the times follow from who mined it.
 */
import type { EventRecord } from "../eventLogAnalytics.js";
import { utcDay } from "../statsV2.js";
import { offsetBefore, readLines } from "./logFile.js";
import { num, type Walk } from "./motion.js";
import { daysBetween, findVisit, getSessionReplay, walletKey, type DayIndex } from "./replayIndex.js";
import { isPlayerEvent, SessionScan, type Mark } from "./sessionScan.js";

/** How long a mined block stays Spent when the log does not say. */
export const DEFAULT_COOLDOWN_MS = 60_000;
/** Mined this long before the visit can still matter at its start. */
const LOOK_BACK_MS = 10 * 60_000;
/** Most walks sent for all other players together. */
const MAX_WALKS = 60_000;
const DAY_MS = 86_400_000;

export type RoomSpan = { roomId: string; t0: number; t1: number };

/** Time in a room. `x`, `z`, `layer`: where they stood when it begins, if known. */
export type TrackPart = RoomSpan & { x?: number; z?: number; layer?: number };

/** One other player: where they were and what they did, while the Subject was in the same room. */
export type Track = {
  address: string;
  parts: TrackPart[];
  walks: Walk[];
  marks: Mark[];
};

/** A gold block and when it was Spent: `[from, to, …]`. */
export type GoldBlock = { x: number; z: number; y: number; spent: number[] };

export type Surroundings = {
  players: Track[];
  blocks: Record<string, GoldBlock[]>;
  /** True when there was too much to send all of it. */
  truncated: boolean;
};

const KEPT_MARKS: ReadonlySet<string> = new Set(["chat", "mine", "mine_start", "build", "refused", "blocked"]);

/** `sessionId`, `kind` and `roomId` of a line without parsing all of it. */
const LINE_HEAD = /^\{"ts":(\d+),"kind":"([^"\\]*)","sessionId":"([^"\\]*)","address":"[^"\\]*","roomId":"([^"\\]*)"/;

function overlaps(a: { t0: number; t1: number }, b: { t0: number; t1: number }): boolean {
  return a.t0 < b.t1 && b.t0 < a.t1;
}

/** One player's records, kept until it is known which of them fall into the visit. */
class OtherPlayer {
  readonly scan: SessionScan;
  private readonly walks: Walk[] = [];
  private readonly marks: Mark[] = [];
  private readonly parts: RoomSpan[] = [];

  constructor(first: EventRecord) {
    this.scan = new SessionScan(first, {
      onWalk: (w) => this.walks.push(w),
      onMark: (m) => this.marks.push(m),
      onRoom: (roomId, t) => {
        const last = this.parts[this.parts.length - 1];
        if (last) last.t1 = t;
        this.parts.push({ roomId, t0: t, t1: t });
      },
    });
  }

  track(windows: readonly RoomSpan[], stillOn: number): Track | null {
    this.scan.finish(stillOn);
    const row = this.scan.row();
    const last = this.parts[this.parts.length - 1];
    // Without a sign-out they may have stood there for the rest of the visit.
    if (last) last.t1 = row.endedAt ?? Math.max(row.lastAt, stillOn);
    this.walks.sort((a, b) => a.t0 - b.t0);
    const parts: TrackPart[] = [];
    for (const p of this.parts) {
      for (const w of windows) {
        if (w.roomId !== p.roomId || !overlaps(p, w)) continue;
        const t0 = Math.max(p.t0, w.t0);
        parts.push({ roomId: p.roomId, t0, t1: Math.min(p.t1, w.t1), ...this.standingAt(p, t0) });
      }
    }
    if (parts.length === 0) return null;
    parts.sort((a, b) => a.t0 - b.t0);
    const near = (roomId: string, t0: number, t1: number): boolean =>
      parts.some((p) => p.roomId === roomId && overlaps(p, { t0, t1: Math.max(t1, t0 + 1) }));
    return {
      address: this.scan.address,
      parts,
      walks: this.walks.filter((w) => near(w.roomId, w.t0, w.t1)),
      marks: this.marks.filter((m) => KEPT_MARKS.has(m.k) && near(m.roomId, m.t, m.t)).sort((a, b) => a.t - b.t),
    };
  }

  private standingAt(part: RoomSpan, t: number): { x?: number; z?: number; layer?: number } {
    let at: { x: number; z: number; layer: number } | null = null;
    let atT = -Infinity;
    for (const m of this.marks) {
      if (m.k !== "arrive" || m.t < part.t0 || m.t > t || m.x === undefined || m.z === undefined) continue;
      if (m.t >= atT) {
        at = { x: m.x, z: m.z, layer: 0 };
        atT = m.t;
      }
    }
    let ahead: Walk | null = null;
    for (const w of this.walks) {
      if (w.roomId !== part.roomId || w.t0 < part.t0 || w.t0 > part.t1) continue;
      if (w.t1 <= t) {
        if (w.t1 >= atT) {
          const [x, z, layer] = w.pts.slice(-3) as [number, number, number];
          at = { x, z, layer };
          atT = w.t1;
        }
      } else {
        ahead ??= w;
      }
    }
    if (!at && ahead) at = { x: ahead.pts[0]!, z: ahead.pts[1]!, layer: ahead.pts[2]! };
    return at ?? {};
  }
}

type Mined = { t: number; until: number };

/** Turns "who mined which block when" into when each block was Spent. */
export class SpentBlocks {
  private readonly rooms = new Map<string, Map<string, { x: number; z: number; y: number; mined: Mined[] }>>();

  /** A block that is known to hold NIM, mined or not. */
  private block(roomId: string, x: number, z: number, y: number) {
    let room = this.rooms.get(roomId);
    if (!room) this.rooms.set(roomId, (room = new Map()));
    const key = `${x},${z},${y}`;
    let b = room.get(key);
    if (!b) room.set(key, (b = { x, z, y, mined: [] }));
    return b;
  }

  push(rec: EventRecord): void {
    const p = rec.payload ?? {};
    const x = num(p.x);
    const z = num(p.z);
    if (x === null || z === null) return;
    const b = this.block(rec.roomId, x, z, num(p.y) ?? 0);
    if (rec.kind === "begin_block_claim") {
      // Nobody can start on a Spent block, so it was back by now.
      const last = b.mined[b.mined.length - 1];
      if (last) last.until = Math.min(last.until, rec.ts);
      return;
    }
    // A gold room keeps its blocks Spent until it ends. So does the tutorial until it is reset.
    const forGood = p.goldRoom === true || p.tutorial === true;
    b.mined.push({ t: rec.ts, until: forGood ? Infinity : rec.ts + (num(p.cooldownMs) ?? DEFAULT_COOLDOWN_MS) });
  }

  /** Blocks of these rooms, with only the times that touch `[from, to]`. */
  list(roomIds: ReadonlySet<string>, from: number, to: number): Record<string, GoldBlock[]> {
    const out: Record<string, GoldBlock[]> = {};
    for (const [roomId, room] of this.rooms) {
      if (!roomIds.has(roomId)) continue;
      out[roomId] = [...room.values()].map(({ x, z, y, mined }) => ({
        x,
        z,
        y,
        spent: mined
          .filter((m) => m.until > from && m.t < to)
          .flatMap((m) => [m.t, Number.isFinite(m.until) ? m.until : to]),
      }));
    }
    return out;
  }
}

function near(row: { startedAt: number; endedAt: number | null; lastAt: number; rooms: string[] }, w: RoomSpan): boolean {
  return row.rooms.includes(w.roomId) && row.startedAt < w.t1 && (row.endedAt ?? row.lastAt + LOOK_BACK_MS) > w.t0;
}

/** Everybody else and the gold blocks during `windows`. `own`: sessions to leave out. */
export async function readSurroundings(windows: readonly RoomSpan[], own: ReadonlySet<string>): Promise<Surroundings> {
  const from = Math.min(...windows.map((w) => w.t0));
  const to = Math.max(...windows.map((w) => w.t1));
  const roomIds = new Set(windows.map((w) => w.roomId));
  const spent = new SpentBlocks();
  const others = new Map<string, OtherPlayer | null>();

  const days = await daysBetween(utcDay(from - DAY_MS), utcDay(to));
  const wanted = new Map<DayIndex, { ids: Set<string>; first: number }>();
  const goesOn = new Set<string>();
  // Newest day first: a session that runs past midnight is also wanted from the day before.
  for (const day of [...days].reverse()) {
    const ids = new Set<string>();
    let first = Infinity;
    for (const s of day.slices()) {
      const { row } = s;
      if (own.has(row.sessionId)) continue;
      if (!goesOn.has(row.sessionId) && !windows.some((w) => near(row, w))) continue;
      ids.add(row.sessionId);
      if (!row.hasStart) goesOn.add(row.sessionId);
      first = Math.min(first, s.first);
    }
    wanted.set(day, { ids, first });
  }

  for (const day of days) {
    const { ids, first } = wanted.get(day)!;
    const dayStart = Date.parse(`${day.day}T00:00:00Z`);
    const minedFrom = dayStart + DAY_MS <= from - LOOK_BACK_MS ? day.size : await offsetBefore(day.file, day.size, from - LOOK_BACK_MS);
    const start = Math.min(first, minedFrom);
    await readLines(day.file, start, day.size, (line, offset) => {
      const head = LINE_HEAD.exec(line.toString("latin1", 0, 320));
      if (!head) return;
      const ts = Number(head[1]);
      const kind = head[2]!;
      if (ts > to) return;
      const isMine = offset >= minedFrom && (kind === "claim_block" || kind === "begin_block_claim") && roomIds.has(head[4]!);
      const isOther = ids.has(head[3]!);
      if (!isMine && !isOther) return;
      let rec: EventRecord;
      try {
        rec = JSON.parse(line.toString("utf8")) as EventRecord;
      } catch {
        return;
      }
      if (!isPlayerEvent(rec)) return;
      if (isMine) spent.push(rec);
      if (!isOther) return;
      let o = others.get(rec.sessionId);
      if (o === undefined) others.set(rec.sessionId, (o = new OtherPlayer(rec)));
      o?.scan.push(rec);
    });
  }

  const players: Track[] = [];
  let walks = 0;
  let truncated = false;
  for (const o of others.values()) {
    if (!o || o.scan.streamObserver) continue;
    const track = o.track(windows, to);
    if (!track) continue;
    walks += track.walks.length;
    if (walks > MAX_WALKS) {
      truncated = true;
      break;
    }
    players.push(track);
  }
  return { players: joinSessions(players), blocks: spent.list(roomIds, from, to), truncated };
}

/** One track per player: a door or a reload starts a new session, not a new person. */
function joinSessions(tracks: Track[]): Track[] {
  const byPlayer = new Map<string, Track>();
  for (const t of tracks.sort((a, b) => a.parts[0]!.t0 - b.parts[0]!.t0)) {
    const key = walletKey(t.address);
    const had = byPlayer.get(key);
    if (!had) {
      byPlayer.set(key, t);
      continue;
    }
    had.parts.push(...t.parts);
    had.walks.push(...t.walks);
    had.marks.push(...t.marks);
  }
  for (const t of byPlayer.values()) {
    t.parts.sort((a, b) => a.t0 - b.t0);
    // A connection that dropped without a sign-out ends where the next one begins.
    for (let i = 1; i < t.parts.length; i++) t.parts[i - 1]!.t1 = Math.min(t.parts[i - 1]!.t1, t.parts[i]!.t0);
    t.parts = t.parts.filter((p) => p.t1 > p.t0);
  }
  return [...byPlayer.values()].filter((t) => t.parts.length > 0);
}

/** Null when the visit is not in the logs. */
export async function getSurroundings(sessionId: string, dayHint?: string): Promise<Surroundings | null> {
  const [replay, visit] = [await getSessionReplay(sessionId, dayHint), await findVisit(sessionId, dayHint)];
  if (!replay || !visit) return null;
  // The last room lasts until the visit does, even when nothing more was logged there.
  const windows = replay.rooms.map((r) => ({ ...r, t1: Math.max(r.t1, r.t0 + 1) }));
  if (windows.length === 0) return { players: [], blocks: {}, truncated: false };
  return readSurroundings(windows, new Set(visit.parts.map((p) => p.sessionId)));
}
