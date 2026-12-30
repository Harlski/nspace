/**
 * Reads Room Recordings (written by `server/src/replay/roomRecorder.ts`) and works out who was
 * where when, so any moment can be looked up. The files are kept as they are; what is made of
 * them here can be made again when we learn a better way.
 */
import fs from "node:fs";
import path from "node:path";
import { createGunzip } from "node:zlib";
import { utcDay } from "../statsV2.js";
import { cutPath, num, WALK_SPEED, type Walk } from "./motion.js";
import type { Mark } from "./sessionScan.js";
import type { TrackPart } from "./around.js";

const DAY_MS = 86_400_000;
/** Two stretches this close to each other are one: the recorder only changed files. */
const SAME_RECORDING_MS = 1500;
/** Compiled stretches kept in memory. */
const MAX_COMPILED = 6;
/** Somebody who is told to be this far from where their walk has them was moved there. */
const MOVED_TILES = 3;

function logDir(): string {
  return path.resolve(process.env.EVENT_LOG_DIR ?? "server/data/events");
}

export type SegmentFile = { roomId: string; start: number; end: number; file: string; open: boolean };

function parseName(name: string): { roomId: string; start: number; end: number | null } | null {
  const m = /^(.+)~(\d{12,14})(?:-(\d{12,14}))?\.ndjson\.gz$/.exec(name);
  if (!m) return null;
  try {
    return { roomId: decodeURIComponent(m[1]!), start: Number(m[2]), end: m[3] ? Number(m[3]) : null };
  } catch {
    return null;
  }
}

