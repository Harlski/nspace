/** Skid: a rink on a winter evening, and one star for everybody. At the end the stars they caught hang on a tree, and the ones they got by the shortest way shine. */
import * as THREE from "three";
import { t as say } from "@nspace/i18n";
import type { Meters } from "../hallMeter.js";
import { A5, B5, D6, E6, F6, rung } from "./ear.js";
import { Floats } from "./floats.js";
import { Figure, Many, PAINTS, chance, clamp, easeBoth, easeOut, flatPlane, forget, light, mix, part, pop, slab, softTexture, starShape, swing } from "./things.js";
import { WorldGame, type Told, type WorldMaker } from "./world.js";
import { WAYS, type Dir, type Hop, type Tile } from "./shared/hops.js";
import { BEST_POINTS, STAR_POINTS, bringsMs, offTile, passes, pushesFrom, skate, skateMs, standsOn, type Rink, type Star } from "./shared/rink.js";

type Taken = Tile & { n: number; a: string; at: number; best: boolean; ms: number };
type Tree = { a: string; stars: number; best: number };
type View = Told & { rink: Rink; star: Star | null; taken: Taken[]; ends: number; full: number; skaters: Tree[]; end?: { trees: Tree[] } };
type Scratch = { from: Tile; to: Tile; at: number; ms: number; color: number };

const ICE = [0xa9cdf6, 0x9bc1f0] as const;
const GOLD = 0xffc933;
const SCRATCH_MS = 3200;
/** So long it says how the last star went. */
const HOW_MS = 1700;
/** Seen from nearly above and hardly turned, so that the tiles are as large as they can be on a phone. */
const YAW = 0.05;
const PITCH = 1.05;
/** Pushes that are remembered on the way. */
const AHEAD = 2;
/** The last seconds are heard. */
const SOON_S = 5;

/** Where the trees of the others stand at the end, seen from the own one. */
const WOOD = [[-2.05, -0.3], [2.05, -0.4], [-3.75, -1.5], [3.75, -1.7], [-1.15, -3.3], [1.25, -3.4], [-2.9, -3.9]] as const;

class Skid extends WorldGame<View> {
  private readonly place = new THREE.Group();
  private readonly after = new THREE.Group();
  private readonly tiles: Many;
  private readonly rocks: Many;
  private readonly snow: Many;
  private readonly lines: Many;
  private readonly rings: Many;
  private readonly glow: Many;
  private readonly lamps: Many;
  private readonly stars: Many;
  private readonly trees: Many;
  private readonly balls: Many;
  private readonly flakes: Many;
  private readonly field: THREE.Mesh<THREE.CircleGeometry, THREE.MeshLambertMaterial>;
  private readonly floats: Floats;
  private readonly color = new THREE.Color();
  private readonly mixed = new THREE.Color();
  private readonly done = new Set<string>();
  private scratches: Scratch[] = [];
  /** A star that this player has just slid over, and the server has not said so yet. */
  private mineAt: { n: number; at: number; best: boolean } | null = null;
  private how: { at: number; best: boolean } | null = null;
  private bump: { dir: Dir; at: number; pushed: boolean } | null = null;
  private rested = true;
  private caught = 0;
  private beganAt = 0;

