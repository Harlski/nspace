/**
 * Pointer Trail and Player View: where a player's mouse was over the room and which part of the
 * room they had on screen. The client collects it and sends a batch every few seconds; it is kept
 * apart from the Event Log, because nothing but replay reads it and it is deleted much sooner.
 */
import fs from "node:fs";
import path from "node:path";
import { traceDir, utcDay } from "./recordingFiles.js";

/** Batches come every 5 seconds, and one more when a room is left. */
const MIN_GAP_MS = 1500;
/** Time is measured back from when the batch was sent; nothing older than this is believed. */
const MAX_AGO_MS = 90_000;
const MAX_POINTS = 400;
const MAX_VIEWS = 120;
const MAX_WINDOWS = 20;
/** Tenths of a tile. No room reaches further. */
const MAX_COORD = 40_960;
const FLUSH_MS = 5000;
const MAX_WAITING_BYTES = 8 * 1024 * 1024;

/** Names the client may use for a window, so nothing else can end up in the file. */
const WINDOW_NAME = /^[a-z][a-z-]{1,23}$/;

export type TraceBatch = {
  /** Mouse on the ground: `[ms ago, x, z, …]`, in tenths of a tile. */
  p?: number[];
  /** The part of the room on screen: `[ms ago, x, z, height, width, turned, …]`; tenths of a tile, degrees. */
  v?: number[];
  /** Tab in the background (1) or back in front (0): `[ms ago, 1 | 0, …]`. */
  a?: number[];
  /** Windows opened: `[ms ago, name, …]`. */
  w?: (number | string)[];
  /** Over the last minute: frames per second, slowest frame and time to the server, both in ms. */
  q?: [number, number, number];
};

function flat(v: unknown, width: number, maxRows: number, ok: (row: number[]) => boolean): number[] | undefined {
  if (!Array.isArray(v) || v.length === 0 || v.length % width !== 0 || v.length / width > maxRows) return undefined;
  for (let i = 0; i < v.length; i += width) {
    const row = v.slice(i, i + width) as number[];
    if (!row.every((n) => Number.isInteger(n)) || row[0]! < 0 || row[0]! > MAX_AGO_MS || !ok(row)) return undefined;
  }
  return v as number[];
}

const near = (n: number): boolean => Math.abs(n) <= MAX_COORD;
const size = (n: number): boolean => n > 0 && n < 20_000;

/** The usable parts of what a client sent, or null when there are none. */
export function readTraceBatch(msg: Record<string, unknown>): TraceBatch | null {
  const out: TraceBatch = {};
  const p = flat(msg.p, 3, MAX_POINTS, ([, x, z]) => near(x!) && near(z!));
  const v = flat(msg.v, 6, MAX_VIEWS, ([, x, z, h, w, yaw]) => near(x!) && near(z!) && size(h!) && size(w!) && Math.abs(yaw!) <= 3600);
  const a = flat(msg.a, 2, MAX_VIEWS, ([, on]) => on === 0 || on === 1);
  if (p) out.p = p;
  if (v) out.v = v;
  if (a) out.a = a;
  const w = msg.w;
  if (
    Array.isArray(w) &&
    w.length > 0 &&
    w.length % 2 === 0 &&
    w.length <= MAX_WINDOWS * 2 &&
    w.every((x, i) => (i % 2 ? typeof x === "string" && WINDOW_NAME.test(x) : Number.isInteger(x) && x >= 0 && x <= MAX_AGO_MS))
  ) {
    out.w = w as (number | string)[];
  }
  const q = msg.q;
  if (Array.isArray(q) && q.length === 3 && q.every((n) => Number.isInteger(n) && n >= 0 && n < 100_000)) {
    out.q = q as [number, number, number];
  }
  return Object.keys(out).length > 0 ? out : null;
}

export type TraceThrottle = { at: number };

export class TraceWriter {
  private lines: string[] = [];
  private bytes = 0;
  private writing: Promise<void> = Promise.resolve();
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  /** `sessionId` ties it to the visit. The wallet is not written here. */
  add(throttle: TraceThrottle, sessionId: string, roomId: string, msg: Record<string, unknown>): boolean {
    const now = this.now();
    if (now - throttle.at < MIN_GAP_MS || this.bytes > MAX_WAITING_BYTES) return false;
    const batch = readTraceBatch(msg);
    if (!batch) return false;
    throttle.at = now;
    const line = `${JSON.stringify({ t: now, s: sessionId, r: roomId, ...batch })}\n`;
    this.lines.push(line);
    this.bytes += line.length;
    this.timer ??= setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, FLUSH_MS).unref();
    return true;
  }

  flush(): Promise<void> {
    const text = this.take();
    if (text) {
      const file = this.file();
      this.writing = this.writing
        .then(async () => {
          await fs.promises.mkdir(path.dirname(file), { recursive: true });
          await fs.promises.appendFile(file, text);
        })
        .catch((err: unknown) => console.error("[trace]", err));
    }
    return this.writing;
  }

  flushSync(): void {
    const text = this.take();
    if (!text) return;
    try {
      fs.mkdirSync(traceDir(), { recursive: true });
      fs.appendFileSync(this.file(), text);
    } catch (err) {
      console.error("[trace]", err);
    }
  }

  private take(): string {
    const text = this.lines.join("");
    this.lines = [];
    this.bytes = 0;
    return text;
  }

  private file(): string {
    return path.join(traceDir(), `trace-${utcDay(this.now())}.jsonl`);
  }
}
