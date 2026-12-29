/**
 * Replay index: one entry per Event Log day-file, built in a single read. It holds a row per
 * session (with where its lines sit in the file) and per-room tile heat. Closed days never
 * change; today's file is read on from where the last request stopped.
 *
 * What people see is visits. The log starts a new session for every connection, and the client
 * connects again when a player takes a door to another room or reloads, so sessions of one player
 * that follow each other closely are joined.
 */
import fs from "node:fs";
import path from "node:path";
import { listAllEventFiles, type EventRecord } from "../eventLogAnalytics.js";
import { utcDay } from "../statsV2.js";
import { HeatMap, mergeRoomHeat, type RoomHeat } from "./heat.js";
import { readLines } from "./logFile.js";
import type { Walk } from "./motion.js";
import { PlayFacts, type SessionFacts } from "./playFacts.js";
import { isPlayerEvent, SessionScan, type Mark, type SessionRow } from "./sessionScan.js";
import { stretchesOf, type Stretch } from "./stretches.js";

const DAY_MS = 86_400_000;
/** Closed days kept in memory. Older ones are read again when asked for. */
const MAX_CACHED_DAYS = 120;
/** Longest range one request may cover. */
export const MAX_RANGE_DAYS = 92;
/** Someone who is back this soon never really left: a door, a reload, a lost connection. */
export const SAME_VISIT_GAP_MS = 30_000;
/** Leaving this soon after a snag is worth pointing out. */
export const LEFT_AFTER_SNAG_MS = 20_000;
/** Without a day to look in, how far back to search for a session. */
const FIND_SESSION_DAYS = 60;
/** A tab left open logs nothing for days, so the other parts of a session can be this far off. */
const MAX_IDLE_DAYS = 7;
/** Most walks and marks sent for one visit. */
const MAX_REPLAY_WALKS = 20_000;
const MAX_REPLAY_MARKS = 30_000;

/** A session's part of one day-file. One that runs past midnight UTC has one per day. */
type Slice = { row: SessionRow; first: number; end: number };

type LiveSlice = { scan: SessionScan; first: number; end: number };

export type DayIndex = {
  day: string;
  file: string;
  size: number;
  mtimeMs: number;
  usedAt: number;
  slices(): Iterable<Slice>;
  slice(sessionId: string): Slice | null;
  roomIds(): Iterable<string>;
  roomHeat(roomId: string): RoomHeat | null;
  facts: ReadonlyMap<string, SessionFacts>;
};

class DayBuilder {
  readonly live = new Map<string, LiveSlice>();
  readonly heat = new HeatMap();
  readonly facts = new PlayFacts();
  offset = 0;

  async readTo(file: string, size: number): Promise<void> {
    this.offset = await readLines(file, this.offset, size, (line, offset) => {
      let rec: EventRecord;
      try {
        rec = JSON.parse(line.toString("utf8")) as EventRecord;
      } catch {
        return;
      }
      if (!rec || !isPlayerEvent(rec)) return;
      let s = this.live.get(rec.sessionId);
      if (!s) {
        s = { scan: new SessionScan(rec, { heat: this.heat }), first: offset, end: 0 };
        this.live.set(rec.sessionId, s);
      }
      s.end = offset + line.length + 1;
      s.scan.push(rec);
      this.facts.push(rec);
    });
  }
}

function toSlice(s: LiveSlice): Slice {
  return { row: s.scan.row(), first: s.first, end: s.end };
}

export function fileDay(file: string): string {
  return path.basename(file).slice("events-".length, "events-".length + 10);
}

/** A day still being written to: keeps its scans so the next read only covers new lines. */
function openDay(file: string, b: DayBuilder, st: fs.Stats): DayIndex {
  return {
    day: fileDay(file),
    file,
    size: st.size,
    mtimeMs: st.mtimeMs,
    usedAt: Date.now(),
    *slices() {
      for (const s of b.live.values()) if (!s.scan.streamObserver) yield toSlice(s);
    },
    slice: (id) => {
      const s = b.live.get(id);
      return s ? toSlice(s) : null;
    },
    roomIds: () => b.heat.roomIds(),
    roomHeat: (roomId) => b.heat.roomHeat(roomId),
    facts: b.facts.sessions,
  };
}

