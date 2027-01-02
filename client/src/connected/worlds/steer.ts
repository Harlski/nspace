/**
 * How a player says where they want to go: with the keys, with a finger that pulls, with a tap on a tile, or with
 * the mouse. A mouse counts at once, and while its button is held the way follows it. Three presses ahead are
 * remembered. The room behind the world hears nothing of it.
 */
import { WAYS, isDir, type Dir, type Tile } from "./shared/hops.js";
import { YAW, type Stage } from "./stage.js";

export const KEYS: Readonly<Record<string, Dir>> = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
/** Pixels until a touch is a pull, and until a pull has a direction. */
const PULL = 13;
const REACH = 58;
/** Degrees beyond the corner between two directions before the other one holds. */
const STICKY = (12 * Math.PI) / 180;
/** A finger that stays longer than this does not mean a tile. */
const TAP_MS = 650;
/** A press is worth something for so long, and so many of them. */
const KEEP_MS = 420;
/** It waits for a corner two tiles ahead. */
const WAITS_MS = 360;
const AHEAD = 3;
/** A finger that pulls is one step. Only one that stays down for so long goes on and on. */
const SWIPE_MS = 300;

export type SteerHost = {
  /** A tap on the floor, and where in the window. */
  tap(on: Tile, x: number, y: number): void;
  /** Something was pressed, whatever it was. */
  touched(): void;
  /** A finger or the mouse came down here. */
  pressed?(x: number, y: number): void;
  /** Space or Enter. */
  fire?(): void;
  /** Dragged by so much, in parts of the window. Only at the end. */
  turned?(dx: number, dy: number): void;
};

export class Steer {
  private readonly keys: Array<{ dir: Dir; at: number }> = [];
  /** `over`: the tile below the mouse, when it is one. */
  private finger: { id: number; x: number; y: number; at: number; dir: Dir | null; since: number; pulls: boolean; last: [number, number]; mouse: boolean; over: string } | null = null;
  private wanted: Array<{ dir: Dir; at: number; waits?: true }> = [];
  /** `swipe`: every pull is one push. `none`: only taps. */
  mode: "walk" | "swipe" | "none" = "walk";
  /** A key that is held counts as a press again only after so long, where one step too many costs something. */
  patience = 0;
  /** The same for a finger, from when it came down. A game in which nobody ever stops needs none. */
  swipe = SWIPE_MS;
  /** So many presses are remembered, and each for so long. */
  ahead = AHEAD;
  keeps = KEEP_MS;
  /** The last tap was not a new one: the mouse moved on to this tile with its button held. */
  led = false;
  /** The end is there: a finger moves the picture. */
  turns = false;
  on = false;
  /** How far the floor is turned in the picture, for the way a pull means. */
  yaw = YAW;
  /** The last press came from a finger that pulled. */
  pulled = false;

