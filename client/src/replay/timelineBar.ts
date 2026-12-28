import type { MarkKind } from "./api.js";
import { SMALL_SCREEN } from "./dom.js";
import type { Timeline } from "./timeline.js";
import { clock, lastAt, SNAG_KINDS } from "./timeline.js";

const GUTTER = 58;
const ROOM_HEIGHT = 18;
/** On a small screen: one row for all that the player did and one for the snags, without words before them. */
const COMPACT_LANE_HEIGHT = 13;
const LANE_HEIGHT = 10;
const LANE_GAP = 4;
const INK = {
  label: "#8b9cb3",
  band: ["#26344a", "#1c283a"],
  bandText: "#c8d4e4",
  lane: "#141d2a",
  head: "#ffffff",
  recorded: "#4ade80",
  walked: "#338ced",
  mined: "#e9b213",
  built: "#8b7cf6",
  played: "#2dd4bf",
  said: "#d5e0ee",
  clicked: "#5f7391",
  snags: "#eb6263",
  away: "#4a5a72",
};

type Lane = {
  id: "walked" | "mined" | "built" | "played" | "said" | "clicked" | "snags" | "away";
  label: string;
  /** Always there, also without anything in it. */
  always?: true;
  kinds?: ReadonlySet<MarkKind>;
  spans?: (t: Timeline) => readonly { t0: number; t1: number }[];
};

const LANES: readonly Lane[] = [
  { id: "walked", label: "Walked", always: true, spans: (t) => t.walks },
  { id: "mined", label: "Mined", kinds: new Set(["mine", "earn"]) },
  { id: "built", label: "Built", kinds: new Set(["build"]) },
  { id: "played", label: "Played", kinds: new Set(["play"]) },
  { id: "said", label: "Said", kinds: new Set(["chat", "whisper"]) },
  { id: "clicked", label: "Clicked", kinds: new Set(["click", "mine_start", "other"]) },
  { id: "snags", label: "Snags", always: true, kinds: SNAG_KINDS },
  { id: "away", label: "Away", spans: (t) => t.away },
];
/** Closest zoom: this much time across the bar. */
const MIN_SPAN_MS = 20_000;

/**
 * The whole visit in Lanes: the rooms, and one row for each kind of thing the player did. Drag to
 * scrub, wheel or two fingers to zoom in on a stretch, double-click to see all of it again.
 */
export class TimelineBar {
  private readonly canvas = document.createElement("canvas");
  private readonly tip = document.createElement("div");
  private readonly g: CanvasRenderingContext2D;
  private from: number;
  private to: number;
  private drawnAt = NaN;
  private dirty = true;
  private back: HTMLCanvasElement | null = null;
  private readonly used: readonly Lane[];
  private lanes: (Lane & { top: number })[] = [];
  private height = 0;
  private gutter = GUTTER;
  private laneHeight = LANE_HEIGHT;