/** A finished day: only the rows and packed tile counts are kept. */
function closedDay(file: string, b: DayBuilder, st: fs.Stats): DayIndex {
  for (const s of b.live.values()) s.scan.finish();
  const slices = new Map<string, Slice>();
  for (const [id, s] of b.live) if (!s.scan.streamObserver) slices.set(id, toSlice(s));
  const heat = b.heat.compactAll();
  return {
    day: fileDay(file),
    file,
    size: st.size,
    mtimeMs: st.mtimeMs,
    usedAt: Date.now(),
    slices: () => slices.values(),
    slice: (id) => slices.get(id) ?? null,
    roomIds: () => heat.keys(),
    roomHeat: (roomId) => heat.get(roomId) ?? null,
    facts: b.facts.sessions,
  };
}

const cache = new Map<string, DayIndex>();
const inflight = new Map<string, Promise<DayIndex | null>>();
let tail: { file: string; builder: DayBuilder } | null = null;

/** Test helper. */
export function clearReplayIndex(): void {
  cache.clear();
  inflight.clear();
  tail = null;
}

async function buildDay(file: string, st: fs.Stats): Promise<DayIndex> {
  const isToday = fileDay(file) >= utcDay(Date.now());
  if (!isToday) {
    const b = new DayBuilder();
    await b.readTo(file, st.size);
    if (tail?.file === file) tail = null;
    return closedDay(file, b, st);
  }
  if (!tail || tail.file !== file || tail.builder.offset > st.size) {
    tail = { file, builder: new DayBuilder() };
  }
  const { builder } = tail;
  await builder.readTo(file, st.size);
  return openDay(file, builder, st);
}

function evictOldDays(): void {
  if (cache.size <= MAX_CACHED_DAYS) return;
  const byUse = [...cache.values()].sort((a, b) => a.usedAt - b.usedAt);
  for (const d of byUse.slice(0, cache.size - MAX_CACHED_DAYS)) cache.delete(d.file);
}

async function getDay(file: string): Promise<DayIndex | null> {
  const running = inflight.get(file);
  if (running) return running;
  const work = (async () => {
    let st: fs.Stats;
    try {
      st = await fs.promises.stat(file);
    } catch {
      return null;
    }
    const hit = cache.get(file);
    if (hit && hit.size === st.size && hit.mtimeMs === st.mtimeMs) {
      hit.usedAt = Date.now();
      return hit;
    }
    const day = await buildDay(file, st);
    cache.set(file, day);
    evictOldDays();
    return day;
  })().finally(() => inflight.delete(file));
  inflight.set(file, work);
  return work;
}

function filesBetween(from: string, to: string): string[] {
  return listAllEventFiles().filter((f) => {
    const d = fileDay(f);
    return d >= from && d <= to;
  });
}

export async function daysBetween(from: string, to: string): Promise<DayIndex[]> {
  const out: DayIndex[] = [];
  // One at a time: a cold month read all at once would hold every day's raw state in memory.
  for (const f of filesBetween(from, to)) {
    const d = await getDay(f);
    if (d) out.push(d);
  }
  return out;
}

/** Reads the newest days ahead of the first request. */
export async function warmReplayIndex(days = 7): Promise<{ files: number; ms: number }> {
  const t0 = Date.now();
  const files = listAllEventFiles().slice(-days);
  for (const f of files) await getDay(f);
  return { files: files.length, ms: Date.now() - t0 };
}

export function walletKey(address: string): string {
  const t = String(address ?? "").trim();
  return t.startsWith("guest:") ? t : t.replace(/\s+/g, "").toUpperCase();
}

