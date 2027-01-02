/** Overboard: a beach, rafts with too few places, and a wave. At the end each wave they stayed dry in is a plank of their raft, and the crabs they shoved swim behind it. */
import * as THREE from "three";
import { t as say } from "@nspace/i18n";
import type { Meters } from "../hallMeter.js";
import { A5, D5, D6, F5 } from "./ear.js";
import { Beside } from "./beside.js";
import { Floats } from "./floats.js";
import { Figure, Many, PAINTS, chance, clamp, easeBoth, easeOut, flatPlane, forget, light, mix, part, pop, slab, softTexture } from "./things.js";
import { WorldGame, nextTo, type Told, type WorldMaker } from "./world.js";
import { Track, WAYS, isDir, unpackHops, type Dir, type Hop, type Tile } from "./shared/hops.js";
import { BACK_MS, DIZZY_MS, DRY_POINTS, SHOVE_MS, SHOVE_POINTS, STEP_MS, canBeShoved, fateOf, fullAt, isPlace, onBeach, placesOf, reachesAt, seaAt, shovedTo, type Beach, type Wave } from "./shared/tide.js";

type Raft = { a: string; planks: number; crabs: number };
type View = Told & {
  beach: Beach; waves: Wave[]; /** Waves up to here are in the lives. */ done: number; full: number; lives: Array<{ a: string; left: number }>;
  crabs: Array<{ a: string; h: number[] }>; wet: Array<{ a: string; by: string | null; n: number }>;
  dizzy: Array<{ a: string; until: number }>; end?: { rafts: Raft[] };
};
/** Where somebody is drawn. */
type Spot = { x: number; y: number; z: number; up: number; way: Tile | null; shown: number; spin: number; p: number };
/** Shoved, before the server has said so. `lands`: when whoever did it came down there. */
type Pushed = { from: Tile; to: Tile; at: number; lands: number };

const SAND = [0xf5dfb3, 0xedd4a1] as const;
const CRAB = 0xff6b4a;
const SEA = 0x2aa5dd;
/** At the end, and far out. */
const SUN_X = -9;
/** Where the others drift at the end, seen from the own raft. */
const DRIFT = [[-1.9, -1.3], [1.9, -1.5], [-3.5, -3.1], [3.5, -3.4], [0.1, -4.9], [-1.9, -6.9], [2, -7.4]] as const;
const WOOD = [0x93592f, 0xa96b3a] as const;
/** The sea draws back, and then it comes. */
const DRAWS_MS = 1100;
const HIGH = 0.42;
/** Out there the wave can be seen from the start: how far it still has to go is the time that is left. */
const FAR = 9;
const YAW = 0;
const PITCH = 1.02;
/** How long the hint says that a life is gone. */
const SAID_MS = 2000;
/** If the server has not said by then that somebody was shoved, they were not. */
const UNSURE_MS = 1100;

