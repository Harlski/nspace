/**
 * Color Call in a replay. The game is played on the floor of a room, and that room is not there any more: here its
 * floor is drawn as a picture, with everybody where they walked (`server/src/hall/tape.ts`).
 */
import { keyOf } from "../replay/people.js";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { FADE_MS, GONE_MS, HALF, LETS_GO_MS, SIDE, STAND, callClock, callMeters, callSounds, callTask, safeOn } from "./hallColorCall.js";
import { CELL_PX, colorOf, css, drawCell } from "./hallColorCallDraw.js";
import { DemoPen, FLAT, part } from "./hallDemo.js";
import { el } from "./coursesDom.js";
import { t as say } from "@nspace/i18n";
import type { Meters } from "./hallMeter.js";
import type { Ear } from "./worlds/ear.js";
import type { HallArea, HallGameUi, HallRun, HallTask } from "./hallTypes.js";

/** `at`: when they were there, on the clock of the recording. `put`: at once, and not on foot. */
type Step = { at: number; x: number; z: number; put: boolean };
export type Walks = ReadonlyMap<string, readonly Step[]>;
type Free = { top: number; left: number; right: number; bottom: number };

/** The same as in the game (`MOVE_SPEED`). */
const TILE_MS = 200;
const far = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Where everybody went, from the lines of a recording. */
export function walksOf(lines: ReadonlyArray<readonly [number, unknown]>): Walks {
  const walks = new Map<string, Step[]>();
  for (const [at, line] of lines) {
    const m = line as { type?: string; address?: string; to?: Array<{ x: number; z: number }>; put?: true };
    if (m.type !== "hallWalk" || !m.address || !m.to?.length) continue;
    const key = keyOf(m.address);
    let mine = walks.get(key);
    if (!mine) walks.set(key, (mine = []));
    // Several tiles in one line: they got to the last one just now, and were on the others before that.
    let when = at;
    const steps = m.to.map((to) => ({ ...to, at, put: !!m.put }));
    for (let i = steps.length - 1; i > 0; i--) steps[i - 1]!.at = when -= far(steps[i]!, steps[i - 1]!) * TILE_MS;
    for (const s of steps) mine.push({ ...s, at: Math.max(s.at, mine.at(-1)?.at ?? -Infinity) });
  }
  return walks;
}

/** Between two tiles they are on their way to the next one just before they are there. */
export function whereAt(steps: readonly Step[], t: number): { x: number; z: number } | null {
  let i = steps.length - 1;
  while (i >= 0 && steps[i]!.at > t) i--;
  const next = steps[i + 1];
  const here = steps[i] ?? next;
  if (!here) return null;
  if (!next || next === here || next.put) return here;
  const ms = Math.min(next.at - here.at, far(here, next) * TILE_MS);
  const p = ms > 0 ? part(t, next.at - ms, next.at) : 1;
  return { x: here.x + (next.x - here.x) * p, z: here.z + (next.z - here.z) * p };
}

/** Tiles that somebody fell by, after `ms`. */
const fallen = (ms: number): number => (ms <= 0 ? 0 : 7 * (ms / 1000) ** 2);
const plain = (cells: string): string => cells.replace(/[^.]/g, "n");

export class ReplayFloor implements HallGameUi {
  private readonly canvas = el("canvas", "cwx-replay__floor");
  private readonly faces = new Map<string, HTMLImageElement | null>();
  private run: HallRun | null = null;
  /** The floor as it was, and since when it is another one. */
  private before = "";
  private changed = -1e9;
  private fell: { at: number; from: string; who: readonly string[] } | null = null;
  private t = 0;
  private told: boolean | null = null;

  /** `free`: what the bar above leaves of the picture. */
  constructor(parent: HTMLElement, private readonly walks: Walks, private readonly free: () => Free, private readonly ear: Ear | null = null) {
    parent.prepend(this.canvas);
  }

  update(run: HallRun | null, now: number): void {
    const was = this.run && run?.id === this.run.id ? this.run.view : null;
    this.run = run;
    this.canvas.hidden = !run;
    if (!run) return void (this.fell = null);
    this.t = now;
    const { cells, step, fell } = run.view;
    if (was?.cells !== cells) [this.before, this.changed] = [was?.cells ?? plain(cells), now];
    if (was && was.step !== "drop" && step === "drop") this.fell = { at: now, from: was.cells, who: fell };
    else if (step !== "drop") this.fell = null;
    if (was && this.ear) callSounds(this.ear, run, was);
  }