/** Adds up two stretches of play: parts of one session, or sessions of one visit. `a` began first. */
function joinRows(a: SessionRow, b: SessionRow): SessionRow {
  const sum = (k: keyof SessionRow): number => (a[k] as number) + (b[k] as number);
  return {
    ...a,
    endedAt: a.endedAt === null || b.endedAt === null ? b.endedAt : Math.max(a.endedAt, b.endedAt),
    lastAt: Math.max(a.lastAt, b.lastAt),
    nimiqPay: a.nimiqPay || b.nimiqPay,
    device: a.device ?? b.device,
    rooms: [...new Set([...a.rooms, ...b.rooms])],
    activeMs: sum("activeMs"),
    tiles: sum("tiles"),
    clicks: sum("clicks"),
    blocked: sum("blocked"),
    repeats: sum("repeats"),
    mineStarts: sum("mineStarts"),
    mined: sum("mined"),
    mineLeft: sum("mineLeft"),
    mineEmpty: sum("mineEmpty"),
    refused: sum("refused"),
    built: sum("built"),
    chats: sum("chats"),
    snags: sum("snags"),
    lastSnagAt: Math.max(a.lastSnagAt ?? 0, b.lastSnagAt ?? 0) || null,
  };
}

export type VisitRow = Omit<SessionRow, "lastSnagAt"> & {
  /** Day-file the visit starts in. `sessionId` is its first session. */
  day: string;
  /** The newest session, which is the one still connected if any is. */
  lastSessionId: string;
  /** Left within {@link LEFT_AFTER_SNAG_MS} of a snag. */
  leftAfterSnag: boolean;
};

type SessionPart = { sessionId: string; day: string };

/** Sessions of one player that follow each other closely, oldest first. */
export class Visit {
  readonly parts: SessionPart[];
  constructor(private sum: SessionRow, readonly day: string) {
    this.parts = [{ sessionId: sum.sessionId, day }];
  }

  get startedAt(): number {
    return this.sum.startedAt;
  }

  get endsAt(): number {
    return this.sum.endedAt ?? this.sum.lastAt;
  }

  /** False when `next` is another visit. */
  add(next: SessionRow, day: string): boolean {
    if (next.startedAt - this.endsAt > SAME_VISIT_GAP_MS) return false;
    this.sum = joinRows(this.sum, next);
    this.parts.push({ sessionId: next.sessionId, day });
    return true;
  }

  row(): VisitRow {
    const { lastSnagAt, ...sum } = this.sum;
    return {
      ...sum,
      day: this.day,
      lastSessionId: this.parts[this.parts.length - 1]!.sessionId,
      leftAfterSnag: sum.endedAt !== null && lastSnagAt !== null && sum.endedAt - lastSnagAt <= LEFT_AFTER_SNAG_MS,
    };
  }
}

export const SESSION_SORTS = ["recent", "active", "snags"] as const;
export type SessionSort = (typeof SESSION_SORTS)[number];

/** Which snag to look for; `any` counts all of them. */
export const SNAG_FILTERS = ["any", "blocked", "repeat", "mine_left", "mine_empty", "refused"] as const;
export type SnagFilter = (typeof SNAG_FILTERS)[number];

function snagCount(r: VisitRow, which: SnagFilter): number {
  if (which === "blocked") return r.blocked;
  if (which === "repeat") return r.repeats;
  if (which === "mine_left") return r.mineLeft;
  if (which === "mine_empty") return r.mineEmpty;
  if (which === "refused") return r.refused;
  return r.snags;
}

/** Prefixes of rooms made for one soccer match, one Play Space party, one game or one run in the Experience Hall, and gone afterwards. */
const TEMPORARY_ROOMS = ["wc-match-", "invite-lobby-", "game-world-", "xp-"];

/** Temporary rooms are listed as one: `wc-match-abc` counts for `wc-match-*`. */
export function roomGroup(roomId: string): string {
  const prefix = TEMPORARY_ROOMS.find((p) => roomId.startsWith(p));
  return prefix ? `${prefix}*` : roomId;
}

function isRoom(roomId: string, wanted: string): boolean {
  return roomId === wanted || roomGroup(roomId) === wanted;
}

export type SessionQuery = {
  from: string;
  to: string;
  address?: string;
  /** A room, or a {@link roomGroup}. */
  roomId?: string;
  /** Hide visits with less active time than this. */
  minMs?: number;
  /** Also list visits where the player did nothing at all. */
  includeIdle?: boolean;
  /** Only visits with at least one of these. */
  snag?: SnagFilter;
  device?: string;
  sort?: SessionSort;
  offset?: number;
  limit?: number;
};

