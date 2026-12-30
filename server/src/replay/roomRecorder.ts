/**
 * Room Recording: keeps what the server tells a room, so the room can be looked back on as it was
 * (docs/adr/0032-room-recording.md). One file per stretch of up to half an hour. It starts with a
 * Keyframe (the whole room), then one line per message: `[ms, message]`.
 *
 * The game never waits for it. Lines are collected in memory, and zipped and written in the
 * background. When that falls behind, lines are dropped and the gap is written down.
 */
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { gzip, gzipSync } from "node:zlib";
import { recordingsDir, segmentFileName, utcDay } from "./recordingFiles.js";

const zip = promisify(gzip);

export const RECORDING_VERSION = 1;
/** A new Keyframe this often, so playback never has to read far back. */
export const SEGMENT_MS = 30 * 60_000;
const FLUSH_MS = 5000;
/** Lines waiting for the disk, over all rooms. More than this and lines are dropped. */
const MAX_WAITING_BYTES = 24 * 1024 * 1024;

/** Any message the game sends, or one made for the recording. */
export type Msg = { type: string } | ({ type: string } & Record<string, unknown>);

/**
 * Messages that say nothing about the room: answers to one player, notices for everyone, and
 * positions that already follow from the walk (`moveOrder`).
 */
const LEFT_OUT: ReadonlySet<string> = new Set([
  "poseHeartbeat",
  "onlineCount",
  "movementWatchActive",
  "movementWatchClick",
  "movementWatchSnapshot",
  "movementWatchClear",
  "roomCatalog",
]);

/** What the game knows about a room when a recording starts. */
export type Keyframe = {
  layout: Record<string, unknown>;
  players: unknown[];
  moveOrders: unknown[];
  /**
   * How everything else in the room stands (balls, a match, what is for sale, the monsters), as
   * the messages that would say it. Playback takes them like any other message.
   */
  also?: Msg[];
};

type Segment = {
  roomId: string;
  start: number;
  file: string;
  lines: string[];
  bytes: number;
  /** Lines dropped since the last written one. */
  lost: number;
  lostSince: number;
  /** The last walk told of each player: it is sent twice, for clients that missed it. */
  walks: Map<string, number>;
  /** Writes run one after the other. */
  writing: Promise<void>;
};

export type RecorderStats = {
  rooms: number;
  waitingBytes: number;
  writtenBytes: number;
  segments: number;
  dropped: number;
  lastError: string | null;
};

/** Prior names are not needed to draw a player. */
function dropAliases(key: string, value: unknown): unknown {
  return key === "recentAliases" ? undefined : value;
}

