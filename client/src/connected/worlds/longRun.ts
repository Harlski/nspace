/** The Long Run: a road through the sky, and another hour of the day behind every island. At the end the whole way winds up into a tower. */
import * as THREE from "three";
import { t as say } from "@nspace/i18n";
import type { Meters } from "../hallMeter.js";
import { A5, B5, D5, E5, F5, type Held } from "./ear.js";
import type { SkyLook } from "./stage.js";
import { FIGURE, Many, chance, clamp, easeBoth, easeIn, easeOut, flatPlane, light, mix, part, pop, slab, softTexture, swing, type Figure } from "./things.js";
import { WorldGame, type Told, type WorldMaker } from "./world.js";
import { WAYS, isDir, keyOf, turned, type Dir, type Hop, type Tile } from "./shared/hops.js";
import { BLINKS, CRACKED, ISLAND, REGROWS_MS, SHAKES_MS, STEP_MS, blinkLeft, carried, holdsMs, leads, unpackRoad, type RoadTile } from "./shared/road.js";

type End = { road: number[]; islands: number[]; flags: Array<{ a: string; x: number; z: number; far: number }>; lights: number[] };
type View = Told & {
  road: number[]; lights: number[]; gone: number; reached: number; sky: number; isles: number; far: Record<string, number>;
  /** `kind`: the tile that let them fall. */
  fell: Array<Tile & { a: string; at: number; kind: number }>;
  /** The end of the road stood still the last time. `light`: which one did that, -1 for an island. */
  held: { from: number; until: number; light: number } | null;
  /** Where the islands are, in tiles along the road. It begins at 0. */
  marks: number[];
  best: number; ends: number; end?: End;
};
type Shown = RoadTile & { born: number; hour: number; dips: number };

/** The hours of a day, and what the road is made of then. `ink`: words that can be read on that sky. */
const HOURS: ReadonlyArray<SkyLook & { ink: "light" | "dark"; road: readonly [number, number]; cloud: number }> = [
  { top: 0x6f86de, mid: 0xffd0b0, low: 0xf4a6b6, ink: "dark", road: [0xfff3e4, 0xffdfc9], cloud: 0xffe9e0 },
  { top: 0x3f9ff0, mid: 0xc9efff, low: 0x8fd4f7, ink: "dark", road: [0xffffff, 0xcfe0ee], cloud: 0xffffff },
  { top: 0x5b7bd0, mid: 0xffdc93, low: 0xf3a65a, ink: "dark", road: [0xffeecb, 0xffd999], cloud: 0xfff0cf },
  { top: 0x40307f, mid: 0xff8d93, low: 0xa9477f, ink: "light", road: [0xffd6e4, 0xf2b3cf], cloud: 0xffb8c4 },
  { top: 0x0c1246, mid: 0x2b3a8c, low: 0x131c52, stars: 0.9, ink: "light", road: [0xb9c6ff, 0x96a6f2], cloud: 0x6f82d8 },
];
const GRASS = [0x8fdc7a, 0x7ccd6c] as const;
/** So far ahead of them the road builds itself. */
const SEEN = 12;
const RISE_MS = 460;
/** Whoever turns so soon after a step was running, and means the corner that comes now. */
const EARLY_MS = 220;
/** And whoever presses so late still gets around it. */
const LATE_MS = 120;
/** A tap so many tiles beside the road still means the road. A button that is held has to stay closer to it. */
const NEAR = 1.5;
const LEADS = 1.1;
/** The tower: tiles from its middle, and how much higher it gets with every tile. */
const ROUND = 5.4;
const RISE = 0.15;
/** A road that is longer than this makes it wider as well, and its turns lie closer. However far they got, it is a tower and never a thread. */
const SLIM = 158;
/** For a road of so many rows. `wide`: times `ROUND`. `rise`: with every row. */
export function towerOf(rows: number): { wide: number; rise: number } {
  const wide = Math.max(1, Math.cbrt(rows / SLIM));
  return { wide, rise: rows > SLIM ? (RISE * SLIM * wide) / rows : RISE };
}
/** Tiles behind them that are always in the picture. */
const BEHIND = 1.6;
const CLOUDS = 26;

