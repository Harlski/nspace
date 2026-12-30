/** Paint Rush: a white floor in a bright studio. The frame around it is the clock, and at the end it hangs in a gallery. */
import * as THREE from "three";
import { t as say } from "@nspace/i18n";
import type { Meters } from "../hallMeter.js";
import { A5, D5, F5, rung } from "./ear.js";
import { Beside } from "./beside.js";
import { Seconds } from "./seconds.js";
import type { Insets } from "./stage.js";
import { Figure, Many, PAINTS, clamp, easeBoth, easeIn, easeOut, flatPlane, label, mix, part, pop, slab, softTexture, swing } from "./things.js";
import { WorldGame, nextTo, type Told, type WorldMaker } from "./world.js";
import { HOP_MS, LAG_MS, WAYS, type Dir, type Tile, type Track } from "./shared/hops.js";
import { CHANGE_MS, FLOOR_POINTS, HOLE, LEAP_MS, NOBODY, POT, fill, floorAlone, lineOf, loopPoints, painted, tread, unpackFloor, wipeLine, type Floor } from "./shared/paint.js";

/** Lines that are gone. `by`: whoever crossed it, nobody for a drop, and themselves when the pot was empty. */
type Cut = { by: number; of: number; at: number };
/** `unsure`: somebody was so close to the line that they may have cut it a moment before. */
type Loop = { by: number; at: number; i: number; n: number; unsure?: boolean };
type View = Told & {
  side: number; ground: string; line: string; n: number; opens: number; from: number | null; ends: number;
  loops: Array<Loop & { id: number }>; cuts: Cut[]; drops: number[]; last: string; end?: End;
};
type End = { side: number; floors: string[]; ground: string; when: string };
/** A tile that gets another color. */
type Wave = { at: number; before: number };
/** A tile of a line. `from`: the tile it was drawn from, `k`: the how many-th it is. -1: nobody saw it. */
type Stroke = { who: number; from: number; k: number };
/** Floor `n` was full at this time, and the next one comes. */
type Change = { at: number; n: number; old: Int8Array };

const CANVAS = [0xfffdf8, 0xf4efe4] as const;
const DROP_MS = 1500;
const JUDGE_MS = 25;
const FRAME = 64;
/** Nobody gets further than this before everybody has heard of it. */
const CLOSE = 5;
const ROUND_S = 75;
/** What is painted is a little higher than what is not. */
const GROUND = 0.05;
const STROKE = 0.055;
/** The full floor is looked at for so long, then it flies away and they jump. */
const FULL_MS = CHANGE_MS - LEAP_MS;
/** Why a line is gone stands there for so long. */
const WHY_MS = 2400;
/** So many tiles before the floor is full, it says how many. */
const NEARLY = 8;
/** So few tiles are nearly none. */
const LOW = 6;
const BLUE = 0x2b8fc9;
const RED = 0xe0362c;

class PaintRush extends WorldGame<View> {
  get ink(): "dark" {
    return "dark";
  }
  private readonly tiles: Many;
  private readonly rim: Many;
  private readonly soft: Many;
  private readonly drops: Many;
  private readonly rings: Many;
  private readonly closing: Many;
  private readonly posts: Many;
  /** A line is made of these: round where it turns, and straight in between. */
  private readonly joints: Many;
  private readonly straight: Many;
  /** Below everybody, in their color, and where a tap leads along. */
  private readonly dots: Many;
  private readonly wall: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>;
  /** On what hangs on the wall. */
  private readonly spot = new THREE.DirectionalLight(0xffffff, 0);
  private readonly plate: Seconds;
  private readonly color = new THREE.Color();
  private readonly mixed = new THREE.Color();
  private truth: Floor = floorAlone(0, 9);
  /** With all that has happened since the last news, as far as it is known here. */
  private floor: Floor = this.truth;
  private known = "";
  private change: Change | null = null;
  /** The server has not said yet that the floor is full. */
  private ahead = false;
  /** Points that it has not counted yet. */
  private more = 0;
  private cuts: Cut[] = [];
  private loops: Loop[] = [];
  /** What is on screen: the old floor for a moment, when it is full. */
  private seen: Floor = this.truth;
  private seenN = 0;
  private shown = new Int8Array(0);
  /** How high each tile is right now, and what lies on it. */
  private tops = new Float32Array(0);
  private readonly feet = new Map<string, number>();
  private readonly waves = new Map<number, Wave>();
  private readonly lines = new Map<number, Stroke>();
  /** The last time somebody took tiles from this player. */
  private taken: { by: number; n: number; at: number } | null = null;
  private ghosts: Array<Stroke & { i: number; at: number }> = [];
  private readonly wet = new Set<number>();
  /** What was already heard and said. */
  private readonly heard = new Set<string>();
  /** Tiles that are won, if nobody has cut the line. They are filled when the server says so. */
  private unsure = new Set<number>();
  /** A tap from the way to the next floor, for when they are there. */
  private later: Tile | null = null;
  private readonly sides = new Beside();
  private floats: Array<{ sprite: THREE.Sprite; wide: number; size: number; x: number; z: number; at: number }> = [];
  private ticked = 0;
  private played = false;

