/**
 * Pointer Trail and Player View: where the mouse is over the room, which part of the room is on
 * screen, when the tab is in the background, which windows are opened and how smoothly the game
 * runs. Session Replay shows it to admins. Nothing is collected unless the server asks for it
 * in the `welcome` (`playTrace`). Docs: docs/adr/0032-room-recording.md.
 */
import type { Game } from "./game/Game.js";

/** `[ms ago, …]` rows, one after the other. See `server/src/replay/playTrace.ts`. */
export type PlayTraceBatch = {
  p?: number[];
  v?: number[];
  a?: number[];
  w?: (number | string)[];
  q?: [number, number, number];
};

const SEND_MS = 5000;
const POINT_MS = 100;
/** The last moment before a click is kept in finer steps. */
const FINE_MS = 500;
const FINE_STEP_MS = 30;
const VIEW_MS = 500;
const QUALITY_MS = 60_000;
/** Tenths of a tile a point may lie beside the line between its neighbours and be left out. */
const STRAIGHT = 2;
const MAX_POINTS = 380;
const MAX_VIEWS = 100;
const WINDOWS = ':is([role="dialog"], [role="alertdialog"])';

type Point = { t: number; x: number; z: number; /** A click: never left out. */ keep?: true };

/** Leaves out points that add nothing: on the way from the one before to the one after. */
export function thinOut(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  points.forEach((p, i) => {
    const a = out[out.length - 1];
    const b = points[i + 1];
    if (a && b && !p.keep) {
      const f = (p.t - a.t) / Math.max(1, b.t - a.t);
      if (Math.hypot(a.x + (b.x - a.x) * f - p.x, a.z + (b.z - a.z) * f - p.z) <= STRAIGHT) return;
    }
    out.push(p);
  });
  return out;
}

const baseName = (cssClass: string): string => cssClass.split(/__|--/)[0]!.toLowerCase();

/** What a window is called in the code; never anything a player wrote. */
export function windowName(el: Element): string | null {
  const own = baseName(el.classList[0] ?? "");
  // Small windows share one look and carry their own name beside it: `gw sound-modal`.
  const around = [...(el.parentElement?.classList ?? [])].map(baseName);
  const special = own && around.includes(own) ? around.find((n) => n !== own) : undefined;
  const name = (special ?? own).slice(0, 24).replace(/-+$/, "");
  return /^[a-z][a-z-]{1,23}$/.test(name) ? name : null;
}

export class PlayTrace {
  private points: Point[] = [];
  /** The last moment of the mouse, finer than what is sent. */
  private fine: Point[] = [];
  private views: number[][] = [];
  private lastView: number[] | null = null;
  private tab: number[][] = [];
  private windows: (readonly [number, string])[] = [];
  private open = new Set<string>();
  private frames = { from: 0, n: 0, slowest: 0 };
  private rttMs = 0;
  private lastViewAt = 0;
  private lastSentAt = 0;
  private readonly undo: (() => void)[] = [];
  private on = false;

  constructor(
    private readonly deps: {
      game: Pick<Game, "pickRayAt" | "sceneView" | "addFrameHook">;
      /** Element the room is drawn in: the mouse over a menu is not over the room. */
      room: HTMLElement;
      send: (batch: PlayTraceBatch) => void;
      /** Ask for a round trip; answer with {@link noteRtt}. */
      ping: () => void;
      now?: () => number;
    }
  ) {}

