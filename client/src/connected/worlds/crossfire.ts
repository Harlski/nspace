/** Crossfire: a dark floor, and lines of light. The end is a long exposure: the own way, and what came close to it. */
import * as THREE from "three";
import { t as say } from "@nspace/i18n";
import type { Meters } from "../hallMeter.js";
import { A5, B5, D5, F5, F6 } from "./ear.js";
import { Beside } from "./beside.js";
import { Floats } from "./floats.js";
import { Many, chance, easeBoth, easeOut, flatPlane, forget, light, mix, part, pop, slab, fadeTexture, softTexture, swing, FIGURE, type Figure } from "./things.js";
import { WorldGame, nextTo, type Told, type WorldMaker } from "./world.js";
import type { Insets } from "./stage.js";
import { AFTER_MS, COLUMN, FALLING, LIVES, ROW, SAFE_MS, crosses, hitBy, lateFor, unpackBeams, type Beam } from "./shared/beams.js";
import { HOP_MS, type Dir, type Tile } from "./shared/hops.js";

type Hit = { a: string; kind: number; i: number; at: number };
/** `safe`: nothing hits them before that. */
type Life = { a: string; left: number; safe: number };
type View = Told & {
  side: number; beams: number[]; waves: number[]; of: number; hits: Hit[]; near: Array<{ a: string; at: number; late: number }>;
  lives: Life[]; /** Up to here the server has said who was hit. */ decided: number; /** The lives they began with, where that is not `LIVES`. */ full?: number; end?: End;
};
type End = { ways: Array<{ a: string; way: number[]; close: number[]; hits: number[] }> };

/** One color for each wave, so that a step is seen as well. */
const LIGHTS = [0x35d6ff, 0x9a86ff, 0xff63b5, 0xffb02e, 0x5dea96, 0xffffff] as const;
const FLASH_MS = 120;
const FADE_MS = 260;
const RIPPLE_MS = 900;
/** What getting away late is worth, and the knot at the end of a wave (`server/src/hall/crossfire.ts`). */
const LATE_POINTS = [0, 15, 30] as const;
const KNOT_POINTS = 50;
/** What a hit was is said for so long. */
const HIT_SAID_MS = 2000;
/** Whoever is out breaks up into light. */
const OUT_MS = 650;
/** So long is a line, in tiles. */
const FAR = 44;
const strip = (b: Pick<Beam, "kind" | "i">, side: number): { x: number; z: number; long: number; turn: number; from: Tile; to: Tile } => {
  const tiles: Tile[] = [];
  for (let x = 0; x < side; x++) for (let z = 0; z < side; z++) if (crosses(b, x, z)) tiles.push({ x, z });
  const a = tiles[0] ?? { x: 0, z: 0 };
  const c = tiles[tiles.length - 1] ?? a;
  return { x: (a.x + c.x) / 2, z: (a.z + c.z) / 2, long: Math.hypot(c.x - a.x, c.z - a.z) + 1, turn: b.kind === ROW ? 0 : b.kind === COLUMN ? Math.PI / 2 : b.kind === FALLING ? -Math.PI / 4 : Math.PI / 4, from: a, to: c };
};

class Crossfire extends WorldGame<View> {
  private readonly floor: Many;
  private readonly lines: Many;
  private readonly bars: Many;
  private readonly glow: Many;
  /** Lines that run through all of the dark, and fade far out. */
  private readonly far: Many;
  private readonly group = new THREE.Group();
  private readonly color = new THREE.Color();
  private readonly mixed = new THREE.Color();
  private readonly deep = new THREE.Color(0);
  private readonly floats: Floats;
  private readonly hearts = new Map<string, Hearts>();
  /** How high each tile is, for whoever stands on it. */
  private high: number[] = [];
  private readonly done = new Set<string>();
  private readonly sides = new Beside();
  private hitAt = 0;
  private beganAt = 0;
  /** An own hit that the server has not decided yet: when the beam was there. */
  private guess = -1e9;
  private nearAt = -1e9;
  private nearHow = 0;