  constructor(...args: ConstructorParameters<typeof WorldGame>) {
    super(...args);
    const { scene, sky } = this.stage;
    const sun = new THREE.DirectionalLight(0xfffaf0, 1.5);
    sun.position.set(-4, 10, 5);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc4, 2.2), sun, this.spot);
    this.spot.position.set(2, 4, 12);
    sky.turn({ top: 0xf6f1ea, mid: 0xece5db, low: 0xe3dacd }, true);
    const flat = (map: THREE.Texture | null = null): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false });
    this.tiles = new Many(scene, slab(0.96, 0.24, 0.05), new THREE.MeshLambertMaterial(), 1100);
    this.rim = new Many(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 220);
    this.joints = new Many(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 28).translate(0, -0.5, 0), new THREE.MeshLambertMaterial(), 400);
    this.straight = new Many(scene, new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), new THREE.MeshLambertMaterial(), 400);
    this.soft = new Many(scene, flatPlane(), flat(softTexture()), 60, { order: 1 });
    this.rings = new Many(scene, new THREE.RingGeometry(0.4, 0.5, 40).rotateX(-Math.PI / 2), flat(), 24, { order: 2 });
    this.closing = new Many(scene, new THREE.RingGeometry(0.455, 0.5, 48).rotateX(-Math.PI / 2), flat(), 12, { order: 2 });
    this.dots = new Many(scene, new THREE.CircleGeometry(0.5, 32).rotateX(-Math.PI / 2), flat(), 400, { order: 2 });
    this.drops = new Many(scene, new THREE.SphereGeometry(0.5, 20, 14), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.9 }), 12, { order: 7 });
    this.posts = new Many(scene, new THREE.CylinderGeometry(0.34, 0.38, 1, 24).translate(0, 0.5, 0), new THREE.MeshLambertMaterial(), 12);
    this.plate = new Seconds(scene);
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(120, 60), new THREE.MeshLambertMaterial({ color: 0xefe8de }));
    this.wall.visible = false;
    scene.add(this.wall);
  }

  protected figure(address: string, me: boolean, name: string): Figure {
    const f = new Figure(this.stage, address, me, name, 0x2a2436);
    // Tiles rise and sink around them, and never go through them: they are always on top.
    for (const o of [f.shade, f.ring, f.edge, f.body]) if (o) o.material.depthTest = false;
    if (f.name) {
      const own = label(name, "#fff", css(this.paint(this.run.players.findIndex((p) => p.address === address))));
      f.name.material.map?.dispose();
      f.name.material.dispose();
      f.name.material = own.material;
    }
    return f;
  }
  private get mineIs(): number {
    return this.run.players.findIndex((p) => p.address === this.me);
  }
  private get together(): boolean {
    return this.run.mode === "together";
  }
  /** Alone every floor has a color of its own. */
  private paint(who: number, n = this.seenN): number {
    return PAINTS[(this.together ? Math.max(0, who) : Math.max(0, who) + n) % PAINTS.length]!;
  }

  protected begin(): void {
    // Their names have the colors of this run, and in the last one somebody else may have had them.
    if (this.together) {
      for (const [a, f] of this.figures) {
        f.dispose();
        this.figures.set(a, this.figure(a, a === this.me, f.name ? this.run.players.find((p) => p.address === a)!.name : ""));
      }
    }
    this.waves.clear();
    this.lines.clear();
    this.wet.clear();
    this.heard.clear();
    this.feet.clear();
    this.ghosts = [];
    this.taken = null;
    this.sides.clear();
    this.later = null;
    this.known = "";
    this.ticked = 0;
    this.played = false;
    this.spot.intensity = 0;
    this.wall.visible = false;
    for (const f of this.floats.splice(0)) this.gone(f.sprite);
    this.keep(this.v);
    this.seenN = -1;
    this.camera(0);
  }

  private keep(v: View): void {
    this.truth = { side: v.side, ground: unpackFloor(v.ground), line: unpackFloor(v.line) };
    this.known = "";
  }
  protected told(v: View): void {
    this.keep(v);
  }

  /* ---------------- what has happened ---------------- */

  private trackOf(who: number): Track | null {
    const a = this.run.players[who]?.address;
    return a === undefined ? null : a === this.me ? this.track : (this.tracks.get(a) ?? null);
  }
  private seenOf(who: number): number {
    return this.seenAt(this.run.players[who]?.address ?? "");
  }

  /** The floor as it is with the steps and drops that the server has not judged yet, by the same rules (`paintRush.ts` there). */
  private walkOn(): void {
    const { v, t } = this;
    const { side } = this.truth;
    const judged = v.t === null ? 0 : Math.floor((v.t - LAG_MS) / JUDGE_MS) * JUDGE_MS;
    const mine = this.mineIs;
    const news: Array<{ at: number; i: number; who: number }> = [];
    if (!this.kit.watched) {
      this.run.players.forEach((_, who) => {
        for (const h of this.trackOf(who)?.hops ?? []) {
          const at = h.at + h.ms;
          if (h.ms > 0 && h.ms <= HOP_MS && h.at >= v.opens && at > judged && at <= this.seenOf(who)) news.push({ at, i: h.z * side + h.x, who });
        }
      });
      for (let k = 0; k + 2 < v.drops.length; k += 3) if (v.drops[k + 1]! > judged && v.drops[k + 1]! <= t) news.push({ at: v.drops[k + 1]!, i: v.drops[k]!, who: NOBODY });
    }
    const known = `${v.t}:${v.opens > t}:${news.map((e) => `${e.who},${e.at}`).join()}`;
    if (known === this.known) return;
    this.known = known;
    // All that comes in the same moment of the judge: first the steps, then the drops.
    const step = (at: number): number => Math.ceil(at / JUDGE_MS);
    news.sort((a, b) => step(a.at) - step(b.at) || Number(a.who === NOBODY) - Number(b.who === NOBODY) || a.at - b.at);
    const f: Floor = { side, ground: this.truth.ground.slice(), line: this.truth.line.slice() };
    const [cuts, loops]: [Cut[], Loop[]] = [[...v.cuts], [...v.loops]];
    const unsure = new Set<number>();
    this.more = 0;
    this.ahead = false;
    this.change = v.n && t < v.opens ? { at: v.opens - CHANGE_MS, n: v.n - 1, old: unpackFloor(v.last) } : null;
    this.floor = f;
    for (const { at, i, who } of news) {
      if (who === NOBODY) {
        const of = f.line[i]!;
        if (of >= 0) cuts.push({ by: NOBODY, of, at });
        if (of >= 0) wipeLine(f, of);
        continue;
      }
      const close = this.together && this.close(f, who, CLOSE);
      const { closed, cut, dry } = tread(f, who, i);
      for (const of of dry ? [...cut, who] : cut) cuts.push({ by: who, of, at: Math.round(at) });
      if (!closed.length) continue;
      loops.push({ by: who, at: Math.round(at), i, n: closed.length, unsure: close });
      if (close) for (const k of closed) unsure.add(k);
      if (this.together) continue;
      this.more += loopPoints(closed.length);
      const { done, of } = painted(f, who);
      if (done < of) continue;
      fill(f, who);
      this.more += FLOOR_POINTS;
      this.change = { at, n: v.n, old: f.ground };
      this.ahead = true;
      this.floor = floorAlone(v.n + 1, side);
      break;
    }
    // What is not sure yet still belongs to whoever had it.
    if (this.together && mine >= 0) this.more = f.ground.reduce((n, g, i) => n + ((unsure.has(i) ? this.truth.ground[i] : g) === mine ? 1 : 0), 0) - (this.run.players[mine]?.points ?? 0);
    [this.cuts, this.loops, this.unsure] = [cuts, loops, unsure];
  }
  /** Somebody else is at most so many steps away from the line of `who`. */
  private close(f: Floor, who: number, far: number): boolean {
    return this.run.players.some((_, other) => {
      const on = other === who ? null : this.trackOf(other)?.last;
      return !!on && f.line.some((w, i) => w === who && Math.abs((i % f.side) - on.x) + Math.abs(Math.floor(i / f.side) - on.z) <= far);
    });
  }

  /** What is new on the floor that is seen. A color goes outwards from where the line was closed. */
  private changed(f: Floor): void {
    const got = new Map<number, number[]>();
    f.ground.forEach((g, i) => {
      if (g === this.shown[i] || g < 0 || this.unsure.has(i)) return;
      got.set(g, [...(got.get(g) ?? []), i]);
    });
    for (const [who, tiles] of got) {
      const mine = who === this.mineIs;
      const mineBefore = mine ? [] : tiles.filter((i) => this.shown[i] === this.mineIs);
      if (mineBefore.length) this.robbed(who, mineBefore.map((i) => at(i, f.side)));
      const from = this.trackOf(who)?.tile(this.seenOf(who)) ?? at(tiles[0]!, f.side);
      for (const i of tiles) {
        const p = at(i, f.side);
        this.waves.set(i, { at: this.now + Math.hypot(p.x - from.x, p.z - from.z) * 34, before: this.shown[i]! });
      }
      if (!mine) {
        if (this.ear.often("theirs", 200)) this.ear.wood(D5, { g: 0.05 });
        continue;
      }
      const notes = clamp(Math.round(tiles.length / 3), 1, 8);
      for (let k = 0; k < notes; k++) this.ear.bell(rung(k), { g: 0.19, d: 360, in: k * 45 });
      this.ear.earn(rung(notes - 1), "bell", { g: 0.001 });
      if (tiles.length >= 24) this.ear.chord({ g: 0.1, in: notes * 45 });
      this.bits.burst({ x: from.x, y: 0.2, z: from.z, n: Math.min(40, 6 + tiles.length), color: [this.paint(who), 0xffffff], speed: 2.4, up: 3.4, ms: 700, size: 0.13, floor: 0 }, this.now);
    }
    const before = this.shown;
    this.shown = f.ground.map((g, i) => (this.unsure.has(i) ? before[i]! : g));
    this.drawn(f);
  }

  /** Somebody has gone around tiles that were theirs. */
  private robbed(by: number, tiles: Tile[]): void {
    if (this.rests || this.kit.watched) return;
    this.taken = { by, n: tiles.length, at: this.now };
    const mid = (of: "x" | "z"): number => tiles.reduce((sum, k) => sum + k[of], 0) / tiles.length;
    this.float(`−${tiles.length}`, mid("x"), mid("z"), clamp(0.5 + tiles.length / 80, 0.5, 0.85), by);
    this.ear.glide(A5, 349.2, { g: 0.06, d: 300 });
  }

  /** Which tiles belong to a line, and in what order they were drawn. */
  private drawn(f: Floor): void {
    const { side } = f;
    for (const [i, s] of this.lines) {
      if (f.line[i] === s.who || (this.unsure.has(i) && f.ground[i] === s.who)) continue;
      this.lines.delete(i);
      if (f.ground[i] === s.who) continue;
      // It did not become ground, so it is gone: from where it was hit to both ends.
      const [a, b] = [at(i, side), this.causeOf(s.who)];
      this.ghosts.push({ ...s, i, at: this.now + (b ? Math.hypot(a.x - b.x, a.z - b.z) * 40 : 0) });
      this.bits.burst({ x: a.x, y: 0.05, z: a.z, n: 3, color: this.paint(s.who), speed: 0.9, up: 1.3, ms: 500, size: 0.1, floor: 0 }, this.now);
    }
    this.run.players.forEach((_, who) => {
      const hops = this.trackOf(who)?.hops ?? [];
      hops.forEach((h, n) => {
        const i = h.z * side + h.x;
        if (!n || f.line[i] !== who || this.lines.has(i) || h.at + h.ms > this.seenOf(who)) return;
        const from = hops[n - 1]!.z * side + hops[n - 1]!.x;
        const before = this.lines.get(from);
        this.lines.set(i, { who, from, k: before?.who === who ? before.k + 1 : 0 });
      });
    });
    f.line.forEach((who, i) => who >= 0 && !this.lines.has(i) && this.lines.set(i, { who, from: -1, k: 0 }));
  }
  /** Where this line was hit. */
  private causeOf(who: number): Tile | null {
    const cut = this.cuts.filter((c) => c.of === who).at(-1);
    if (!cut) return null;
    if (cut.by !== NOBODY) return this.trackOf(cut.by)?.tile(cut.at) ?? null;
    const { drops } = this.v;
    for (let k = 0; k + 2 < drops.length; k += 3) if (drops[k + 1] === cut.at) return at(drops[k]!, this.seen.side);
    return null;
  }

  /** Each thing is heard and said once, whoever knew it first. */
  private once(key: string, since: number): boolean {
    if (this.heard.has(key)) return false;
    this.heard.add(key);
    return since < 900 && !this.rests;
  }
  private events(): void {
    const { t } = this;
    const mine = this.mineIs;
    for (const c of this.cuts) {
      if (!this.once(`cut${c.of}:${c.at}`, t - c.at)) continue;
      if (c.of === mine) {
        this.ear.air(2500, 500, { d: 240, g: 0.3 });
        this.ear.glide(A5, 294, { g: 0.07, d: 380 });
      } else if (c.by === mine) this.ear.pluck(F5, { g: 0.13 });
    }
    for (const l of this.loops) {
      if (l.unsure) continue;
      if (!this.once(`loop${l.by}:${l.at}`, t - l.at) || l.by !== mine) continue;
      const { x, z } = at(l.i, this.seen.side);
      this.float(`+${this.together ? l.n : loopPoints(l.n)}`, x, z, clamp(0.5 + l.n / 120, 0.5, 0.85));
    }
    const { change } = this;
    if (change && this.once(`full${change.n}`, t - change.at)) {
      const mid = (this.seen.side - 1) / 2;
      this.float(`+${FLOOR_POINTS}`, mid, mid, 1.2);
      this.ear.chord({ g: 0.12, in: 120 });
    }
  }
  private float(text: string, x: number, z: number, size: number, of = this.mineIs): void {
    const sprite = label(text, "#fff", css(this.paint(of)));
    // Behind whoever jumps through it.
    sprite.renderOrder = 5;
    this.stage.scene.add(sprite);
    this.floats.push({ sprite, wide: sprite.scale.x / sprite.scale.y, size, x, z, at: this.now });
  }
  private gone(sprite: THREE.Sprite): void {
    sprite.removeFromParent();
    sprite.material.map?.dispose();
    sprite.material.dispose();
  }
  private floating(): void {
    this.floats = this.floats.filter(({ sprite, wide, size, x, z, at: from }) => {
      const p = part(this.now, from, from + 1300);
      if (p >= 1 || p < 0 || this.endedAt !== null) {
        this.gone(sprite);
        return false;
      }
      const s = size * pop(part(p, 0, 0.16));
      sprite.scale.set(s * wide, s, 1);
      sprite.position.set(x, 0.95 + 0.9 * easeOut(p), z);
      sprite.material.opacity = 1 - part(p, 0.72, 1);
      return true;
    });
  }

  /* ---------------- walking ---------------- */

  protected free(): boolean {
    this.walkOn();
    return this.t >= this.v.opens && !this.ahead;
  }
  protected leads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = nextTo(from, dir);
    return this.stands(to.x, to.z) ? { ...to, ms: HOP_MS } : null;
  }
  protected stands(x: number, z: number): boolean {
    const { side, ground } = this.truth;
    return x >= 0 && z >= 0 && x < side && z < side && ground[z * side + x] !== HOLE;
  }
  protected floorAt(x: number, z: number): number {
    return this.tops[z * this.seen.side + x] ?? 0;
  }

  /** A tap leads there, and never over the own line if there is another way. With the button held, the way follows the mouse tile by tile. */
  protected tapped(on: Tile): void {
    // On the way to the next floor it waits until they are there.
    this.later = this.t < this.v.opens || this.ahead ? on : null;
    const last = this.truth.side - 1;
    // A little beside the floor is its edge.
    const to = { x: clamp(Math.round(on.x), 0, last), z: clamp(Math.round(on.z), 0, last) };
    const far = Math.max(Math.abs(on.x - to.x), Math.abs(on.z - to.z));
    if (!this.steer.led) this.way = [];
    const planned = [{ x: this.track.last.x, z: this.track.last.z }];
    for (const d of this.way) planned.push(nextTo(planned.at(-1)!, d));
    // Back over what was planned takes it away again.
    const known = planned.findIndex((k) => k.x === to.x && k.z === to.z);
    const way = far > 2.5 || !this.stands(to.x, to.z) ? null : known >= 0 ? [] : this.wayRound(planned, to);
    if (way) this.way = known >= 0 ? this.way.slice(0, known) : [...this.way, ...way];
    if (way || !this.steer.led) this.mark(to, way !== null);
  }

  /** From the end of what is planned: the shortest way with the fewest turns. Other tiles of the own line and of the plan cost more. */
  private wayRound(planned: readonly Tile[], to: Tile): Dir[] | null {
    const { side } = this.floor;
    const mine = this.mineIs;
    const dear = new Set(planned.map((k) => k.z * side + k.x));
    if (!this.later) this.floor.line.forEach((who, i) => who === mine && dear.add(i));
    const start = planned.at(-1)!;
    const before = planned.at(-2) ?? this.track.hops.at(-2) ?? start;
    const goal = to.z * side + to.x;
    /** Tiles with the direction they were reached in. */
    const cost = new Map<number, number>();
    const came = new Map<number, number>();
    const first = 4 * (start.z * side + start.x) + Math.max(0, WAYS.findIndex((w) => w.x === start.x - before.x && w.z === start.z - before.z));
    cost.set(first, 0);
    const open = new Set([first]);
    while (open.size) {
      let k = -1;
      for (const o of open) if (k < 0 || cost.get(o)! < cost.get(k)!) k = o;
      open.delete(k);
      const [i, dir] = [k >> 2, k & 3];
      if (i === goal) {
        const way: Dir[] = [];
        for (let o = k; o !== first; o = came.get(o)!) way.unshift((o & 3) as Dir);
        return way;
      }
      for (const d of [0, 1, 2, 3] as const) {
        const next = nextTo(at(i, side), d);
        if (!this.stands(next.x, next.z)) continue;
        const j = next.z * side + next.x;
        const n = 4 * j + d;
        const c = cost.get(k)! + 100 + (d === dir ? 0 : 1) + (dear.has(j) && j !== goal ? 1200 : 0);
        if (c >= (cost.get(n) ?? Infinity)) continue;
        cost.set(n, c);
        came.set(n, k);
        open.add(n);
      }
    }
    return null;
  }

  protected hopped(hop: Tile & { at: number; ms: number }): void {
    const i = hop.z * this.floor.side + hop.x;
    if (this.floor.ground[i] === this.mineIs) return;
    // Paint that is new sounds, and higher as the pot gets empty.
    this.ear.wood(this.pot <= LOW ? A5 : F5, { g: 0.12, in: hop.ms });
  }

  /* ---------------- what is said ---------------- */

  private get pot(): number {
    return POT - lineOf(this.floor, this.mineIs);
  }
  /** When the next drop falls on the line of this player, or null. */
  private get threat(): number | null {
    const { drops } = this.v;
    for (let k = 0; k + 2 < drops.length; k += 3) if (drops[k + 1]! > this.t && this.floor.line[drops[k]!] === this.mineIs) return drops[k + 1]!;
    return null;
  }

  meters(): Meters {
    const mine = this.mineIs;
    const me = this.run.players[mine];
    if (!me) return { colors: this.together ? PAINTS : undefined };
    const { pot } = this;
    const word = this.word(pot);
    return {
      points: me.points + this.more,
      store: { icon: "paint", n: pot, low: pot <= LOW, label: say("hall.hint.paint-rush.paint", { n: pot }) },
      ...(this.together ? { colors: PAINTS } : this.floorSaid(mine)),
      // Whoever has closed a line needs no word about the game any more.
      hint: word ? say(`hall.hint.paint-rush.${word.key}`, word.with) : this.green ? null : "",
      tone: word?.tone,
    };
  }
  /** How much of the floor is painted, as a line. A phone has no room for one. */
  private floorSaid(mine: number): Meters {
    const floor = say("hall.stage.floor", { n: this.seenN + 1 });
    const goal = painted(this.seen, mine);
    return this.stage.tall || this.stage.h < 480 ? { stage: `${floor} · ${Math.min(100, Math.floor((goal.done / goal.of) * 100))}%` } : { stage: floor, goal };
  }
  private word(pot: number): { key: string; with?: Record<string, string | number>; tone?: "good" | "bad" } | null {
    const { t, change } = this;
    const mine = this.mineIs;
    const name = (who: number): string => this.run.players[who]?.name || "?";
    if (change) return { key: "full", with: { n: change.n + 1 }, tone: "good" };
    const lost = this.cuts.filter((c) => c.of === mine && t - c.at < WHY_MS).at(-1);
    if (lost) return lost.by === NOBODY ? { key: "washed", tone: "bad" } : lost.by === mine ? { key: "dry", tone: "bad" } : { key: "crossed", with: { name: name(lost.by) }, tone: "bad" };
    if (this.threat !== null) return { key: "drop", tone: "bad" };
    const { taken } = this;
    if (taken && this.now - taken.at < WHY_MS) return { key: "taken", with: { name: name(taken.by), n: taken.n }, tone: "bad" };
    const drawn = POT - pot;
    if (drawn && pot <= LOW) return { key: "low", tone: "bad" };
    const cut = this.cuts.filter((c) => c.by === mine && c.of !== mine && t - c.at < WHY_MS).at(-1);
    if (cut) return { key: "wiped", with: { name: name(cut.of) }, tone: "good" };
    if (this.green) return drawn > 2 ? { key: "back" } : null;
    if (!this.together) {
      const { done, of } = painted(this.seen, mine);
      if (of - done <= NEARLY) return { key: "nearly", with: { n: of - done } };
    }
    if (this.together && t < 40_000 && !this.cuts.some((c) => c.by === mine && c.of !== mine) && this.floor.line.some((w) => w >= 0 && w !== mine)) return { key: "cross" };
    return null;
  }
  /** They have not closed a line yet. */
  private get green(): boolean {
    const me = this.mineIs;
    return this.v.n === 0 && !this.loops.some((l) => l.by === me) && (this.together || !(this.run.players[me]?.points || this.more));
  }

  /* ---------------- the picture ---------------- */

  private get all(): Many[] {
    return [this.tiles, this.rim, this.soft, this.drops, this.rings, this.closing, this.posts, this.joints, this.straight, this.dots];
  }

  protected draw(): void {
    if (this.endedAt !== null) return;
    this.walkOn();
    for (const m of this.all) m.clear();
    const { t, v, change } = this;
    if (this.later && t >= v.opens && !this.ahead) this.tapped(this.later);
    const since = change ? t - change.at : Infinity;
    const old = change && since < FULL_MS;
    this.seen = old ? { side: v.side, ground: change.old, line: new Int8Array(v.side ** 2).fill(NOBODY) } : this.floor;
    const n = old ? change.n : this.ahead ? v.n + 1 : v.n;
    if (n !== this.seenN) {
      this.seenN = n;
      this.waves.clear();
      this.lines.clear();
      this.ghosts = [];
      this.shown = this.seen.ground.slice();
      this.drawn(this.seen);
    } else this.changed(this.seen);
    this.events();
    const { side, ground } = this.seen;
    if (this.tops.length !== ground.length) this.tops = new Float32Array(ground.length);
    const home = { x: side >> 1, z: side - 2 };
    ground.forEach((_, i) => {
      const { x, z } = at(i, side);
      const from = FULL_MS + 220 + Math.hypot(x - home.x, z - home.z) * 55;
      this.tile(i, change && !old ? pop(part(since, from, from + 240)) : 1);
    });
    this.paintLines();
    this.clockFrame();
    this.rain();
    this.planned();
    if (change && !old) this.fliesOff(change, part(since, FULL_MS, FULL_MS + 800));
    const [me, all] = [this.me, [...this.figures.keys()]];
    this.sides.frame([...all.filter((a) => a === me), ...all.filter((a) => a !== me)].flatMap((a) => {
      const on = (a === me ? this.track : this.tracks.get(a))?.tile(this.seenAt(a));
      return on ? [[a, on] as const] : [];
    }), this.dt);
    this.walkAll((a) => this.under(a));
    this.stand();
    for (const f of this.figures.values()) for (const o of [f.shade, f.ring]) if (o) o.visible = true;
    if (change && !old && !this.together) this.leap(change, part(since, FULL_MS, CHANGE_MS), home);
    this.floating();
    for (const m of this.all) m.done();
    this.camera(300);
  }

  private tile(i: number, up: number): void {
    const { seen: f, now } = this;
    const { x, z } = at(i, f.side);
    const g = f.ground[i]!;
    const shade = (x + z) & 1;
    this.tops[i] = 0;
    if (up <= 0) return;
    if (g === HOLE) {
      this.posts.put({ x, y: -0.2, z, sx: 1, sy: 0.75 * up, color: 0xd9cfc0 });
      this.posts.put({ x, y: 0.55 * up - 0.02, z, sx: 1.16, sy: 0.1, color: 0xcabda9 });
      return;
    }
    let y = 0;
    let size = up;
    this.color.setHex(CANVAS[shade]!);
    let who = g;
    const w = this.waves.get(i);
    if (w) {
      const p = part(now, w.at, w.at + 340);
      if (p <= 0) who = w.before;
      else {
        y += Math.sin(p * Math.PI) * 0.26;
        size = 0.9 + 0.1 * pop(p);
      }
      if (p >= 1) this.waves.delete(i);
    }
    const maybe = this.unsure.has(i);
    if (maybe) who = this.shown[i]!;
    if (who >= 0) {
      this.color.setHex(this.paint(who));
      if (shade) this.color.lerp(this.mixed.setHex(0xffffff), 0.12);
      y += GROUND;
      // The first time somebody has to find out that this is where a line ends.
      if (who === this.mineIs && this.green && this.pot < POT - 2) this.color.lerp(this.mixed.setHex(0xffffff), 0.22 + 0.22 * Math.sin(now / 130));
    }
    if (maybe) this.color.lerp(this.mixed.setHex(this.paint(g)), 0.42);
    this.tiles.put({ x, y, z, sx: size, sy: 1, color: this.color });
    this.tops[i] = y + (f.line[i]! >= 0 ? STROKE : 0);
  }

  /* ---------------- lines ---------------- */

  /** A stroke begins wide and gets thin, as the pot gets empty. */
  private wide(k: number): number {
    return 0.62 - 0.36 * clamp(k / POT);
  }
  private paintLines(): void {
    const { seen: f, now } = this;
    const { side } = f;
    const threatened = new Set<number>();
    const { drops } = this.v;
    for (let k = 0; k + 2 < drops.length; k += 3) if (drops[k + 1]! > this.t && this.t > drops[k + 1]! - DROP_MS) threatened.add(f.line[drops[k]!]!);
    if (this.together && this.nearLine()) threatened.add(this.mineIs);
    const hue = (who: number): THREE.Color => {
      this.color.setHex(this.paint(who));
      return threatened.has(who) ? this.color.lerp(this.mixed.setHex(0x2a2436), 0.3 + 0.3 * Math.sin(now / 45)) : this.color;
    };
    for (const [i, s] of this.lines) {
      const to = at(i, side);
      const wide = this.wide(s.k);
      this.joints.put({ ...to, y: STROKE, sx: wide, sy: 0.1, color: hue(s.who) });
      if (s.from < 0) {
        for (const d of [1, 2] as const) {
          const by = nextTo(to, d);
          if (by.x < side && by.z < side && f.line[by.z * side + by.x] === s.who) this.stretch(to, by, 0, 1, wide, STROKE);
        }
      } else if (f.line[s.from] === s.who || f.ground[s.from] === s.who) this.stretch(at(s.from, side), to, f.ground[s.from] === s.who ? 0.5 : 0, 1, wide, STROKE);
    }
    // It grows below whoever draws it.
    this.run.players.forEach((_, who) => {
      const track = this.trackOf(who);
      if (!track || this.change) return;
      const { from, to, p } = track.pose(this.seenOf(who));
      const [a, b] = [from.z * side + from.x, to.z * side + to.x];
      if (p <= 0 || p >= 1 || f.ground[b] === who || f.line[b] === who) return;
      const own = f.ground[a] === who;
      if (own ? p <= 0.5 : f.line[a] !== who) return;
      const wide = this.wide((this.lines.get(a)?.k ?? -1) + 1);
      hue(who);
      this.stretch(from, to, own ? 0.5 : 0, p, wide, STROKE);
      this.joints.put({ x: mix(from.x, to.x, p), y: STROKE, z: mix(from.z, to.z, p), sx: wide, sy: 0.1, color: this.color });
    });
    this.ghosts = this.ghosts.filter((g) => {
      const p = part(now, g.at, g.at + 420);
      if (p >= 1) return false;
      const wide = this.wide(g.k) * (1 + 0.25 * Math.sin(p * Math.PI)) * (1 - p * p);
      this.color.setHex(this.paint(g.who)).lerp(this.mixed.setHex(0xbfe6f7), clamp(p * 1.4));
      const to = at(g.i, side);
      const y = 0.03 + 0.02 * (1 - p);
      this.joints.put({ ...to, y, sx: wide, sy: 0.1, color: this.color });
      if (g.from >= 0 && (f.ground[g.from] === g.who || this.ghosts.some((o) => o.i === g.from))) this.stretch(at(g.from, side), to, 0.1, 1, wide, y);
      return true;
    });
  }
  /** A straight part between two tiles next to each other, from `p` to `q` of the way, in the color that is set. */
  private stretch(a: Tile, b: Tile, p: number, q: number, wide: number, y: number): void {
    const m = (p + q) / 2;
    const along = Math.abs(b.x - a.x) > 0.5;
    this.straight.put({ x: mix(a.x, b.x, m), y, z: mix(a.z, b.z, m), sx: along ? q - p : wide, sy: 0.1, sz: along ? wide : q - p, color: this.color });
  }
  /** Somebody else is about to cross the own line. */
  private nearLine(): boolean {
    const mine = this.mineIs;
    return this.run.players.some((_, who) => {
      const on = who === mine ? null : this.trackOf(who)?.tile(this.t);
      if (!on) return false;
      for (const [i, s] of this.lines) if (s.who === mine && Math.abs((i % this.seen.side) - on.x) + Math.abs(Math.floor(i / this.seen.side) - on.z) <= 2) return true;
      return false;
    });
  }

  /* ---------------- who is on it ---------------- */

  protected beside(a: string): Tile {
    return this.sides.of(a);
  }
  /** How high they stand: on the higher one of two tiles, and never in one that rises. */
  private under(a: string): number {
    const who = this.run.players.findIndex((p) => p.address === a);
    const { from, to, p } = this.trackOf(who)!.pose(this.seenAt(a));
    const top = p < 1 ? Math.max(this.floorAt(from.x, from.z), this.floorAt(to.x, to.z)) : this.floorAt(to.x, to.z);
    const y = Math.max(top, mix(this.feet.get(a) ?? top, top, 1 - 0.5 ** (this.dt / 40)));
    this.feet.set(a, y);
    return y;
  }
  /** With others everybody stands on their color. */
  private stand(): void {
    if (!this.together) return;
    this.run.players.forEach(({ address }, who) => {
      const f = this.figures.get(address);
      if (!f?.root.visible) return;
      this.dots.put({ x: f.at.x, y: f.at.y + 0.01, z: f.at.z, sx: 0.98, color: 0xffffff });
      this.dots.put({ x: f.at.x, y: f.at.y + 0.011, z: f.at.z, sx: 0.84, color: this.paint(who) });
    });
  }
  /** Where a tap or the mouse leads along. */
  private planned(): void {
    if (this.kit.watched) return;
    let on: Tile = this.track.last;
    for (const d of this.way) {
      on = nextTo(on, d);
      const own = this.seen.ground[on.z * this.seen.side + on.x] === this.mineIs;
      this.dots.put({ x: on.x, y: this.floorAt(on.x, on.z) + 0.02, z: on.z, sx: 0.2, color: own ? 0xffffff : this.paint(this.mineIs) });
    }
  }

  /** From the full floor onto the next one. */
  private leap(change: Change, p: number, home: Tile): void {
    const f = this.figures.get(this.run.players[0]!.address);
    const from = this.trackOf(0)?.tile(change.at);
    if (!f || !from) return;
    const [x, z] = [mix(from.x, home.x, easeBoth(p)), mix(from.z, home.z, easeBoth(p))];
    f.put(x, GROUND, z, Math.sin(p * Math.PI) * 2.6, null, this.now);
    f.shade.visible = p > 0.55;
    if (f.ring) f.ring.visible = p > 0.55;
    if (p > 0.3 && p < 1) this.rings.put({ ...home, y: GROUND + 0.02, sx: mix(2, 0.9, easeOut(part(p, 0.3, 1))), color: 0x2a2436 });
  }

  /** Around the floor: what is dark is the time that is left, and it says how many seconds. */
  private clockFrame(): void {
    const { side } = this.seen;
    const { ends, from } = this.v;
    const left = ends && from !== null ? clamp((ends - this.t) / (ends - from)) : 1;
    const last = ends > 0 && ends - this.t < 10_000 && ends > this.t;
    const beat = last ? 1 - ((ends - this.t) % 1000) / 1000 : 0;
    const seconds = ends ? Math.max(0, Math.ceil((ends - this.t) / 1000)) : ROUND_S;
    if (last) {
      if (seconds !== this.ticked) this.ear.wood(seconds % 2 ? 987.8 : 880, { g: 0.06 });
      this.ticked = seconds;
    }
    const [a, b] = [-0.92, side - 0.08];
    const round = (s: number): { edge: number; x: number; z: number } => {
      const edge = Math.min(3, Math.floor(s / (b - a)));
      const along = s - edge * (b - a);
      return { edge, x: [a + along, b, b - along, a][edge]!, z: [a, a + along, b, b - along][edge]! };
    };
    const long = (b - a) * 4;
    for (let k = 0; k < FRAME; k++) {
      const { edge, x, z } = round(((k + 0.5) / FRAME) * long);
      const on = 1 - k / FRAME <= left + 1e-6 && (FRAME - k) / FRAME <= left + 1 / FRAME;
      const wide = long / FRAME;
      this.color.setHex(on ? (last ? RED : 0x3a3346) : 0xd8cebf);
      this.rim.put({ x, y: 0.02 + (on && last ? 0.1 * Math.exp(-beat * 4) : 0), z, sx: edge % 2 ? 0.34 : wide * 1.02, sy: on ? 0.42 : 0.3, sz: edge % 2 ? wide * 1.02 : 0.34, color: this.color });
    }
    const tip = round((1 - left) * long * 0.9999);
    // As large as it has to be to be read, also on a phone.
    const unit = this.stage.h / (2 * Math.max(1, this.stage.target.dist) * Math.tan((this.stage.camera.fov * Math.PI) / 360));
    const size = clamp(34 / Math.max(1, unit), 0.8, 1.6);
    // Beside the floor, so that no drop falls behind it.
    const [offX, offZ] = [[0, -0.7], [0.45, 0], [0, 0.45], [-0.45, 0]][tip.edge]!;
    this.plate.show(seconds, last, tip.x + offX! * size, 0.24, tip.z + offZ! * size, size * (1 + (last ? 0.3 * Math.exp(-beat * 4) : 0)));
  }

  /** Where a drop will fall is seen all the time, and when: a ring closes around the tile. */
  private rain(): void {
    const { drops } = this.v;
    const f = this.seen;
    if (this.change) return;
    for (let k = 0; k + 2 < drops.length; k += 3) {
      const [i, when, hit] = [drops[k]!, drops[k + 1]!, drops[k + 2]!];
      const { x, z } = at(i, f.side);
      const p = part(this.t, when - DROP_MS, when);
      if (p <= 0) continue;
      const since = this.t - when;
      const y = this.floorAt(x, z) + 0.02;
      if (since < 0) {
        const danger = f.line[i]! >= 0;
        const safe = !danger && f.ground[i]! >= 0;
        const color = danger ? RED : BLUE;
        this.soft.put({ x, y, z, sx: 0.4 + 0.8 * p, color: 0x2f7ea8 });
        if (!safe) {
          this.rings.put({ x, y, z, sx: danger ? 1 + 0.08 * Math.sin(this.now / 45) : 0.9, color });
          this.closing.put({ x, y, z, sx: mix(2.8, 0.9, p), color });
        }
        const falls = part(since, -520, 0);
        if (falls > 0) this.drops.put({ x, y: 0.3 + (1 - easeIn(falls) * 0.4 - falls * 0.6) * 8, z, sx: 0.46, sy: 0.66, sz: 0.46, color: 0x4db8ea });
        continue;
      }
      if (since < 520) this.rings.put({ x, y, z, sx: 1 + easeOut(since / 520) * 1.8, color: 0x6cc3ea });
      if (this.wet.has(when)) continue;
      this.wet.add(when);
      if (since > 600) continue;
      const washes = hit || this.cuts.some((c) => c.by === NOBODY && c.at === when);
      this.bits.burst({ x, y: 0.1, z, n: washes ? 30 : 14, color: [0x6cc3ea, 0xbfe6f7], speed: washes ? 3 : 1.8, up: washes ? 3.6 : 2.6, ms: 560, size: 0.13, floor: 0 }, this.now);
      this.ear.air(1800, 700, { d: 150, g: washes ? 0.22 : 0.12 });
    }
  }

  /** A floor that is full turns up and flies away, onto the wall behind. */
  private fliesOff({ old, n }: Change, p: number): void {
    if (p >= 1) return;
    const { side } = this.seen;
    const q = easeIn(p) * 0.6 + p * 0.4;
    const mid = (side - 1) / 2;
    const turn = (q * Math.PI) / 2;
    const size = mix(1, 0.6, q);
    old.forEach((g, i) => {
      if (g === HOLE) return;
      const { x, z } = at(i, side);
      this.color.setHex(this.paint(Math.max(0, g), n));
      if ((x + z) & 1) this.color.lerp(this.mixed.setHex(0xffffff), 0.12);
      this.tiles.put({ x: mid + (x - mid) * size, y: GROUND + q * 12 + Math.sin(turn) * (mid - z) * size, z: mix(mid, -8, q) + Math.cos(turn) * (z - mid) * size, sx: size, rx: turn, color: this.color });
    });
  }

  private camera(soft: number): void {
    const { side } = this.truth;
    this.look({ minX: -1.2, maxX: side + 0.2, minZ: -1.3, maxZ: side, minY: 0, maxY: 0.5 }, soft);
  }

  /* ---------------- the end ---------------- */

  protected endMs(): number {
    return 2100;
  }
  protected insets(): Insets {
    const free = super.insets();
    return this.endedAt === null ? free : { ...free, bottom: free.bottom * 0.9 };
  }

  /** The floor stands up, gets a frame and hangs on the wall, and they stand in front of it. */
  protected finale(end: End | undefined, ms: number): void {
    if (!end) return;
    for (const m of this.all) m.clear();
    this.plate.sprite.visible = false;
    this.floating();
    const { side } = end;
    const up = easeBoth(this.step(ms, 450, 1500));
    const mid = (side - 1) / 2;
    const turn = (up * Math.PI) / 2;
    const high = 1.5 + side / 2;
    const ground = unpackFloor(end.ground);
    this.wall.visible = up > 0;
    this.spot.intensity = up * 1.1;
    this.wall.position.set(mid, 20, mix(-26, -0.55, up));
    ground.forEach((g, i) => {
      const { x, z } = at(i, side);
      const dz = z - mid;
      this.color.setHex(g === HOLE ? 0xd9cfc0 : CANVAS[(x + z) & 1]!);
      if (g >= 0) {
        // The first strokes are light, the last ones full.
        this.color.setHex(this.paint(g));
        const when = Number(end.when[i] ?? 0);
        this.color.lerp(this.mixed.setHex(0xffffff), when ? (5 - when) * 0.085 : 0.4);
      }
      this.tiles.put({ x, y: mix(g >= 0 ? 0.05 : 0, high - Math.sin(turn) * dz, up), z: mix(z, -0.3, up), rx: turn, sx: 1 / 0.96, sy: 1, color: this.color });
    });
    const frame = easeOut(this.step(ms, 1300, 1700));
    const wide = side + 0.7;
    for (const [dx, dy, w, h] of [[0, wide / 2, wide + 0.36, 0.36], [0, -wide / 2, wide + 0.36, 0.36], [wide / 2, 0, 0.36, wide], [-wide / 2, 0, 0.36, wide]] as const) {
      const far = (1 - frame) * 5;
      if (frame > 0) this.rim.put({ x: mid + dx + Math.sign(dx) * far, y: high + dy + Math.sign(dy) * far, z: -0.18, sx: w, sy: h, sz: 0.46, color: 0xd8a94a });
    }
    // The other floors of this run hang beside it, and above it where the window is not that wide.
    const beside = pop(this.step(ms, 1500, 2100));
    const { tall } = this.stage;
    const row = 4;
    const apart = (side - 1) / row + 0.15;
    const rows = tall ? Math.ceil(end.floors.length / row) : 0;
    end.floors.forEach((text, k) => {
      const f = unpackFloor(text);
      const s = (tall ? (apart - 0.35) / side : 0.34) * beside;
      const left = k % 2 === 0;
      const over = Math.floor(k / row);
      const inRow = Math.min(row, end.floors.length - over * row);
      const x0 = tall ? mid + ((k % row) - (inRow - 1) / 2) * apart
        : left ? -1 - side * 0.34 * 0.62 - Math.floor(k / 4) * 3.7 : side + side * 0.34 * 0.62 + Math.floor(k / 4) * 3.7;
      const y0 = tall ? high + side / 2 + 0.9 + (rows - over - 0.5) * apart : high + (k % 4 < 2 ? 2 : -2);
      f.forEach((g, i) => {
        if (g === HOLE || s <= 0) return;
        const p = at(i, side);
        this.color.setHex(this.paint(Math.max(0, g), this.v.n - end.floors.length + k));
        if ((p.x + p.z) & 1) this.color.lerp(this.mixed.setHex(0xffffff), 0.15);
        this.tiles.put({ x: x0 + (p.x - mid) * s, y: y0 - (p.z - mid) * s, z: -0.4, rx: Math.PI / 2, sx: s / 0.96, color: this.color });
      });
    });
    this.rim.put({ x: mid, y: -0.35, z: 6, sx: 90, sy: 0.5, sz: 13.2, color: 0xc9a27c });
    const n = this.run.players.length;
    this.run.players.forEach((p, i) => {
      const f = this.figures.get(p.address);
      if (!f) return;
      const walks = easeBoth(this.step(ms, 600, 1500));
      const spot = mid + (i - (n - 1) / 2) * 1.25;
      const hop = walks > 0 && walks < 1 ? Math.abs(Math.sin(walks * Math.PI * 4)) * 0.4 : p.address === this.me ? Math.max(0, swing(ms - 1700, 4, 11)) * 0.25 : 0;
      f.size = mix(0.86, 1.15, walks);
      const from = (p.address === this.me ? this.track : this.tracks.get(p.address))?.last ?? { x: mid, z: mid };
      f.put(mix(from.x, spot, walks), 0, mix(from.z, 2.6, walks), hop, null, this.now);
    });
    for (const m of this.all) m.done();
    const flat = { minX: -1, maxX: side, minZ: -1.2, maxZ: side, minY: 0, maxY: 0.5 };
    const hung = { minX: -0.9, maxX: side - 0.1, minZ: -0.4, maxZ: 1.6, minY: -0.1, maxY: high + side / 2 + 0.5 + (rows ? rows * apart + 0.4 : 0) };
    const box = Object.fromEntries((Object.keys(flat) as Array<keyof typeof flat>).map((k) => [k, mix(flat[k], hung[k], up)])) as typeof flat;
    this.look(box, up > 0 && up < 1 ? 60 : 260, { pitch: mix(0.94, 0.06, up), yaw: mix(0.26, 0, up) });
    if (this.played || ms < 500 * this.hurry) return;
    this.played = true;
    this.ear.air(500, 1800, { a: 200, d: 700, g: 0.12 });
    this.ear.wood(293.7, { g: 0.2, in: 1700 * this.hurry });
    this.ear.playback(10, 120);
    if (this.run.results?.record) this.ear.chord({ in: 2000 * this.hurry });
  }
}

const at = (i: number, side: number): Tile => ({ x: i % side, z: Math.floor(i / side) });
const css = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;

const maker: WorldMaker = { make: (kit) => new PaintRush(kit) };
export default maker;