/** Every stretch that touches `[from, to]`, oldest first. `momentId`: of what is kept with a Moment. */
export async function listSegments(from: number, to: number, roomId?: string, momentId?: string): Promise<SegmentFile[]> {
  const out: SegmentFile[] = [];
  const dirs: string[] = [];
  if (momentId) dirs.push(path.join(logDir(), "moments", momentId));
  // A stretch lies in the folder of the day it began.
  else for (let day = Date.parse(`${utcDay(from - DAY_MS / 12)}T00:00:00Z`); day <= to; day += DAY_MS) dirs.push(path.join(logDir(), "recordings", utcDay(day)));
  for (const dir of dirs) {
    const names = await fs.promises.readdir(dir).catch(() => [] as string[]);
    for (const name of names) {
      const n = parseName(name);
      if (!n || (roomId !== undefined && n.roomId !== roomId) || n.start > to) continue;
      const file = path.join(dir, name);
      const end = n.end ?? (await fs.promises.stat(file).then((s) => s.mtimeMs, () => null));
      if (end === null || end < from) continue;
      out.push({ roomId: n.roomId, start: n.start, end: Math.max(end, n.start + 1), file, open: n.end === null });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export type Coverage = { roomId: string; t0: number; t1: number };

/** When each room was recorded, with stretches that follow each other joined. */
export async function listCoverage(from: number, to: number, roomId?: string, momentId?: string): Promise<Coverage[]> {
  const out: Coverage[] = [];
  const last = new Map<string, Coverage>();
  for (const s of await listSegments(from, to, roomId, momentId)) {
    const had = last.get(s.roomId);
    if (had && s.start - had.t1 <= SAME_RECORDING_MS) {
      had.t1 = Math.max(had.t1, s.end);
      continue;
    }
    const c = { roomId: s.roomId, t0: s.start, t1: s.end };
    last.set(s.roomId, c);
    out.push(c);
  }
  return out;
}

/** The lines of a stretch. One that was cut off, as after a crash, gives what is there. */
export async function readSegmentLines(file: string, visit: (line: string) => void): Promise<void> {
  const source = fs.createReadStream(file);
  const text = source.pipe(createGunzip());
  text.setEncoding("utf8");
  source.on("error", (e) => text.destroy(e));
  let rest = "";
  try {
    for await (const chunk of text as AsyncIterable<string>) {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop()!;
      for (const l of lines) if (l) visit(l);
    }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code ?? "";
    if (!code.startsWith("Z_")) throw err;
  }
}

type Msg = { type: string } & Record<string, unknown>;

/** Changes to the room itself. */
const WORLD: ReadonlySet<string> = new Set([
  "obstacles",
  "obstaclesDelta",
  "extraFloor",
  "extraFloorDelta",
  "baseFloorColorDelta",
  "removedBaseFloorDelta",
  "signboards",
  "billboards",
  "voxelTextDelta",
  "attentionMarkers",
  "roomBackgroundHue",
]);

/** What else there was to see: the sky, balls, a match, what is for sale, the Wilds … */
const SHOWN: ReadonlySet<string> = new Set([
  "ballState",
  "goalieState",
  "goalScored",
  "matchState",
  "matchGoal",
  "matchEnded",
  "matchPortalSpawn",
  "matchPortalRemove",
  "worldcupLeaderboard",
  "mineBurst",
  "mosquitoTag",
  "cosmeticDeployed",
  "achievementCelebration",
  "holidayState",
  "dayNightState",
  "canvasClaims",
  "canvasClaim",
  "canvasCountdown",
  "canvasTimer",
  "cosmeticGallery",
  "saleDisplays",
  "addonRoom",
  "addonShow",
  "addonHall",
  "addonHallNews",
  "landZones",
  "landZone",
  "goldRoom",
  "hallRun",
  "hallNews",
  "hallCheer",
  "hallAct",
]);
/** Everything the Wilds put in a recording is there to be shown. */
const isShown = (type: string): boolean => SHOWN.has(type) || type.startsWith("wilds");

export type Look = {
  displayName: string;
  nimiqPay?: boolean;
  playerLevel?: number;
  membership?: string;
  cosmeticAura?: string | null;
  cosmeticNameplate?: string | null;
  cosmeticChatBubble?: string | null;
  cosmeticTrail?: string | null;
};

export type RecordedTrack = {
  address: string;
  look: Look;
  parts: TrackPart[];
  walks: Walk[];
  marks: Mark[];
  /** Moves that are not walks: bots, the pitch, being put somewhere. `[ms, x, y, z, …]`. */
  poses: number[];
  /** Not a person. */
  bot?: true;
  /** Under Admin Invisibility: players there could not see them. */
  hidden?: true;
};

export type RecordedSegment = {
  roomId: string;
  t0: number;
  t1: number;
  layout: Record<string, unknown>;
  world: [number, Msg][];
  shown: [number, Msg][];
  tracks: RecordedTrack[];
  /** Times nothing was written down. */
  gaps: [number, number][];
};

const LOOK_KEYS = [
  "nimiqPay",
  "playerLevel",
  "membership",
  "cosmeticAura",
  "cosmeticNameplate",
  "cosmeticChatBubble",
  "cosmeticTrail",
] as const;

/** Walkers the server makes up. Same mark as in the client's `remotePlayerNpc.ts`. */
function isBot(address: string): boolean {
  return address.replace(/\s+/g, "").toUpperCase().includes("FAKENPC");
}

type Going = { t0: number; arriveAt: number; pts: number[]; length: number };

/** One player in one stretch. */
class Person {
  readonly out: RecordedTrack;
  private part: TrackPart | null = null;
  private going: Going | null = null;
  private at: { x: number; y: number; z: number } | null = null;

  constructor(address: string, private readonly roomId: string) {
    this.out = {
      address,
      look: { displayName: "" },
      parts: [],
      walks: [],
      marks: [],
      poses: [],
      ...(isBot(address) ? { bot: true as const } : {}),
    };
  }

  /** From a player's state: who they are, and where when `x` and `z` are in it. */
  state(p: Record<string, unknown>, t: number): void {
    const { look } = this.out;
    if (typeof p.displayName === "string") look.displayName = p.displayName;
    for (const k of LOOK_KEYS) if (p[k] !== undefined) (look as Record<string, unknown>)[k] = p[k];
    if (p.adminInvisible === true) this.out.hidden = true;
    const x = num(p.x);
    const z = num(p.z);
    const y = num(p.y) ?? 0;
    if (!this.part) {
      this.part = { roomId: this.roomId, t0: t, t1: t, ...(x !== null && z !== null ? { x, z, layer: y > 0.4 ? 1 : 0 } : {}) };
      this.out.parts.push(this.part);
      this.at = x !== null && z !== null ? { x, y, z } : null;
      if (this.at) this.out.poses.push(t, this.at.x, this.at.y, this.at.z);
      return;
    }
    if (x === null || z === null) return;
    const now = this.whereabouts(t);
    const off = now ? Math.hypot(now.x - x, now.z - z) : Infinity;
    if (this.going && t < this.going.arriveAt) {
      if (off <= MOVED_TILES) return;
      this.settle(t);
    }
    if (off < 0.02 && Math.abs((this.at?.y ?? 0) - y) < 0.02) return;
    this.at = { x, y, z };
    this.out.poses.push(t, round(x), round(y), round(z));
  }

  order(m: Msg, t: number): void {
    const path = m.path as { x: number; z: number; layer: number }[] | undefined;
    const x = num(m.startX);
    const z = num(m.startZ);
    if (!Array.isArray(path) || path.length === 0 || x === null || z === null) return;
    const t0 = num(m.startAtMs) ?? t;
    this.settle(t0);
    const pts = [x, z, path[0]!.layer, ...path.flatMap((p) => [p.x, p.z, p.layer])];
    let length = 0;
    for (let i = 3; i < pts.length; i += 3) length += Math.hypot(pts[i]! - pts[i - 3]!, pts[i + 1]! - pts[i - 2]!);
    if (length < 0.01) return;
    this.going = { t0, arriveAt: t0 + (length / (num(m.speed) ?? WALK_SPEED)) * 1000, pts, length };
  }

  abort(m: Msg, t: number): void {
    this.settle(t);
    const x = num(m.x);
    const z = num(m.z);
    if (x === null || z === null) return;
    const y = num(m.y) ?? 0;
    this.at = { x, y, z };
    this.out.poses.push(t, round(x), round(y), round(z));
  }

  leave(t: number): void {
    this.settle(t);
    if (this.part) this.part.t1 = Math.max(this.part.t0 + 1, t);
    this.part = null;
    this.at = null;
  }

  mark(m: Mark): void {
    this.out.marks.push(m);
  }

  get here(): boolean {
    return this.part !== null;
  }

  private whereabouts(t: number): { x: number; z: number } | null {
    const g = this.going;
    if (!g) return this.at;
    const pts = cutPath(g.pts, g.length * Math.min(1, Math.max(0, (t - g.t0) / (g.arriveAt - g.t0))));
    return { x: pts[pts.length - 3]!, z: pts[pts.length - 2]! };
  }

  /** Ends the walk that is going on: it arrived before `t`, or was cut short then. */
  private settle(t: number): void {
    const g = this.going;
    if (!g) return;
    this.going = null;
    const done = t >= g.arriveAt;
    const pts = done ? g.pts : cutPath(g.pts, g.length * Math.max(0, (t - g.t0) / (g.arriveAt - g.t0)));
    const [x, z, layer] = pts.slice(-3) as [number, number, number];
    this.at = { x, y: layer, z };
    const t1 = done ? g.arriveAt : t;
    if (t1 <= g.t0) return;
    this.out.walks.push({ t0: g.t0, t1, roomId: this.roomId, source: "route", pts, ...(done ? {} : { cut: true as const }) });
  }
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function compileSegment(seg: SegmentFile): Promise<RecordedSegment | null> {
  let layout: Record<string, unknown> | null = null;
  let t0 = seg.start;
  let t1 = seg.start;
  const world: [number, Msg][] = [];
  const shown: [number, Msg][] = [];
  const gaps: [number, number][] = [];
  const people = new Map<string, Person>();
  const person = (address: string): Person => {
    let p = people.get(address);
    if (!p) people.set(address, (p = new Person(address, seg.roomId)));
    return p;
  };
  const everybody = (players: unknown, t: number): void => {
    const here = new Set<string>();
    for (const p of (players ?? []) as Record<string, unknown>[]) {
      here.add(String(p.address));
      person(String(p.address)).state(p, t);
    }
    for (const [address, p] of people) if (p.here && !here.has(address)) p.leave(t);
  };
  const keyframe = (k: Record<string, unknown>, t: number): void => {
    everybody(k.players, t);
    for (const m of (k.moveOrders ?? []) as Msg[]) person(String(m.address)).order(m, t);
    for (const m of (k.also ?? []) as Msg[]) if (isShown(m.type)) shown.push([t, m]);
  };

  await readSegmentLines(seg.file, (line) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      return;
    }
    if (!layout) {
      const k = parsed as Record<string, unknown>;
      if (!k || typeof k.layout !== "object" || k.layout === null) return;
      layout = k.layout as Record<string, unknown>;
      t0 = t1 = num(k.t) ?? seg.start;
      keyframe(k, t0);
      return;
    }
    if (!Array.isArray(parsed) || typeof parsed[0] !== "number") return;
    const [t, m] = parsed as [number, Msg];
    t1 = Math.max(t1, t);
    if (WORLD.has(m.type)) {
      world.push([t, m]);
      if (m.type === "obstaclesDelta") {
        for (const b of (m.add ?? []) as Record<string, unknown>[]) {
          const by = b.claimedBy;
          if (b.claimable !== true || b.active !== false || typeof by !== "string" || !people.has(by)) continue;
          person(by).mark({ t, k: "mine", roomId: seg.roomId, x: num(b.x) ?? 0, z: num(b.z) ?? 0, ...(num(b.y) ? { y: num(b.y)! } : {}) });
        }
      }
      return;
    }
    if (isShown(m.type)) {
      shown.push([t, m]);
      return;
    }
    switch (m.type) {
      case "state":
        everybody(m.players, t);
        return;
      case "stateDelta":
        for (const p of (m.players ?? []) as Record<string, unknown>[]) person(String(p.address)).state(p, t);
        return;
      case "playerJoined": {
        const p = m.player as Record<string, unknown>;
        person(String(p.address)).state(p, t);
        return;
      }
      case "playerLeft":
        people.get(String(m.address))?.leave(t);
        return;
      case "moveOrder":
        person(String(m.address)).order(m, t);
        return;
      case "moveAbort":
        person(String(m.address)).abort(m, t);
        return;
      case "chat":
        person(String(m.fromAddress)).mark({ t, k: "chat", roomId: seg.roomId, text: String(m.text ?? "") });
        return;
      case "gap":
        gaps.push([num(m.from) ?? t, t]);
        return;
      case "keyframe":
        world.push([t, { type: "keyframe", layout: m.layout }]);
        keyframe(m, t);
        return;
    }
  });
  if (!layout) return null;
  for (const p of people.values()) if (p.here) p.leave(t1);
  return {
    roomId: seg.roomId,
    t0,
    t1,
    layout,
    world,
    shown,
    tracks: [...people.values()].map((p) => p.out).filter((p) => p.parts.length > 0),
    gaps,
  };
}

const compiled = new Map<string, Promise<RecordedSegment | null>>();

/** The recorded stretch of `roomId` that `at` falls into. */
export async function getRecordedSegment(roomId: string, at: number, momentId?: string): Promise<RecordedSegment | null> {
  const seg = (await listSegments(at, at, roomId, momentId)).pop();
  if (!seg) return null;
  if (seg.open) return compileSegment(seg);
  // A Moment is written again when its names are taken out.
  const key = `${seg.file}:${await fs.promises.stat(seg.file).then((s) => s.mtimeMs, () => 0)}`;
  let hit = compiled.get(key);
  if (hit) compiled.delete(key);
  else hit = compileSegment(seg);
  compiled.set(key, hit);
  hit.catch(() => compiled.delete(key));
  if (compiled.size > MAX_COMPILED) compiled.delete(compiled.keys().next().value!);
  return hit;
}