export type SessionList = {
  total: number;
  offset: number;
  sessions: VisitRow[];
  /** Over every matching visit, not only this page. */
  summary: {
    players: number;
    medianActiveMs: number;
    withSnags: number;
    leftAfterSnag: number;
    blocked: number;
    repeats: number;
    mineLeft: number;
    mineEmpty: number;
    refused: number;
  };
};

function didAnything(r: VisitRow): boolean {
  return r.clicks + r.blocked + r.mineStarts + r.mined + r.built + r.chats > 0;
}

/** Visits with any part in the range, of everyone or of one player (a {@link walletKey}). */
export async function visitsBetween(from: string, to: string, player?: string | null): Promise<Visit[]> {
  const sessions = new Map<string, { row: SessionRow; day: string }>();
  for (const { day, slices } of await daysBetween(from, to)) {
    for (const { row } of slices()) {
      if (player && walletKey(row.address) !== player) continue;
      const had = sessions.get(row.sessionId);
      sessions.set(row.sessionId, had ? { row: joinRows(had.row, row), day: had.day } : { row, day });
    }
  }
  const visits: Visit[] = [];
  const latest = new Map<string, Visit>();
  for (const { row, day } of [...sessions.values()].sort((a, b) => a.row.startedAt - b.row.startedAt)) {
    const key = walletKey(row.address);
    if (latest.get(key)?.add(row, day)) continue;
    const visit = new Visit(row, day);
    latest.set(key, visit);
    visits.push(visit);
  }
  return visits;
}

export async function listReplaySessions(q: SessionQuery): Promise<SessionList> {
  const wanted = q.address ? walletKey(q.address) : null;
  const rows = (await visitsBetween(q.from, q.to, wanted)).map((v) => v.row()).filter(
    (r) =>
      (!q.roomId || r.rooms.some((id) => isRoom(id, q.roomId!))) &&
      (q.includeIdle || didAnything(r)) &&
      (!q.minMs || r.activeMs >= q.minMs) &&
      (!q.snag || snagCount(r, q.snag) > 0) &&
      (!q.device || r.device === q.device)
  );
  const newestFirst = (a: VisitRow, b: VisitRow): number => b.startedAt - a.startedAt;
  const which = q.snag ?? "any";
  if (q.sort === "active") rows.sort((a, b) => b.activeMs - a.activeMs || newestFirst(a, b));
  else if (q.sort === "snags") {
    rows.sort((a, b) => snagCount(b, which) - snagCount(a, which) || newestFirst(a, b));
  } else rows.sort(newestFirst);

  const active = rows.map((r) => r.activeMs).sort((a, b) => a - b);
  const offset = Math.max(0, q.offset ?? 0);
  const count = (pick: (r: VisitRow) => number): number => rows.reduce((n, r) => n + pick(r), 0);
  return {
    total: rows.length,
    offset,
    sessions: rows.slice(offset, offset + (q.limit ?? 50)),
    summary: {
      players: new Set(rows.map((r) => walletKey(r.address))).size,
      medianActiveMs: active[Math.floor(active.length / 2)] ?? 0,
      withSnags: count((r) => (r.snags > 0 ? 1 : 0)),
      leftAfterSnag: count((r) => (r.leftAfterSnag ? 1 : 0)),
      blocked: count((r) => r.blocked),
      repeats: count((r) => r.repeats),
      mineLeft: count((r) => r.mineLeft),
      mineEmpty: count((r) => r.mineEmpty),
      refused: count((r) => r.refused),
    },
  };
}

/** Signing in is logged a moment before or after what somebody remembers as "then". */
const FIND_SLACK_MS = 60_000;

/** The visit of a player that was going on at `at`, or the last one that began before it. */
export async function findVisitAt(address: string, at: number): Promise<{ sessionId: string; day: string } | null> {
  const visits = await visitsBetween(utcDay(at - 86_400_000), utcDay(at + FIND_SLACK_MS), walletKey(address));
  const visit = visits.filter((v) => v.startedAt <= at + FIND_SLACK_MS).pop();
  if (!visit) return null;
  const { sessionId, day } = visit.row();
  return { sessionId, day };
}