  private where(address: string): { x: number; z: number } | null {
    return whereAt(this.walks.get(keyOf(address)) ?? [], this.t);
  }

  frame(now: number): boolean {
    this.t = now;
    const { run, canvas } = this;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const g = run && w && h ? canvas.getContext("2d") : null;
    if (!run || !g) return false;
    const scale = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) [canvas.width, canvas.height] = [Math.round(w * scale), Math.round(h * scale)];
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, w, h);
    const { minX, maxX } = this.stage(run);
    const [n, mid] = [maxX - minX + 1, (minX + maxX) / 2];
    const free = this.free();
    const [wide, high] = [w - free.left - free.right, h - free.top - free.bottom];
    // Whoever stands at the back is higher than the floor.
    const size = Math.max(8, Math.min((wide - 16) / n, (high - 8) / (n * FLAT + 1.1)));
    const people = [...run.players].sort((a, b) => Number(b.me) - Number(a.me));
    const pen = new DemoPen(g, w, h, SIDE, people.map((p) => this.face(p.address)), { w: size, cx: free.left + wide / 2, cy: free.top + (high + size * 0.7) / 2 - mid * size * FLAT });
    this.floor(pen, run, now);
    people.forEach((p, i) => {
      const at = this.where(p.address);
      if (!at) return;
      const falls = this.fell?.who.includes(p.address) ? fallen(now - this.fell.at - LETS_GO_MS) : 0;
      pen.face(i, at.x, at.z, { down: falls });
    });
    pen.done();
    return true;
  }

  private floor(pen: DemoPen, { view: { cells } }: HallRun, now: number): void {
    const p = part(now, this.changed, this.changed + FADE_MS);
    for (let i = 0; i < SIDE * SIDE; i++) {
      const [x, z] = [(i % SIDE) - HALF, Math.floor(i / SIDE) - HALF];
      const [cell, old] = [cells[i] ?? ".", this.before[i] ?? "n"];
      if (cell === ".") {
        const from = this.fell?.from[i] ?? ".";
        if (!this.fell || from === ".") continue;
        pen.tile(x, z, css(colorOf(from)), CELL_PX, from === "n" ? null : (g) => drawCell(g, from, i), fallen(now - this.fell.at - (((i * 7919) % 97) / 97) * LETS_GO_MS));
        continue;
      }
      const base = p < 1 && old !== "." ? old : cell;
      pen.tile(x, z, css(colorOf(base)), CELL_PX, base === "n" && base === cell ? null : (g) => {
        if (base !== "n") {
          g.save();
          drawCell(g, base, i);
          g.restore();
        }
        if (base === cell) return;
        g.globalAlpha *= p;
        g.fillStyle = css(colorOf(cell));
        g.fillRect(-CELL_PX / 2, -CELL_PX / 2, CELL_PX, CELL_PX);
        if (cell !== "n") drawCell(g, cell, i);
      });
    }
  }

  private face(address: string): HTMLImageElement | null {
    const has = this.faces.get(address);
    if (has !== undefined) return has;
    this.faces.set(address, null);
    void identiconDataUrl(address).then((url) => {
      const img = new Image();
      img.onload = () => this.faces.set(address, img);
      if (url) img.src = url;
    }, () => {});
    return null;
  }

  task(run: HallRun): HallTask {
    return callTask(run, (this.told = this.safe(run)));
  }
  turned(run: HallRun): boolean {
    return this.told !== this.safe(run);
  }
  private safe(run: HallRun): boolean | null {
    return safeOn(run, (a) => this.where(a));
  }
  progress(run: HallRun): string {
    return say("hall.round", { n: run.view.round });
  }
  meters(run: HallRun): Meters {
    return run.phase === "go" || run.phase === "ready" ? callMeters(run) : {};
  }
  clock(run: HallRun): { leftMs: number; totalMs: number } | null {
    return callClock(run);
  }
  goneAt(run: HallRun): number | null {
    return this.fell && run.mode !== "together" && run.players.some((p) => this.fell!.who.includes(p.address)) ? this.fell.at + GONE_MS : null;
  }
  held(): boolean {
    return true;
  }
  /** With others there are those beside the floor as well. */
  stage(run: HallRun): HallArea {
    const min = run.mode === "together" ? -STAND : -HALF;
    return { minX: min, maxX: HALF, minZ: min, maxZ: HALF };
  }
  dispose(): void {
    this.canvas.remove();
  }
}
