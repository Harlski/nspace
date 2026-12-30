/**
 * Blend In: a square at noon, full of walkers who all go alike. When somebody is found, or the time is up, it gets
 * dark, time runs back a little, and the one who did not belong does it once more in the light. In the evening the
 * square is empty, and all of those walk their ways again.
 */
import * as THREE from "three";
import { t as say } from "@nspace/i18n";
import type { Meters } from "../hallMeter.js";
import { A5, D5, E5, rung } from "./ear.js";
import { Arc, Figure, Many, PAINTS, chance, clamp, easeBoth, easeOut, flatPlane, label, light, mix, part, pop, slab, softTexture, swing } from "./things.js";
import { WorldGame, nextTo, type Told, type WorldMaker } from "./world.js";
import { isDir, keyOf, wayTo, type Dir, type Tile } from "./shared/hops.js";
import { BEAT_HOP_MS, BEAT_MS, HAT, SQUARE, STAND, after, isFree, read, strange } from "./shared/crowd.js";

/** `face`: which way they look before the first beat that is told. */
type Walker = [id: number, x: number, z: number, did: string, face: Dir];
type Guess = { w: number; at: number; right: boolean; by: string };
type Solved = { at: number; w: number; right: boolean; odd: string; from: number; n: number; slow: number; until: number };
type View = Told & {
  zero: number; first: number; crowd: Walker[]; level: number; until: number; wrong: number; solved: Solved | null; guesses: Guess[];
  /** The time there is for all of it. */
  search: number; tells?: string; looks?: "way" | "hop";
  me?: number; place?: Tile | null; got?: number; pointsFrom?: number; found?: { by: string; at: number } | null; stays?: [number, number] | null;
  unmasked: Array<{ a: string; w: number; until: number; found: boolean }>; end?: End;
};
type End = { found?: Array<{ odd: string; at: [number, number]; did: string; found: boolean }>; ways?: Array<{ a: string; way: number[] }> };
/** `turn`: which way they look, around the upright axis. */
type Spot = Tile & { y: number; hat: number; turn: number; lean: Tile };
type Look = { fade?: number; coat?: number; hat?: number };