export type ReplayRoomRow = {
  roomId: string;
  sessions: number;
  players: number;
  walks: number;
  snags: number;
};

/** Rooms with any activity in the range, busiest first. */
export async function listReplayRooms(from: string, to: string): Promise<ReplayRoomRow[]> {
  const rooms = new Map<string, { sessions: number; players: Set<string>; walks: number; snags: number }>();
  const get = (id: string) => {
    let r = rooms.get(id);
    if (!r) rooms.set(id, (r = { sessions: 0, players: new Set(), walks: 0, snags: 0 }));
    return r;
  };
  for (const visit of await visitsBetween(from, to)) {
    const row = visit.row();
    for (const id of new Set(row.rooms.map(roomGroup))) {
      const r = get(id);
      r.sessions += 1;
      r.players.add(walletKey(row.address));
    }
  }
  for (const d of await daysBetween(from, to)) {
    for (const id of d.roomIds()) {
      const heat = d.roomHeat(id);
      if (!heat) continue;
      const r = get(roomGroup(id));
      r.walks += heat.walks;
      for (const cells of [heat.cells.blocked, heat.cells.mine_miss]) {
        for (let i = 2; cells && i < cells.length; i += 4) r.snags += cells[i]!;
      }
    }
  }
  return [...rooms]
    .map(([roomId, r]) => ({
      roomId,
      sessions: r.sessions,
      players: r.players.size,
      walks: r.walks,
      snags: r.snags,
    }))
    .sort((a, b) => b.players - a.players || b.sessions - a.sessions);
}

/** Tile heat as plain arrays, ready for JSON. */
export type HeatWire = {
  walks: number;
  guessedWalks: number;
  cells: Record<string, number[]>;
};

function heatWire(h: RoomHeat): HeatWire {
  return {
    walks: h.walks,
    guessedWalks: h.guessedWalks,
    cells: Object.fromEntries(Object.entries(h.cells).map(([k, v]) => [k, Array.from(v)])),
  };
}

export async function getRoomHeat(roomId: string, from: string, to: string): Promise<HeatWire> {
  const days: RoomHeat[] = [];
  for (const d of await daysBetween(from, to)) {
    for (const id of d.roomIds()) {
      const h = isRoom(id, roomId) ? d.roomHeat(id) : null;
      if (h) days.push(h);
    }
  }
  return heatWire(mergeRoomHeat(days));
}

export type SessionReplay = {
  session: VisitRow;
  /** Which room the player was in, in order. */
  rooms: { roomId: string; t0: number; t1: number }[];
  walks: Walk[];
  marks: Mark[];
  /** The visit in a few lines. */
  stretches: Stretch[];
  heat: Record<string, HeatWire>;
  /** True when a very long visit was cut off. */
  truncated: boolean;
};

function daysApart(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS;
}

/** Every part of a session, oldest first. */
export async function findSlices(sessionId: string, dayHint?: string): Promise<{ file: string; day: string; slice: Slice }[]> {
  const files = listAllEventFiles();
  const at = async (i: number) => {
    const file = files[i];
    if (!file) return null;
    const slice = (await getDay(file))?.slice(sessionId) ?? null;
    return slice ? { file, day: fileDay(file), slice } : null;
  };
  let i = dayHint ? files.findIndex((f) => fileDay(f) === dayHint) : -1;
  let hit = i >= 0 ? await at(i) : null;
  if (!hit && !dayHint) {
    for (i = files.length - 1; i >= Math.max(0, files.length - FIND_SESSION_DAYS) && !hit; i--) hit = await at(i);
    i += 1;
  }
  if (!hit) return [];
  const parts = [hit];
  const near = (n: number, part: { day: string }): boolean => {
    const f = files[n];
    return f !== undefined && daysApart(fileDay(f), part.day) <= MAX_IDLE_DAYS;
  };
  for (let b = i - 1; !parts[0]!.slice.row.hasStart && near(b, parts[0]!); b--) {
    const p = await at(b);
    if (p) parts.unshift(p);
  }
  for (let a = i + 1; ; a++) {
    const last = parts[parts.length - 1]!;
    if (last.slice.row.endedAt !== null || !near(a, last)) break;
    const p = await at(a);
    if (p) parts.push(p);
  }
  return parts;
}

