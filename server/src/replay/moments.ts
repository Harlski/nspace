/**
 * Moments: a time in a room that an admin wants to keep. Its part of the Room Recording is copied,
 * so it is still there when the recording itself is not. Clips are made from it.
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { asList, jsonStore } from "./jsonStore.js";
import { momentsDir, parseSegmentFileName, recordingsDir, segmentFileName, utcDay } from "./recordingFiles.js";
import { lineHead, rewriteRecording } from "./recordingIO.js";
import { Unnamed } from "./scrub.js";

/** A camera of the viewer: where it looks, from which side and how much it shows. */
export type MomentView = { x: number; z: number; yaw: number; tilt: number; size: number };

export type Moment = {
  id: string;
  title: string;
  note: string;
  roomId: string;
  /** What the room was called when it was marked. */
  roomName: string;
  t0: number;
  t1: number;
  /** The visit it was seen in, if any. */
  sessionId?: string;
  day?: string;
  /** Who it is about. */
  player?: string;
  view?: MomentView;
  /** A part of a Room Recording is kept with it. */
  recorded: boolean;
  by: string;
  madeAt: number;
  /** Names and messages of everybody who did not agree were taken out then. */
  unnamedAt?: number;
};

export const MAX_MOMENT_MS = 10 * 60_000;
const MAX_MOMENTS = 1000;
/** Kept around the moment, so the camera has somewhere to begin. */
const MARGIN_MS = 10_000;
const DAY_MS = 86_400_000;

const store = jsonStore("replay-moments.json", "REPLAY_MOMENTS_STORE_FILE", (raw) => ({ moments: asList<Moment>(raw.moments) }));

function words(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

function view(v: unknown): MomentView | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const out = { x: Number(o.x), z: Number(o.z), yaw: Number(o.yaw), tilt: Number(o.tilt), size: Number(o.size) };
  return Object.values(out).every((n) => Number.isFinite(n) && Math.abs(n) < 1e5) ? out : undefined;
}

export function listMoments(): readonly Moment[] {
  return store.read().moments;
}

export function getMoment(id: string): Moment | null {
  return listMoments().find((m) => m.id === id) ?? null;
}

/** Copies what was recorded of a room between two times. True when there was anything. */
async function copyRecording(id: string, roomId: string, t0: number, t1: number): Promise<boolean> {
  const [from, to] = [t0 - MARGIN_MS, t1 + MARGIN_MS];
  let found = false;
  for (const day of new Set([utcDay(from - DAY_MS / 12), utcDay(to)])) {
    const dir = path.join(recordingsDir(), day);
    for (const name of await fs.promises.readdir(dir).catch(() => [] as string[])) {
      const seg = parseSegmentFileName(name);
      if (!seg || seg.roomId !== roomId || seg.start > to) continue;
      const end = seg.end ?? (await fs.promises.stat(path.join(dir, name)).then((s) => s.mtimeMs, () => 0));
      if (end < from) continue;
      const until = Math.ceil(Math.min(end, to));
      await rewriteRecording(path.join(dir, name), path.join(momentsDir(), id, segmentFileName({ roomId, start: seg.start, end: until })), (line, first) => {
        const head = first ? null : lineHead(line);
        if (!head) return line;
        // The walks before it say where everybody stands. What was said before does not matter.
        return head.t > to || (head.t < from && head.type === "chat") ? null : line;
      });
      found = true;
    }
  }
  return found;
}

export async function saveMoment(by: string, raw: Record<string, unknown>, roomName: (id: string) => string): Promise<Moment | null> {
  const roomId = words(raw.roomId, 120);
  const t0 = Math.round(Number(raw.t0));
  const t1 = Math.round(Number(raw.t1));
  const title = words(raw.title, 80);
  if (!roomId || !title || !(t0 > 0) || !(t1 > t0) || t1 - t0 > MAX_MOMENT_MS || listMoments().length >= MAX_MOMENTS) return null;
  const id = randomBytes(6).toString("hex");
  const camera = view(raw.view);
  const moment: Moment = {
    id,
    title,
    note: words(raw.note, 500),
    roomId,
    roomName: roomName(roomId),
    t0,
    t1,
    ...(/^[\w-]{1,64}$/.test(String(raw.sessionId ?? "")) ? { sessionId: String(raw.sessionId) } : {}),
    ...(/^\d{4}-\d\d-\d\d$/.test(String(raw.day ?? "")) ? { day: String(raw.day) } : {}),
    ...(words(raw.player, 60) ? { player: words(raw.player, 60) } : {}),
    ...(camera ? { view: camera } : {}),
    recorded: await copyRecording(id, roomId, t0, t1),
    by,
    madeAt: Date.now(),
  };
  store.change((data) => data.moments.push(moment));
  return moment;
}

export function changeMoment(id: string, raw: Record<string, unknown>): Moment | null {
  store.change(({ moments }) => {
    const m = moments.find((x) => x.id === id);
    if (!m) return;
    if (raw.title !== undefined) m.title = words(raw.title, 80) || m.title;
    if (raw.note !== undefined) m.note = words(raw.note, 500);
    const camera = view(raw.view);
    if (camera) m.view = camera;
  });
  return getMoment(id);
}

export async function dropMoment(id: string): Promise<void> {
  // The id becomes part of a path that is deleted.
  if (!/^[0-9a-f]{12}$/.test(id)) return;
  store.change((data) => {
    data.moments = data.moments.filter((m) => m.id !== id);
  });
  await fs.promises.rm(path.join(momentsDir(), id), { recursive: true, force: true });
}

/** Takes names and messages out of Moments that are older than `before`, except of those who agreed. */
export async function unnameMoments(before: number, mayShow: (address: string) => boolean): Promise<number> {
  let done = 0;
  for (const m of listMoments()) {
    if (m.unnamedAt || m.t1 >= before) continue;
    const dir = path.join(momentsDir(), m.id);
    const people = new Unnamed(mayShow);
    for (const name of (await fs.promises.readdir(dir).catch(() => [] as string[])).sort()) {
      if (parseSegmentFileName(name)) await rewriteRecording(path.join(dir, name), path.join(dir, name), (line) => people.line(line));
    }
    store.change(({ moments }) => {
      const row = moments.find((x) => x.id === m.id);
      if (!row) return;
      row.unnamedAt = Date.now();
      if (row.player && !mayShow(row.player)) delete row.player;
    });
    done += 1;
  }
  return done;
}