class Overboard extends WorldGame<View> {
  private readonly place = new THREE.Group();
  private readonly tiles: Many;
  private readonly logs: Many;
  private readonly rings: Many;
  private readonly glow: Many;
  private readonly foam: Many;
  private readonly shells: Many;
  private readonly claws: Many;
  private readonly eyes: Many;
  private readonly legs: Many;
  private readonly sails: Many;
  private readonly shades: Many;
  private readonly swell: Many;
  /** What stands about on the beach. Nobody runs there. */
  private readonly cones: Many;
  private readonly boxes: Many;
  private readonly balls: Many;
  private readonly sand: THREE.Mesh;
  private readonly sea: THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>;
  private readonly floats: Floats;
  private readonly sun = new THREE.DirectionalLight(0xfff0cc, 1.9);
  /** At the end it goes down behind them. */
  private readonly disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0xffe9bd, toneMapped: false, transparent: true, depthWrite: false }));
  private readonly color = new THREE.Color();
  private readonly mixed = new THREE.Color();
  private readonly sides = new Beside();
  private readonly done = new Set<string>();
  private readonly crabs = new Map<string, Track>();
  private readonly pushed = new Map<string, Pushed>();
  /** Where they were drawn last, and how far that is from where they have to be. */
  private readonly drawn = new Map<string, Tile & { dx: number; dz: number }>();
  /** Shoved, and nothing can be done until then. */
  private dizzy = -1e9;
  private lostAt = -1e9;
  private wetSince = -1e9;

  constructor(...args: ConstructorParameters<typeof WorldGame>) {
    super(...args);
    this.steer.yaw = YAW;
    const { scene } = this.stage;
    this.sun.position.set(-4, 9, 4);
    scene.add(this.place, this.sun, new THREE.HemisphereLight(0xffffff, 0xcaa878, 2));
    this.sand = new THREE.Mesh(flatPlane(), new THREE.MeshLambertMaterial({ color: 0xe6cb95 }));
    this.sand.scale.set(90, 1, 90);
    this.place.add(this.sand);
    this.sea = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, -0.5), new THREE.MeshLambertMaterial({ color: SEA, transparent: true, opacity: 0.78, depthWrite: false }));
    this.sea.renderOrder = 4;
    this.disc.renderOrder = -1;
    this.disc.visible = false;
    scene.add(this.sea, this.disc);
    this.tiles = new Many(this.place, slab(0.97, 0.3, 0.05), new THREE.MeshLambertMaterial(), 120);
    this.logs = new Many(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 10).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial(), 120, { order: 5 });
    this.shades = new Many(scene, flatPlane(), new THREE.MeshBasicMaterial({ map: softTexture(), color: 0x05060c, transparent: true, opacity: 0.4, depthWrite: false }), 20, { order: 3 });
    this.rings = new Many(scene, new THREE.RingGeometry(0.34, 0.43, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false }), 30, { order: 5.5 });
    this.glow = new Many(scene, flatPlane(), light(softTexture()), 40, { order: 5.4 });
    this.foam = new Many(scene, new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshLambertMaterial({ emissive: 0xffffff, emissiveIntensity: 0.25 }), 120, { order: 5 });
    this.shells = new Many(scene, new THREE.SphereGeometry(0.5, 16, 10), new THREE.MeshLambertMaterial(), 30, { order: 5.6 });
    this.claws = new Many(scene, new THREE.SphereGeometry(0.5, 12, 8, 0.5, 2 * Math.PI - 1).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 40, { order: 5.6 });
    this.eyes = new Many(scene, new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), 80, { order: 5.7 });
    this.legs = new Many(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 120, { order: 5.6 });
    this.sails = new Many(scene, new THREE.CylinderGeometry(0.02, 0.5, 1, 3, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 20, { order: 5.6 });
    this.swell = new Many(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 14).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial(), 4, { order: 4.5 });
    this.cones = new Many(this.place, new THREE.ConeGeometry(0.5, 1, 10).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 60);
    this.boxes = new Many(this.place, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 60);
    this.balls = new Many(this.place, new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshLambertMaterial(), 30);
    this.floats = new Floats(scene);
  }
  get ink(): "dark" {
    return "dark";
  }

  protected begin(): void {
    this.done.clear();
    this.sides.clear();
    this.crabs.clear();
    this.pushed.clear();
    this.drawn.clear();
    this.floats.clear();
    this.dizzy = this.lostAt = this.wetSince = -1e9;
    this.place.visible = true;
    this.place.position.y = 0;
    this.sea.material.opacity = 0.78;
    this.sea.material.color.setHex(SEA);
    this.sun.color.setHex(0xfff0cc);
    this.sun.position.set(-4, 9, 4);
    this.disc.visible = false;
    this.day(true);
    this.around();
  }
  private day(atOnce: boolean): void {
    this.stage.sky.turn({ top: 0x58a6d8, mid: 0xffe6c4, low: 0x8ecbe0 }, atOnce);
  }
  /** Parasols, towels and palms, where nobody runs. */
  private around(): void {
    const { w, d } = this.v.beach;
    for (const m of [this.cones, this.boxes, this.balls]) m.clear();
    const parasol = (x: number, z: number, color: number, lean: number): void => {
      this.boxes.put({ x, y: 0.55, z, sx: 0.06, sy: 1.2, sz: 0.06, rz: lean, color: 0xf6efe0 });
      this.cones.put({ x: x - lean * 0.95, y: 0.95, z, sx: 1.7, sy: 0.5, sz: 1.7, rz: lean, color });
      this.cones.put({ x: x - lean * 1.1, y: 1.17, z, sx: 0.95, sy: 0.3, sz: 0.95, rz: lean, color: 0xfff6ea });
    };
    const towel = (x: number, z: number, color: number, turn: number): void => {
      this.boxes.put({ x, y: -0.03, z, sx: 0.8, sy: 0.05, sz: 1.35, ry: turn, color });
      for (const k of [-0.42, 0.42]) this.boxes.put({ x: x + Math.sin(turn) * k, y: -0.024, z: z + Math.cos(turn) * k, sx: 0.8, sy: 0.05, sz: 0.12, ry: turn, color: 0xffffff });
    };
    const palm = (x: number, z: number, size: number, lean: number): void => {
      for (let i = 0; i < 4; i++) this.boxes.put({ x: x + lean * i * i * 0.09 * size, y: (0.3 + i * 0.55) * size, z, sx: 0.2 * size, sy: 0.62 * size, sz: 0.2 * size, rz: -lean * i * 0.16, ry: i * 0.4, color: i % 2 ? 0x9a6b42 : 0x87592f });
      const top = { x: x + lean * 1.1 * size, y: 2.2 * size };
      for (let i = 0; i < 7; i++) {
        const a = (i * 2 * Math.PI) / 7 + x;
        this.balls.put({ x: top.x + Math.cos(a) * 0.62 * size, y: top.y - 0.1 * size, z: z + Math.sin(a) * 0.62 * size, sx: 1.35 * size, sy: 0.1 * size, sz: 0.42 * size, ry: -a, rz: -0.34, color: i % 2 ? 0x55b865 : 0x3f9f5b });
      }
    };
    const east = w - 1;
    towel(0.7, d + 1.2, 0x2f8df0, 0.14);
    towel(2.1, d + 1.35, 0xf76592, -0.1);
    parasol(3.5, d + 1, 0xff6b4a, 0.22);
    this.balls.put({ x: east - 1.2, y: 0.24, z: d + 0.75, sx: 0.62, color: 0xffd45e });
    towel(east - 0.2, d + 1.5, 0x20b183, 0.3);
    for (const [x, z, size, lean] of [[-3.2, 1.2, 1.1, 1], [-4.6, 6, 1.3, 0.8], [east + 3.4, 2.4, 1.2, -1], [east + 4.8, 7.6, 1.35, -0.8], [-7, 2.6, 1.2, 0.9], [east + 7.4, 4.2, 1.1, -0.9]] as const) palm(x, z, size, lean);
    parasol(-3, 4.4, 0x2f8df0, -0.2);
    towel(-4, 3.6, 0xffd45e, 0.5);
    parasol(east + 3.3, 6, 0xffb02e, 0.2);
    towel(east + 2.4, 8.6, 0xf76592, -0.35);
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? east + 1.2 + chance(i) * 4 : -1.2 - chance(i + 9) * 4;
      this.balls.put({ x: side, y: -0.03, z: chance(i + 20) * d, sx: 0.14 + 0.14 * chance(i + 3), sy: 0.08, color: [0xfff4e4, 0xffc9b0, 0xe9d3a8][i % 3]! });
    }
    for (const m of [this.cones, this.boxes, this.balls]) m.done();
  }
  protected figure(address: string, me: boolean, name: string): Figure {
    return new Figure(this.stage, address, me, name, 0xffffff);
  }

  /* ---------------- what is known ---------------- */

  private waveAt(t: number): Wave | undefined {
    return [...this.v.waves].reverse().find((w) => w.from <= t);
  }
  private once(key: string): boolean {
    if (this.done.has(key)) return false;
    this.done.add(key);
    return true;
  }
  private paint(a: string): number {
    const i = this.run.players.findIndex((p) => p.address === a);
    return i < 0 ? CRAB : PAINTS[i % PAINTS.length]!;
  }
  private trackOf(a: string): Track | undefined {
    return a === this.me ? this.track : (this.tracks.get(a) ?? this.crabs.get(a));
  }
  /** Everybody who is in it: players, and crabs. */
  private get bodies(): string[] {
    return [...this.v.who.filter((w) => w.out === null).map((w) => w.a), ...this.crabs.keys()];
  }
  /** What is left of somebody. The own fall is there at once. */
  private life(a: string): number {
    const left = this.v.lives.find((l) => l.a === a)?.left ?? this.v.full;
    const w = this.waveAt(this.t);
    return a === this.me && w && w.n > this.v.done && fateOf(this.track, w, this.t)?.dry === false ? Math.max(0, left - 1) : left;
  }

  protected told(v: View, before: View | null): void {
    for (const a of this.crabs.keys()) if (!v.crabs.some((c) => c.a === a)) this.crabs.delete(a);
    for (const { a, h } of v.crabs) {
      const hops = unpackHops(h);
      const track = new Track(hops[0] ?? { x: 0, z: 0 }, hops[0]?.at);
      track.hops[0]!.ms = hops[0]?.ms ?? 0;
      for (const hop of hops.slice(1)) track.hops.push(hop);
      this.crabs.set(a, track);
    }
    for (const d of v.dizzy) if (d.a === this.me) this.dizzy = Math.max(this.dizzy, d.until);
    for (const { a, by, n } of v.wet) {
      if (!this.once(`w${a}:${n}`) || !before || by !== this.me || a === this.me) continue;
      const spot = this.trackOf(a)?.tile(v.waves.find((w) => w.n === n)?.at ?? this.t);
      if (spot) this.floats.say(`+${SHOVE_POINTS}`, { x: spot.x, y: 1, z: Math.min(v.beach.d - 1, spot.z + 1), color: "#ffe08a", size: 0.5, ms: 1300 }, this.now);
      if (this.ear.often("credit", 90)) this.ear.bell(D6, { g: 0.09, d: 300 });
    }
  }

  timeLeft(): number | null {
    const w = this.waveAt(this.t);
    return w && this.t < w.at ? 1 - part(this.t, w.from, w.at) : w ? 0 : null;
  }

  meters(): Meters {
    const { v, t } = this;
    const w = this.waveAt(t);
    const n = w?.n ?? 0;
    const left = this.life(this.me);
    const together = this.run.players.length > 1;
    const lost = this.now < this.lostAt + SAID_MS;
    // The first time that a place is missing it says what can be done about it.
    const taken = w && (n === 1 || n === 2) && t > w.from + 400 && t < w.at && !this.sits(this.me, t) && placesOf(w).every((k) => this.bodies.some((a) => a !== this.me && this.on(a, k, t)));
    return {
      ...(v.full > 1 ? { lives: { left, of: v.full } } : {}),
      stage: say("hall.stage.wave", { n: n + 1 }),
      hint: lost ? (left ? say("hall.lives", { n: left }) : say("hall.out")) : this.mine?.out !== null ? say("hall.out") : taken ? say("hall.hint.overboard.shove") : n > 1 ? "" : null,
      ...(lost ? { tone: "bad" as const } : {}),
      ...(together ? { people: this.ahead().map((p) => ({ a: p.a, text: `${v.full > 1 ? "♥".repeat(p.left) : ""} ${p.points}`.trim() })), colors: this.run.players.map((p) => this.paint(p.address)) } : {}),
    };
  }
  private ahead(): Array<{ a: string; left: number; points: number }> {
    const out = new Map(this.v.who.map((w) => [w.a, w.out ?? Infinity]));
    return this.run.players.map((p) => ({ a: p.address, left: this.life(p.address), points: p.points })).sort((p, q) => {
      const [x, y] = [out.get(p.a) ?? 0, out.get(q.a) ?? 0];
      return x !== y ? (y > x ? 1 : -1) : q.left - p.left || q.points - p.points;
    });
  }
  private on(a: string, k: Tile, t: number): boolean {
    const { to, p } = this.trackOf(a)?.pose(t) ?? { to: null, p: 0 };
    return !!to && p >= 1 && to.x === k.x && to.z === k.z;
  }
  private sits(a: string, t: number): boolean {
    const w = this.waveAt(t);
    const { to, p } = this.trackOf(a)?.pose(t) ?? { to: null, p: 0 };
    return !!to && p >= 1 && isPlace(w, to.x, to.z);
  }

  /* ---------------- steps ---------------- */

  protected free(): boolean {
    const w = this.waveAt(this.t);
    return this.t >= this.dizzy && !(w && fateOf(this.track, w, this.t));
  }
  protected leads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = nextTo(from, dir);
    return this.stands(to.x, to.z) ? { ...to, ms: STEP_MS } : null;
  }
  protected stands(x: number, z: number): boolean {
    return onBeach(this.v.beach, x, z);
  }
  /** Whether there is a raft in this line. `wish`: only on that side. */
  private level(w: Wave | undefined, on: Tile, dir: Dir, wish?: Dir): boolean {
    const across = dir % 2 === 0;
    return !!w && placesOf(w).some((k) => (across ? k.z === on.z : k.x === on.x) && (wish === undefined || (across ? k.x - on.x : k.z - on.z) * (WAYS[wish]!.x + WAYS[wish]!.z) > 0));
  }
  /** One pull sends them off: to the raft ahead of them, or until they are level with one. Whoever keeps the finger down stops when they lift it. */
  private goesOn(hop: Hop, dir: Dir): void {
    if (this.steer.holds.length) this.steer.pulled = false;
    const w = this.waveAt(hop.at);
    if (!this.steer.pulled || (w && isPlace(w, hop.x, hop.z))) return;
    const ahead = this.level(w, hop, ((dir + 1) % 4) as Dir, dir);
    if (ahead || !this.level(w, hop, dir)) this.way = [dir];
  }
  /** Two pulls, one after the other, lead to a raft, and nobody has to wait for the right moment in between. */
  protected turnsLater(wish: Dir): boolean {
    const [on] = this.way;
    if (!this.steer.pulled || on === undefined || on % 2 === wish % 2) return false;
    const w = this.waveAt(this.t);
    let { x, z } = this.track.last;
    for (let k = 0; this.stands(x, z); k++) {
      if (this.level(w, { x, z }, on, wish)) return k > 0;
      x += WAYS[on]!.x;
      z += WAYS[on]!.z;
    }
    return false;
  }
  protected hopped(hop: Hop, dir: Dir): void {
    this.goesOn(hop, dir);
    this.ear.air(900, 700, { a: 4, d: 45, g: 0.16 });
  }
  protected waitHopped(hop: Hop, dir: Dir): void {
    this.hopped(hop, dir);
  }
  protected beside(a: string): Tile {
    return this.sides.of(a);
  }

  /** Who lands on whom, before the server has said so: it takes a moment until it is sure of it. */
  private foresees(): void {
    const { t } = this;
    const plays = !this.kit.watched && !this.kit.recorded && this.mine?.out === null;
    for (const a of this.bodies) {
      const track = this.trackOf(a);
      if (!track || this.pushed.has(a)) continue;
      const seen = this.seenAt(a);
      const { from, to, p } = track.pose(seen);
      const lands = to.at + to.ms;
      const dir = dirOf(from, to);
      if (p < 1 || dir === null || to.ms === BACK_MS || seen > lands + 200 || !this.once(`l${a}:${to.at}`)) continue;
      const w = this.waveAt(lands);
      if (!w || !isPlace(w, to.x, to.z) || fateOf(track, w, lands)) continue;
      for (const b of this.bodies) {
        const other = b === a ? undefined : this.trackOf(b);
        if (!other || this.pushed.has(b)) continue;
        const goes = shovedTo(this.v.beach, to, dir);
        if (b === this.me && plays) {
          const own = this.track.last;
          if (own.x !== to.x || own.z !== to.z || t < this.track.landsAt || lands < this.track.landsAt || t < this.dizzy || fateOf(this.track, w, t)) continue;
          this.foresee(goes, SHOVE_MS);
          this.dizzy = t + DIZZY_MS - SHOVE_MS / 2;
          this.way = [];
          this.steer.skip();
        } else {
          if (!canBeShoved(other, to, lands)) continue;
          const on = this.drawn.get(b) ?? to;
          this.pushed.set(b, { from: { x: on.x, z: on.z }, to: goes, at: t, lands });
        }
        this.thumps(to, this.paint(a), a === this.me || b === this.me);
      }
    }
  }
  private thumps(on: Tile, color: number, near: boolean): void {
    this.bits.burst({ x: on.x, y: 0.5, z: on.z, n: near ? 14 : 8, color: [0xffffff, color, 0xf5dfb3], speed: 2.6, up: 2.6, ms: 520, size: 0.11, floor: 0 }, this.now);
    if (!this.ear.often("thump", 60)) return;
    this.ear.thud(near ? 130 : 100, { d: 150, g: near ? 0.22 : 0.09 });
    if (near) this.ear.wood(D5, { g: 0.1, d: 90 });
  }

  /* ---------------- the picture ---------------- */

  private get all(): Many[] {
    return [this.tiles, this.logs, this.rings, this.glow, this.foam, this.shells, this.claws, this.eyes, this.legs, this.sails, this.shades, this.swell];
  }
  /** How far in the sea is. Before it comes it draws back. */
  private front(t: number): number {
    const w = this.waveAt(t);
    const rest = -0.95 + (this.stage.still ? 0 : 0.08 * Math.sin(this.now / 900));
    if (!w) return rest;
    if (t < w.at) return rest - 0.75 * easeBoth(part(t, w.at - DRAWS_MS, w.at - 120));
    return Math.max(rest, seaAt(w, this.v.beach, t));
  }
  /** How high the water is over a row. */
  private water(z: number, t: number): number {
    const f = this.front(t);
    const w = this.waveAt(t);
    const comes = w && t >= w.at && t < fullAt(w, this.v.beach);
    return HIGH * clamp((f - z + 0.5) * 0.8) * (1 + (comes ? 0.35 * Math.max(0, 1 - Math.abs(f - z - 0.8) * 0.6) : 0) + (this.stage.still ? 0 : 0.07 * Math.sin(this.now / 200 + z)));
  }

  protected draw(): void {
    if (this.endedAt !== null) return;
    for (const m of this.all) m.clear();
    this.foresees();
    this.wave();
    const order = this.bodies.sort((p, q) => Number(q === this.me) - Number(p === this.me));
    this.sides.frame(order.flatMap((a) => {
      const track = this.trackOf(a);
      // On a place there is only one: whoever comes has the middle of it.
      return track && !this.sits(a, this.seenAt(a)) ? [[a, track.tile(this.seenAt(a))] as const] : [];
    }), this.dt);
    for (const [a, f] of this.figures) this.person(a, f);
    for (const a of this.crabs.keys()) this.crab(this.spotOf(a), a);
    this.beachAll();
    this.floats.frame(this.now, this.stage.still);
    for (const m of this.all) m.done();
    const { w, d } = this.v.beach;
    this.look({ minX: -0.6, maxX: w - 0.4, minZ: -1.1, maxZ: d - 0.4, maxY: 0.8 }, this.t < 0 ? 0 : 200, { yaw: YAW, pitch: PITCH });
  }

  /** What is heard and felt of the wave. */
  private wave(): void {
    const w = this.waveAt(this.t);
    if (!w || this.waiting) return;
    const { t } = this;
    if (t < w.from + 300 && this.once(`r${w.n}`)) for (const [i, hz] of [D5, F5].entries()) this.ear.wood(hz, { g: 0.08, in: i * 80, d: 90 });
    for (const k of [3, 2, 1]) if (t >= w.at - k * 420 && t < w.at - k * 420 + 200 && this.once(`k${w.n}:${k}`)) this.ear.wood(k === 1 ? A5 : D5, { g: 0.11, d: 70 });
    if (t >= w.at && t < w.at + 400 && this.once(`a${w.n}`)) this.ear.air(400, 1800, { a: 500, d: 1300, g: 0.5 });
    const fate = this.mine?.out === null ? fateOf(this.track, w, t) : null;
    if (!fate || t > fate.at + 500 || !this.once(`f${w.n}`)) return;
    const on = this.track.tile(t);
    if (fate.dry) {
      if (this.kit.watched) return;
      this.floats.say(`+${DRY_POINTS}`, { x: on.x, y: 1.3, z: on.z, color: "#ffffff", size: 0.56, ms: 1200 }, this.now);
      this.ear.chord({ g: 0.07 });
      return;
    }
    this.lostAt = this.now;
    this.floats.say("−♥", { x: on.x, y: 1, z: on.z, color: "#ff8fa0", size: 0.66, ms: 1500 }, this.now);
    this.ear.muffle(420, 200);
    this.ear.air(300, 900, { a: 40, d: 700, g: 0.5 });
    for (const [i, hz] of [392, 293.7, 220].entries()) this.ear.pluck(hz, { a: 12, d: 600, g: 0.08, in: i * 90 });
    setTimeout(() => this.ear.muffle(20_000, 500), 900);
  }

  private spotOf(a: string): Spot {
    const track = this.trackOf(a)!;
    const t = this.seenAt(a);
    const w = this.waveAt(t);
    const { from, to, p } = track.pose(t);
    const off = a === this.me ? { x: 0, z: 0 } : this.sides.of(a);
    const on = { x: mix(from.x, to.x, p), z: mix(from.z, to.z, p) };
    const spot: Spot = { ...on, y: 0, up: 0, way: null, shown: 1, spin: 0, p };
    const moves = p < 1 && (to.x !== from.x || to.z !== from.z);
    if (to.ms === BACK_MS && p < 1) {
      // Out of the sky, onto the sand.
      this.drawn.delete(a);
      Object.assign(spot, { x: to.x + off.x, z: to.z + off.z, up: 4.5 * (1 - p) ** 2, shown: part(p, 0, 0.3) });
      return spot;
    }
    const pushed = this.pushed.get(a);
    if (pushed) {
      const said = track.hops.find((h) => h.x === pushed.to.x && h.z === pushed.to.z && Math.abs(h.at - pushed.lands) < 300);
      // Until the server has said it, and until that is over where they are seen.
      if (said ? t >= said.at + said.ms : this.t > pushed.at + UNSURE_MS) this.pushed.delete(a);
      else {
        const q = part(this.t, pushed.at, pushed.at + SHOVE_MS);
        Object.assign(on, { x: mix(pushed.from.x, pushed.to.x, q), z: mix(pushed.from.z, pushed.to.z, q) });
        Object.assign(spot, { ...on, up: Math.sin(Math.PI * q) * 0.7, spin: Math.sin(Math.PI * q) * 0.5, p: 1 });
        this.softly(a, on, spot);
        return spot;
      }
    }
    this.softly(a, on, spot);
    spot.x += off.x;
    spot.z += off.z;
    if (moves) {
      const shoved = to.ms === SHOVE_MS;
      spot.up = Math.sin(Math.PI * p) * (shoved ? 0.7 : 0.32);
      spot.way = { x: Math.sign(to.x - from.x), z: Math.sign(to.z - from.z) };
      if (shoved) spot.spin = Math.sin(Math.PI * p) * 0.5;
    }
    const fate = w ? fateOf(track, w, t) : null;
    const raft = isPlace(w, Math.round(spot.x - off.x), Math.round(spot.z - off.z)) ? 0.17 : 0;
    spot.y = raft + (raft ? this.water(to.z, this.t) : 0);
    if (fate && !fate.dry) {
      // Carried along by the water, and under.
      const since = t - fate.at;
      spot.z += 2.6 * easeOut(part(since, 0, 900));
      spot.y = this.water(spot.z, this.t) * 0.7 - 0.25 * part(since, 200, 900);
      spot.spin = Math.sin(since / 130) * 0.45;
      spot.shown = 1 - part(since, 450, 950);
      spot.up = 0;
      if (since >= 0 && since < 300 && this.once(`g${a}:${w!.n}`)) this.bits.burst({ x: spot.x, y: 0.4, z: spot.z, n: 18, color: [0xffffff, 0x8fdcff], speed: 2.4, up: 4, size: 0.15, ms: 700 }, this.now);
    }
    return spot;
  }

  /** When it was not as it seemed, they slide to where they are, instead of being there at once. */
  private softly(a: string, on: Tile, spot: Spot): void {
    const k = this.drawn.get(a);
    let [dx, dz] = k ? [k.dx, k.dz] : [0, 0];
    if (k) {
      const far = Math.hypot(k.x - dx - on.x, k.z - dz - on.z);
      if (far > 0.4 && far < 3.3) [dx, dz] = [k.x - on.x, k.z - on.z];
      const left = Math.exp(-this.dt / 60);
      [dx, dz] = Math.hypot(dx, dz) < 0.02 ? [0, 0] : [dx * left, dz * left];
    }
    spot.x = on.x + dx;
    spot.z = on.z + dz;
    this.drawn.set(a, { x: spot.x, z: spot.z, dx, dz });
  }

  private person(a: string, f: Figure): void {
    const w = this.v.who.find((k) => k.a === a);
    const track = this.trackOf(a);
    // Out: the sea has them.
    if (!w || !track || (w.out !== null && this.seenAt(a) > w.out)) return f.show(false);
    const s = this.spotOf(a);
    f.show(s.shown > 0);
    f.spin = s.spin;
    f.put(s.x + (a === this.me ? this.sides.of(a).x : 0), s.y, s.z, s.up, s.way, this.now);
    if (s.p >= 1 && !this.done.has(`d${a}:${track.last.at}`)) {
      this.done.add(`d${a}:${track.last.at}`);
      f.landedAt = this.now;
    }
    f.fade(s.shown);
    if (this.run.players.length > 1 && a !== this.me && s.shown > 0 && s.up < 0.05) this.rings.put({ x: s.x, y: s.y + 0.02, z: s.z, sx: 1.05 * s.shown, color: this.paint(a) });
  }

  /** It runs sideways, and waves its claws when it has no place. */
  private crab(s: Spot, a: string): void {
    if (s.shown <= 0) return;
    const i = Number(a.split("-")[1] ?? 0);
    const size = 0.92 * (0.4 + 0.6 * s.shown);
    const still = this.stage.still;
    const calm = this.sits(a, this.seenAt(a));
    const beat = still ? 0 : this.now / (calm ? 300 : 70) + i * 2;
    const { x, z } = s;
    const y = s.y + s.up;
    const tilt = s.spin;
    this.color.setHex(CRAB).lerp(this.mixed.setHex(i % 2 ? 0xff9a5c : 0xe8443a), 0.45 * chance(i * 3.7));
    const shell = this.color.getHex();
    this.shades.put({ x, y: s.y + 0.012, z, sx: 0.95 * size * clamp(1 - s.up * 0.4, 0.3, 1) });
    this.shells.put({ x, y: y + 0.24 * size, z, sx: 0.72 * size, sy: 0.42 * size, sz: 0.52 * size, rz: tilt, color: shell });
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const swing = Math.sin(beat + k * 2.1 + (side > 0 ? 1 : 0)) * 0.06;
        this.legs.put({ x: x + side * (0.36 + k * 0.02) * size, y: y + 0.09 * size + Math.max(0, swing), z: z + (k - 1) * 0.15 * size + swing, sx: 0.24 * size, sy: 0.06 * size, sz: 0.07 * size, rz: side * -0.5, color: 0xd9482f });
      }
      const lift = calm ? 0.02 : 0.12 + 0.07 * Math.sin(beat * 0.7 + side);
      this.claws.put({ x: x + side * 0.4 * size, y: y + (0.3 + lift) * size, z: z + 0.2 * size, sx: 0.27 * size, sy: 0.22 * size, sz: 0.27 * size, ry: side * 0.5 + Math.PI / 2, color: shell });
      this.legs.put({ x: x + side * 0.12 * size, y: y + 0.47 * size, z: z + 0.12 * size, sx: 0.05 * size, sy: 0.16 * size, sz: 0.05 * size, color: shell });
      this.eyes.put({ x: x + side * 0.12 * size, y: y + 0.58 * size, z: z + 0.13 * size, sx: 0.16 * size, color: 0xffffff });
      this.eyes.put({ x: x + side * 0.12 * size, y: y + 0.59 * size, z: z + 0.2 * size, sx: 0.085 * size, color: 0x1a1020 });
    }
  }

  private beachAll(): void {
    const { t, now } = this;
    const { w, d } = this.v.beach;
    const wave = this.waveAt(t);
    const f = this.front(t);
    if (wave && t >= wave.at) this.wetSince = now;
    // Sand that was under water is dark for a while.
    const wet = 0.3 * (1 - part(now, this.wetSince, this.wetSince + 2600));
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      const c = this.color.setHex(SAND[(x + z) & 1]!).lerp(this.mixed.setHex(0xb98f5c), Math.max(wet, z === 0 ? 0.3 : 0));
      this.tiles.put({ x, z, sx: 1, color: c });
    }
    (this.sand as THREE.Mesh).position.set((w - 1) / 2, -0.05, (d - 1) / 2);
    if (wave && !this.waiting) {
      const up = pop(part(t, wave.from, wave.from + 320));
      const sinks = part(t, fullAt(wave, this.v.beach) + 900, fullAt(wave, this.v.beach) + 1350);
      if (sinks < 1) placesOf(wave).forEach(({ x, z }, i) => {
        const y = this.water(z, t) - 0.55 * (1 - up) - 0.4 * sinks;
        for (let k = -1; k <= 1; k++) this.logs.put({ x, y: y + 0.06, z: z + k * 0.31, sx: 1.08, sy: 0.31, sz: 0.31, color: WOOD[(k + i + 3) & 1]! });
        for (const k of [-0.36, 0.36]) this.legs.put({ x: x + k, y: y + 0.2, z, sx: 0.07, sy: 0.06, sz: 0.96, color: 0x6a3d1f });
        const who = this.bodies.find((a) => this.on(a, { x, z }, this.seenAt(a)));
        const beat = this.stage.still ? 0.5 : 0.5 + 0.5 * Math.sin(now / 130);
        if (who && who !== this.me) this.rings.put({ x, y: y + 0.235, z, sx: 1.06, color: this.paint(who) });
        else if (!who && t < reachesAt(wave, z) + 150) {
          this.glow.put({ x, y: y + 0.24, z, sx: 1.9 + 0.3 * beat, color: this.color.setHex(0xffe08a).multiplyScalar(0.22 + 0.2 * beat) });
          this.rings.put({ x, y: y + 0.245, z, sx: 0.86 + 0.16 * beat, color: 0xffffff });
        }
      });
    }
    this.comes();
    this.shore(f, t);
  }
  /** The sea, and the foam where it ends. */
  private shore(f: number, t: number): void {
    const { w } = this.v.beach;
    const wave = this.waveAt(t);
    const comes = wave && t >= wave.at ? part(t, wave.at, wave.at + 300) : 0;
    const high = 0.07 + (HIGH - 0.07) * comes * (wave && t > fullAt(wave, this.v.beach) + 450 ? 1 - 0.7 * part(t, fullAt(wave, this.v.beach) + 450, fullAt(wave, this.v.beach) + 1450) : 1);
    const edge = f + 0.5;
    this.sea.position.set((w - 1) / 2, high, edge);
    this.sea.scale.set(90, high + 0.3, edge + 45);
    // Small ones further out, so that it is water and not only blue.
    for (let i = 0; i < 26; i++) {
      const slow = this.stage.still ? 0.5 : (this.now / 5200 + chance(i)) % 1;
      const z = edge - 0.8 - chance(i + 50) * 9 + slow * 0.7;
      this.foam.put({ x: (w - 1) / 2 + (chance(i + 7) - 0.5) * (w + 14), y: high + 0.01, z, sx: (0.5 + chance(i + 30) * 0.7) * Math.sin(Math.PI * slow), sy: 0.02, sz: 0.07, color: 0xd8f3fb });
    }
    const wide = w + 28;
    for (let i = 0; i < wide * 2; i++) {
      const x = (w - 1) / 2 - wide / 2 + i / 2 + 0.25;
      const s = this.stage.still ? 0 : Math.sin(i * 1.7 + this.now / 170);
      this.foam.put({ x, y: high * 0.9 + 0.03 * s, z: edge + 0.12 * s, sx: (0.34 + 0.3 * comes) * (1 + 0.3 * Math.sin(i * 3.1)), sy: 0.24 + 0.34 * comes, color: 0xffffff });
    }
  }

  /** The wave, as long as it is out there. */
  private comes(): void {
    const { t } = this;
    const wave = this.waveAt(t);
    if (!wave || t >= wave.at + 120 || this.waiting) return;
    const p = part(t, wave.from, wave.at);
    const { w } = this.v.beach;
    const size = (0.25 + 0.75 * p) * part(t, wave.from, wave.from + 300);
    const z = mix(-FAR, -0.6, p);
    const wide = w + 30;
    this.swell.put({ x: (w - 1) / 2, y: 0.06, z: z - 0.25 * size, sx: wide, sy: 1.15 * size, sz: 1.1 * size, color: 0x46bde8 });
    for (let i = 0; i < wide * 1.5; i++) {
      const s = this.stage.still ? 0 : Math.sin(i * 2.3 + this.now / 190);
      this.foam.put({ x: (w - 1 - wide) / 2 + (i + 0.4 * chance(i)) / 1.5, y: 0.55 * size + 0.03 * s, z: z + 0.1 * size + 0.05 * s, sx: size * (0.42 + 0.22 * chance(i * 1.7)), sy: size * 0.34, color: 0xffffff });
    }
  }

  /* ---------------- the end ---------------- */

  /** What happened to them last is seen first. */
  private static readonly LAST_MS = 700;
  protected endMs(end: { rafts: Raft[] } | undefined): number {
    return 1700 + Overboard.LAST_MS + Math.min(1500, 110 * Math.max(0, ...(end?.rafts ?? []).map((r) => r.planks)));
  }
  protected finale(end: { rafts: Raft[] } | undefined, since: number): void {
    const ms = since - Overboard.LAST_MS * this.hurry;
    for (const m of this.all) m.clear();
    const { w, d } = this.v.beach;
    const mid = { x: (w - 1) / 2, z: (d - 1) / 2 };
    const p = easeBoth(this.step(ms, 100, 1100));
    // The sea stays, and it gets evening.
    if (p > 0.05 && this.once("evening")) this.stage.sky.turn({ top: 0x4b4a9c, mid: 0xffa873, low: 0x2b5f9c });
    this.place.visible = p < 1;
    this.place.position.y = -1.4 * p;
    this.sea.position.set(mid.x, 0.12, mid.z + 60);
    this.sea.scale.set(400, 1, 260);
    this.sea.material.opacity = mix(0.78, 1, p);
    this.sea.material.color.setHex(SEA).lerp(this.mixed.setHex(0x3565a6), p);
    this.sun.color.setHex(0xfff0cc).lerp(this.mixed.setHex(0xffc08a), p);
    this.sun.position.set(mix(-4, -3, p), mix(9, 4, p), mix(4, 7, p));
    this.disc.visible = p > 0;
    this.disc.position.set(mid.x + SUN_X, mix(16, 4, p), mid.z - 90);
    this.disc.scale.setScalar(7);
    this.disc.material.opacity = p;
    // Its light on the water.
    for (let i = 0; i < 16; i++) {
      const far = i / 15;
      const sway = this.stage.still ? 0 : Math.sin(this.now / 420 + i * 1.9);
      this.glow.put({ x: mid.x + 0.7 + (SUN_X - 0.7) * far + 0.3 * sway, y: 0.14, z: mid.z - 3 - 82 * far ** 1.6, sx: (1.6 + 5 * far) * (1 + 0.25 * sway), sz: 0.5 + 3.4 * far, color: this.color.setHex(0xff9440).multiplyScalar(0.6 * p) });
    }
    const rafts = end?.rafts ?? [];
    const mine = Math.max(0, rafts.findIndex((r) => r.a === this.me));
    const order = [...rafts.keys()].sort((a, b) => (a === mine ? -1 : b === mine ? 1 : rafts[b]!.planks - rafts[a]!.planks));
    const most = Math.max(1, ...rafts.map((r) => r.planks));
    const each = Math.min(110, 1500 / most);
    const grows = this.step(ms, 500, 900);
    for (const f of this.figures.values()) f.show(false);
    let [wide, back] = [1.75, 0];
    order.forEach((i, k) => {
      const r = rafts[i]!;
      const own = k === 0;
      const [dx, dz] = own ? [0, 0] : (DRIFT[k - 1] ?? [0, -9]);
      const at = { x: mid.x + dx, z: mid.z + dz };
      const size = own ? 1 : 0.72;
      wide = Math.max(wide, Math.abs(at.x - mid.x) + 1);
      back = Math.max(back, mid.z - at.z);
      this.raft(r, at, size, (j) => pop(this.step(ms, 700 + j * each, 700 + j * each + 260)) * easeOut(grows), own);
    });
    for (const m of this.all) m.done();
    this.floats.frame(this.now, this.stage.still);
    const shore = { minX: -0.6, maxX: w - 0.4, minZ: -1.1, maxZ: d - 0.4, minY: 0, maxY: 0.8 };
    const out = { minX: mid.x - wide, maxX: mid.x + wide, minZ: mid.z - back * 0.5 - 0.8, maxZ: mid.z + 1.6, minY: 0, maxY: 2.9 };
    const box = Object.fromEntries((Object.keys(shore) as Array<keyof typeof shore>).map((key) => [key, mix(shore[key], out[key], p)])) as typeof shore;
    this.look(box, p > 0 && p < 1 ? 60 : 250, { yaw: mix(YAW, 0.16, p), pitch: mix(PITCH, 0.17, p) });
    if (ms < 700 * this.hurry || !this.once("heard")) return;
    this.ear.muffle(20_000, 200);
    this.ear.playback(12, Math.max(60, (each * this.hurry * most) / 12));
  }
  /** One plank for each wave. From four of them on it has a sail, and without any there is a ring to hold on to. */
  private raft(r: Raft, at: Tile, size: number, grown: (plank: number) => number, own: boolean): void {
    const still = this.stage.still;
    const bob = still ? 0 : Math.sin(this.now / 700 + at.x) * 0.05;
    const roll = still ? 0 : Math.sin(this.now / 900 + at.z) * 0.035;
    const rows = Math.max(1, Math.round(Math.sqrt(r.planks / 2.6)));
    const inRow = Math.ceil(r.planks / rows);
    // However many there are, a raft is never wider than so much.
    const thick = Math.min(0.34, 2.4 / Math.max(1, inRow)) * size;
    const long = Math.min(1.5, 2.6 / rows) * size;
    for (let i = 0; i < r.planks; i++) {
      const p = grown(i);
      if (p <= 0) break;
      const [row, k] = [Math.floor(i / inRow), i % inRow];
      const count = Math.min(inRow, r.planks - row * inRow);
      const z = at.z + (k - (count - 1) / 2) * thick;
      const x = at.x + (row - (rows - 1) / 2) * long;
      this.logs.put({ x, y: 0.2 + bob + (1 - p) * 1.6 + (x - at.x) * roll, z, sx: long * 0.97 * Math.min(1, p), sy: thick, sz: thick, rz: roll, color: WOOD[(k + row) & 1]! });
    }
    const top = 0.2 + bob + thick / 2;
    if (!r.planks) {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        this.shells.put({ x: at.x + Math.cos(a) * 0.5 * size, y: 0.2 + bob, z: at.z + Math.sin(a) * 0.5 * size, sx: 0.36 * size, sy: 0.28 * size, color: i % 3 ? 0xffffff : 0xe8443a });
      }
    }
    const sail = r.planks >= 4 ? grown(3) : 0;
    if (sail > 0) {
      const high = Math.min(2.3, 1.3 + r.planks * 0.07) * size;
      this.legs.put({ x: at.x - 0.35 * size, y: top + (high * sail) / 2, z: at.z - 0.2 * size, sx: 0.07 * size, sy: high * sail, sz: 0.07 * size, color: 0x8a5a34 });
      this.sails.put({ x: at.x - 0.35 * size, y: top + 0.28 * size, z: at.z - 0.2 * size, sx: 1.5 * size * sail, sy: (high - 0.25 * size) * sail, sz: 0.5 * size, ry: 0.35 + roll * 2, color: own ? 0xfff4de : this.color.setHex(this.paint(r.a)).lerp(this.mixed.setHex(0xffffff), 0.5) });
    }
    // Whoever they shoved swims along behind it.
    const crabs = Math.min(own ? 7 : 3, r.crabs);
    for (let i = 0; i < crabs; i++) {
      const p = grown(Math.min(r.planks, i));
      if (p <= 0) break;
      const a = mix(0.5, 2.6, (i + 0.5) / Math.max(3, crabs));
      const wave = still ? 0 : Math.sin(this.now / 340 + i * 1.9) * 0.05;
      this.crab({ x: at.x + Math.cos(a) * (1.75 + 0.2 * (i % 2)) * size, y: -0.06 + wave, z: at.z + Math.sin(a) * 1.55 * size, up: 0, way: null, shown: 0.55 * size * Math.min(1, p), spin: wave * 2, p: 1 }, `crab-${i + 1}`);
    }
    const f = this.figures.get(r.a);
    if (!f) return;
    f.show(grown(0) > 0 || !r.planks);
    f.fade(1);
    f.size = (own ? 0.95 : 0.85) * size;
    f.spin = roll * 2;
    f.shade.visible = false;
    if (f.ring) f.ring.visible = false;
    f.put(at.x + 0.28 * size, r.planks ? top : 0.12 + bob, at.z + 0.1 * size, 0, null, this.now);
  }

  dispose(): void {
    super.dispose();
    this.floats.dispose();
    forget(this.stage.scene);
  }
}

function dirOf(from: Tile, to: Tile): Dir | null {
  const d = WAYS.findIndex((w) => w.x === Math.sign(to.x - from.x) && w.z === Math.sign(to.z - from.z));
  return isDir(d) ? d : null;
}

const maker: WorldMaker = { make: (kit) => new Overboard(kit) };
export default maker;