/** The visit a session belongs to, with the sessions before and after it. */
export async function findVisit(sessionId: string, dayHint?: string): Promise<Visit | null> {
  const own = await findSlices(sessionId, dayHint);
  if (own.length === 0) return null;
  const player = walletKey(own[0]!.slice.row.address);
  let from = own[0]!.day;
  let to = own[own.length - 1]!.day;
  // Mostly one day. More when it ran past midnight, or began or ended right next to it.
  for (;;) {
    const visit = (await visitsBetween(from, to, player)).find((v) => v.parts.some((p) => p.sessionId === sessionId));
    if (!visit) return null;
    const first = visit.parts[0]!;
    const last = visit.parts[visit.parts.length - 1]!;
    const head = (await findSlices(first.sessionId, first.day))[0]!;
    const tail = (await findSlices(last.sessionId, last.day)).pop()!;
    const days = [
      from,
      to,
      head.day,
      tail.day,
      utcDay(head.slice.row.startedAt - SAME_VISIT_GAP_MS),
      utcDay(visit.endsAt + SAME_VISIT_GAP_MS),
    ].sort();
    if (days[0] === from && days[days.length - 1] === to) return visit;
    from = days[0]!;
    to = days[days.length - 1]!;
  }
}

/** Playback of the whole visit that `sessionId` is part of. */
export async function getSessionReplay(sessionId: string, dayHint?: string): Promise<SessionReplay | null> {
  const found = await findVisit(sessionId, dayHint);
  if (!found) return null;

  const walks: Walk[] = [];
  const marks: Mark[] = [];
  const rooms: SessionReplay["rooms"] = [];
  const heat = new HeatMap();
  let truncated = false;
  let visit: Visit | null = null;

  for (const part of found.parts) {
    const idBytes = Buffer.from(part.sessionId, "utf8");
    const cameFrom = rooms[rooms.length - 1]?.roomId;
    let scan: SessionScan | null = null;
    for (const { file, slice } of await findSlices(part.sessionId, part.day)) {
      await readLines(file, slice.first, slice.end, (line) => {
        if (!line.includes(idBytes)) return;
        let rec: EventRecord;
        try {
          rec = JSON.parse(line.toString("utf8")) as EventRecord;
        } catch {
          return;
        }
        if (rec.sessionId !== part.sessionId || !isPlayerEvent(rec)) return;
        scan ??= new SessionScan(rec, {
          heat,
          cameFrom,
          onWalk: (w) => {
            if (walks.length < MAX_REPLAY_WALKS) walks.push(w);
            else truncated = true;
          },
          onMark: (m) => {
            if (marks.length < MAX_REPLAY_MARKS) marks.push(m);
            else truncated = true;
          },
          onRoom: (roomId, t) => {
            const last = rooms[rooms.length - 1];
            if (last) last.t1 = t;
            if (last?.roomId !== roomId) rooms.push({ roomId, t0: t, t1: t });
          },
        });
        scan.push(rec);
      });
    }
    const done = scan as SessionScan | null;
    if (!done) continue;
    done.finish();
    const row = done.row();
    if (!visit?.add(row, part.day)) visit = new Visit(row, part.day);
    const last = rooms[rooms.length - 1];
    if (last) last.t1 = Math.max(last.t1, visit.endsAt);
  }
  if (!visit) return null;
  walks.sort((a, b) => a.t0 - b.t0);
  marks.sort((a, b) => a.t - b.t);
  return {
    session: visit.row(),
    rooms,
    walks,
    marks,
    stretches: stretchesOf(rooms, walks, marks),
    heat: Object.fromEntries([...heat.compactAll()].map(([id, h]) => [id, heatWire(h)])),
    truncated,
  };
}