  constructor(...args: ConstructorParameters<typeof WorldGame>) {
    super(...args);
    const { scene, sky } = this.stage;
    scene.add(this.group, new THREE.HemisphereLight(0xaebcff, 0x0a0c18, 1.7));
    const lamp = new THREE.DirectionalLight(0xcfe0ff, 1.6);
    lamp.position.set(-3, 9, 5);
    scene.add(lamp);
    sky.turn({ top: 0x0d1230, mid: 0x0a0d22, low: 0x04050d, stars: 0.5 }, true);
    this.floor = new Many(this.group, slab(0.955, 0.26, 0.045), new THREE.MeshLambertMaterial(), 81);
    this.lines = new Many(this.group, flatPlane(), light(), 200, { order: 1 });
    this.bars = new Many(this.group, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), light(null, 0.55), 80, { order: 7 });
    this.glow = new Many(this.group, flatPlane(), light(softTexture()), 400, { order: 2 });
    this.far = new Many(this.group, flatPlane(), light(fadeTexture()), 300, { order: 5 });
    this.floats = new Floats(scene);
  }

  protected begin(): void {
    this.done.clear();
    this.sides.clear();
    this.hitAt = 0;
    this.beganAt = this.now;
    this.guess = this.nearAt = -1e9;
    this.floats.clear();
    for (const h of this.hearts.values()) h.dispose();
    this.hearts.clear();
  }

  private get full(): number {
    return this.v.full ?? LIVES;
  }
  /** What is left of somebody. The own hits are there at once, and the server says the same a moment later. */
  private life(a: string): Life {
    const l = this.v.lives.find((k) => k.a === a) ?? { a, left: this.full, safe: 0 };
    return a === this.me && this.guess > this.v.decided ? { a, left: Math.max(0, l.left - 1), safe: Math.max(l.safe, this.guess + SAFE_MS) } : l;
  }
  /** Whoever watches has a row of buttons at the bottom, and still sees all of the floor. */
  protected insets(): Insets {
    const by = super.insets();
    return this.endedAt === null && (this.kit.watched || !this.life(this.me).left) ? { ...by, bottom: Math.max(by.bottom, 64) } : by;
  }

  /** After the last hit nobody goes on, also in the moment until the server has said so. */
  protected free(): boolean {
    return this.life(this.me).left > 0;
  }

  meters(): Meters {
    const { v, t } = this;
    const n = this.wave(t) + 1;
    const { left } = this.life(this.me);
    const hit = Math.max(this.guess, ...v.hits.filter((h) => h.a === this.me).map((h) => h.at));
    const { waves } = v;
    // The first two times it says what to do.
    const knot = waves.some((to, i) => i % 3 === 2 && waves[i - 2]! < 2 && t < to && unpackBeams(v.beams).some((b) => b.at === to && b.from + 200 < t));
    const bad = t >= hit && t < hit + HIT_SAID_MS;
    return {
      // With one life there is nothing to count: whoever is out is seen to be.
      lives: this.full > 1 ? { left, of: this.full } : undefined,
      stage: v.of ? say("hall.stage.waveOf", { n, of: v.of }) : say("hall.stage.wave", { n }),
      // How much of the wave is over. A phone has no room for it.
      ...(this.stage.tall || this.stage.h < 480 ? {} : { goal: { done: this.throughWave(t), of: 100 } }),
      hint: bad && left ? say("hall.lives", { n: left }) : !left ? say(v.of ? "hall.out" : "hall.hint.crossfire.out") : knot ? say("hall.hint.crossfire.knot") : null,
      ...(bad ? { tone: "bad" as const } : {}),
      // Who is still in it, and what decides if several are left.
      ...(v.of ? { people: this.ahead().map(({ a, left: n, points }) => ({ a, text: `${this.full > 1 ? "♥".repeat(n) : ""} ${points.toLocaleString()}`.trim() })) } : {}),
    };
  }
  /** From 0 to 100. */
  private throughWave(t: number): number {
    const { waves } = this.v;
    for (let i = waves.length - 3; i >= 0; i -= 3) if (waves[i + 1]! - 1400 <= t) return Math.round(100 * part(t, waves[i + 1]!, waves[i + 2]!));
    return 0;
  }
  /** Who is ahead: whoever has stayed longest, and then by points. */
  private ahead(): Array<Life & { points: number }> {
    const points = new Map(this.run.players.map((p) => [p.address, p.points]));
    const out = new Map(this.v.who.map((w) => [w.a, w.out ?? Infinity]));
    return this.run.players.map((p) => ({ ...this.life(p.address), points: points.get(p.address) ?? 0 })).sort((p, q) => {
      const [x, y] = [out.get(p.a) ?? 0, out.get(q.a) ?? 0];
      return x === y ? q.points - p.points : y > x ? 1 : -1;
    });
  }

  protected leads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = nextTo(from, dir);
    return this.stands(to.x, to.z) ? { ...to, ms: HOP_MS } : null;
  }
  protected stands(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.v.side && z < this.v.side;
  }
  /** Several on one tile, as in a knot. */
  protected beside(a: string): Tile {
    return this.sides.of(a);
  }
  protected hopped(): void {
    this.ear.air(2500, 2000, { a: 3, d: 35, g: 0.2 });
  }

  private wave(t: number): number {
    const { waves } = this.v;
    let n = 0;
    for (let i = 0; i < waves.length; i += 3) if (waves[i + 1]! - 1400 <= t) n = waves[i]!;
    return n;
  }
  private lightOf(at: number): number {
    const { waves } = this.v;
    let n = 0;
    for (let i = 0; i < waves.length; i += 3) if (waves[i + 1]! <= at) n = waves[i]!;
    return LIGHTS[n % LIGHTS.length]!;
  }

  private once(key: string): boolean {
    if (this.done.has(key)) return false;
    this.done.add(key);
    return true;
  }

  protected told(v: View, before: View | null): void {
    // What was long ago is not to be seen again: they come back, or jump in a recording.
    const fresh = (at: number): boolean => !!before && at > this.t - 1200;
    for (const h of v.hits) if (this.once(`h${h.a}:${h.at}`) && fresh(h.at)) this.struck(h.a, h.at);
    for (const { a, at, late } of v.near) if (this.once(`n${a}:${at}`) && fresh(at)) this.earned(a, LATE_POINTS[late] ?? 0);
  }

  private struck(a: string, at: number): void {
    const f = this.figures.get(a);
    if (!f) return;
    const { left } = this.life(a);
    f.look.white.value = 1;
    this.hearts.get(a)?.lose(this.now);
    this.bits.burst({ x: f.at.x, y: 0.5, z: f.at.z, n: left ? 18 : 40, color: [0xffffff, this.lightOf(at), 0xff5a6e], speed: 3.4, up: 3.6, size: 0.12, ms: 800, floor: 0 }, this.now);
    if (a !== this.me) return;
    this.hitAt = this.now;
    this.ear.muffle(240, 250);
    for (const [i, hz] of [493.9, 370, 246.9].entries()) this.ear.pluck(hz, { a: 12, d: left ? 700 : 1400, g: 0.09, in: i * (left ? 60 : 110) });
    this.ear.thud(82, { d: 320, g: 0.2 });
    if (left || this.run.mode === "together") setTimeout(() => this.ear.muffle(20_000, 500), 700);
  }
  /** What the last moment was worth, where they stand: so everybody finds out what it is good for. */
  private earned(a: string, points: number): void {
    const f = this.figures.get(a);
    if (!f || !points) return;
    const most = points >= LATE_POINTS[2];
    this.floats.say(`+${points}`, { x: f.at.x, y: 1, z: f.at.z, color: most ? "#ffd45e" : "#ffffff", size: a === this.me ? (most ? 0.62 : 0.5) : 0.32, ms: most ? 1150 : 950 }, this.now);
  }

  /** What beams do to the ear and to this player, at the moment they see it. */
  private strikes(beams: Beam[]): void {
    const { t } = this;
    const mid = (this.v.side - 1) / 2;
    const pan = (b: Beam): number => (b.kind === COLUMN ? ((b.i - mid) / mid) * 0.6 : 0);
    for (const b of beams) {
      const key = `${b.from}:${b.kind}`;
      if (t >= b.from && t < b.at && this.once(`l${key}`)) this.ear.swell(b.kind === ROW ? D5 : b.kind === COLUMN ? F5 : B5, Math.min(900, b.at - t), { g: b.kind === ROW ? 0.08 : 0.07, pan: pan(b) });
    }
    for (const at of new Set(beams.map((b) => b.at))) {
      if (t < at || t > at + 400) continue;
      if (this.once(`b${at}`)) {
        this.ear.air(700, 3500, { a: 15, d: 160, g: 0.5 });
        this.ear.thud(123, { d: 250, g: 0.2 });
      }
      if (!this.kit.watched && !this.done.has(`p${at}`)) this.passed(beams.filter((b) => b.at === at), at);
    }
  }

  /** How a beam went for this player, as soon as nothing they do can change it. The server decides by the same rule. */
  private passed(beams: Beam[], at: number): void {
    const hit = hitBy(this.track, beams, at) !== null;
    // Still in it: they can get out at the last moment.
    if (hit && this.t < at + AFTER_MS) return;
    this.once(`p${at}`);
    const life = this.life(this.me);
    if (this.mine?.out !== null || !life.left) return;
    if (hit) {
      if (at < life.safe) return;
      this.guess = at;
      this.once(`h${this.me}:${at}`);
      return this.struck(this.me, at);
    }
    const knot = this.v.waves.some((w, i) => i % 3 === 2 && w === at);
    const late = knot ? 0 : lateFor(this.track, beams, at);
    this.once(`n${this.me}:${at}`);
    if (!late && !knot) return;
    // Got away late: the later, the higher.
    this.nearAt = this.now;
    this.nearHow = knot ? 3 : late;
    const { x, z } = this.track.tile(this.t);
    if (knot) this.ear.chord({ g: 0.08 });
    this.ear.earn(late === 2 || knot ? F6 : A5, "bell", { g: 0.16, d: 320, in: 60 });
    this.earned(this.me, knot ? KNOT_POINTS : LATE_POINTS[late]);
    this.bits.burst({ x, y: 0.1, z, n: knot ? 26 : late * 7, color: [0xffd45e, this.lightOf(at)], speed: 1.6 + late, up: 1.8, size: 0.09, ms: 600, floor: 0 }, this.now);
  }

  protected draw(): void {
    const { v, t, now } = this;
    const ended = this.endedAt !== null;
    const beams = unpackBeams(v.beams);
    if (!ended) this.strikes(beams);
    const size = v.side;
    const n0 = this.wave(t);
    this.floor.clear();
    this.lines.clear();
    this.bars.clear();
    this.glow.clear();
    this.far.clear();
    // What lies below the floor glows in the color of the wave.
    this.color.setHex(LIGHTS[n0 % LIGHTS.length]!).multiplyScalar(0.16 + 0.05 * Math.sin(now / 1400));
    const dark = ended ? this.step(now - this.endedAt!, 500, 1200) : 0;
    this.deep.lerp(this.color, Math.min(1, this.dt / 700));
    this.glow.put({ x: (size - 1) / 2, y: -1.6, z: (size - 1) / 2, sx: size * 2.6, color: this.color.copy(this.deep).multiplyScalar(1 - dark) });
    const calm = v.waves.reduce((last, _, i) => (i % 3 === 2 && v.waves[i]! <= t ? v.waves[i]! : last), -1e9);
    // There while it is counted down: everybody has to find themselves first.
    const start = t > 0 ? 1 : part(now - this.beganAt, 100, 700);

    for (let x = 0; x < size; x++) {
      for (let z = 0; z < size; z++) {
        const far = Math.hypot(x - (size - 1) / 2, z - (size - 1) / 2);
        // They come up out of the dark, and a ripple goes over them when a wave is done.
        const up = this.stage.still ? 1 : easeOut(part(start * 1.5 - far * 0.09, 0, 0.6));
        const wave = (t - calm - 250) / RIPPLE_MS - far * 0.12;
        const ripple = wave > 0 && wave < 0.5 && !this.stage.still ? Math.sin(wave * 2 * Math.PI) : 0;
        this.color.setHex((x + z) & 1 ? 0x1c2338 : 0x222a42);
        let y = -(1 - up) * 2.4 + ripple * 0.13;
        for (const b of beams) {
          if (!crosses(b, x, z)) continue;
          const c = this.lightOf(b.at);
          if (t >= b.at && t < b.at + FLASH_MS + FADE_MS) {
            const p = 1 - part(t, b.at + FLASH_MS, b.at + FLASH_MS + FADE_MS);
            this.color.lerp(this.mixed.setHex(c), p * 0.95);
            y -= p * 0.09;
          } else if (t >= b.from && t < b.at) this.color.lerp(this.mixed.setHex(c), 0.05 + 0.07 * part(t, b.from, b.at));
        }
        if (ripple > 0) this.color.lerp(this.mixed.setHex(LIGHTS[n0 % LIGHTS.length]!), ripple * 0.3);
        if (dark) this.color.lerp(this.mixed.setHex(0x080a12), dark * 0.93);
        this.floor.put({ x, y, z, sx: Math.max(0.01, up), color: this.color });
        this.high[z * size + x] = up < 1 ? 0 : y;
      }
    }

    if (dark < 1) {
      // Many at once would be as bright before they strike as when they do.
      const many = beams.filter((b) => t >= b.from && t < b.at).length > 6 ? 0.5 : 1;
      // And when they strike, whoever stands between them has to be seen in the dark.
      const wash = beams.filter((b) => t >= b.at && t <= b.at + FLASH_MS + FADE_MS).length > 6 ? 0 : 0.16;
      for (const b of beams) {
        if (t < b.from || t > b.at + FLASH_MS + FADE_MS) continue;
        const s = strip(b, size);
        const c = this.lightOf(b.at);
        const wide = b.kind === ROW || b.kind === COLUMN ? 0.9 : 0.66;
        if (t < b.at) {
          const p = part(t, b.from, b.at);
          const shows = easeOut(part(t, b.from, b.from + 130)) * (1 - dark);
          // Where: all of it at once. When: it fills from one end to the other.
          this.lines.put({ x: s.x, y: 0.012, z: s.z, sx: s.long, sz: wide, ry: s.turn, color: this.color.setHex(c).multiplyScalar(0.05 * many * shows) });
          // The line itself comes from far away and goes on to nowhere.
          this.far.put({ x: s.x, y: 0.014, z: s.z, sx: FAR, sz: 0.06, ry: s.turn, color: this.color.setHex(c).multiplyScalar(0.6 * shows) });
          const q = p ** 1.15;
          const [ux, uz] = [(s.to.x - s.from.x) / Math.max(1, s.long - 1), (s.to.z - s.from.z) / Math.max(1, s.long - 1)];
          const tip = -0.5 + (s.long * q) / 2;
          this.lines.put({ x: s.from.x + ux * tip, y: 0.016, z: s.from.z + uz * tip, sx: s.long * q, sz: wide * 0.96, ry: s.turn, color: this.color.setHex(c).multiplyScalar(0.13 * many * shows) });
          const head = -0.5 + s.long * q;
          this.glow.put({ x: s.from.x + ux * head, y: 0.05, z: s.from.z + uz * head, sx: 1.3, ry: s.turn, color: this.color.setHex(c).multiplyScalar(0.5 * shows) });
        } else {
          const p = 1 - part(t, b.at + FLASH_MS, b.at + FLASH_MS + FADE_MS);
          const k = p * (1 - dark);
          // Low, so that it does not seem to touch whoever stands behind it.
          const high = 0.2 + 0.12 * k;
          this.bars.put({ x: s.x, y: 0, z: s.z, sx: s.long + 0.4, sy: high * k + 0.02, sz: wide * (0.35 + 0.65 * k), ry: s.turn, color: this.color.setHex(c).multiplyScalar(k) });
          this.far.put({ x: s.x, y: 0.12, z: s.z, sx: FAR, sz: 0.34, ry: s.turn, color: this.color.setHex(c).multiplyScalar(k) });
          this.far.put({ x: s.x, y: 0.13, z: s.z, sx: FAR, sz: 0.12, ry: s.turn, color: this.color.setHex(0xffffff).multiplyScalar(k) });
          if (wash) this.far.put({ x: s.x, y: 0.02, z: s.z, sx: FAR * 0.8, sz: 1.9, ry: s.turn, color: this.color.setHex(c).multiplyScalar(wash * k) });
        }
      }
    }
    // A ring that opens around whoever has just got away. In gold: a hit is white and red.
    const near = part(now, this.nearAt, this.nearAt + 420);
    const own = this.figures.get(this.me);
    if (near < 1 && own) this.glow.put({ x: own.at.x, y: 0.04, z: own.at.z, sx: mix(0.9, 1.6 + this.nearHow * 0.55, easeOut(near)), color: this.color.setHex(0xffc94a).multiplyScalar((1 - near) * 0.75) });

    // This player first, who stays in the middle.
    const there = v.who.filter((w) => ended || w.out === null).sort((p, q) => Number(q.a === this.me) - Number(p.a === this.me));
    this.sides.frame(there.flatMap(({ a }) => (this.tracks.has(a) ? [[a, (a === this.me ? this.track : this.tracks.get(a)!).tile(this.seenAt(a))] as const] : [])), this.dt);
    this.walkAll((_, on) => this.high[on.z * size + on.x] ?? 0);
    for (const [a, f] of this.figures) this.stateOf(f, a);
    this.floats.frame(now, this.stage.still);
    for (const m of [this.floor, this.lines, this.bars, this.glow, this.far]) m.done();
    if (!ended) this.look({ minX: -0.5, maxX: size - 0.5, minZ: -0.5, maxZ: size - 0.5, maxY: 0.8 }, this.t < 0 ? 0 : 200);
  }

  private stateOf(f: Figure, a: string): void {
    const w = this.v.who.find((k) => k.a === a);
    const t = this.seenAt(a);
    const { left, safe } = this.life(a);
    if (f.look.white.value > 0) f.look.white.value = Math.max(0, f.look.white.value - this.dt / 420);
    let shown = 1;
    if (this.endedAt === null) {
      // Out: they break up into light. At the end everybody is in the picture again.
      const gone = w && w.out !== null ? part(t, w.out + AFTER_MS, w.out + AFTER_MS + OUT_MS) : 0;
      f.size = FIGURE * (1 + 0.5 * easeOut(gone));
      f.look.white.value = Math.max(f.look.white.value, part(gone, 0, 0.4));
      shown = 1 - gone;
      // Safe: nothing hits them while they blink.
      if (left && t < safe && !this.waiting) shown = this.stage.still ? 0.5 : 0.3 + 0.7 * part(Math.cos(((safe - t) / 1000) * 8 * Math.PI), -0.2, 0.2);
      if (gone >= 1) f.show(false);
    }
    f.fade(shown);
    if (a === this.me && this.hitAt) f.spin = Math.sin((this.now - this.hitAt) / 60) * 0.25 * Math.max(0, swing(this.now - this.hitAt, 4, 0));
    let hearts = this.hearts.get(a);
    if (!hearts) this.hearts.set(a, (hearts = new Hearts(this.stage.scene, this.full)));
    // Over the head when one is lost, and in the beginning, so that everybody knows whose they are.
    const from = part(this.now - this.beganAt, 700, 950) * (1 - part(this.t, 2600, 2900));
    hearts.show(left, f.at.x, f.at.z, f.me ? 1.02 : 1.32, this.waiting || this.endedAt !== null || (w && w.out !== null && !shown) ? 0 : f.me ? from : 0, this.now);
  }

  protected endMs(): number {
    return 3000;
  }

  /** As if the camera had been open all the time. */
  protected finale(end: End | undefined, ms: number): void {
    const size = this.v.side;
    const over = easeBoth(this.step(ms, 450, 1500));
    this.look({ minX: -0.7, maxX: size - 0.3, minZ: -0.7, maxZ: size - 0.3, maxY: 0.1 }, 220, { pitch: mix(0.94, 1.45, over), yaw: mix(0.26, 0, over) });
    if (!end) return;
    const shown = this.step(ms, 700, 2900);
    const mine = end.ways.find((w) => w.a === this.me) ?? end.ways[0];
    const last = Math.max(1, ...(mine?.way ?? []).filter((_, i) => i % 3 === 2), ...(mine?.close ?? []).filter((_, i) => i % 4 === 3));
    const until = shown * last;
    this.lines.clear();
    this.glow.clear();
    this.far.clear();
    const { close = [], way = [] } = mine ?? {};
    // Many beams lie on the same lines. Together they are light, and not one white area.
    const dim = Math.min(1, 40 / (close.length / 4));
    for (let i = 0; i + 3 < close.length; i += 4) {
      const [kind, k, off, at] = [close[i]!, close[i + 1]!, close[i + 2]!, close[i + 3]!];
      if (at > until) break;
      const fresh = 1 - part(until - at, 0, last * 0.06);
      const s = strip({ kind, i: k }, size);
      const c = LIGHTS[Math.floor(chance(at) * 3 + (at / last) * 3) % LIGHTS.length]!;
      const strength = ((off === 0 ? 0.5 : 0.2) + fresh * 0.8) * dim;
      this.far.put({ x: s.x, y: 0.03 + i * 0.0001, z: s.z, sx: FAR * 1.2, sz: off === 0 ? 0.13 : 0.07, ry: s.turn, color: this.color.setHex(c).multiplyScalar(strength) });
      this.far.put({ x: s.x, y: 0.028, z: s.z, sx: FAR, sz: 0.9, ry: s.turn, color: this.color.setHex(c).multiplyScalar(strength * 0.07) });
    }
    for (const other of end.ways) if (other !== mine) this.trail(other.way, until, 0x7f8fb8, 0.35);
    this.trail(way, until, 0xffffff, 1);
    // Where a life was lost.
    for (const at of mine?.hits ?? []) {
      if (at > until) continue;
      let i = 0;
      while (i + 5 < way.length && way[i + 5]! <= at) i += 3;
      const [x = 0, z = 0] = way.slice(i);
      const fresh = 1 - part(until - at, 0, last * 0.05);
      this.glow.put({ x, y: 0.07, z, sx: 1.15 + fresh, color: this.color.setHex(0xff3a55).multiplyScalar(0.9) });
    }
    for (const m of [this.lines, this.glow, this.far]) m.done();
    if (this.endedAt !== null && ms > 700 * this.hurry && !this.done.has("play") && this.once("play")) this.ear.muffle(20_000, 200), this.ear.playback(12, (2100 * this.hurry) / 12);
  }

  private trail(way: number[], until: number, color: number, strength: number): void {
    const n = way.length / 3;
    for (let i = 0; i < n; i++) {
      const [x, z, at] = [way[3 * i]!, way[3 * i + 1]!, way[3 * i + 2]!];
      if (at > until) break;
      this.glow.put({ x, y: 0.06, z, sx: strength === 1 ? 0.42 : 0.24, color: this.color.setHex(color).multiplyScalar(0.5 * strength) });
      if (!i) continue;
      const [px, pz] = [way[3 * i - 3]!, way[3 * i - 2]!];
      const long = Math.hypot(x - px, z - pz);
      if (!long || long > 3) continue;
      this.lines.put({ x: (x + px) / 2, y: 0.05, z: (z + pz) / 2, sx: long + 0.05, sz: 0.05 * strength + 0.02, ry: Math.atan2(-(z - pz), x - px), color: this.color.setHex(color).multiplyScalar(strength) });
    }
  }

  dispose(): void {
    super.dispose();
    this.floats.dispose();
    for (const h of this.hearts.values()) h.dispose();
    forget(this.stage.scene);
  }
}