  /** Follows what the server asked for in the last `welcome`. */
  setOn(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (!on) {
      for (const off of this.undo.splice(0)) off();
      this.points = [];
      this.fine = [];
      this.views = [];
      this.tab = [];
      this.windows = [];
      return;
    }
    const listen = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void): void => {
      window.addEventListener(type, fn as EventListener, { capture: true, passive: true });
      this.undo.push(() => window.removeEventListener(type, fn as EventListener, { capture: true }));
    };
    listen("pointermove", (e) => this.moved(e, false));
    listen("pointerdown", (e) => this.moved(e, true));
    listen("pagehide", () => this.send());
    const hidden = (): void => {
      this.tab.push([this.now(), document.hidden ? 1 : 0]);
      // The last chance to say so: timers of a hidden tab hardly run.
      this.send();
    };
    document.addEventListener("visibilitychange", hidden);
    this.undo.push(() => document.removeEventListener("visibilitychange", hidden));
    this.frames = { from: this.now(), n: 0, slowest: 0 };
    this.undo.push(
      this.deps.game.addFrameHook((dtSec) => {
        this.frame(dtSec);
        return false;
      })
    );
    const timer = setInterval(() => this.lookAtWindows(), 1000);
    this.undo.push(() => clearInterval(timer));
    this.lastSentAt = this.now();
    this.deps.ping();
  }

  /** After a lost connection the server starts a new visit: say again what is on screen. */
  newVisit(): void {
    this.lastView = null;
    this.open.clear();
  }

  noteRtt(ms: number): void {
    this.rttMs = Math.round(ms);
  }

  /** Send what there is. Also call this before the room changes. */
  send(): void {
    if (!this.on) return;
    const now = this.now();
    this.lastSentAt = now;
    const ago = (t: number): number => Math.max(0, Math.round(now - t));
    const batch: PlayTraceBatch = {};
    const points = thinOut(this.points).slice(-MAX_POINTS);
    if (points.length > 0) batch.p = points.flatMap((p) => [ago(p.t), p.x, p.z]);
    if (this.views.length > 0) batch.v = this.views.slice(-MAX_VIEWS).flatMap(([t, ...v]) => [ago(t!), ...v]);
    if (this.tab.length > 0) batch.a = this.tab.flatMap(([t, away]) => [ago(t!), away!]);
    if (this.windows.length > 0) batch.w = this.windows.slice(-20).flatMap(([t, name]) => [ago(t), name]);
    const { from, n, slowest } = this.frames;
    if (now - from >= QUALITY_MS && n > 0) {
      batch.q = [Math.round((n * 1000) / (now - from)), Math.round(slowest), this.rttMs];
      this.frames = { from: now, n: 0, slowest: 0 };
      this.deps.ping();
    }
    this.points = [];
    this.views = [];
    this.tab = [];
    this.windows = [];
    if (Object.keys(batch).length > 0) this.deps.send(batch);
  }

  private now(): number {
    return (this.deps.now ?? performance.now.bind(performance))();
  }

  private moved(e: PointerEvent, click: boolean): void {
    if (e.pointerType !== "mouse" || !(e.target instanceof Node) || !this.deps.room.contains(e.target)) return;
    const t = this.now();
    const last = this.fine[this.fine.length - 1];
    if (!click && last && t - last.t < FINE_STEP_MS) return;
    const ray = this.deps.game.pickRayAt(e.clientX, e.clientY)?.ray;
    if (!ray || Math.abs(ray.direction.y) < 1e-6) return;
    const far = -ray.origin.y / ray.direction.y;
    const point: Point = {
      t,
      x: Math.round((ray.origin.x + ray.direction.x * far) * 10),
      z: Math.round((ray.origin.z + ray.direction.z * far) * 10),
      ...(click ? { keep: true as const } : {}),
    };
    this.fine.push(point);
    while (this.fine[0] && t - this.fine[0].t > FINE_MS) this.fine.shift();
    const sent = this.points[this.points.length - 1];
    if (click) {
      const from = this.fine[0]!.t;
      this.points = [...this.points.filter((p) => p.t < from), ...this.fine];
    } else if (!sent || t - sent.t >= POINT_MS) this.points.push(point);
  }

  private frame(dtSec: number): void {
    const now = this.now();
    if (!document.hidden) {
      this.frames.n++;
      this.frames.slowest = Math.max(this.frames.slowest, dtSec * 1000);
    }
    if (now - this.lastViewAt >= VIEW_MS) {
      this.lastViewAt = now;
      const v = this.deps.game.sceneView();
      const deg = ((((v.yaw * 180) / Math.PI) % 360) + 360) % 360;
      const view = [v.x * 10, v.z * 10, (v.top - v.bottom) * 10, (v.right - v.left) * 10, deg].map(Math.round);
      if (!this.lastView || view.some((n, i) => Math.abs(n - this.lastView![i]!) > 2)) {
        this.lastView = view;
        this.views.push([now, ...view]);
      }
    }
    if (now - this.lastSentAt >= SEND_MS) this.send();
  }

  private lookAtWindows(): void {
    const open = new Set<string>();
    for (const el of document.querySelectorAll(WINDOWS)) {
      const name = windowName(el);
      if (!name || !el.checkVisibility?.({ visibilityProperty: true })) continue;
      open.add(name);
      if (!this.open.has(name)) this.windows.push([this.now(), name]);
    }
    this.open = open;
  }
}