  constructor(private readonly stage: Stage, private readonly host: SteerHost) {
    const { canvas } = stage;
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.cancel);
    canvas.addEventListener("contextmenu", stop);
    window.addEventListener("keydown", this.key, true);
    window.addEventListener("keyup", this.keyUp, true);
    window.addEventListener("blur", this.blur);
  }

  /** A finger is on the picture. */
  get pressed(): boolean {
    return this.finger !== null;
  }
  /** What is held now. */
  get held(): Dir | null {
    return this.holds[0] ?? null;
  }
  /** All that is held, the newest first. */
  get holds(): readonly Dir[] {
    if (this.mode !== "walk") return [];
    const long = performance.now() - this.patience;
    const f = this.finger;
    return [...this.keys].reverse().concat(f && f.dir !== null && performance.now() - f.at >= this.swipe ? [{ dir: f.dir, at: f.since }] : []).filter((k) => k.at <= long).map((k) => k.dir);
  }
  /** The first press that has not been answered yet. */
  peek(now: number): Dir | null {
    while (this.wanted.length && now - this.wanted[0]!.at >= (this.wanted[0]!.waits ? WAITS_MS : this.keeps)) this.wanted.shift();
    return this.wanted[0]?.dir ?? null;
  }
  take(now: number): Dir | null {
    const dir = this.peek(now);
    if (dir !== null) this.wanted.shift();
    return dir;
  }
  /** It cannot be done here, but maybe on the next tile. It waits for that, however short the press was. */
  later(now: number): void {
    const w = this.wanted[0];
    if (w && !w.waits) Object.assign(w, { at: now, waits: true });
  }
  /** It has not begun yet, and nobody counts it down: what is pressed now waits for that. */
  stay(now: number): void {
    for (const w of this.wanted) w.at = now;
  }
  /** What was pressed until now does not count. A key that is still held does. */
  skip(): void {
    this.wanted.length = 0;
  }
  forget(): void {
    this.skip();
    this.keys.length = 0;
    if (this.finger) this.finger.dir = null;
  }

  private press(dir: Dir, pulled = false): void {
    this.pulled = pulled;
    this.wanted.push({ dir, at: performance.now() });
    if (this.wanted.length > this.ahead) this.wanted.shift();
    this.host.touched();
  }

  private readonly key = (e: KeyboardEvent): void => {
    if (!this.on || e.ctrlKey || e.metaKey || e.altKey) return;
    // Whoever writes to the others while they wait does not walk.
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]")) return;
    if ((e.code === "Space" || e.code === "Enter") && !this.turns) {
      stop(e);
      e.stopPropagation();
      if (!e.repeat) this.host.fire?.();
      return;
    }
    const dir = KEYS[e.code];
    if (!isDir(dir)) return;
    stop(e);
    e.stopPropagation();
    if (e.repeat) return;
    this.release(dir);
    this.keys.push({ dir, at: performance.now() });
    this.press(dir);
  };
  private readonly keyUp = (e: KeyboardEvent): void => {
    const dir = KEYS[e.code];
    if (isDir(dir)) this.release(dir);
  };
  private release(dir: Dir): void {
    const i = this.keys.findIndex((k) => k.dir === dir);
    if (i >= 0) this.keys.splice(i, 1);
  }
  private readonly blur = (): void => {
    this.keys.length = 0;
    this.finger = null;
  };

  private readonly down = (e: PointerEvent): void => {
    if (!this.on || e.button > 0) return;
    stop(e);
    const mouse = e.pointerType === "mouse";
    this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), dir: null, since: 0, pulls: false, last: [e.clientX, e.clientY], mouse, over: "" };
    try {
      this.stage.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* it is gone already */
    }
    if (this.turns) return this.host.touched();
    this.host.pressed?.(e.clientX, e.clientY);
    if (mouse) this.tapAt(e);
  };
  private tapAt(e: PointerEvent): void {
    const on = this.stage.ground(e.clientX, e.clientY);
    const over = on ? `${Math.round(on.x)},${Math.round(on.z)}` : "";
    if (!on || this.finger?.over === over) return;
    this.led = !!this.finger?.over;
    if (this.finger) this.finger.over = over;
    this.pulled = false;
    this.host.touched();
    this.host.tap(on, e.clientX, e.clientY);
  }

  private readonly move = (e: PointerEvent): void => {
    const f = this.finger;
    if (!f || f.id !== e.pointerId) return;
    if (this.turns) {
      this.host.turned?.((e.clientX - f.last[0]) / Math.max(1, this.stage.w), (e.clientY - f.last[1]) / Math.max(1, this.stage.h));
      f.last = [e.clientX, e.clientY];
      return;
    }
    if (f.mouse) return this.mode === "walk" ? this.tapAt(e) : undefined;
    if (this.mode === "none") return;
    const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
    const far = Math.hypot(dx, dy);
    if (far < (this.mode === "swipe" ? 22 : PULL)) return;
    f.pulls = true;
    const dir = this.dirOf(dx, dy, f.dir);
    if (this.mode === "swipe") {
      // The next one can begin where this one ended.
      if (dir !== f.dir) this.press(dir, true);
      [f.x, f.y, f.dir] = [e.clientX, e.clientY, dir];
      return;
    }
    if (dir !== f.dir) {
      this.press(dir, true);
      f.since = performance.now();
    }
    f.dir = dir;
    // The middle comes along, so that turning around is never far.
    if (far > REACH) [f.x, f.y] = [e.clientX - (dx / far) * REACH, e.clientY - (dy / far) * REACH];
  };

  private readonly up = (e: PointerEvent): void => {
    const f = this.finger;
    if (!f || f.id !== e.pointerId) return;
    this.finger = null;
    if (f.mouse || f.pulls || this.turns || performance.now() - f.at > TAP_MS) return;
    this.tapAt(e);
  };
  private readonly cancel = (): void => {
    this.finger = null;
  };

  /** Which way on the floor a pull goes, as it looks from the camera. */
  private dirOf(dx: number, dy: number, was: Dir | null): Dir {
    const a = Math.atan2(dy * 1.24, dx);
    // Directions as they look on the screen: right is a little down, because the floor is turned.
    const angle = (d: Dir): number => Math.atan2(WAYS[d]!.z, WAYS[d]!.x) + this.yaw * 0.8;
    const off = (d: Dir): number => Math.abs(Math.atan2(Math.sin(a - angle(d)), Math.cos(a - angle(d))));
    let best: Dir = 0;
    for (const d of [1, 2, 3] as const) if (off(d) < off(best)) best = d;
    return was !== null && off(was) < Math.PI / 4 + STICKY ? was : best;
  }

  dispose(): void {
    this.on = false;
    window.removeEventListener("keydown", this.key, true);
    window.removeEventListener("keyup", this.keyUp, true);
    window.removeEventListener("blur", this.blur);
  }
}

function stop(e: Event): void {
  if (e.cancelable) e.preventDefault();
}