const HEARTS_MS = 1700;
/** The lives of one player, over their head. */
class Hearts {
  private readonly canvas = document.createElement("canvas");
  private readonly map = new THREE.CanvasTexture(this.canvas);
  private readonly sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, depthTest: false, toneMapped: false, fog: false }));
  private drawn = -1;
  private lostAt = -1e9;

  constructor(parent: THREE.Object3D, private readonly of: number) {
    [this.canvas.width, this.canvas.height] = [64 * of, 64];
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.sprite.center.set(0.5, 0);
    this.sprite.renderOrder = 10;
    parent.add(this.sprite);
  }
  lose(now: number): void {
    this.lostAt = now;
  }
  /** `also`: how much of them is to be seen when none was lost. */
  show(left: number, x: number, z: number, y: number, also: number, now: number): void {
    const since = now - this.lostAt;
    const seen = Math.max(also, since < HEARTS_MS ? 1 - part(since, HEARTS_MS - 300, HEARTS_MS) : 0);
    this.sprite.visible = seen > 0;
    if (!seen) return;
    if (left !== this.drawn) this.draw((this.drawn = left));
    const size = 0.4 * (since < HEARTS_MS ? 1 + 0.5 * (1 - pop(part(since, 0, 380))) : 1);
    this.sprite.scale.set(size * this.of, size, 1);
    this.sprite.position.set(x, y, z);
    this.sprite.material.opacity = seen;
  }
  private draw(left: number): void {
    const g = this.canvas.getContext("2d");
    if (!g) return;
    g.resetTransform();
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let i = 0; i < this.of; i++) {
      g.setTransform(2.4, 0, 0, 2.4, 64 * i + 3.2, 3.2);
      g.beginPath();
      g.moveTo(12, 20.5);
      g.lineTo(4.3, 13);
      g.bezierCurveTo(-0.6, 8.2, 6.6, 1, 11.4, 5.9);
      g.lineTo(12, 6.5);
      g.lineTo(12.6, 5.9);
      g.bezierCurveTo(17.4, 1, 24.6, 8.2, 19.7, 13);
      g.closePath();
      g.fillStyle = i < left ? "#ff5a6e" : "rgba(8, 10, 24, .7)";
      g.strokeStyle = i < left ? "#ffffff" : "rgba(255, 255, 255, .6)";
      g.lineWidth = 1.8;
      g.fill();
      g.stroke();
    }
    this.map.needsUpdate = true;
  }
  dispose(): void {
    this.sprite.removeFromParent();
    this.sprite.material.dispose();
    this.map.dispose();
  }
}

const maker: WorldMaker = { make: (kit) => new Crossfire(kit) };
export default maker;