export class RoomRecorder {
  private readonly open = new Map<string, Segment>();
  private readonly closing = new Set<Promise<void>>();
  private waiting = 0;
  private stats = { writtenBytes: 0, segments: 0, dropped: 0, lastError: null as string | null };
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly deps: {
      /** This room is kept, as long as somebody is in it. */
      enabled: (roomId: string) => boolean;
      /** Rooms with a player in them right now. */
      occupied: () => Iterable<string>;
      keyframe: (roomId: string) => Keyframe | null;
      now?: () => number;
      maxWaitingBytes?: number;
    }
  ) {}

  start(): void {
    this.timer ??= setInterval(() => this.tick(), FLUSH_MS);
    this.timer.unref();
  }

  isRecording(roomId: string): boolean {
    return this.open.has(roomId);
  }

  /** Call after somebody entered or left a room. */
  occupancyChanged(roomId: string, occupied: boolean): void {
    if (!occupied) this.close(roomId);
    else if (!this.open.has(roomId) && this.deps.enabled(roomId)) this.begin(roomId);
  }

  /** Call with everything that is sent to a whole room. */
  message(roomId: string, msg: Msg): void {
    const s = this.open.get(roomId);
    if (!s || LEFT_OUT.has(msg.type)) return;
    if (msg.type === "moveOrder") {
      const { address, startAtMs } = msg as unknown as { address: string; startAtMs: number };
      if (s.walks.get(address) === startAtMs) return;
      s.walks.set(address, startAtMs);
    }
    const now = this.now();
    if (this.waiting > (this.deps.maxWaitingBytes ?? MAX_WAITING_BYTES)) {
      if (s.lost === 0) s.lostSince = now;
      s.lost += 1;
      this.stats.dropped += 1;
      return;
    }
    if (s.lost > 0) {
      this.write(s, `[${now},{"type":"gap","from":${s.lostSince},"lost":${s.lost}}]`);
      s.lost = 0;
      // What was lost may have changed the room, so say all of it again.
      const k = this.deps.keyframe(roomId);
      if (k) this.write(s, `[${now},${JSON.stringify({ type: "keyframe", ...k }, dropAliases)}]`);
    }
    this.write(s, `[${now},${JSON.stringify(msg, dropAliases)}]`);
  }

  getStats(): RecorderStats {
    return { rooms: this.open.size, waitingBytes: this.waiting, ...this.stats };
  }

  /** Every room written out and closed. For tests and for turning the recorder off. */
  async closeAll(): Promise<void> {
    for (const roomId of [...this.open.keys()]) this.close(roomId);
    await Promise.all(this.closing);
  }

  /** On the way out: whatever is still in memory goes to disk before this returns. */
  flushSync(): void {
    const now = this.now();
    for (const s of this.open.values()) {
      if (s.lines.length === 0) continue;
      s.lines.push(`[${now},{"type":"end"}]\n`);
      try {
        fs.appendFileSync(s.file, gzipSync(s.lines.join("")));
      } catch (err) {
        console.error("[recorder] last write failed:", err);
      }
    }
    this.open.clear();
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private write(s: Segment, line: string): void {
    s.lines.push(line, "\n");
    s.bytes += line.length + 1;
    this.waiting += line.length + 1;
  }

  private begin(roomId: string): void {
    const now = this.now();
    let keyframe: Keyframe | null = null;
    try {
      keyframe = this.deps.keyframe(roomId);
    } catch (err) {
      this.fail(err);
    }
    if (!keyframe) return;
    const s: Segment = {
      roomId,
      start: now,
      file: path.join(recordingsDir(), utcDay(now), segmentFileName({ roomId, start: now, end: null })),
      lines: [],
      bytes: 0,
      lost: 0,
      lostSince: 0,
      walks: new Map(),
      writing: Promise.resolve(),
    };
    this.open.set(roomId, s);
    this.stats.segments += 1;
    this.write(s, JSON.stringify({ v: RECORDING_VERSION, roomId, t: now, ...keyframe }, dropAliases));
  }

  private close(roomId: string): void {
    const s = this.open.get(roomId);
    if (!s) return;
    this.open.delete(roomId);
    const now = this.now();
    this.write(s, `[${now},{"type":"end"}]`);
    this.flush(s);
    const done = s.writing
      .then(() => fs.promises.rename(s.file, path.join(path.dirname(s.file), segmentFileName({ roomId, start: s.start, end: now }))))
      .catch((err: unknown) => this.fail(err))
      .finally(() => this.closing.delete(done));
    this.closing.add(done);
  }

  private tick(): void {
    const now = this.now();
    const occupied = new Set(this.deps.occupied());
    for (const s of [...this.open.values()]) {
      if (!occupied.has(s.roomId) || !this.deps.enabled(s.roomId)) this.close(s.roomId);
      else if (now - s.start >= SEGMENT_MS) {
        // One file ends and the next begins in the same moment, so nothing falls in between.
        this.close(s.roomId);
        this.begin(s.roomId);
      } else this.flush(s);
    }
    // Turned on while people were already playing.
    for (const roomId of occupied) if (!this.open.has(roomId) && this.deps.enabled(roomId)) this.begin(roomId);
  }

  private flush(s: Segment): void {
    if (s.lines.length === 0) return;
    const text = s.lines.join("");
    const size = s.bytes;
    s.lines = [];
    s.bytes = 0;
    s.writing = s.writing
      .then(async () => {
        const zipped = await zip(text, { level: 6 });
        await fs.promises.mkdir(path.dirname(s.file), { recursive: true });
        // Zipped pieces one after the other are a valid zip file.
        await fs.promises.appendFile(s.file, zipped);
        this.stats.writtenBytes += zipped.length;
      })
      .catch((err: unknown) => this.fail(err))
      .finally(() => {
        this.waiting -= size;
      });
  }

  private fail(err: unknown): void {
    const text = err instanceof Error ? err.message : String(err);
    if (text !== this.stats.lastError) console.error("[recorder]", err);
    this.stats.lastError = text;
  }
}