  constructor(...args: ConstructorParameters<typeof WorldGame>) {
    super(...args);
    this.steer.mode = "swipe";
    this.steer.yaw = YAW;
    const { scene, sky } = this.stage;
    const moon = new THREE.DirectionalLight(0xdfe6ff, 1.5);
    moon.position.set(-5, 9, 4);
    scene.add(this.place, this.after, moon, new THREE.HemisphereLight(0xcfdcff, 0x5a5fa8, 2.1));
    sky.turn({ top: 0x141a4a, mid: 0x6c67c4, low: 0x2b3276, stars: 0.7 }, true);
    this.tiles = new Many(this.place, slab(0.985, 0.3, 0.03), new THREE.MeshLambertMaterial(), 120);
    this.rocks = new Many(this.place, new THREE.DodecahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 20);
    this.snow = new Many(this.place, new THREE.IcosahedronGeometry(0.5, 2), new THREE.MeshLambertMaterial(), 90);
    this.lines = new Many(this.place, flatPlane(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), 90, { order: 1 });
    this.rings = new Many(this.place, new THREE.RingGeometry(0.42, 0.5, 48).rotateX(-Math.PI / 2), light(), 12, { order: 3 });
    this.glow = new Many(scene, flatPlane(), light(softTexture()), 60, { order: 2 });
    this.lamps = new Many(this.place, new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 40, { order: 4 });
    this.stars = new Many(scene, starShape(), new THREE.MeshLambertMaterial({ emissive: 0xff9d00, emissiveIntensity: 0.55 }), 120, { order: 5 });
    this.trees = new Many(scene, new THREE.ConeGeometry(0.5, 1, 9).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 90);
    this.balls = new Many(this.after, new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshLambertMaterial({ emissive: 0x8fb4ff, emissiveIntensity: 0.5 }), 120);
    this.flakes = new Many(scene, new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color: 0xffffff }), 90, { order: 5 });
    this.field = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2) as THREE.CircleGeometry, new THREE.MeshLambertMaterial({ color: 0xbfcff5 }));
    this.after.add(this.field);
    this.floats = new Floats(scene);
  }

  protected begin(): void {
    this.done.clear();
    this.scratches = [];
    this.mineAt = this.how = this.bump = null;
    this.rested = true;
    this.caught = 0;
    this.beganAt = this.now;
    this.floats.clear();
    this.after.visible = false;
    this.place.visible = true;
    this.place.scale.setScalar(1);
    this.place.position.set(0, 0, 0);
    for (const f of this.figures.values()) f.hop = 0;
  }
  protected figure(address: string, me: boolean, name: string): Figure {
    const f = new Figure(this.stage, address, me, name);
    f.hop = 0;
    return f;
  }

  /* ---------------- what is counted ---------------- */

  /** The clock, with what this player has just got and the server has not said yet. */
  private get ends(): number {
    const { ends, full, star } = this.v;
    const mine = this.mineAt;
    return mine && star && star.n === mine.n && this.winds ? Math.min(mine.at + full, ends + bringsMs(mine.n)) : ends;
  }
  /** Alone, each star winds the clock up. */
  private get winds(): boolean {
    return this.run.mode === "alone";
  }
  timeLeft(): number | null {
    return this.v.ends ? clamp((this.ends - Math.max(0, this.t)) / this.v.full) : null;
  }
  private paint(a: string): number {
    return PAINTS[Math.max(0, this.run.players.findIndex((p) => p.address === a)) % PAINTS.length]!;
  }

  meters(): Meters {
    const left = Math.max(0, Math.ceil((this.ends - Math.max(0, this.t)) / 1000));
    const together = this.run.players.length > 1;
    const mine = this.v.skaters.find((s) => s.a === this.me);
    const how = this.how && this.now < this.how.at + HOW_MS && !this.kit.watched ? this.how : null;
    return {
      stage: together ? undefined : say("hall.stage.stars", { n: mine?.stars ?? 0 }),
      store: { icon: "clock", n: left, low: left <= SOON_S, label: say("hall.hint.slide.seconds", { n: left }) },
      // Whoever has one knows what it is about.
      hint: how?.best ? say("hall.hint.skid.best") : this.track.hops.length > 2 ? "" : null,
      ...(how?.best ? { tone: "good" as const } : {}),
      ...(together ? { people: [...this.run.players].sort((p, q) => q.points - p.points).map((p) => ({ a: p.address, text: `★ ${p.points}` })), colors: this.run.players.map((p) => this.paint(p.address)) } : {}),
    };
  }

  /* ---------------- pushes ---------------- */

  private othersAt(at: number): Tile[] {
    return [...this.tracks].flatMap(([a, track]) => (a === this.me ? [] : (standsOn(track, at) ?? [])));
  }
  protected leads(from: Tile, dir: Dir, at: number): (Tile & { ms: number }) | null {
    if (at >= this.ends) return null;
    const to = skate(this.v.rink, from, dir, this.othersAt(at));
    return to.tiles ? { x: to.x, z: to.z, ms: skateMs(to.tiles) } : null;
  }
  protected waitLeads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = skate(this.v.rink, from, dir, [...this.tracks].flatMap(([a, track]) => (a === this.me ? [] : [track.last])));
    return to.tiles ? { x: to.x, z: to.z, ms: skateMs(to.tiles) } : null;
  }
  /** Which way a push goes that means this place. */
  protected tapped(on: Tile): void {
    const { x, z } = this.track.last;
    const [dx, dz] = [on.x - x, on.z - z];
    if (Math.hypot(dx, dz) < 0.5) return;
    const dir: Dir = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0;
    this.way = this.t < this.track.landsAt ? [...this.way, dir].slice(-AHEAD) : [dir];
  }
  protected waitTapped(on: Tile): void {
    this.tapped(on);
  }
  /** What is pressed on the way counts where they come to rest. */
  private remember(): void {
    if (this.t < this.track.landsAt) {
      const dir = this.steer.take(performance.now());
      if (dir !== null) this.way = [...this.way, dir].slice(-AHEAD);
      return;
    }
    // A wall there, as it turns out.
    const [dir] = this.way;
    if (dir !== undefined && !(this.waiting ? this.waitLeads(this.track.last, dir) : this.leads(this.track.last, dir, this.t))) {
      this.way = [];
      if (!this.waiting) this.bumped(dir);
    }
  }
  protected bumped(dir: Dir): void {
    this.bump = { dir, at: this.now, pushed: true };
    if (this.ear.often("bump", 120)) this.ear.wood(246.9, { g: 0.09 });
  }
  protected hopped(hop: Hop, dir: Dir): void {
    const from = this.track.hops.at(-2)!;
    const tiles = Math.abs(hop.x - from.x) + Math.abs(hop.z - from.z);
    const w = WAYS[dir]!;
    this.rested = false;
    this.ear.air(1200, 3800, { a: 25, d: 50 + tiles * 55, g: 0.3 });
    this.bits.burst({ x: from.x - w.x * 0.4, y: 0.05, z: from.z - w.z * 0.4, n: 8, color: [0xffffff, 0xbfdcff], speed: 1.6, up: 1.5, ms: 420, size: 0.09, floor: 0 }, this.now);
  }
  protected waitHopped(hop: Hop, dir: Dir): void {
    this.hopped(hop, dir);
  }
  /** Against something, a little of the way and back. */
  protected beside(a: string): Tile {
    const { bump } = this;
    const p = bump && a === this.me ? part(this.now, bump.at, bump.at + (bump.pushed ? 190 : 130)) : 1;
    if (!bump || p >= 1 || this.stage.still) return { x: 0, z: 0 };
    const far = Math.sin(p * Math.PI) * (bump.pushed ? 0.2 : 0.08);
    return { x: WAYS[bump.dir]!.x * far, z: WAYS[bump.dir]!.z * far };
  }
  private stopped(): void {
    if (this.rested || this.t < this.track.landsAt) return;
    this.rested = true;
    const { hops, last } = this.track;
    const from = hops.at(-2);
    const dir = from ? WAYS.findIndex((w) => w.x === Math.sign(last.x - from.x) && w.z === Math.sign(last.z - from.z)) : -1;
    if (dir < 0) return;
    const w = WAYS[dir]!;
    this.bump = { dir: dir as Dir, at: this.now, pushed: false };
    this.bits.burst({ x: last.x + w.x * 0.45, y: 0.15, z: last.z + w.z * 0.45, n: 9, color: [0xffffff, 0xd4e4ff], speed: 1.8, up: 2, ms: 500, size: 0.1, floor: 0 }, this.now);
    this.ear.thud(150, { d: 90, g: 0.1 });
  }

  /* ---------------- stars ---------------- */

  /** This player slides over it: they see it at once, unless somebody was there before. */
  private claims(): void {
    const { star, rink } = this.v;
    if (!star || this.t < star.from || this.mineAt?.n === star.n || this.kit.watched || this.mine?.out !== null) return;
    if (offTile(this.track, star, this.t) === null) return;
    for (const [a, track] of this.tracks) {
      if (a === this.me) continue;
      const { hops } = track;
      for (let i = 1; i < hops.length; i++) {
        const at = passes(hops[i - 1]!, hops[i]!, star);
        if (at !== null && at >= star.from && at < this.t) return;
      }
    }
    const { hops } = this.track;
    const since = hops.filter((h) => h.at >= star.from && h.at <= this.t);
    const rest = hops[hops.length - 1 - hops.filter((h) => h.at >= star.from).length] ?? hops[0]!;
    const best = this.run.mode !== "together" && since.length <= pushesFrom(rink, rest).over[star.z * rink.w + star.x]!;
    this.mineAt = { n: star.n, at: this.t, best };
    this.got({ ...star, a: this.me, at: this.t, best, ms: this.winds ? bringsMs(star.n) : 0 });
  }
  private got(k: Taken): void {
    if (this.done.has(`s${k.n}`)) return;
    this.done.add(`s${k.n}`);
    const own = k.a === this.me;
    const { x, z } = k;
    this.bits.burst({ x, y: 0.6, z, n: own ? 30 : 16, color: [GOLD, 0xffffff, own ? GOLD : this.paint(k.a)], speed: 2.9, up: 4.2, size: 0.13, ms: 800 }, this.now);
    const text = this.run.mode === "together" ? "+1" : `+${k.best ? BEST_POINTS : STAR_POINTS}`;
    this.floats.say(text, { x, y: 1, z, color: k.best || own ? "#ffd45e" : "#ffffff", size: own ? (k.best ? 0.72 : 0.56) : 0.42, ms: 1200 }, this.now);
    if (!own) return void this.ear.glass(A5 / 2, { g: 0.06, d: 300 });
    if (k.ms) this.floats.say(say("hall.hint.skid.more", { n: (k.ms / 1000).toFixed(1) }), { x, y: 0.35, z, color: "#a9e2ff", size: 0.36, ms: 1200, rises: 0.5 }, this.now);
    this.how = { at: this.now, best: k.best };
    this.caught++;
    this.ear.earn(rung(Math.min(6, this.caught % 8)), "glass", { g: 0.16 });
    if (k.best) for (const [i, hz] of [D6, F6].entries()) this.ear.bell(hz, { g: 0.09, in: 70 + i * 70, d: 500 });
    else this.ear.bell(B5, { g: 0.08, in: 70, d: 400 });
  }
  protected told(v: View, before: View | null): void {
    for (const k of v.taken) {
      if (k.a === this.me && this.mineAt?.n === k.n) this.how = this.how && { ...this.how, best: k.best };
      if (before && k.at > this.t - 1500) this.got(k);
      else this.done.add(`s${k.n}`);
    }
  }

  /* ---------------- the picture ---------------- */

  private clear(): void {
    for (const m of this.all) m.clear();
  }
  private get all(): Many[] {
    return [this.tiles, this.rocks, this.snow, this.lines, this.rings, this.glow, this.lamps, this.stars, this.trees, this.balls, this.flakes];
  }
  protected draw(): void {
    if (this.endedAt !== null) return;
    this.remember();
    this.stopped();
    this.claims();
    this.clear();
    this.everything();
    for (const m of this.all) m.done();
    const { w, d } = this.v.rink;
    this.look({ minX: -1, maxX: w, minZ: -1.3, maxZ: d + 0.1, maxY: 0.7 }, this.t < 0 ? 0 : 200, { yaw: YAW, pitch: PITCH });
    this.seconds();
  }
  /** The last seconds tick. */
  private seconds(): void {
    const left = Math.ceil((this.ends - this.t) / 1000);
    if (this.t < 0 || !this.v.ends || left > SOON_S || left < 1 || this.kit.watched || this.done.has(`t${left}:${Math.round(this.ends / 500)}`)) return;
    this.done.add(`t${left}:${Math.round(this.ends / 500)}`);
    this.ear.wood(left === 1 ? E6 : A5, { g: 0.07, d: 60 });
  }

  private everything(): void {
    this.ground();
    this.ways();
    this.star();
    this.walkAll();
    this.falls();
    this.floats.frame(this.now, this.stage.still);
  }

  private ground(): void {
    const { w, d, rocks } = this.v.rink;
    const up = this.stage.still ? 1 : part(this.now - this.beganAt, 0, 500);
    const rested = this.othersAt(this.t);
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      // Somebody stands there, who stops whoever comes.
      const stands = rested.some((o) => o.x === x && o.z === z);
      this.tiles.put({ x, z, sx: 1, color: this.color.setHex(ICE[(x + z) & 1]!).lerp(this.mixed.setHex(0xffffff), stands ? 0.55 : 0) });
    }
    for (const r of rocks) {
      const [x, z] = [r % w, Math.floor(r / w)];
      const c = chance(r * 7 + 3);
      const [dx, dz] = this.shakes(x, z);
      const s = pop(part(up, c * 0.5, 0.5 + c * 0.5));
      this.rocks.put({ x: x + dx, y: 0.2, z: z + dz, sx: 0.95 * s, sy: 0.8 * s, sz: 0.95 * s, ry: c * 6, rx: c, color: c > 0.5 ? 0x5d6fa8 : 0x53649c });
      this.snow.put({ x: x + dx, y: 0.5, z: z + dz, sx: 0.72 * s, sy: 0.3, sz: 0.68 * s, color: 0xffffff });
    }
    const ball = (x: number, z: number, i: number): void => {
      const c = chance(i * 3.3);
      const [dx, dz] = this.shakes(Math.round(x), Math.round(z));
      this.snow.put({ x: x + dx, y: 0.05, z: z + dz, sx: 1.02 + c * 0.22, sy: 0.62 + c * 0.26, sz: 1.02 + c * 0.18, color: 0xeaf1ff });
    };
    for (let x = -1; x <= w; x++) ball(x, -0.95, x + 50), ball(x, d - 0.08, x + 80);
    for (let z = 0; z < d; z++) ball(-0.95, z, z + 20), ball(w - 0.05, z, z + 110);
    // Lamps all around, one after the other a little brighter.
    const n = 2 * (w + d);
    for (let i = 0; i < n; i += 2) {
      const [x, z] = i < w ? [i, -1] : i < w + d ? [w, i - w] : i < 2 * w + d ? [2 * w + d - 1 - i, d] : [-1, n - 1 - i];
      const breath = this.stage.still ? 0.5 : 0.5 + 0.5 * Math.sin(this.now / 420 - i * 0.7);
      const c = ([0xffc46b, 0xff8fb0, 0x8fe3ff] as const)[(i / 2) % 3]!;
      this.lamps.put({ x, y: 0.55, z, sx: 0.15 + 0.03 * breath, color: c });
      this.glow.put({ x, y: 0.5, z, sx: 1.1, color: this.color.setHex(c).multiplyScalar(0.18 + 0.16 * breath) });
    }
    for (let i = 0; i < 5; i++) {
      const c = chance(i * 5.1 + 2);
      this.fir(-0.4 + (i * (w - 0.2)) / 4 + (c - 0.5) * 0.5, -2.3 - c * 0.9, 1.5 + c * 0.9, 1);
    }
  }
  /** What they came against gives a little. */
  private shakes(x: number, z: number): [number, number] {
    const { bump } = this;
    if (!bump || this.stage.still) return [0, 0];
    const w = WAYS[bump.dir]!;
    const { last } = this.track;
    if (last.x + w.x !== x || last.z + w.z !== z) return [0, 0];
    const far = 0.1 * Math.max(0, swing(this.now - bump.at, 9, 30));
    return [w.x * far, w.z * far];
  }
  private fir(x: number, z: number, high: number, p: number, white = 0.5): void {
    for (let i = 0; i < 3; i++) {
      const wide = high * (0.62 - i * 0.15) * p;
      this.trees.put({ x, y: high * (0.1 + i * 0.24) * p, z, sx: wide, sy: high * 0.44 * p, sz: wide, ry: i, color: this.color.setHex(0x2f6f6a).lerp(this.mixed.setHex(0xe6f0ff), white * (0.25 + i * 0.2)) });
    }
  }

  /** Where everybody has slid, in their own color. */
  private ways(): void {
    for (const [a] of this.figures) {
      const track = a === this.me ? this.track : this.tracks.get(a);
      const hops = track?.hops ?? [];
      for (let i = Math.max(1, hops.length - 4); i < hops.length; i++) {
        const hop = hops[i]!;
        const key = `w${a}:${hop.at}`;
        if (hop.at > this.seenAt(a) || this.done.has(key)) continue;
        this.done.add(key);
        if (this.t - hop.at < SCRATCH_MS) this.scratches.push({ from: hops[i - 1]!, to: hop, at: hop.at + this.t - this.seenAt(a), ms: hop.ms, color: this.run.players.length > 1 ? this.paint(a) : 0xffffff });
      }
    }
    this.scratches = this.scratches.filter((s) => this.t - s.at < SCRATCH_MS && this.t >= s.at - 500);
    for (const { from, to, at, ms, color } of this.scratches) {
      const age = this.t - at;
      const q = part(age, 0, ms);
      const [x, z] = [mix(from.x, to.x, q), mix(from.z, to.z, q)];
      const wide = 0.15 * (1 - part(age, ms, SCRATCH_MS));
      if (wide > 0.01) this.lines.put({ x: (from.x + x) / 2, y: 0.008, z: (from.z + z) / 2, sx: Math.abs(x - from.x) + wide, sz: Math.abs(z - from.z) + wide, color });
    }
  }

  private star(): void {
    const { star: s } = this.v;
    if (!s || this.t < 0 || this.mineAt?.n === s.n) return;
    const { x, z } = s;
    // A ring closes around its place, and then it is there.
    const comes = part(this.t, s.from - 260, s.from);
    if (comes < 1) {
      if (comes > 0) this.rings.put({ x, y: 0.02, z, sx: mix(3.4, 0.9, easeOut(comes)), color: this.color.setHex(GOLD).multiplyScalar(comes) });
      return;
    }
    if (!this.done.has(`c${s.n}`)) {
      this.done.add(`c${s.n}`);
      if (this.t < s.from + 400) this.ear.glass(E6, { g: 0.05, d: 260 });
    }
    const p = pop(part(this.t, s.from, s.from + 260));
    const still = this.stage.still;
    const wave = still ? 0.3 : ((this.t - s.from) % 1000) / 1000;
    this.tiles.put({ x, y: 0.004, z, sx: 1, color: 0xffdf85 });
    this.glow.put({ x, y: 0.03, z, sx: 3.4 * p, color: this.color.setHex(0xffb02e).multiplyScalar(0.55) });
    this.rings.put({ x, y: 0.02, z, sx: 1 + wave * 2.4, color: this.color.setHex(GOLD).multiplyScalar(1 - wave) });
    this.stars.put({ x, y: 0.62 + (still ? 0 : Math.sin(this.now / 190) * 0.07), z, sx: 1.22 * p, ry: still ? 0 : Math.sin(this.now / 420) * 0.55, rx: -0.45, color: GOLD });
  }

  private falls(): void {
    if (this.stage.still) return;
    const { x, z } = this.stage.target;
    for (let i = 0; i < 46; i++) {
      const drop = 6 - ((this.now / (1300 + chance(i) * 1100) + chance(i + 5) * 6) % 6);
      this.flakes.put({ x: x - 7 + chance(i + 11) * 14 + Math.sin(this.now / 1500 + i) * 0.4, y: drop, z: z - 8 + chance(i + 17) * 15, sx: 0.04 + chance(i + 23) * 0.045, rx: i, color: 0xffffff });
    }
  }

  /* ---------------- the end ---------------- */

  protected endMs(end: { trees: Tree[] } | undefined): number {
    return 1500 + Math.min(1600, 90 * Math.max(0, ...(end?.trees ?? []).map((w) => w.stars)));
  }
  protected finale(end: { trees: Tree[] } | undefined, ms: number): void {
    this.clear();
    const { w, d } = this.v.rink;
    const mid = { x: (w - 1) / 2, z: (d - 1) / 2 };
    const small = 1 - easeBoth(this.step(ms, 250, 750));
    this.place.scale.setScalar(Math.max(0.001, small));
    this.place.position.set(mid.x * (1 - small), 0, mid.z * (1 - small));
    this.place.visible = small > 0.01;
    this.after.visible = small < 1;
    this.field.position.set(mid.x, -0.32 * small - 0.02, mid.z);
    if (small > 0.01) {
      this.ground();
      // What is not in the group of the rink would stay as it was.
      this.trees.clear();
      this.glow.clear();
    }
    const trees = end?.trees ?? [];
    const mine = Math.max(0, trees.findIndex((k) => k.a === this.me));
    const order = [...trees.keys()].sort((a, b) => (a === mine ? -1 : b === mine ? 1 : trees[b]!.stars - trees[a]!.stars));
    const most = Math.max(1, ...trees.map((k) => k.stars));
    const grows = this.step(ms, 650, 1250);
    const each = Math.min(90, 1600 / most);
    const n = order.length;
    let [wide, back] = [1.9, 0];
    order.forEach((i, k) => {
      const tree = trees[i]!;
      const own = k === 0;
      // The own one in front, and none of the others right behind it.
      const [dx, dz] = own ? [0, 0] : (WOOD[k - 1] ?? [0, -4]);
      const [x, z] = [mid.x + dx, mid.z + (n > 1 ? 1.2 : 0) + dz];
      const high = (own && n === 1 ? 4.2 : 1.9 + (1.5 * tree.stars) / most) * easeOut(grows);
      wide = Math.max(wide, Math.abs(x - mid.x) + 1.1);
      back = Math.max(back, mid.z + 1.2 - z);
      this.fir(x, z, high, 1, 0.35);
      this.glow.put({ x, y: 0.02, z, sx: high * 1.5, color: this.color.setHex(0xffc46b).multiplyScalar(0.25) });
      for (let j = 0; j < tree.stars; j++) {
        const p = pop(this.step(ms, 1150 + j * each, 1150 + j * each + 260));
        if (p <= 0) break;
        const q = (j + 0.6) / (tree.stars + 0.6);
        const y = mix(0.2, 0.86, q);
        // Most of them are in front, where they are seen.
        const a = (((j * 0.618 + 0.5) % 1) - 0.5) * 3.9;
        const far = high * 0.33 * (1 - q * 0.86);
        // Alone it is gold when it was the shortest way.
        const shines = n > 1 || j < tree.best;
        const size = clamp(high * 0.15 * Math.min(1, Math.sqrt(12 / tree.stars)), 0.1, 0.5) * p;
        const at = { x: x + Math.sin(a) * far, y: high * y, z: z + Math.cos(a) * far };
        if (shines) {
          this.stars.put({ ...at, sx: size * 1.5, ry: a, color: GOLD });
          if (own || n < 5) this.glow.put({ ...at, sx: size * 3.2, color: this.color.setHex(0xffb02e).multiplyScalar(0.28 + 0.12 * Math.sin(this.now / 300 + j)) });
        } else this.balls.put({ ...at, sx: size * 0.8, color: 0xdfe9ff });
      }
      if (tree.stars) this.stars.put({ x, y: high * 1.1, z, sx: high * 0.2 * pop(this.step(ms, 1150 + tree.stars * each, 1450 + tree.stars * each)), ry: this.stage.still ? 0 : Math.sin(this.now / 700) * 0.5, color: 0xffe08a });
      const f = this.figures.get(tree.a);
      if (!f) return;
      f.show(ms > 500 * this.hurry);
      f.size = own ? 0.95 : 0.72;
      if (f.ring) f.ring.visible = false;
      f.put(x + high * 0.12, 0, z + high * 0.36 + 0.25, own ? Math.max(0, swing(ms - 1300, 3, 10)) * 0.2 : 0, null, this.now);
    });
    this.falls();
    this.floats.frame(this.now, this.stage.still);
    for (const m of this.all) m.done();
    const p = easeBoth(this.step(ms, 350, 1250));
    const rink = { minX: -1, maxX: w, minZ: -1.3, maxZ: d + 0.1, minY: 0, maxY: 0.7 };
    const wood = { minX: mid.x - wide, maxX: mid.x + wide, minZ: mid.z + 1 - back, maxZ: mid.z + 2.6, minY: 0, maxY: n === 1 ? 4.9 : 3.9 };
    const box = Object.fromEntries((Object.keys(rink) as Array<keyof typeof rink>).map((k) => [k, mix(rink[k], wood[k], p)])) as typeof rink;
    this.look(box, p > 0 && p < 1 ? 60 : 250, { yaw: YAW, pitch: mix(PITCH, 0.26, p) });
    if (ms < 1150 * this.hurry || this.done.has("heard")) return;
    this.done.add("heard");
    this.ear.playback(12, Math.max(60, (each * this.hurry * most) / 12));
  }

  dispose(): void {
    super.dispose();
    this.floats.dispose();
    forget(this.stage.scene);
  }
}

const maker: WorldMaker = { make: (kit) => new Skid(kit) };
export default maker;