const LIVES = 3;
/** In `squareOf` on the server: so long it is quiet, and then time runs back. */
const QUIET_MS = 350;
const BACK_MS = 850;
/** So long a click that was wrong is answered. */
const WRONG_MS = 2000;
const POINT_AGAIN_MS = 4000;
const SHOWN_BEATS = 4;
/** So long they see who they are after they were found. */
const NEW_MS = 2600;
/** Pixels between a click and the middle of somebody it can mean. A mouse shows who that is before the click. With others a click is also a way to go. */
const NEAR = 40;
const NEAR_FINGER = 28;
const NEAR_TOGETHER = 24;
const SURE_MS = 3500;
/** The second half of a double click is not a second click. */
const DOUBLE_MS = 350;
/** So long a click that comes after the answer was still meant for the square before it. */
const MEANT_MS = 700;
/** A press that nobody could follow, because somebody stood there, is forgotten after this. */
const STEP_MS = BEAT_MS * 1.5;
/** So long they wait for somebody who stands on their way. */
const WAIT_MS = 1400;
const COAT = 0x2f6472;
const FACE = 0xf9ead2;
const BRIM = 0x26303f;
const NOSE = 0xf08b3c;
const ODD_COAT = 0xe2552f;
const INK = 0x2a2436;
const MID = SQUARE >> 1;
const TURNS = [Math.PI, Math.PI / 2, 0, -Math.PI / 2] as const;
const around = (a: number, b: number, p: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * p;
const coarse = (): boolean => matchMedia("(pointer: coarse)").matches;

/** Where somebody is who has done this since `zero`. */
function spotOf(from: Tile, did: string, face: Dir, zero: number, t: number): Spot {
  let at = from;
  const first = read(did[0] ?? "");
  let turn: number = first?.manner === "backwards" ? TURNS[first.dir]! + Math.PI : TURNS[face]!;
  const s: Spot = { ...from, y: 0, hat: 0, turn, lean: { x: 0, z: 0 } };
  for (let i = 0; i < did.length; i++) {
    const h = read(did[i]!);
    const late = h?.manner === "late" ? BEAT_MS / 2 - 10 : 0;
    const start = zero + i * BEAT_MS + late;
    if (t < start) break;
    if (did[i] === HAT || h?.manner === "hat") s.hat = Math.min(part(t, start, start + 110), 1 - part(t, start + 400, start + 530));
    if (!h) continue;
    const p = part(t, start, start + (late ? BEAT_MS / 2 : BEAT_HOP_MS));
    const to = after(at, did[i]!);
    const up = Math.sin(Math.PI * p);
    const goal = TURNS[h.dir]! + (h.manner === "backwards" ? Math.PI : 0);
    s.turn = around(turn, goal, easeOut(clamp(p * 2.4))) + (h.manner === "spin" ? 4 * Math.PI * part(t, start, start + BEAT_MS - 20) : 0);
    turn = goal;
    s.y = up * (h.manner === "high" ? 1.05 : h.manner === "far" ? 0.55 : 0.24);
    const far = Math.hypot(to.x - at.x, to.z - at.z) || 1;
    s.lean = { x: ((to.x - at.x) / far) * up, z: ((to.z - at.z) / far) * up };
    [s.x, s.z] = [mix(at.x, to.x, p), mix(at.z, to.z, p)];
    at = to;
  }
  return s;
}
/** Not one hop: a leap goes over one tile, and this is further or not straight. */
const leaps = (a: Tile, b: Tile): boolean => (a.x !== b.x && a.z !== b.z) || Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 2;
const same = (a: Tile | undefined, b: Tile): boolean => a?.x === b.x && a.z === b.z;
/** The tiles of a way, the one they began on first. */
function tilesOf(from: Tile, did: string): Tile[] {
  const out = [from];
  for (const d of did) out.push(after(out[out.length - 1]!, d));
  return out;
}

class BlendIn extends WorldGame<View> {
  protected readonly walks = false;
  private readonly ground: Many;
  private readonly blocks: Many;
  private readonly round: Many;
  private readonly balls: Many;
  private readonly coats: Many;
  private readonly heads: Many;
  private readonly noses: Many;
  private readonly hats: Many;
  private readonly rings: Many;
  private readonly shades: Many;
  private readonly glow: Many;
  private readonly lines: Many;
  /** With others: until they can point again, and how long they still have to stand. */
  private readonly timer: Arc;
  private readonly stay: Arc;
  /** Around the well: the time that is left. */
  private readonly clockRing: Arc;
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0xd9b98a, 2);
  private readonly sun = new THREE.DirectionalLight(0xfff3d6, 1.6);
  private readonly color = new THREE.Color();
  private readonly other = new THREE.Color();
  private readonly born = new Map<number, number>();
  private readonly spots = new Map<number, Spot>();
  private beat = -1;
  private readonly heard = new Set<string>();
  /** Where the mouse is, or a finger that is down. */
  private mouse: { x: number; y: number; finger: boolean; at: number } | null = null;
  /** Whom a click would mean now. */
  private over: number | null = null;
  /** Chosen with the keys. */
  private chosen: number | null = null;
  private keyed = false;
  /** Pointed at, and not answered yet. */
  private hinted: { w: number; at: number } | null = null;
  /** With others: the first click on somebody. The second one counts. */
  private asked: { w: number; at: number } | null = null;
  private refused = -1e9;
  /** The last press was at somebody. */
  private aimed = false;
  private goal: Tile | null = null;
  /** The tiles to it, and when nobody stood on the next one of them. */
  private route: Tile[] = [];
  private wentOn = 0;
  private wants: Dir | null = null;
  /** Presses that are one step each and still have to be made, and since when it is about the first of them. */
  private steps: Dir[] = [];
  private stepAt = 0;
  /** Beats that are decided already. */
  private known = 0;
  private readonly sign: THREE.Sprite;
  private readonly flown: number[] = [];
  private birdsLeft = LIVES;
  /** 0: noon, 1: evening. */
  private evening = 0;

  constructor(...args: ConstructorParameters<typeof WorldGame>) {
    super(...args);
    const { scene, sky, canvas } = this.stage;
    this.sun.position.set(-5, 10, 4);
    scene.add(this.hemi, this.sun);
    sky.turn(NOON, true);
    const lit = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial();
    this.ground = new Many(scene, slab(0.98, 0.24, 0.03), lit(), 330);
    this.blocks = new Many(scene, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), lit(), 140);
    this.round = new Many(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 28).translate(0, 0.5, 0), lit(), 70);
    this.balls = new Many(scene, new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshLambertMaterial({ flatShading: true }), 60);
    this.coats = new Many(scene, new THREE.CylinderGeometry(0.13, 0.25, 0.46, 14).translate(0, 0.23, 0), lit(), 60);
    this.heads = new Many(scene, new THREE.SphereGeometry(0.17, 16, 12), lit(), 60);
    this.noses = new Many(scene, new THREE.ConeGeometry(0.075, 0.26, 8).rotateX(Math.PI / 2).translate(0, 0, 0.27), lit(), 60);
    this.hats = new Many(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 18).translate(0, 0.5, 0), lit(), 220);
    this.shades = new Many(scene, flatPlane(), new THREE.MeshBasicMaterial({ map: softTexture(), color: 0x4a2f1a, transparent: true, opacity: 0.42, depthWrite: false }), 90, { order: 2 });
    this.rings = new Many(scene, new THREE.RingGeometry(0.4, 0.49, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), 60, { order: 3 });
    this.glow = new Many(scene, flatPlane(), light(softTexture()), 160, { order: 3 });
    this.lines = new Many(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 320);
    this.timer = new Arc(scene, INK, 0.5, 0.58);
    this.stay = new Arc(scene, 0x1f8f4e, 0.42, 0.58);
    this.clockRing = new Arc(scene, INK, 0.5, 0.56, 2);
    this.sign = label(say("hall.hint.blend-in.ordinary"), "#fff", "rgba(190, 45, 60, .94)");
    this.sign.visible = false;
    scene.add(this.sign);
    // The one under the mouse is marked before they click, and the one under a finger before it is lifted.
    const here = (e: PointerEvent, at = this.mouse?.at ?? 0): void => void (this.mouse = { x: e.clientX, y: e.clientY, finger: e.pointerType !== "mouse", at });
    canvas.addEventListener("pointermove", (e) => here(e));
    canvas.addEventListener("pointerdown", (e) => here(e, performance.now()));
    canvas.addEventListener("pointerup", (e) => {
      // A finger that stayed longer has looked for the right one, and means it as well.
      if (this.mouse?.finger && !this.together && performance.now() - this.mouse.at > 640) this.tap({ x: 0, z: 0 }, e.clientX, e.clientY);
      if (e.pointerType !== "mouse") this.mouse = null;
    });
    for (const gone of ["pointerleave", "pointercancel"] as const) canvas.addEventListener(gone, () => (this.mouse = null));
  }

  get ink(): "light" | "dark" {
    return this.endedAt === null && this.gloom < 0.5 ? "dark" : "light";
  }
  private get together(): boolean {
    return this.run.mode === "together";
  }
  private get many(): Many[] {
    return [this.ground, this.blocks, this.round, this.balls, this.coats, this.heads, this.noses, this.hats, this.rings, this.shades, this.glow, this.lines];
  }

  protected begin(): void {
    this.steer.mode = this.together ? "walk" : "none";
    this.born.clear();
    this.spots.clear();
    this.heard.clear();
    this.beat = -1;
    this.over = this.chosen = this.hinted = this.asked = this.goal = this.wants = null;
    this.keyed = false;
    this.steps = [];
    this.refused = -1e9;
    this.birdsLeft = LIVES - (this.together ? 0 : this.v.wrong);
    this.flown.length = 0;
    this.evening = 0;
    this.stage.sky.turn(NOON, true);
    for (const p of this.run.players) if (!this.figures.has(p.address)) this.figures.set(p.address, new Figure(this.stage, p.address, false, p.me ? "" : p.name));
    for (const f of this.figures.values()) f.show(false);
    this.camera(0);
  }

  protected told(v: View, before: View | null): void {
    for (const [id] of v.crowd) if (!this.born.has(id)) this.born.set(id, this.now + (before ? chance(id) * 260 : 0));
    if (!before) return;
    if (v.level !== before.level) {
      this.over = this.chosen = this.hinted = null;
      this.beat = -1;
    }
    for (const g of v.guesses) {
      if (before.guesses.some((k) => k.w === g.w && k.at === g.at && k.by === g.by)) continue;
      this.guessed(g);
    }
    if (v.solved && !before.solved) this.revealed(v.solved);
    for (let k = before.wrong; !this.together && k < v.wrong; k++) {
      this.flown.push(this.now);
      this.birdsLeft--;
      this.ear.air(900, 2600, { g: 0.2, d: 320 });
    }
    if ((v.got ?? 0) > (before.got ?? 0) && before.place) {
      this.ear.earn(A5, "bell", { g: 0.09 });
      this.ear.bell(1318.5, { g: 0.08, in: 70 });
      this.bits.burst({ x: before.place.x, y: 0.1, z: before.place.z, n: 12, color: [0xffe08a, 0xffffff], speed: 0.8, up: 2.2, g: 5, ms: 700, size: 0.08 }, this.now);
      this.goal = null;
    }
    if (v.found && v.found.at !== before.found?.at) {
      this.goal = this.wants = null;
      this.steps = [];
      this.ear.glide(A5, 440, { g: 0.09, d: 500 });
    }
  }

  private guessed(g: Guess): void {
    if (this.hinted?.w === g.w) this.hinted = null;
    const at = this.spots.get(g.w);
    const mine = g.by === this.me;
    if (g.right) {
      if (at) this.bits.burst({ x: at.x, y: 0.7, z: at.z, n: 16, color: [0xffd45e, 0xffffff, 0xff8a5c], speed: 1.5, up: 3.2, ms: 800, size: 0.11 }, this.now);
      if (this.together && mine) for (let i = 0; i < 3; i++) this.ear.earn(rung(i * 2), "bell", { g: 0.18, in: i * 60 });
    } else if (mine) this.ear.wood(293.7, { g: 0.14, d: 90 });
  }
  /** Quiet first, and then the light falls on them. */
  private revealed({ right }: Solved): void {
    this.ear.muffle(700, 60);
    this.ear.muffle(20_000, 900);
    if (!right) return void this.ear.glide(A5, 440, { g: 0.07, in: 200, d: 500 });
    const high = Math.min(4, this.v.level);
    for (let i = 0; i < 4; i++) this.ear.earn(rung(i + high), "bell", { g: 0.18, in: 160 + i * 55 });
  }

  /* ---------------- what they do ---------------- */

  /** Whom a click here means: the closest one, where they are now or where they were a moment ago. Nobody when that is this player. */
  private under(x: number, y: number): number | null {
    const r = this.stage.canvas.getBoundingClientRect();
    const [px, py] = [x - r.left, y - r.top];
    let [best, far]: [number | null, number] = [null, this.together ? NEAR_TOGETHER : this.mouse?.finger ? NEAR_FINGER : NEAR];
    for (const w of this.v.crowd) {
      const [id] = w;
      if (this.isCleared(id)) continue;
      for (const [ago, more] of [[0, 0], [160, 6]] as const) {
        const s = this.where(w, this.shownAt - ago);
        const [feet, head] = [this.stage.onScreen(s.x, 0.1, s.z), this.stage.onScreen(s.x, s.y + 0.7, s.z)];
        const k = clamp(((px - feet.x) * (head.x - feet.x) + (py - feet.y) * (head.y - feet.y)) / ((head.x - feet.x) ** 2 + (head.y - feet.y) ** 2 || 1));
        const d = Math.hypot(px - mix(feet.x, head.x, k), py - mix(feet.y, head.y, k)) + more - (id === this.over ? 7 : 0);
        if (d < far) [best, far] = [id, d];
      }
    }
    return best === this.v.me ? null : best;
  }
  private isCleared(id: number): boolean {
    return !this.together && this.v.guesses.some((g) => g.w === id && !g.right);
  }
  protected tapped(on: Tile, x: number, y: number): void {
    this.keyed = false;
    if (this.v.solved) return this.steer.led ? undefined : this.goOn();
    // The mouse goes on with its button held: that is a way, and nobody is meant on it.
    const { led } = this.steer;
    if (led && this.aimed) return;
    const again = this.asked && this.now - this.asked.at < SURE_MS ? this.asked.w : null;
    const w = led || this.meansPlace(on) ? null : (this.under(x, y) ?? (again !== null && this.near(again, x, y) ? again : null));
    this.aimed = w !== null;
    if (!this.together) return void (w !== null && this.point(w));
    if (w !== null && this.t >= this.v.zero + SHOWN_BEATS * BEAT_MS) {
      // A click is also a way to go, and being wrong is dear. So the first one asks.
      if (w === again && this.now - this.asked!.at < DOUBLE_MS) return;
      if (w !== again && !this.cooling) {
        this.asked = { w, at: this.now };
        return void this.ear.wood(E5, { g: 0.09 });
      }
      this.asked = null;
      return this.point(w);
    }
    this.asked = null;
    const to = this.meansPlace(on) ? { x: this.v.place!.x, z: this.v.place!.z } : { x: Math.round(on.x), z: Math.round(on.z) };
    this.goal = isFree(to.x, to.z) ? to : null;
    this.mark(to, !!this.goal);
  }
  /** Close to their tile means the tile, whoever stands there now. Not when they stand on it already. */
  private meansPlace(on: Tile): boolean {
    const { me, place } = this.v;
    const s = this.spots.get(me ?? -1);
    if (!place || !s || Math.hypot(s.x - place.x, s.z - place.z) < 0.05) return false;
    return Math.hypot(on.x - place.x, on.z - place.z) < (this.mouse?.finger ? 1 : 0.7);
  }
  private near(w: number, x: number, y: number): boolean {
    const s = this.spots.get(w);
    const r = this.stage.canvas.getBoundingClientRect();
    const p = s && this.stage.onScreen(s.x, 0.4, s.z);
    return !!p && Math.hypot(p.x - x + r.left, p.y - y + r.top) < 44;
  }
  private get cooling(): boolean {
    return !!this.v.pointsFrom && this.t < this.v.pointsFrom;
  }
  private point(w: number): void {
    const { v, t } = this;
    if (v.solved || t < v.zero || this.isCleared(w)) return;
    if (this.cooling) {
      this.refused = this.now;
      return void this.ear.wood(293.7, { g: 0.08 });
    }
    if (this.hinted && this.now - this.hinted.at < 900) return;
    this.hinted = { w, at: this.now };
    this.act({ a: "point", w });
    this.ear.wood(E5, { g: 0.12 });
  }
  /** Seen enough: the next square. */
  private goOn(): void {
    if (this.t - this.v.solved!.at > MEANT_MS) this.act({ a: "on" });
  }
  fire(): void {
    if (this.v.solved) this.goOn();
    else if (this.chosen !== null) this.point(this.chosen);
  }
  /** In a recording: whom they pointed at, and which way they wanted to go. */
  override did(m: Record<string, unknown>): void {
    if (m.a === "point" && typeof m.w === "number") this.hinted = { w: m.w, at: this.now };
    if (m.a === "want") this.wants = isDir(m.d) ? m.d : null;
  }
  /** The arrows go from one walker to the next. */
  private choose(): void {
    const dir = this.steer.take(performance.now());
    if (dir === null || this.v.solved) return;
    this.keyed = true;
    const from = this.spots.get(this.chosen ?? -1) ?? { x: MID, z: MID };
    let [best, least] = [this.chosen, Infinity];
    const way = nextTo({ x: 0, z: 0 }, dir);
    for (const [id, s] of this.spots) {
      if (id === this.chosen || this.isCleared(id)) continue;
      const [dx, dz] = [s.x - from.x, s.z - from.z];
      const along = dx * way.x + dz * way.z;
      const off = Math.abs(dx * way.z) + Math.abs(dz * way.x);
      if (along <= 0.2 || off > along * 2.5 || along + off * 2 >= least) continue;
      [best, least] = [id, along + off * 2];
    }
    this.chosen = best;
  }
  /** On which tile somebody will be when all that is decided has happened. */
  private lands([, x, z, did]: Walker): Tile {
    return [...did].reduce((at, d) => after(at, d), { x, z } as Tile);
  }
  private get planned(): Tile {
    const w = this.v.crowd.find((c) => c[0] === this.v.me);
    return w ? this.lands(w) : { x: 0, z: 0 };
  }
  /**
   * The next hop on the way to the goal. When somebody stands there it goes around them if that is not longer, or if
   * they stay. Otherwise it waits: most of them go on soon, and whoever turns back again and again is seen.
   */
  private onTheWay(to: Tile): Dir | null {
    const at = this.planned;
    if (same(at, to)) return null;
    const busy = new Set(this.v.crowd.filter((c) => c[0] !== this.v.me).map((c) => this.lands(c)).map((k) => keyOf(k.x, k.z)));
    busy.delete(keyOf(to.x, to.z));
    const ahead = (): Tile | undefined => this.route[this.route.findIndex((k) => same(k, at)) + 1 || Infinity];
    let next = ahead();
    const blocked = !!next && busy.has(keyOf(next.x, next.z));
    if (!blocked) this.wentOn = this.now;
    if (!next || blocked || !same(this.route.at(-1), to)) {
      const way = wayTo(at, to, isFree);
      const around = wayTo(at, to, (x, z) => isFree(x, z) && !(busy.has(keyOf(x, z)) && Math.abs(x - at.x) + Math.abs(z - at.z) < 3));
      const waited = this.now - this.wentOn;
      const longer = waited > 3 * WAIT_MS ? Infinity : waited > WAIT_MS ? 2 : 0;
      this.route = tilesOf(at, (around && way && around.length <= way.length + longer ? around : way)?.join("") ?? "");
      next = ahead();
    }
    return next ? ([0, 1, 2, 3] as const).find((d) => same(nextTo(at, d), next)) ?? null : null;
  }
  /** Each press is one step, however short it was: it stays until a beat has been decided with it. */
  private stepped(): void {
    const { v } = this;
    const did = v.crowd.find((c) => c[0] === v.me)?.[3] ?? "";
    const known = v.first + did.length;
    const made = known > this.known && this.steps[0] !== undefined && read(did[did.length - 1] ?? "")?.dir === this.steps[0];
    this.known = known;
    // Nobody walks yet. What is pressed now waits for that.
    if (this.t < v.zero + SHOWN_BEATS * BEAT_MS) this.stepAt = this.now;
    if (!made && !(this.steps.length && this.now - this.stepAt > STEP_MS)) return;
    this.steps.shift();
    this.stepAt = this.now;
  }
  private blend(): void {
    for (let d = this.steer.take(performance.now()); d !== null; d = this.steer.take(performance.now())) {
      [this.goal, this.keyed] = [null, true];
      if (!this.steps.length) this.stepAt = this.now;
      if (this.steps.length < 3) this.steps.push(d);
    }
    this.stepped();
    let want = this.steps[0] ?? this.steer.held;
    if (want === null && this.goal) {
      want = this.onTheWay(this.goal);
      if (want === null) this.goal = null;
    }
    if (want !== this.wants) {
      this.wants = want;
      this.act({ a: "want", d: want });
    }
    // Space points at who is next to them, from the moment on in which the line says so.
    const me = this.spots.get(this.v.me ?? -1);
    this.chosen = null;
    if (!me || !this.keyed || this.cooling || (this.v.got ?? 0) < 2) return;
    let least = 2.3;
    for (const [id, s] of this.spots) {
      const d = Math.hypot(s.x - me.x, s.z - me.z);
      if (id !== this.v.me && d < least) [this.chosen, least] = [id, d];
    }
  }

  timeLeft(): number | null {
    const { v, t } = this;
    if (this.run.phase !== "go") return null;
    return Math.min(1, (v.until - (v.solved?.at ?? t)) / v.search);
  }

  meters(): Meters {
    const { v, t } = this;
    const secs = Math.ceil(clamp((v.until - (v.solved?.at ?? t)) / 1000, 0, v.search / 1000));
    const store = { icon: "clock" as const, n: secs, low: secs <= 5, label: say("hall.hint.blend-in.seconds", { n: secs }) };
    if (this.together) return { store, ...this.helpTogether() };
    // Upright there is no room for it in the bar. The ring around the well shows it anyway.
    return { lives: { left: LIVES - v.wrong, of: LIVES }, stage: say("hall.stage.square", { n: v.level + 1 }), store: this.stage.tall ? undefined : store, ...this.help() };
  }
  private help(): Pick<Meters, "hint" | "tone"> {
    const { v } = this;
    if (v.solved) {
      const what = say(`hall.hint.blend-in.was.${v.solved.odd}`);
      if (v.solved.right) return { hint: what, tone: "good" };
      return { hint: v.solved.at >= v.until ? say("hall.hint.blend-in.missed", { what }) : what, tone: "bad" };
    }
    if (this.wrongOne) return { hint: say("hall.hint.blend-in.wrong"), tone: "bad" };
    if (v.tells) {
      const what = say(`hall.hint.blend-in.is.${v.tells}`);
      return { hint: v.level || this.kit.watched ? what : say(`hall.hint.blend-in.${coarse() ? "tap" : "click"}`, { what }) };
    }
    if (v.looks) return { hint: say(`hall.hint.blend-in.${v.looks}`) };
    return { hint: null };
  }
  /** The last wrong guess, as long as it is new. */
  private get wrongOne(): Guess | undefined {
    const g = this.v.guesses[this.v.guesses.length - 1];
    return g && !g.right && this.t - g.at < WRONG_MS && this.v.crowd.some((c) => c[0] === g.w) ? g : undefined;
  }
  private helpTogether(): Pick<Meters, "hint" | "tone"> {
    const { v, t, now } = this;
    if (v.me === undefined || this.kit.watched) return {};
    const name = (a: string): string => this.run.players.find((p) => p.address === a)?.name ?? "";
    const mine = v.guesses.filter((g) => g.by === this.me).pop();
    if (v.found && t - v.found.at < NEW_MS) return { hint: say("hall.hint.blend-in.found", { name: name(v.found.by) }), tone: "bad" };
    if (mine && t - mine.at < 2200) {
      const who = v.unmasked.find((m) => m.found && m.w === mine.w);
      if (!mine.right) return { hint: say("hall.hint.blend-in.nobody"), tone: "bad" };
      if (who) return { hint: say("hall.hint.blend-in.right", { name: name(who.a) }), tone: "good" };
    }
    if (this.cooling && (!v.stays || now - this.refused < 1500)) return { hint: say("hall.hint.blend-in.again", { n: Math.ceil((v.pointsFrom! - t) / 1000) }) };
    if (this.asked && now - this.asked.at < SURE_MS) return { hint: say(`hall.hint.blend-in.${coarse() ? "sureTap" : "sure"}`) };
    if (t < v.zero + SHOWN_BEATS * BEAT_MS) return { hint: say("hall.hint.blend-in.you") };
    if ((v.got ?? 0) < 2) return { hint: say(`hall.hint.blend-in.${v.stays ? "stay" : "go"}`) };
    // Now they know how it goes. What the others can see of them is what they can see of the others.
    if (!v.guesses.some((g) => g.by === this.me && g.right)) return { hint: say(`hall.hint.blend-in.${this.keyed ? "hatsKeys" : coarse() ? "hatsTap" : "hats"}`) };
    return { hint: null };
  }

  /* ---------------- the picture ---------------- */

  /** Which moment is seen. After a square it is quiet, time runs back, and then it goes on slowly. */
  private get shownAt(): number {
    const { t, v: { zero, solved } } = this;
    if (!solved) return t;
    const since = t - solved.at;
    const from = zero + solved.from * BEAT_MS;
    if (since < BACK_MS) return mix(solved.at, from, easeBoth(part(since, QUIET_MS, BACK_MS)));
    return Math.min(from + (since - BACK_MS) / solved.slow, from + solved.n * BEAT_MS - 1);
  }
  /** How dark it is around the one in the light, from 0 to 1. */
  private get gloom(): number {
    const { t, v: { zero, solved, level } } = this;
    if (solved) return easeOut(part(t, solved.at + 60, solved.at + 420));
    return level > 0 ? 1 - easeBoth(part(t, zero - 880, zero - 420)) : 0;
  }

  protected draw(): void {
    if (this.endedAt !== null) return;
    const { v } = this;
    for (const m of this.many) m.clear();
    this.evening = this.gloom * 0.62;
    this.stage.sky.turn(this.gloom > 0.5 ? DIM : NOON);
    this.light();
    this.square();
    this.crowd();
    const live = this.run.phase === "go" && !this.kit.watched;
    if (live) {
      if (this.together) this.blend();
      else this.choose();
    }
    this.over = live && this.mouse && !v.solved && !(this.together && this.mouse.finger) ? this.under(this.mouse.x, this.mouse.y) : null;
    const floor = this.over !== null && this.together ? this.stage.ground(this.mouse!.x, this.mouse!.y) : null;
    if (this.together && (this.cooling || this.t < v.zero + SHOWN_BEATS * BEAT_MS || (floor && this.meansPlace(floor)))) this.over = null;
    this.stage.canvas.style.cursor = this.over !== null || v.solved ? "pointer" : "";
    this.marks();
    this.birds();
    this.timeRing();
    this.faces();
    for (const m of this.many) m.done();
    this.camera(300);
  }

  private light(): void {
    this.hemi.intensity = mix(2, 1.15, this.evening);
    this.sun.intensity = mix(1.6, 0.35, this.evening);
  }

  private where([, x, z, did, face]: Walker, t: number): Spot {
    return spotOf({ x, z }, did, face, this.v.zero + this.v.first * BEAT_MS, t);
  }

  private crowd(): void {
    const { v, t, now, shownAt } = this;
    this.spots.clear();
    let [stepped, lateStep] = [false, false];
    const beat = Math.floor((shownAt - v.zero) / BEAT_MS);
    const gone = v.solved ? part(t, v.solved.until - 240, v.solved.until) : 0;
    const dark = v.solved ? this.gloom : 0;
    const one = v.solved && v.crowd.find((c) => c[0] === v.solved!.w);
    const lit = one ? this.where(one, shownAt) : null;
    for (const w of v.crowd) {
      const [id] = w;
      const s = this.where(w, shownAt);
      this.spots.set(id, s);
      const h = read(w[3][beat - v.first] ?? "");
      if (h && h.manner !== "late") stepped = true;
      if (h?.manner === "late") lateStep = true;
      const odd = v.solved?.w === id;
      const cleared = this.isCleared(id);
      const born = this.born.get(id) ?? 0;
      const size = pop(part(now, born, born + 320)) * (1 - gone);
      if (odd) {
        this.pawn(s, size * mix(1, 1.16, dark), { coat: ODD_COAT });
        this.glow.put({ x: s.x, y: 0.035, z: s.z, sx: 3.1 * dark, color: this.color.setHex(0xffdf9e).multiplyScalar(0.75) });
        this.rings.put({ x: s.x, y: 0.04, z: s.z, sx: mix(2.4, 1.25, dark), color: 0xffffff });
      } else {
        // Whoever comes close to the one in the light is small, so that nobody stands before it.
        const small = lit ? 1 - 0.55 * dark * (1 - part(Math.hypot(s.x - lit.x, s.z - lit.z), 0.9, 2.2)) : 1;
        this.pawn(s, size * small, { fade: Math.max(dark * 0.6, cleared ? 0.62 : 0) });
      }
      if (v.solved) this.retold(w, odd, size, shownAt);
    }
    // They all sound at once, and who is late does not.
    if (beat === this.beat || beat < 0 || this.run.phase !== "go") return;
    this.beat = beat;
    if (stepped) this.ear.wood(D5, { g: 0.034, d: 50, in: 120 });
    if (lateStep) this.ear.wood(D5, { g: 0.03, d: 50, in: BEAT_MS / 2 + 120 });
    if (read(v.crowd.find((c) => c[0] === v.me)?.[3][beat - v.first] ?? "")) this.ear.wood(E5, { g: 0.1, in: 150 });
  }

  /** The way they take while it is shown again: a strong line for the one, and a faint one for each of the others. Where it happens there is a mark. */
  private retold([, x, z, did]: Walker, odd: boolean, size: number, shown: number): void {
    const { solved, zero, first } = this.v;
    if (this.t < solved!.at + BACK_MS || size <= 0) return;
    const tiles = tilesOf({ x, z }, did);
    const beats = (shown - zero) / BEAT_MS - first;
    const [wide, color, y] = odd ? [0.13, 0xff8a4c, 0.022] : [0.05, 0xb9a5b8, 0.014];
    for (let i = 0; i < Math.min(did.length, solved!.n); i++) {
      const p = part(beats, i, i + 0.55);
      if (p <= 0) break;
      const [a, b] = [tiles[i]!, tiles[i + 1]!];
      if (a.x !== b.x || a.z !== b.z) this.path(a, { x: mix(a.x, b.x, p), z: mix(a.z, b.z, p) }, wide * size, y, color);
    }
    if (!odd) return;
    for (const b of strange(did, first === 0)) {
      const p = part(beats, b + 0.1, b + 0.5);
      if (p <= 0 || b >= solved!.n) continue;
      // A leap is marked where it goes over, a stop and a turn where they stand.
      const on = read(did[b]!) && read(did[b]!)!.manner !== "plain" ? { x: (tiles[b]!.x + tiles[b + 1]!.x) / 2, z: (tiles[b]!.z + tiles[b + 1]!.z) / 2 } : tiles[b]!;
      this.hats.put({ x: on.x, y: 0.02, z: on.z, sx: 0.36 * pop(p) * size, sy: 0.02, color: 0xffd45e });
    }
  }
  private path(a: Tile, b: Tile, wide: number, y: number, color: number): void {
    this.lines.put({ x: (a.x + b.x) / 2, y, z: (a.z + b.z) / 2, sx: Math.abs(a.x - b.x) + wide, sy: 0.012, sz: Math.abs(a.z - b.z) + wide, color });
  }

  /** All of them are the same. The nose says which way they look. */
  private pawn(s: Spot, size: number, { fade = 0, coat = COAT, hat = BRIM }: Look = {}): void {
    if (size <= 0) return;
    size *= this.stage.tall ? 1.55 : 1.35;
    const { x, y, z } = s;
    const [rx, rz] = [s.lean.z * 0.28, -s.lean.x * 0.28];
    const pale = this.evening > 0.05 ? 0x54486a : 0xd9c6a2;
    const tone = (c: number): THREE.Color => this.color.setHex(c).lerp(this.other.setHex(pale), fade);
    this.shades.put({ x: x + 0.06, y: 0.012, z: z - 0.03, sx: size * Math.max(0.35, 0.85 - y * 0.5) });
    this.coats.put({ x, y, z, sx: size, rx, rz, color: tone(coat) });
    const [hx, hz] = [x - Math.sin(rz) * 0.55 * size, z + Math.sin(rx) * 0.55 * size];
    this.heads.put({ x: hx, y: y + 0.55 * size, z: hz, sx: size, color: tone(FACE) });
    this.noses.put({ x: hx, y: y + 0.53 * size, z: hz, sx: size, ry: s.turn, color: tone(NOSE) });
    const up = y + (0.63 + s.hat * 0.4) * size;
    const [bx, bz] = [hx + Math.cos(s.turn) * s.hat * 0.16 * size, hz - Math.sin(s.turn) * s.hat * 0.16 * size];
    this.hats.put({ x: bx, y: up, z: bz, sx: 0.46 * size, sy: 0.035 * size, rz: -s.hat * 0.45, color: tone(hat) });
    this.hats.put({ x: bx, y: up + 0.02, z: bz, sx: 0.29 * size, sy: 0.17 * size, rz: -s.hat * 0.45, color: tone(hat) });
  }

  private marks(): void {
    const { v, now, t } = this;
    const pulse = this.stage.still ? 0 : Math.sin(now / 150);
    const ring = (id: number | null | undefined, size: number, color: number): void => {
      const s = id === null || id === undefined ? undefined : this.spots.get(id);
      if (s) this.rings.put({ x: s.x, y: 0.035, z: s.z, sx: size, color });
    };
    if (this.hinted) {
      const p = easeOut(part(now, this.hinted.at, this.hinted.at + 160));
      ring(this.hinted.w, mix(2.2, 1.2, p), ODD_COAT);
      if (now - this.hinted.at > 1200) this.hinted = null;
    }
    if (this.asked && now - this.asked.at < SURE_MS) ring(this.asked.w, 1.3 + pulse * 0.1, ODD_COAT);
    const aimed = this.over ?? (this.keyed ? this.chosen : null);
    if (aimed !== null && this.hinted?.w !== aimed) {
      const s = this.spots.get(aimed);
      ring(aimed, 1.2 + pulse * 0.04, this.together ? ODD_COAT : INK);
      if (s) this.glow.put({ x: s.x, y: 0.03, z: s.z, sx: 1.8, color: this.color.setHex(0xffffff).multiplyScalar(0.3) });
    }
    this.answer();
    this.timer.show(0);
    this.stay.show(0);
    if (!this.together) return;
    const me = this.spots.get(v.me ?? -1);
    if (me) {
      ring(v.me, 1.24, INK);
      ring(v.me, 1.1, 0xffffff);
      // Where the next beat takes them.
      if (this.wants !== null) {
        const to = nextTo(this.planned, this.wants);
        // Red: somebody stands there.
        const busy = !this.goal && v.crowd.some((c) => c[0] !== v.me && same(this.lands(c), to));
        if (isFree(to.x, to.z)) this.rings.put({ x: to.x, y: 0.03, z: to.z, sx: busy ? 0.95 : 0.5, color: busy ? ODD_COAT : 0xffffff });
      }
      if (this.goal) this.rings.put({ x: this.goal.x, y: 0.03, z: this.goal.z, sx: 0.78 + pulse * 0.05, color: 0xffffff });
      const again = v.pointsFrom ?? 0;
      this.timer.show(this.cooling ? (again - t) / POINT_AGAIN_MS : 0, me.x, 0.045, me.z, 1.45);
    }
    if (!v.place) return;
    const { x, z } = v.place;
    this.rings.put({ x, y: 0.03, z, sx: 1.04 + pulse * 0.05, color: 0xe08a00 });
    this.glow.put({ x, y: 0.03, z, sx: 2 + pulse * 0.15, color: this.color.setHex(0xffc23d).multiplyScalar(0.55) });
    this.blocks.put({ x, y: 0, z, sx: 0.92, sy: 0.016, color: 0xffcf33 });
    if (v.stays) this.stay.show(clamp(part(t, v.stays[0], v.stays[1]), 0.02), x, 0.05, z, 1.5);
    // Can be seen over everybody who stands before it.
    else this.noses.put({ x, y: 1.35 + pulse * 0.08, z, sx: 2.2, rx: Math.PI / 2, color: 0xffb300 });
  }

  /** What was wrong with the last guess, over whom it was about. */
  private answer(): void {
    const g = this.v.solved ? undefined : this.wrongOne;
    const s = g && this.spots.get(g.w);
    this.sign.visible = !!s && (g!.by === this.me || !this.together);
    if (!s) return;
    const p = part(this.t, g!.at, g!.at + 160);
    const wide = this.sign.material.map!.image as HTMLCanvasElement;
    const high = 0.3 * this.readable(0.3, 24) * mix(0.6, 1, pop(p));
    this.sign.scale.set((wide.width / 48) * high, high, 1);
    this.sign.position.set(clamp(s.x, 1.5, SQUARE - 2.5), s.y + 1.25, s.z);
  }
  /** So many times larger, so that this height is at least so many pixels. */
  private readable(height: number, pixels: number): number {
    const [a, b] = [this.stage.onScreen(MID, 0, MID), this.stage.onScreen(MID + 1, 0, MID)];
    return Math.max(1, pixels / Math.max(1, height * Math.hypot(a.x - b.x, a.y - b.y)));
  }

  /** With others: the own face over the own head, and those who were seen, for a moment. */
  private faces(): void {
    const { v, t, now } = this;
    const large = this.readable(0.8, 40);
    for (const [a, f] of this.figures) {
      const m = v.unmasked.find((k) => k.a === a && k.until > t);
      const mine = a === this.me && v.me !== undefined && !this.kit.watched;
      const s = this.spots.get(mine && !(m && !m.found) ? v.me! : (m?.w ?? -1));
      f.show(!!s && this.together);
      if (!s) continue;
      const since = v.found ? t - v.found.at : Infinity;
      const fresh = mine ? Math.max(1 - part(t, v.zero + (SHOWN_BEATS - 1) * BEAT_MS, v.zero + SHOWN_BEATS * BEAT_MS), part(since, 0, 200) * (1 - part(since, NEW_MS - 300, NEW_MS))) : 1;
      const wave = this.stage.still ? 0 : Math.abs(Math.sin(now / 260)) * 0.16;
      f.size = (mine ? mix(m ? 0.75 : 0.46, 1, fresh) : 0.8) * large * (m?.found && !mine ? pop(part(t, m.until - 3000, m.until - 2800)) : 1);
      f.put(s.x, 0, s.z, s.y + (this.stage.tall ? 1.4 : 1.18) + fresh * wave, null, now);
      f.shade.visible = false;
    }
  }

  /** Around the well: what is left of the time. In the last seconds it is red. */
  private timeRing(): void {
    const left = this.timeLeft() ?? 1;
    const soon = !this.v.solved && left * this.v.search < 5000;
    this.clockRing.mesh.material.color.setHex(soon ? 0xe0483c : this.gloom > 0.5 ? 0xd9c6e0 : INK);
    this.clockRing.show(left, MID, 0.03, MID, 2.62 + (soon && !this.stage.still ? Math.max(0, Math.sin(this.now / 160)) * 0.06 : 0));
  }

  /** The square: stones, the well, low trees that hide nobody, and houses behind it. */
  private square(): void {
    const { evening: e, now } = this;
    const dim = (c: number, to: number): THREE.Color => this.color.setHex(c).lerp(this.other.setHex(to), e);
    for (let x = -1; x <= SQUARE; x++) {
      for (let z = -1; z <= SQUARE; z++) {
        const rim = x < 0 || z < 0 || x >= SQUARE || z >= SQUARE;
        const c = chance(x * 13 + z * 7);
        this.ground.put({ x, y: 0, z, sx: 1.02, ry: 0, color: rim ? dim(0xcfae7d, 0x5a4a63) : dim(c > 0.66 ? 0xf0dbb2 : c > 0.33 ? 0xead2a5 : 0xf3e0bb, c > 0.5 ? 0x6b5a78 : 0x64536f) });
      }
    }
    this.round.put({ x: MID, y: 0, z: MID, sx: 2.3, sy: 0.12, color: dim(0xc9b79b, 0x7b6d86) });
    this.round.put({ x: MID, y: 0.1, z: MID, sx: 1.8, sy: 0.3, color: dim(0xb39f86, 0x8a7b95) });
    this.round.put({ x: MID, y: 0.38, z: MID, sx: 1.46, sy: 0.035, color: dim(0x3f8fa8, 0x2c5580) });
    this.round.put({ x: MID, y: 0.38, z: MID, sx: 0.3, sy: 0.34, color: dim(0xb39f86, 0x8a7b95) });
    this.round.put({ x: MID, y: 0.7, z: MID, sx: 0.62, sy: 0.07, color: dim(0xc9b79b, 0x9a8ba5) });
    this.shades.put({ x: MID + 0.2, y: 0.013, z: MID, sx: 3.2 });
    for (const x of [2, SQUARE - 3]) {
      for (const z of [2, SQUARE - 3]) {
        const sway = this.stage.still ? 0 : Math.sin(now / 1300 + x + z) * 0.02;
        this.shades.put({ x: x + 0.2, y: 0.013, z: z - 0.1, sx: 1.7 });
        this.round.put({ x, y: 0, z, sx: 0.8, sy: 0.16, color: dim(0xa9835a, 0x5f4a5b) });
        this.balls.put({ x: x + sway, y: 0.4, z, sx: 0.78, ry: x + z, color: dim(0x6f9a4e, 0x3d5a63) });
        this.balls.put({ x: x + 0.14 + sway * 1.6, y: 0.62, z: z + 0.06, sx: 0.48, ry: x, color: dim(0x86b05c, 0x486a6c) });
      }
    }
    // Houses along the back, each a little different. Upright all of them have to fit.
    const wide = this.stage.tall ? 1.72 : 2.05;
    for (let i = 0; i < 7; i++) {
      const c = chance(i * 3 + 2);
      const [x, high] = [(this.stage.tall ? -1.1 : -1.6) + i * wide, 1.1 + c * 1];
      this.blocks.put({ x: x + 0.5, y: -0.1, z: -2.6, sx: wide - 0.13, sy: high + 0.1, sz: 1.7, color: dim([0xf4e2c6, 0xf0c9a4, 0xe9d8c0, 0xf2d3b0][i % 4]!, 0x4b4163) });
      this.blocks.put({ x: x + 0.5, y: high, z: -2.6, sx: wide - 0.03, sy: 0.18, sz: 1.84, color: dim([0xc4573a, 0xb4694a, 0xa34a3c][i % 3]!, 0x5b344b) });
      for (const k of [-0.45, 0.45]) this.blocks.put({ x: x + 0.5 + k, y: 0.42, z: -1.76, sx: 0.32, sy: 0.42, sz: 0.06, color: dim(0x7391a0, chance(i * 5 + k) > 0.35 ? 0xffd27a : 0x382f4f) });
    }
  }

  /** On the well: so many wrong guesses are left. */
  private birds(): void {
    if (this.together) return;
    const at = (i: number): THREE.Vector3 => new THREE.Vector3(MID + (i - 1) * 0.66, i === 1 ? 0.76 : 0.39, MID + (i === 1 ? 0 : 0.42));
    const bird = (p: THREE.Vector3, beat: number, turn: number): void => {
      this.balls.put({ x: p.x, y: p.y + 0.12, z: p.z, sx: 0.2, sy: 0.2, sz: 0.27, ry: turn, color: 0xfffdf7 });
      this.balls.put({ x: p.x, y: p.y + 0.28, z: p.z + 0.09, sx: 0.14, color: 0xfffdf7 });
      this.blocks.put({ x: p.x, y: p.y + 0.25, z: p.z + 0.18, sx: 0.05, sy: 0.04, sz: 0.09, color: 0xf2a313 });
      if (beat) for (const s of [-1, 1]) this.blocks.put({ x: p.x + s * 0.15, y: p.y + 0.15, z: p.z, sx: 0.22, sy: 0.03, sz: 0.14, rz: s * beat, color: 0xe9e2d4 });
    };
    for (let i = 0; i < LIVES; i++) {
      const p = at(i);
      if (i < this.birdsLeft) {
        const nod = this.stage.still ? 0 : Math.max(0, Math.sin(this.now / 700 + i * 2.2) - 0.86) * 0.5;
        bird(p.setY(p.y - nod), 0, Math.sin(this.now / 2100 + i) * 0.4);
        continue;
      }
      const since = this.now - (this.flown[LIVES - 1 - i] ?? -1e9);
      if (since < 1500) bird(p.add(new THREE.Vector3((since / 1000) * 4, (since / 1000) ** 1.4 * 3, (-since / 1000) * 3)), Math.sin(since / 34) * 0.9, 0.9);
    }
  }

  private camera(soft: number): void {
    // Upright there is little room at the sides, so the square lies straighter.
    this.look({ minX: -0.6, maxX: SQUARE - 0.4, minZ: -0.9, maxZ: SQUARE - 0.4, minY: 0, maxY: 0.6 }, soft, this.stage.tall ? { yaw: 0.09 } : {});
  }

  /* ---------------- the end ---------------- */

  protected endMs(end: End | undefined): number {
    return 1300 + 380 * Math.min(4, (end?.found ?? end?.ways ?? []).length);
  }

  protected finale(end: End | undefined, ms: number): void {
    if (!end) return;
    if (!this.heard.has("dusk")) {
      this.heard.add("dusk");
      this.stage.sky.turn(DUSK);
    }
    for (const a of [this.timer, this.stay, this.clockRing]) a.show(0);
    this.sign.visible = false;
    this.stage.canvas.style.cursor = "";
    const from = this.v.solved ? 0.62 : 0;
    this.evening = mix(from, 1, easeBoth(this.step(ms, 250, 1300)));
    this.light();
    for (const m of this.many) m.clear();
    this.square();
    // The crowd goes home.
    const leave = this.v.solved ? 1 : this.step(ms, 100, 700);
    if (leave < 1) for (const w of this.v.crowd) this.pawn(this.where(w, this.t), 1 - easeBoth(leave), { fade: leave * 0.8 });
    if (this.together) for (const f of this.figures.values()) f.show(false);
    this.lamps();
    const each = 380;
    const turn = (i: number, draw: (p: number) => void): void => {
      const p = this.step(ms, 1000 + Math.min(4, i) * each, 1700 + Math.min(4, i) * each);
      if (p <= 0) return;
      if (!this.heard.has(`w${i}`)) {
        this.heard.add(`w${i}`);
        this.ear.bell(rung(i + 1), { g: 0.15, d: 700 });
      }
      draw(p);
    };
    end.found?.forEach((f, i) => turn(i, (p) => this.doesAgain(f, i, p)));
    end.ways?.forEach((w, i) => turn(i, (p) => {
      const who = this.run.players.findIndex((q) => q.address === w.a);
      this.walkAgain(Array.from({ length: w.way.length / 2 }, (_, k) => ({ x: w.way[2 * k]!, z: w.way[2 * k + 1]! })), i, p, PAINTS[(who < 0 ? i : who) % PAINTS.length]!, w.a);
    }));
    for (const m of this.many) m.done();
    const box = { minX: -1, maxX: SQUARE, minZ: -1.3, maxZ: SQUARE, minY: 0, maxY: 0.8 };
    const over = easeBoth(this.step(ms, 250, 1300));
    this.look(box, 420, { pitch: mix(0.94, 0.8, over), yaw: mix(this.stage.tall ? 0.09 : 0.26, 0.12, over) });
    if (ms > this.endMs(end) * this.hurry && !this.heard.has("best")) {
      this.heard.add("best");
      if (this.run.results?.record) this.ear.chord();
    }
  }

  private lamps(): void {
    if (this.evening <= 0.62) return;
    const on = (this.evening - 0.62) / 0.38;
    for (const [x, z] of [[-0.7, -0.7], [SQUARE - 0.3, -0.7], [-0.7, SQUARE - 0.3], [SQUARE - 0.3, SQUARE - 0.3]] as const) {
      this.round.put({ x, y: 0, z, sx: 0.09, sy: 1.1 * on, color: 0x2f2740 });
      this.balls.put({ x, y: 1.2 * on, z, sx: 0.28 * on, color: 0xffe2a0 });
      this.glow.put({ x, y: 0.09, z, sx: 5.5, color: this.color.setHex(0xffb45a).multiplyScalar(0.4 * on) });
      this.glow.put({ x, y: 1.2, z: z + 0.05, sx: 1.3, rx: 0.8, color: this.color.setHex(0xffc978).multiplyScalar(0.6 * on) });
    }
  }

  private ribbon(way: Tile[], i: number, p: number, color: number): void {
    const off = (i - 2) * 0.075;
    const shown = Math.floor(way.length * p);
    for (let k = 1; k < way.length && k <= shown; k++) {
      const [a, b] = [way[k - 1]!, way[k]!];
      if ((a.x === b.x && a.z === b.z) || leaps(a, b)) continue;
      this.path({ x: a.x + off, z: a.z + off }, { x: b.x + off, z: b.z + off }, 0.09, 0.02 + i * 0.004, color);
      this.glow.put({ x: b.x + off, y: 0.05, z: b.z + off, sx: 1.1, color: this.color.setHex(color).multiplyScalar(0.16) });
    }
  }
  /** One of those who did not belong: their way as a ribbon, and they do again what gave them away. */
  private doesAgain({ at: [x, z], did, found }: NonNullable<End["found"]>[number], i: number, p: number): void {
    const color = found ? PAINTS[i % PAINTS.length]! : 0xbfb6cc;
    this.ribbon(tilesOf({ x, z }, did), i, p, color);
    const off = (i - 2) * 0.075;
    const long = did.length * BEAT_MS;
    const t = this.stage.still ? long : (this.now - this.endedAt! + i * 900) % (long + 700);
    const size = pop(part(t, 0, 260)) * (1 - part(t, long + 440, long + 700));
    const s = spotOf({ x, z }, did, read(did.replaceAll(STAND, "")[0] ?? "")?.dir ?? 2, 0, t);
    this.pawn({ ...s, x: s.x + off, z: s.z + off }, size * pop(p), { coat: color, hat: 0x2b2440 });
  }

  /** With others: one way as a ribbon, and whose it was goes along it for ever. */
  private walkAgain(way: Tile[], i: number, p: number, color: number, who: string): void {
    this.ribbon(way, i, p, color);
    const f = this.figures.get(who);
    if (!way.length || !f) return;
    const off = (i - 2) * 0.075;
    // There and back, so that it never jumps.
    const long = Math.max(1, way.length - 1);
    const beats = this.stage.still ? 0 : Math.max(0, this.now - this.endedAt! - 1500) / BEAT_MS;
    const turn = Math.floor(beats) % (2 * long);
    const at = (n: number): Tile => way[n <= long ? n : 2 * long - n] ?? way[0]!;
    const [a, b] = [at(turn), at((turn + 1) % (2 * long))];
    const q = clamp((beats % 1) * (BEAT_MS / BEAT_HOP_MS));
    const up = !leaps(a, b) && (a.x !== b.x || a.z !== b.z) ? Math.sin(Math.PI * q) * 0.26 : 0;
    // Where they were found they go on as somebody else.
    const gone = leaps(a, b);
    const go = gone ? Math.round(q) : q;
    const spot = { x: mix(a.x, b.x, go) + off, z: mix(a.z, b.z, go) + off };
    f.show(true);
    f.shade.visible = true;
    f.size = 0.98 * pop(p) * (gone ? Math.abs(1 - 2 * q) : 1) + 0.001;
    f.put(spot.x, 0.02, spot.z, up + (who === this.me ? Math.max(0, swing(this.now - this.endedAt! - 1800, 4, 11)) * 0.2 : 0), null, this.now);
    this.rings.put({ ...spot, y: 0.05, sx: 1.05 * f.size, color });
  }
}

const NOON = { top: 0xf3dcae, mid: 0xefd3a0, low: 0xe5c48d };
/** While one of them stands in the light. */
const DIM = { top: 0x6b5672, mid: 0x7d6676, low: 0x5e4c68 };
const DUSK = { top: 0x2f2a55, mid: 0x6a4a78, low: 0x3d3358, stars: 0.6 };

const maker: WorldMaker = { make: (kit) => new BlendIn(kit) };
export default maker;
