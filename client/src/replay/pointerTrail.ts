import type { Trace } from "./api.js";
import type { Screen } from "./stage.js";
import { lastAt } from "./timeline.js";

/** The way the mouse came stays visible this long. */
const TRAIL_MS = 2500;
/** After this long without news the mouse is taken to be somewhere else. */
const GONE_MS = 60_000;
/** Between two places this far apart in time the mouse stood still; it did not glide. */
const STILL_MS = 700;

/** Rows of `width` numbers with their time first. */
class Rows {
  private readonly at: number[];
  constructor(readonly list: readonly number[], readonly width: number) {
    this.at = Array.from({ length: Math.floor(list.length / width) }, (_, i) => i * width);
  }
  /** Offset of the last row at or before `ms`, or -1. */
  before(ms: number): number {
    const i = lastAt(this.at, ms, (o) => this.list[o]!);
    return i < 0 ? -1 : i * this.width;
  }
}

/** Looks up where the mouse was, and what was on screen, at any moment. */
export class TraceView {
  private readonly pointer: Rows;
  private readonly view: Rows;
  private readonly quality: Rows;

  constructor(private readonly trace: Trace) {
    this.pointer = new Rows(trace.pointer, 3);
    this.view = new Rows(trace.view, 6);
    this.quality = new Rows(trace.quality, 4);
  }

  get hasPointer(): boolean {
    return this.trace.pointer.length > 0;
  }
  get hasView(): boolean {
    return this.trace.view.length > 0;
  }

  pointerAt(t: number): { x: number; z: number } | null {
    const ms = t - this.trace.start;
    const { list } = this.pointer;
    const i = this.pointer.before(ms);
    if (i < 0 || ms - list[i]! > GONE_MS) return null;
    const next = i + 3;
    const [t0, x, z] = [list[i]!, list[i + 1]!, list[i + 2]!];
    if (next >= list.length || list[next]! - t0 > STILL_MS) return { x, z };
    const f = (ms - t0) / Math.max(1, list[next]! - t0);
    return { x: x + (list[next + 1]! - x) * f, z: z + (list[next + 2]! - z) * f };
  }

  trailAt(t: number): { x: number; z: number; fresh: number }[] {
    const ms = t - this.trace.start;
    const { list } = this.pointer;
    const out: { x: number; z: number; fresh: number }[] = [];
    for (let i = this.pointer.before(ms); i >= 0 && ms - list[i]! < TRAIL_MS; i -= 3) {
      out.push({ x: list[i + 1]!, z: list[i + 2]!, fresh: 1 - (ms - list[i]!) / TRAIL_MS });
    }
    out.reverse();
    const now = this.pointerAt(t);
    if (now && out.length > 0) out.push({ ...now, fresh: 1 });
    return out;
  }

  screenAt(t: number): Screen | null {
    const { list } = this.view;
    const i = this.view.before(t - this.trace.start);
    if (i < 0) return null;
    return { x: list[i + 1]!, z: list[i + 2]!, high: list[i + 3]!, wide: list[i + 4]!, yaw: (list[i + 5]! * Math.PI) / 180 };
  }

  /** `48 fps, 90 ms to the server` over the last minute, when it was told. */
  qualityAt(t: number): string {
    const ms = t - this.trace.start;
    const { list } = this.quality;
    const i = this.quality.before(ms);
    if (i < 0 || ms - list[i]! > 120_000) return "";
    return `${list[i + 1]} fps${list[i + 3]! > 0 ? `, ${list[i + 3]} ms to the server` : ""}`;
  }
}