class LongRun extends WorldGame<View> {
  private readonly tiles = new Map<string, Shown>();
  private readonly slabs: Many;
  private readonly glass: Many;
  private readonly cracks: Many;
  private readonly orbs: Many;
  private readonly glow: Many;
  private readonly trees: Many;
  private readonly clouds: Many;
  private readonly poles: Many;
  private readonly color = new THREE.Color();
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.1);
  private first = 0;
  private hour = 0;
  /** Where islands begin, the nearest first. */
  private islands: number[] = [];
  /** Islands that had let go before this page heard of the run. */
  private missed = 0;
  private readonly got = new Map<number, number>();
  private falls: number | null = null;
  /** The tile that did not hold. */
  private under = 0;
  /** Where a tap leads. The way there is looked for again after every step, so it follows the road while that is still being built. */
  private goal: Tile | null = null;
  /** The button of the mouse is held here, and the way follows it. */
  private lead: { x: number; y: number } | null = null;
  protected readonly corners = true;
  private steps = 0;
  private rumble: Held | null = null;
  private beaten = false;
  /** The run has been heard again. */
  private played = false;
  private spun = 0;
  private spin = 0;
  /** The tower of this run: how much wider than usual, how much it rises with every tile, and the row it stands on. */
  private tower = { wide: 1, rise: RISE, z: 0 };

  constructor(...args: ConstructorParameters<typeof WorldGame>) {
    super(...args);
    // Whoever pulls here wants to run.
    this.steer.swipe = 0;
    // A step takes longer than a quick press. None of them may get lost: the next one would lead off the road.
    Object.assign(this.steer, { ahead: 6, keeps: 800 });
    const { scene } = this.stage;
    this.sun.position.set(-4, 9, 6);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8fb8, 1.9), this.sun);
    this.slabs = new Many(scene, slab(0.95, 0.42, 0.07), new THREE.MeshLambertMaterial(), 1400);
    this.glass = new Many(scene, slab(0.9, 0.2, 0.07), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.72 }), 60, { order: 1 });
    this.cracks = new Many(scene, flatPlane().translate(0, 0.006, 0), new THREE.MeshBasicMaterial({ map: crackTexture(), transparent: true, depthWrite: false, opacity: 0.75 }), 400, { order: 1 });
    this.orbs = new Many(scene, new THREE.SphereGeometry(0.13, 20, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), 80, { order: 5 });
    this.glow = new Many(scene, flatPlane(), light(softTexture()), 160, { order: 4 });
    this.trees = new Many(scene, new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshLambertMaterial({ flatShading: true }), 80);
    this.poles = new Many(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0), new THREE.MeshLambertMaterial(), 80);
    this.clouds = new Many(scene, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softTexture(), transparent: true, dithering: true, depthWrite: false, opacity: 0.5, fog: false }), CLOUDS, { order: -5 });
  }

  get ink(): "light" | "dark" {
    return this.hourAt(this.hour).ink;
  }

  protected begin(): void {
    this.tiles.clear();
    this.got.clear();
    this.islands = [];
    this.falls = this.goal = this.lead = null;
    this.steps = 0;
    this.beaten = this.played = false;
    this.spun = this.spin = 0;
    this.rumble = null;
    // Another hour each time.
    this.first = Math.floor(chance(this.v.sky) * HOURS.length);
    this.hour = this.passed(this.v);
    this.stage.sky.turn(this.hourAt(this.hour), true);
    for (const f of this.figures.values()) Object.assign(f, { lift: 0, size: FIGURE });
    this.keep(this.v, true);
    this.camera(0);
  }
  /** The islands behind this player, or whoever is watched. */
  private passed(v: View): number {
    const far = v.far[this.me || (this.run.players[0]?.address ?? "")] ?? 0;
    return v.marks.filter((o) => o > 0 && o <= far).length;
  }
  private hourAt(n: number): (typeof HOURS)[number] {
    return HOURS[(this.first + n) % HOURS.length]!;
  }

  private keep(v: View, atOnce = false): void {
    const now = new Set<string>();
    const road = unpackRoad(v.road);
    for (const k of road) if (k.kind === ISLAND && !this.islands.some((z) => Math.abs(z - k.z) < 5)) this.islands.push(k.z);
    if (atOnce) this.missed = v.isles - this.islands.length;
    for (const k of road) {
      const key = keyOf(k.x, k.z);
      now.add(key);
      const old = this.tiles.get(key);
      if (old) {
        // Only a cracked one is known here first. Others can be saved by a light, and with others a cracked one grows again.
        const fell = old.falls;
        old.falls = k.falls || (k.kind === CRACKED && this.t < fell + REGROWS_MS * 0.9 ? fell : 0);
        if (fell && !old.falls && fell < this.t) Object.assign(old, { born: this.now, dips: -1e9 });
        continue;
      }
      this.tiles.set(key, { ...k, born: atOnce && k.z > -SEEN ? -1e9 : 0, hour: this.missed + this.islands.filter((z) => k.z < z - 4).length, dips: -1e9 });
    }
    for (const [key, k] of this.tiles) if (!now.has(key) && (!k.falls || k.falls < this.t - 1500)) this.tiles.delete(key);
  }

  protected told(v: View, before: View | null): void {
    this.keep(v);
    if (!before) return;
    if (this.passed(v) !== this.hour) this.morning(this.passed(v));
    for (let i = 0; i < v.lights.length; i += 4) {
      const [id, x, z, by] = [v.lights[i]!, v.lights[i + 1]!, v.lights[i + 2]!, v.lights[i + 3]!];
      if (by < 0 || this.got.has(id)) continue;
      this.got.set(id, this.now);
      this.bits.burst({ x, y: 0.7, z, n: 14, color: [0xfff3c4, 0xffd45e], speed: 1.6, up: 2.4, ms: 700, size: 0.09 }, this.now);
      if (this.mineIs(by)) this.ear.earn(B5, "bell", { g: 0.22 });
    }
    for (const f of v.fell) if (f.a !== this.me && !before.fell.some((k) => k.a === f.a && k.at === f.at)) this.ear.glide(520, 180, { g: 0.03, d: 500 });
    const far = v.far[this.me] ?? 0;
    if (!this.beaten && v.best > 5 && far > v.best && this.run.mode === "alone") {
      // Further than ever. It is said once, and nothing stops for it.
      this.beaten = true;
      const { x, z } = this.track.last;
      this.bits.burst({ x, y: 0.2, z, n: 30, color: [0xffffff, 0xffe08a, 0xff9fb2], speed: 2.6, up: 4.4, ms: 1000, size: 0.12 }, this.now);
      this.ear.chord({ g: 0.07 });
    }
  }
  protected get together(): boolean {
    return this.run.mode === "together";
  }
  private mineIs(i: number): boolean {
    return this.run.players[i]?.me ?? false;
  }

  /** An island: time to breathe, and another sky. */
  private morning(n: number): void {
    if (n > this.hour) this.ear.chord({ g: 0.09 });
    this.hour = n;
    this.stage.sky.turn(this.hourAt(n));
  }

  protected leads(from: Tile, dir: Dir, at: number): (Tile & { ms: number }) | null {
    if (this.falls !== null) return null;
    const over = (a: Tile, d: Dir, t: number): (Tile & { ms: number }) | null => leads((x, z) => this.tiles.get(keyOf(x, z)), a, WAYS[d]!, t);
    const to = over(from, dir, at);
    if (!to || to.ms <= STEP_MS) return to;
    const { hops, last, landsAt } = this.track;
    const before = hops[hops.length - 2];
    if (!before || from.x !== last.x || from.z !== last.z || at - landsAt > EARLY_MS) return to;
    const on = WAYS.findIndex((w) => w.x === Math.sign(last.x - before.x) && w.z === Math.sign(last.z - before.z));
    if (!isDir(on)) return to;
    if (on === dir) {
      // A corner, and there is more road across a gap: whoever only still holds the old key has a moment to turn.
      const corner = ([1, 3] as const).some((by) => over(from, turned(dir, by), at)?.ms === STEP_MS);
      return corner && !this.goal && this.t - landsAt < LATE_MS && this.steer.peek(performance.now()) !== dir ? null : to;
    }
    if (on % 2 === dir % 2) return to;
    // Pressed a moment before the corner, and there is road across the gap: they mean the corner, not the jump.
    const next = over(from, on, at);
    return next?.ms === STEP_MS && over(next, dir, at + STEP_MS)?.ms === STEP_MS ? null : to;
  }
  /** Whoever plays sees themself in front. The others are a little aside when they share a tile. */
  protected beside(a: string): Tile {
    if (a === this.me) return { x: 0, z: 0 };
    const i = this.run.players.findIndex((p) => p.address === a);
    return { x: (i % 2 ? 1 : -1) * (0.2 + 0.05 * (i >> 1)), z: -0.16 };
  }
  protected stands(x: number, z: number): boolean {
    const k = this.tiles.get(keyOf(x, z));
    return !!k && !(k.falls && k.falls < this.t);
  }
  protected hopped(hop: Hop): void {
    this.steps++;
    const k = this.tiles.get(keyOf(hop.x, hop.z));
    if (!k) return;
    this.ear.wood(this.steps % 4 ? D5 : A5, { g: hop.ms > 200 ? 0.11 : 0.08, in: hop.ms });
    if (k.kind !== CRACKED || k.falls) return;
    // The server says the same in a moment.
    k.falls = Math.round(hop.at + hop.ms + holdsMs(this.together));
    this.ear.wood(F5, { g: 0.2, in: hop.ms + 70 });
    this.ear.wood(E5, { g: 0.2, in: hop.ms + 190 });
  }

  /* ---------------- where a tap leads ---------------- */

  protected tapped(on: Tile, x: number, y: number): void {
    this.lead = this.steer.pressed ? { x, y } : null;
    // Led over the sky for a moment: it goes on to where they pointed before.
    this.head(on, !this.steer.led);
  }
  private head(on: Tile, said = false): boolean {
    const found = this.wayAlong(on, said ? NEAR : LEADS);
    if (found) {
      const was = this.goal && this.aimed;
      this.goal = { x: on.x, z: on.z };
      this.way = found.way;
      this.aimed = found.to;
      if (said || was?.x !== found.to.x || was.z !== found.to.z) this.mark(found.to);
    } else if (said) {
      this.goal = null;
      this.mark({ x: Math.round(on.x), z: Math.round(on.z) }, false);
    }
    return found !== null;
  }
  private aimed: Tile | null = null;

  /** A key says something else, and then the tap does not count any more. */
  private follow(): void {
    if (!this.goal) return;
    if (this.steer.holds.length || this.falls !== null) {
      this.goal = this.lead = null;
      this.way = [];
      return;
    }
    if (!this.steer.pressed) this.lead = null;
    const under = this.lead && this.stage.ground(this.lead.x, this.lead.y);
    if (under && this.head(under)) return;
    this.way = this.wayAlong(this.goal)?.way ?? [];
    if (!this.way.length && this.t >= this.track.landsAt) this.goal = null;
  }

  /** Along the road to the tile that is the closest one to this point. Around what is dangerous, unless that is what they point at. */
  private wayAlong(on: Tile, near = NEAR): { to: Tile; way: Dir[] } | null {
    type Step = Tile & { cost: number; ms: number; dir: Dir; before: Step | null };
    const { last } = this.track;
    const open: Step[] = [{ x: last.x, z: last.z, cost: 0, ms: 0, dir: 0, before: null }];
    const done = new Map<string, Step>();
    while (open.length) {
      const at = open.splice(open.reduce((best, s, i) => (s.cost < open[best]!.cost ? i : best), 0), 1)[0]!;
      const key = keyOf(at.x, at.z);
      if (done.has(key)) continue;
      done.set(key, at);
      for (const dir of [0, 1, 2, 3] as const) {
        for (const far of [1, 2]) {
          const k = this.tiles.get(keyOf(at.x + WAYS[dir]!.x * far, at.z + WAYS[dir]!.z * far));
          const ms = at.ms + far * 130;
          if (!k || (k.falls && k.falls < this.t + ms + 60)) continue;
          open.push({ x: k.x, z: k.z, ms, dir, before: at, cost: at.cost + far + (k.kind === CRACKED || k.kind === BLINKS ? 2.5 : 0) + (k.falls ? 1 : 0) });
          break;
        }
      }
    }
    const off = (s: Step): number => Math.hypot(s.x - on.x, s.z - on.z) + s.cost / 1000;
    const to = [...done.values()].reduce((a, b) => (off(b) < off(a) ? b : a));
    // Into the sky beside the road: that is not a way. Whoever leads has to look where the road goes.
    if (Math.hypot(to.x - on.x, to.z - on.z) > near) return null;
    const way: Dir[] = [];
    for (let s: Step | null = to; s?.before; s = s.before) way.unshift(s.dir);
    return way.length ? { to: { x: to.x, z: to.z }, way } : null;
  }

  /* ---------------- what is counted, and what goes on ---------------- */

  meters(): Meters {
    const { v } = this;
    const me = this.me || (this.run.players[0]?.address ?? "");
    const far = v.far[me] ?? 0;
    const n = Math.max(1, v.marks.filter((o) => o <= far).length);
    const [from, to] = [v.marks[n - 1]!, v.marks[n] ?? far + 13];
    const left = Math.max(0, Math.ceil((v.ends - Math.max(0, this.t)) / 1000));
    return {
      // On a narrow screen the seconds are more important.
      stage: this.stage.tall && v.ends ? undefined : say("hall.stage.island", { n }),
      goal: { done: Math.max(0, far - from), of: Math.max(13, to - from) },
      grows: true,
      ...(v.ends ? { store: { icon: "clock" as const, n: left, low: left <= 10, label: say("hall.hint.slide.seconds", { n: left }) } } : {}),
      ...this.hint(me),
    };
  }
  private hint(me: string): Pick<Meters, "hint" | "tone"> {
    const { v } = this;
    const t = this.seenAt(me);
    const text = (key: string, tone?: "good" | "bad"): Pick<Meters, "hint" | "tone"> => ({ hint: say(`hall.hint.long-run.${key}`), tone });
    const told = v.fell.filter((k) => k.a === me).at(-1);
    const mine = !this.kit.watched && this.falls !== null;
    const w = v.who.find((k) => k.a === me);
    if (mine || (told && t >= told.at && (w?.out !== null || t < w.down))) {
      const kind = mine ? this.under : told!.kind;
      return text(kind === CRACKED ? "cracked" : kind === BLINKS ? "blinks" : "gone", "bad");
    }
    if (told && w && t < w.down + 1800) return text("back", "good");
    const far = v.far[me] ?? 0;
    // With others somebody else may be on the island already, or have taken the light.
    const by = v.held && v.held.light >= 0 ? v.lights[v.lights.findIndex((id, i) => i % 4 === 0 && id === v.held!.light) + 3] : undefined;
    if (v.held && t >= v.held.from && t < v.held.from + 2000 && (v.held.light >= 0 ? by === undefined || this.run.players[by]?.address === me : far >= (v.marks[v.reached] ?? 0))) return text(v.held.light < 0 ? "island" : "light", "good");
    // Whoever rests on an island hears when it goes on.
    if (v.held && v.held.light < 0 && t >= v.held.until && t < v.held.until + 2500 && this.tiles.get(keyOf(this.track.last.x, this.track.last.z))?.kind === ISLAND) return text("goes", "bad");
    if (this.together && t < 5000) return text("race");
    if (t > 5000 && far < 3) return text("start");
    if (!this.together && v.best > 5 && far > v.best && far < v.best + 12) return text("best", "good");
    // Whoever runs knows what it is about.
    return { hint: far > 3 ? "" : null };
  }
  /** With others there is an end. */
  timeLeft(): number | null {
    return this.v.ends && this.t >= 0 ? 1 - this.t / this.v.ends : null;
  }

  /* ---------------- the picture ---------------- */

  protected draw(): void {
    const { t, now, v } = this;
    if (this.endedAt !== null) return;
    for (const m of [this.slabs, this.glass, this.cracks, this.orbs, this.glow, this.trees, this.poles]) m.clear();
    const me = this.track.tile(t);
    if (!this.kit.watched) this.follow();
    this.edge = Math.max(-1e9, ...[...this.tiles.values()].filter((k) => !k.falls).map((k) => k.z));
    this.lit.clear();
    for (let i = 0; i < v.lights.length; i += 4) {
      const [id, x, z] = [v.lights[i]!, v.lights[i + 1]!, v.lights[i + 2]!];
      const k = this.tiles.get(keyOf(x, z));
      if (this.got.has(id) || !k?.born || (k.falls && k.falls < t)) continue;
      this.lit.add(keyOf(x, z));
      const y = 0.62 + (this.stage.still ? 0 : Math.sin(now / 420 + id) * 0.07);
      this.orbs.put({ x, y, z, sx: 1.55, color: 0xffe28a });
      this.glow.put({ x, y: 0.02, z, sx: 1.6, color: this.color.setHex(0xffc94d).multiplyScalar(0.16) });
    }
    for (const k of this.tiles.values()) this.tile(k, me.z);
    this.decorate();
    this.sky();
    this.walkAll();
    for (const [a, f] of this.figures) this.falling(a, f);
    for (const [a, track] of this.tracks) {
      const pose = (a === this.me ? this.track : track).pose(this.seenAt(a));
      const k = pose.p >= 1 ? this.tiles.get(keyOf(pose.to.x, pose.to.z)) : undefined;
      if (k && pose.to.at > k.dips) k.dips = pose.to.at + pose.to.ms;
    }
    for (const m of [this.slabs, this.glass, this.cracks, this.orbs, this.glow, this.trees, this.poles]) m.done();
    this.camera(240);
    this.sound();
  }

  /** The row where the road ends now. */
  private edge = 0;
  /** Tiles with a light. They have its color, which the road gets as well when it is held. */
  private readonly lit = new Set<string>();
  /** The end of the road stands still: light runs back to it, and stays there as long as it does. */
  private saved(k: Shown): number {
    const { held } = this.v;
    if (!held || this.t > held.until + 300 || k.falls) return 0;
    const from = this.track.last.z;
    const p = part(this.t, held.from + Math.max(0, k.z - from) * 45, held.from + Math.max(0, k.z - from) * 45 + 160);
    const wave = k.z >= from - 1 ? p * Math.exp(-Math.max(0, this.t - held.from - 700) / 300) : 0;
    const stays = part(this.t, held.from + 300, held.from + 600) * clamp(1 - (this.edge - k.z) / 3.5) * (1 - part(this.t, held.until, held.until + 300));
    return Math.max(wave * 0.8, stays);
  }

  private tile(k: Shown, from: number): void {
    const { t, now } = this;
    if (!k.born) {
      if (from - k.z > SEEN) return;
      k.born = this.rests ? -1e9 : now + Math.abs(k.x) * 25;
    }
    const up = this.stage.still ? 1 : part(now, k.born, k.born + RISE_MS);
    if (up <= 0) return;
    let { x, z } = k;
    let y = -(1 - pop(up)) * 3.2;
    let [rx, rz] = [0, 0];
    const dip = t - k.dips;
    if (dip >= 0 && dip < 400) y -= Math.max(0, Math.sin(part(dip, 0, 240) * Math.PI)) * 0.07;
    const [a, b] = k.kind === ISLAND ? GRASS : this.hourAt(k.hour).road;
    this.color.setHex((k.x + k.z) & 1 ? a! : b!);
    if (k.falls) {
      const left = k.falls - t;
      if (left > 0) {
        // It shakes, harder and harder.
        const p = 1 - clamp(left / SHAKES_MS);
        const by = (this.stage.still ? 0 : 0.03 + 0.05 * p) * Math.min(1, p * 4);
        x += Math.sin(now / 17 + k.x * 9) * by;
        rz = Math.sin(now / 21 + k.z * 7) * by * 1.2;
        this.color.lerp(TIRED, Math.min(1, p * 6) * (0.45 + 0.45 * p));
      } else {
        const s = -left / 1000;
        if (s > 1.3) return;
        y -= 9 * s * s;
        rx = s * (chance(k.x * 7 + k.z) - 0.5) * 5;
        rz = s * (chance(k.x + k.z * 3) - 0.5) * 5;
        this.color.lerp(TIRED, 0.65);
      }
    }
    const gold = Math.max(this.saved(k), this.lit.has(keyOf(k.x, k.z)) ? 0.8 : 0);
    if (gold > 0) this.color.lerp(SAVED, gold * 0.85);
    if (k.kind === BLINKS && !(k.falls && k.falls <= t)) {
      const left = blinkLeft(k.turn, t);
      const size = left > 0 ? Math.min(1, 0.4 + left / 260) : left > -330 ? 0.35 * (1 + left / 330) : 0;
      if (left > 0 && left < 520) x += Math.sin(now / 16) * 0.035;
      this.glow.put({ x: k.x, y: y - 0.1, z: k.z, sx: 1.15, color: this.color.setHex(0x9fe8ff).multiplyScalar(left > 0 ? 0.22 : 0.09) });
      if (size > 0) this.glass.put({ x, y, z, sx: size, sy: 1, color: left > 0 && left < 520 ? 0xbfe6f7 : 0xe4fbff });
      return;
    }
    this.slabs.put({ x, y, z, sx: Math.min(1, 0.4 + up * 0.6), rx, rz, color: this.color });
    if (k.kind === CRACKED && up === 1) this.cracks.put({ x, y, z, sx: 0.86, rx, rz, ry: Math.floor(chance(k.x * 3 + k.z) * 4) * (Math.PI / 2) });
  }

  /** A tree and a lamp on every island, out of the way. */
  private decorate(): void {
    this.islands.forEach((z, n) => {
      const row = [-1, 0, 1].flatMap((dx) => [...this.tiles.values()].filter((k) => k.kind === ISLAND && k.z === z - 2 && Math.abs(k.x) <= 4 + dx * 0)).slice(0, 3);
      const k = row[0];
      if (!k?.born || (k.falls && k.falls < this.t)) return;
      const up = pop(part(this.now, k.born, k.born + RISE_MS));
      const [lo, hi] = [Math.min(...row.map((r) => r.x)), Math.max(...row.map((r) => r.x))];
      this.garden(lo - 0.72, hi + 0.72, z - 2, -(1 - up) * 3, n + this.missed < this.v.reached);
    });
  }
  private garden(left: number, right: number, z: number, y: number, on: boolean): void {
    const sway = this.stage.still ? 0 : Math.sin(this.now / 900 + z) * 0.04;
    this.poles.put({ x: left, y: y - 0.3, z, sx: 0.16, sy: 0.75, sz: 0.16, color: 0xa9745a });
    this.trees.put({ x: left + sway, y: y + 0.85, z, sx: 1.05, sy: 1.15, sz: 1.05, color: 0x57bd6a });
    this.trees.put({ x: left + 0.14 + sway * 1.6, y: y + 1.38, z: z + 0.05, sx: 0.66, color: 0x74d07d });
    this.poles.put({ x: right, y: y - 0.3, z, sx: 0.09, sy: 1.35, sz: 0.09, color: 0x6d7390 });
    this.orbs.put({ x: right, y: y + 1.16, z, sx: on ? 1.5 : 1.1, color: on ? 0xffe9a0 : 0xb9c0d4 });
    if (on) this.glow.put({ x: right, y: y + 0.02, z, sx: 2.4, color: this.color.setHex(0xffc55a).multiplyScalar(0.35) });
  }

  /** Clouds far below. They are always around whoever runs. */
  private sky(spread = 1): void {
    const { cloud } = this.hourAt(this.hour);
    const { x, z } = this.stage.target;
    const drift = this.stage.still ? 0 : this.now / 1400;
    this.clouds.clear();
    this.color.setHex(cloud);
    for (let i = 0; i < CLOUDS; i++) {
      const wide = 62 * spread;
      const [cx, cz] = [chance(i) * wide + drift * (0.5 + chance(i + 40)), chance(i + 9) * wide];
      const wrap = (v: number, mid: number): number => mid + ((((v - mid) % wide) + wide * 1.5) % wide) - wide / 2;
      this.clouds.put({ x: wrap(cx, x), y: -13 - chance(i + 70) * 9, z: wrap(cz, z - 6), sx: (11 + chance(i + 20) * 12) * spread, sy: (4 + chance(i + 30) * 4) * spread, rx: -0.9, color: this.color });
    }
    this.clouds.done();
  }

  private falling(a: string, f: Figure): void {
    const mine = a === this.me && !this.kit.watched;
    const t = this.seenAt(a);
    const w = this.v.who.find((k) => k.a === a);
    let at: number | null = null;
    if (mine) {
      // Nothing is under them: they fall right away. The server comes to the same end.
      const down = !!w && w.down > t;
      const under = (x: number, z: number): Shown | undefined => this.tiles.get(keyOf(x, z));
      if (this.run.phase === "go" && !down && this.falls === null && w?.out === null && !carried(under, this.track, t)) {
        this.falls = t;
        this.under = under(this.track.last.x, this.track.last.z)?.kind ?? 0;
        this.ear.glide(A5, 220, { g: 0.07 });
      }
      const told = this.v.fell.filter((k) => k.a === a).at(-1);
      if (told && told.at > t - 3000 && this.falls === null && (down || w?.out !== null)) {
        this.falls = told.at;
        this.under = told.kind;
      }
      if (this.falls !== null && t > this.falls + 700 && !down && w?.out === null) this.falls = null;
      if (down && t > w!.down - 450) this.falls = null;
      at = this.falls;
    } else {
      const told = this.v.fell.filter((k) => k.a === a).at(-1);
      if (told && t >= told.at && (w?.out !== null || t < (w?.down ?? 0) - 450)) at = told.at;
    }
    // Only the figure falls: nothing of it stays behind on a tile that is not there any more.
    f.shade.visible = at === null;
    if (f.ring) f.ring.visible = at === null;
    if (at === null) {
      f.lift = 0;
      f.spin = 0;
      return;
    }
    const s = (t - at) / 1000;
    f.lift = -8 * s * s;
    f.spin = this.stage.still ? 0 : s * 3;
    f.show(s < 1.5);
  }

  /** So many tiles behind them are in the picture. */
  private behind = BEHIND;
  /** The road ahead is what they need to see. Its end comes into the picture when it is close. */
  private camera(soft: number): void {
    const { x, z } = this.track.tile(this.t);
    const tall = this.stage.tall;
    const end = this.edge - z;
    const goal = mix(clamp(end + 1.2, BEHIND, 4.4), BEHIND, part(end, 6, 9));
    this.behind = soft ? this.behind + (goal - this.behind) * Math.min(1, this.dt / 500) : BEHIND;
    const [mid, wide] = tall ? [x * 0.4, 3.7] : [x * 0.6, 4.4];
    this.look({ minX: mid - wide, maxX: mid + wide, minZ: z - (tall ? 9 : 8), maxZ: z + this.behind, minY: 0, maxY: 0.6 }, soft);
  }

  /** The end of the road is heard before it is seen. */
  private sound(): void {
    if (this.run.phase !== "go") return;
    this.rumble ??= this.ear.wind(500);
    const letting = [...this.tiles.values()].filter((k) => k.falls && k.falls > this.t - 300 && k.kind !== BLINKS);
    const last = Math.min(...letting.map((k) => Math.abs(k.z - this.track.last.z)));
    const near = letting.length ? clamp(1 - last / 13) : 0;
    this.rumble.gain(near ? mix(0.015, 0.1, near) : 0, 300);
    this.rumble.tune(mix(500, 1400, near), 300);
  }

  /* ---------------- the end ---------------- */

  protected endMs(): number {
    return 2600;
  }
  turned(dx: number, dy: number): void {
    super.turned(0, dy * 0.5);
    this.spun += dx * 5;
    this.spin = (dx * 5) / Math.max(8, this.dt);
  }

  /** The way they went winds up into a tower: one turn after the other, as high as they got far. */
  protected finale(end: End | undefined, ms: number): void {
    if (!end) return;
    const curl = easeBoth(this.step(ms, 650, 2300));
    if (this.spin && !this.steer.pressed) {
      this.spun += this.spin * this.dt;
      this.spin *= 0.5 ** (this.dt / 400);
    }
    if (!this.stage.still) this.spun += (Math.min(100, this.dt) / 1000) * 0.12 * curl;
    for (const m of [this.slabs, this.glass, this.cracks, this.orbs, this.glow, this.trees, this.poles]) m.clear();
    const { road } = end;
    const far = Math.max(1, ...end.flags.map((f) => f.far));
    let islands = 0;
    let before = 0;
    const from = this.track.last.z;
    const long = road.reduce((most, z, i) => (i % 4 === 1 ? Math.max(most, -z) : most), 1);
    const tower = (this.tower = { ...towerOf(long), z: from });
    for (let i = 0; i < road.length; i += 4) {
      const [x, z, kind, o] = [road[i]!, road[i + 1]!, road[i + 2]!, road[i + 3]!];
      if (kind === ISLAND && before !== ISLAND) islands++;
      before = kind;
      const spot = this.wound(x, z, curl);
      const [a, b] = kind === ISLAND ? GRASS : this.hourAt(islands).road;
      this.color.setHex((x + z) & 1 ? a! : b!);
      // What was a way not taken, or never reached, is only hinted at.
      const reached = o <= far;
      if (!reached) this.color.lerp(this.mixed.setHex(this.hourAt(this.hour).mid), 0.45);
      const falls = this.fell(x, z, ms);
      this.slabs.put({ x: spot.x, y: spot.y - falls, z: spot.z, ry: spot.turn, sx: mix(1, 0.66, curl), sy: 1, sz: mix(1, 1.02, curl), color: this.color });
    }
    // The road that nobody got to lets go, and does not just vanish.
    const s = (ms / this.hurry - 60) / 1000;
    if (s < 1.4 && !this.stage.still) {
      const kept = new Set(Array.from({ length: road.length / 4 }, (_, i) => keyOf(road[4 * i]!, road[4 * i + 1]!)));
      for (const k of this.tiles.values()) {
        if (!k.born || kept.has(keyOf(k.x, k.z)) || (k.falls && k.falls <= this.t)) continue;
        const late = Math.max(0, s - Math.abs(k.z - from) * 0.02);
        const [a, b] = k.kind === ISLAND ? GRASS : this.hourAt(k.hour).road;
        this.color.setHex((k.x + k.z) & 1 ? a! : b!);
        this.slabs.put({ x: k.x, y: -9 * late * late, z: k.z, rx: late * (chance(k.x * 7 + k.z) - 0.5) * 5, rz: late * (chance(k.x + k.z * 3) - 0.5) * 5, color: this.color });
      }
    }
    for (let i = 0; i < end.lights.length; i += 3) {
      const spot = this.wound(end.lights[i]!, end.lights[i + 1]!, curl);
      this.orbs.put({ x: spot.x, y: spot.y + 0.4, z: spot.z, sx: 1.6 * curl * Math.sqrt(tower.wide), color: 0xffe28a });
    }
    const flags = this.step(ms, 2000, 2600);
    for (const f of end.flags) {
      const spot = this.wound(f.x, f.z, curl);
      const mine = f.a === this.me;
      const high = (mine ? 2.8 : 1.7) * tower.wide * pop(flags);
      if (high > 0) this.poles.put({ x: spot.x, y: spot.y, z: spot.z, sx: 0.12 * tower.wide, sy: high, sz: 0.12 * tower.wide, color: mine ? 0xffffff : 0xb9c0d4 });
      const figure = this.figures.get(f.a);
      if (!figure) continue;
      if (flags <= 0) {
        this.falling(f.a, figure);
        const { p, from: a, to } = (this.tracks.get(f.a) ?? this.track).pose(this.t);
        figure.put(mix(a.x, to.x, p), 0, mix(a.z, to.z, p), 0, null, this.now);
        continue;
      }
      figure.show(true);
      if (figure.ring) figure.ring.visible = true;
      figure.size = mix(FIGURE, FIGURE * (mine ? 2.4 : 1.5) * tower.wide, flags);
      figure.lift = 0;
      figure.spin = 0;
      figure.fade(1);
      figure.put(spot.x, spot.y + high - 0.1, spot.z, (mix(3, 0, easeIn(flags)) + (flags === 1 ? Math.abs(swing(ms - 2600 * this.hurry, 4, 9)) * 0.4 : 0)) * tower.wide, null, this.now);
      figure.shade.visible = figure.at.y < 0.1;
    }
    for (const m of [this.slabs, this.glass, this.cracks, this.orbs, this.glow, this.trees, this.poles]) m.done();
    this.sky(mix(1, tower.wide, curl));
    const high = long * tower.rise;
    const { x, z } = this.track.last;
    const near = { minX: x * 0.7 - 4, maxX: x * 0.7 + 4, minZ: z - 6, maxZ: z + 2.2, minY: 0, maxY: 0.6 };
    const r = (ROUND + 2.6) * tower.wide;
    const all = { minX: -r, maxX: r, minZ: z - r, maxZ: z + r, minY: -0.5, maxY: high + 3.2 * tower.wide };
    const box = Object.fromEntries((Object.keys(near) as Array<keyof typeof near>).map((k) => [k, mix(near[k], all[k], curl)])) as typeof near;
    this.look(box, curl > 0 && curl < 1 ? 60 : 200, { pitch: mix(0.94, 0.42, curl) });
    if (ms > 700 * this.hurry && !this.played) {
      this.played = true;
      this.ear.hush(500);
      this.ear.playback(14, (1800 * this.hurry) / 14);
      if (this.run.results?.record) this.ear.chord({ in: 2300 * this.hurry });
    }
  }
    private readonly mixed = new THREE.Color();

  /** Tiles that had already let go are down there, and come back up for the tower. */
  private fell(x: number, z: number, ms: number): number {
    const k = this.tiles.get(keyOf(x, z));
    const gone = !k ? z > this.track.last.z : k.falls > 0 && k.falls < this.t;
    if (!gone) return 0;
    return (1 - easeOut(this.step(ms, 500, 1500 + chance(x + z * 3) * 400))) * 14;
  }

  /** Where a tile of the road is while it winds up around the place where they fell. `p`: 0 as it was, 1 the tower. */
  private wound(x: number, z: number, p: number): { x: number; y: number; z: number; turn: number } {
    const { wide, rise, z: mid } = this.tower;
    const round = ROUND * wide;
    const turn = (mid - z) / round + this.spun * p;
    const r = round + x * 0.62;
    return { x: mix(x, Math.sin(turn) * r, p), y: Math.max(0, -z) * rise * p, z: mix(z, mid + Math.cos(turn) * r, p), turn: turn * p };
  }
}
/** A tile that is about to fall. */
const TIRED = new THREE.Color(0xf0604a);
/** The road that a light has saved. */
const SAVED = new THREE.Color(0xffc21f);

function crackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d");
  if (g) {
    g.strokeStyle = "rgba(70, 50, 80, .8)";
    g.lineCap = g.lineJoin = "round";
    for (const [wide, path] of [[5, "M8 30L44 46L60 70L98 74L122 100"], [4, "M44 46L66 20L74 4"], [4, "M60 70L46 98L52 124"], [3, "M98 74L112 48"]] as const) {
      g.lineWidth = wide;
      g.stroke(new Path2D(path));
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 4;
  return map;
}

const maker: WorldMaker = { make: (kit) => new LongRun(kit) };
export default maker;