  constructor(
    host: HTMLElement,
    private readonly timeline: Timeline,
    private readonly opts: { roomName: (id: string) => string; onSeek: (t: number, done: boolean) => void }
  ) {
    this.from = timeline.start;
    this.to = timeline.end;
    this.used = LANES.filter(
      (l) => l.always || (l.spans?.(timeline).length ?? 0) > 0 || (l.kinds && timeline.marks.some((m) => l.kinds!.has(m.k)))
    );
    this.g = this.canvas.getContext("2d")!;
    this.canvas.style.cssText = "display:block;width:100%;cursor:pointer;touch-action:none";
    this.layOut();
    this.tip.className = "tl-tip";
    this.tip.hidden = true;
    host.append(this.canvas, this.tip);
    new ResizeObserver(() => {
      this.layOut();
      this.dirty = true;
      this.drawnAt = NaN;
    }).observe(this.canvas);

    let dragging = false;
    /** Where on the bar each finger is, and the time it holds while there are two. */
    const down = new Map<number, { x: number; t: number }>();
    this.canvas.addEventListener("pointerdown", (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      down.set(e.pointerId, { x: this.shareAt(e), t: 0 });
      dragging = down.size === 1;
      for (const f of down.values()) f.t = this.from + f.x * (this.to - this.from);
      if (dragging) this.opts.onSeek(this.timeAt(e), false);
      this.showTip(e);
    });
    this.canvas.addEventListener("pointermove", (e) => {
      const finger = down.get(e.pointerId);
      if (finger) finger.x = this.shareAt(e);
      if (finger && down.size === 2) this.stretch(...([...down.values()] as [{ x: number; t: number }, { x: number; t: number }]));
      if (dragging) this.opts.onSeek(this.timeAt(e), false);
      this.showTip(e);
    });
    const drop = (e: PointerEvent): void => {
      down.delete(e.pointerId);
      if (dragging) this.opts.onSeek(this.timeAt(e), true);
      dragging = false;
    };
    this.canvas.addEventListener("pointerup", drop);
    this.canvas.addEventListener("pointercancel", drop);
    this.canvas.addEventListener("pointerleave", () => (this.tip.hidden = true));
    this.canvas.addEventListener("dblclick", () => this.setView(timeline.start, timeline.end));
    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const at = this.timeAt(e);
        const by = Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.003);
        this.setView(at - (at - this.from) * by, at + (this.to - at) * by);
      },
      { passive: false }
    );
  }

  private layOut(): void {
    const compact = matchMedia(SMALL_SCREEN).matches;
    this.gutter = compact ? 0 : GUTTER;
    this.laneHeight = compact ? COMPACT_LANE_HEIGHT : LANE_HEIGHT;
    const rowOf = (l: Lane, i: number): number => (compact ? Number(l.id === "snags" || l.id === "away") : i);
    this.lanes = this.used.map((l, i) => ({ ...l, top: ROOM_HEIGHT + LANE_GAP + rowOf(l, i) * (this.laneHeight + LANE_GAP) }));
    this.height = ROOM_HEIGHT + (compact ? 2 : this.used.length) * (this.laneHeight + LANE_GAP);
    this.canvas.style.height = `${this.height}px`;
  }

  /** Zooms so that both fingers keep the time they went down on. */
  private stretch(a: { x: number; t: number }, b: { x: number; t: number }): void {
    if (Math.abs(b.x - a.x) < 0.04 || (b.t - a.t) * (b.x - a.x) <= 0) return;
    const span = (b.t - a.t) / (b.x - a.x);
    this.setView(a.t - a.x * span, a.t + (1 - a.x) * span);
  }

  /** Redraws only when something moved. `t` stays in view while zoomed in. */
  draw(t: number): void {
    if (t === this.drawnAt && !this.dirty) return;
    if (t < this.from || t > this.to) {
      const span = this.to - this.from;
      this.setView(t - span * 0.1, t + span * 0.9);
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth;
    if (w < 1) return;
    if (this.dirty || !this.back) this.back = this.drawRows(w, dpr);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.g.drawImage(this.back, 0, 0);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.g.fillStyle = INK.head;
    const x = this.xOf(t, w);
    this.g.fillRect(x - 1, 0, 2, this.height);
    this.g.beginPath();
    this.g.arc(x, 4, 4, 0, Math.PI * 2);
    this.g.fill();
    this.drawnAt = t;
    this.dirty = false;
  }

  private setView(from: number, to: number): void {
    const { start, end } = this.timeline;
    const span = Math.min(end - start, Math.max(Math.min(MIN_SPAN_MS, end - start), to - from));
    this.from = Math.max(start, Math.min(end - span, from));
    this.to = this.from + span;
    this.dirty = true;
  }

  private xOf(t: number, w: number): number {
    return this.gutter + ((t - this.from) / (this.to - this.from)) * (w - this.gutter);
  }

  /** How far along the bar, 0–1. */
  private shareAt(e: MouseEvent): number {
    const r = this.canvas.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left - this.gutter) / Math.max(1, r.width - this.gutter)));
  }

  private timeAt(e: MouseEvent): number {
    return this.from + this.shareAt(e) * (this.to - this.from);
  }

  private drawRows(w: number, dpr: number): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = Math.round(w * dpr);
    c.height = Math.round(this.height * dpr);
    const g = c.getContext("2d")!;
    g.scale(dpr, dpr);
    g.font = "11px system-ui, sans-serif";
    g.textBaseline = "middle";
    const { gutter, laneHeight } = this;
    g.fillStyle = INK.label;
    if (gutter) g.fillText("Room", 0, ROOM_HEIGHT / 2);
    for (const lane of this.lanes) {
      g.fillStyle = INK.label;
      if (gutter) g.fillText(lane.label, 0, lane.top + laneHeight / 2);
      g.fillStyle = INK.lane;
      g.fillRect(gutter, lane.top, w - gutter, laneHeight);
    }
    g.beginPath();
    g.rect(gutter, 0, w - gutter, this.height);
    g.clip();

    this.timeline.rooms.forEach((r, i) => {
      const x0 = Math.max(gutter, this.xOf(r.t0, w));
      const x1 = Math.min(w, this.xOf(r.t1, w));
      if (x1 <= gutter || x0 >= w) return;
      g.fillStyle = INK.band[i % 2]!;
      g.fillRect(x0, 0, Math.max(1, x1 - x0 - 1), ROOM_HEIGHT);
      if (x1 - x0 < 34) return;
      g.save();
      g.beginPath();
      g.rect(x0, 0, x1 - x0 - 6, ROOM_HEIGHT);
      g.clip();
      g.fillStyle = INK.bandText;
      g.fillText(this.opts.roomName(r.roomId), x0 + 6, ROOM_HEIGHT / 2 + 0.5);
      g.restore();
    });
    g.fillStyle = INK.recorded;
    for (const r of this.timeline.recorded) {
      const x0 = this.xOf(r.t0, w);
      g.fillRect(x0, ROOM_HEIGHT - 2, Math.max(1, this.xOf(r.t1, w) - x0), 2);
    }
    for (const lane of this.lanes) {
      g.fillStyle = INK[lane.id];
      let filledTo = -1;
      for (const s of lane.spans?.(this.timeline) ?? []) {
        if (s.t1 < this.from || s.t0 > this.to) continue;
        const x0 = Math.max(filledTo, this.xOf(s.t0, w));
        const x1 = Math.max(x0 + 1, this.xOf(s.t1, w));
        g.fillRect(x0, lane.top, x1 - x0, laneHeight);
        filledTo = x1;
      }
      if (!lane.kinds) continue;
      const wide = lane.id === "snags" ? 3 : 1.5;
      for (const m of this.timeline.marks) {
        if (m.t < this.from || m.t > this.to || !lane.kinds.has(m.k)) continue;
        g.fillRect(this.xOf(m.t, w) - wide / 2, lane.top, wide, laneHeight);
      }
    }
    return c;
  }

  private showTip(e: PointerEvent): void {
    const t = this.timeAt(e);
    const r = this.canvas.getBoundingClientRect();
    const slack = ((this.to - this.from) / Math.max(1, r.width)) * 4;
    const near = this.timeline.marksBetween(t - slack, t + slack);
    const snags = near.filter((m) => SNAG_KINDS.has(m.k)).length;
    const i = lastAt(this.timeline.rooms, t, (p) => p.t0);
    const room = this.timeline.rooms[Math.max(0, i)];
    // Without words before the rows, this says what is under the finger.
    const did = this.gutter ? [] : this.used.filter((l) => l.id !== "snags" && (l.kinds ? near.some((m) => l.kinds!.has(m.k)) : l.spans!(this.timeline).some((s) => s.t0 <= t && t < s.t1)));
    this.tip.textContent = [
      clock(t - this.timeline.start),
      room ? this.opts.roomName(room.roomId) : "",
      did.map((l) => l.label).join(", ").toLowerCase(),
      snags ? `${snags} snag${snags === 1 ? "" : "s"}` : "",
    ].filter(Boolean).join(" · ");
    this.tip.hidden = false;
    const half = this.tip.offsetWidth / 2;
    this.tip.style.left = `${Math.min(r.width - half, Math.max(half, e.clientX - r.left))}px`;
  }
}
