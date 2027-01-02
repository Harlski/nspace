/** Slide: rooms of ice in the first light of a winter morning. At the end every room they solved is a floor of a palace in a globe of glass, and one can shake it. */
import * as THREE from "three";
import { t as say } from "@nspace/i18n";
import type { Meters } from "../hallMeter.js";
import { A5, D6, E6, rung } from "./ear.js";
import { Floats } from "./floats.js";
import { Figure, Many, chance, clamp, easeBoth, easeOut, flatPlane, light, mix, part, pop, slab, softTexture, swing } from "./things.js";
import { dropPresent, present } from "./present.js";
import { WorldGame, type Told, type WorldMaker } from "./world.js";
import { WAYS, type Dir, type Hop, type Tile, type Track } from "./shared/hops.js";
import { DEEP, WIDE, frontOf, gateOf, iceMap, roomAt, slide, slideMs, spareIn, type IceRoom } from "./shared/ice.js";

type Slider = { a: string; room: number; pushes: number; ice: number; /** The rooms count, and all pushes so far decide between two who got equally far. */ moves?: number };
type View = Told & { rooms: IceRoom[]; sliders: Slider[]; /** Only in recordings from when there were so many rooms for a day. */ of?: number; ends: number; end?: End; /** In the door of this room is a present for this player (`guest/hallTable.ts`). */ gift?: number };
type End = { rooms: IceRoom[]; ways: Array<{ a: string; rooms: number[] }> };
/** Where somebody has slid: the line grows behind them. */
type Scratch = { x: number; z: number; long: number; dir: Dir; at: number; ms: number };

/** Every room has ice of another color, and the land around it and the light go with it. After the last one it begins again. */
type Look = { ice: readonly [number, number]; rock: readonly [number, number]; land: number; fir: number; top: number; mid: number };
const LOOKS: readonly Look[] = [
  { ice: [0x8fe0f2, 0x6fd0ea], rock: [0x6f93bd, 0x5f83b0], land: 0xd6ebf4, fir: 0x2f9a78, top: 0x8cc8ec, mid: 0xeaf5fa },
  { ice: [0xcdb8fa, 0xb9a0f4], rock: [0x8577bd, 0x7668b0], land: 0xe4dcf7, fir: 0x4f7fb8, top: 0xa694e6, mid: 0xf3ecfd },
  { ice: [0x9fecc4, 0x80e0ae], rock: [0x6aa09a, 0x5a908c], land: 0xd9f2e4, fir: 0x2c8a5e, top: 0x8cdcc0, mid: 0xeefaf2 },
  { ice: [0xffbdd2, 0xffa3c1], rock: [0xa9789f, 0x9a6991], land: 0xfbe2ea, fir: 0x3f9482, top: 0xf0a2c0, mid: 0xfff0f3 },
  { ice: [0xffdc94, 0xffcc70], rock: [0xa88a78, 0x987a69], land: 0xfcecd2, fir: 0x5c9a58, top: 0xf7bd7c, mid: 0xfff6e6 },
  { ice: [0x9dbcff, 0x7fa6fb], rock: [0x6a7cb8, 0x5b6dab], land: 0xdae4fb, fir: 0x2f86a0, top: 0x7f9cec, mid: 0xecf1ff },
];
const lookOf = (room: number): Look => LOOKS[((room % LOOKS.length) + LOOKS.length) % LOOKS.length]!;
/** What flies when they get through a gate. */
const CONFETTI = [0xffd75e, 0xff6f91, 0x58bdf7, 0x7ee0a8, 0xb9a0f4, 0xffffff] as const;
/** So far to the sides stands something. Nobody sees further. */
const WOODS = 13;
const WALLS = [0xd9674f, 0xe9a13b, 0x7a63c9, 0x2f9aa8] as const;
const SNOW = 0xffffff;
/** Crystals around the feet: pushes that are left. More of them are not counted by anybody. */
const CRYSTALS = 12;
/** From here on there are nearly none. */
const FEW = 2;
/** The camera goes on to the next room a moment before they are through its gate, so that they never leave the picture. */
const AHEAD_MS = 150;
/** So long flies a crystal that broke off, and one that comes from a gate. */
const BREAKS_MS = 520;
const COMES_MS = 480;
/** So many pushes are remembered on the way. They count where they come to rest, however long that takes. */
const AHEAD = 3;
/** How long it says how a room went. */
const HOW_MS = 2400;
/** Out of crystals: that is to be seen before the picture of the end begins. */
const OUT_MS = 1100;

class Slide extends WorldGame<View> {
  private readonly tiles: Many;
  private readonly rocks: Many;
  private readonly snow: Many;
  private readonly lines: Many;
  private readonly glow: Many;
  private readonly crystal: Many;
  private readonly flakes: Many;
  private readonly palace: Many;
  private readonly roofs: Many;
  private readonly windows: Many;
  /** What stands around the rooms: firs, houses with light in their windows, and a snowman now and then. */
  private readonly firs: Many;
  private readonly caps: Many;
  private readonly boxes: Many;
  private readonly balls: Many;
  private readonly panes: Many;
  private readonly tops: Many;
  private readonly shades: Many;
  private readonly land: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>;
  /** The room for which it was built. */
  private around = Number.NaN;
  /** The rooms. At the end they go small into the globe. */
  private readonly place = new THREE.Group();
  private readonly globe: THREE.Group;
  private readonly color = new THREE.Color();
  private readonly mixed = new THREE.Color();
  private open: (x: number, z: number) => boolean = () => false;
  private readonly rooms = new Map<number, IceRoom>();
  private scratches: Scratch[] = [];
  /** `pushed`: they wanted to go there. Otherwise a slide ended there. */
  private bump: { x: number; z: number; at: number; dir: Dir; pushed: boolean } | null = null;
  /** Pressed on the way, and there is a wall. */
  private knocks: Dir | null = null;
  private slid = 0;
  /** Pushes of the own player in this room, and how the last room went. */
  private used = 0;
  private solved: { at: number; more: number } | null = null;
  /** Pushes that the server has not counted yet are taken off right away. */
  private ice = -1;
  private stops: Array<{ at: number; x: number; z: number; dir: Dir }> = [];
  private readonly floats: Floats;
  private readonly arrow: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>;
  /** The mouse, in the window. Null without one. */
  private mouse: { x: number; y: number } | null = null;
  /** The last push, or what they wanted: the arrow of it stays for a moment. */
  private aimed: { x: number; z: number; dir: Dir; at: number; can: boolean } | null = null;
  /** The room in the middle of the picture. In between while it changes. */
  private lit = 0;
  private fresh = true;
  private shaken = 0;
  private done = new Set<string>();
  /** The present in a door, and when they got it. */
  private box: { room: number; box: THREE.Group; at: number | null } | null = null;

  constructor(...args: ConstructorParameters<typeof WorldGame>) {
    super(...args);
    this.steer.mode = "swipe";
    const { scene, sky } = this.stage;
    const sun = new THREE.DirectionalLight(0xfff0dc, 1.7);
    sun.position.set(-6, 8, 3);
    scene.add(new THREE.HemisphereLight(0xf4fbff, 0x9fb6d6, 2), sun);
    this.land = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2) as THREE.PlaneGeometry, new THREE.MeshLambertMaterial({ color: lookOf(0).land }));
    this.land.position.y = -0.18;
    this.place.add(this.land);
    sky.turn({ top: lookOf(0).top, mid: lookOf(0).mid, low: lookOf(0).land }, true);
    const cone = new THREE.ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0);
    this.shades = new Many(this.place, flatPlane(), new THREE.MeshBasicMaterial({ map: softTexture(), color: 0x24345e, transparent: true, opacity: 0.3, depthWrite: false }), 260, { order: 1 });
    this.firs = new Many(this.place, cone, new THREE.MeshLambertMaterial({ flatShading: true }), 700);
    this.caps = new Many(this.place, cone, new THREE.MeshLambertMaterial({ flatShading: true }), 700);
    this.boxes = new Many(this.place, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial(), 120);
    this.balls = new Many(this.place, new THREE.IcosahedronGeometry(0.5, 2), new THREE.MeshLambertMaterial(), 120);
    // Four sides, and the sides along the walls.
    this.tops = new Many(this.place, new THREE.ConeGeometry(0.7071, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 30);
    this.panes = new Many(this.place, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 80);
    this.tiles = new Many(this.place, slab(0.985, 0.3, 0.03), new THREE.MeshLambertMaterial(), 420);
    this.rocks = new Many(this.place, new THREE.DodecahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 260);
    this.snow = new Many(this.place, new THREE.IcosahedronGeometry(0.5, 2), new THREE.MeshLambertMaterial(), 520);
    this.lines = new Many(this.place, flatPlane(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), 260, { order: 1 });
    this.glow = new Many(this.place, flatPlane(), light(softTexture()), 60, { order: 2 });
    this.crystal = new Many(this.place, new THREE.OctahedronGeometry(0.5), new THREE.MeshLambertMaterial({ emissive: 0x3a90c8, emissiveIntensity: 0.35, flatShading: true }), 40, { order: 4 });
    this.flakes = new Many(scene, new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color: 0xffffff }), 320, { order: 5 });
    this.palace = new Many(scene, new THREE.CylinderGeometry(0.5, 0.52, 1, 8).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 240);
    this.roofs = new Many(scene, new THREE.ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 80);
    this.windows = new Many(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 400);
    this.globe = globe();
    this.arrow = arrow();
    this.floats = new Floats(scene);
    scene.add(this.place, this.globe, this.arrow);
    const { canvas } = this.stage;
    canvas.addEventListener("pointermove", this.pointed);
    canvas.addEventListener("pointerleave", this.unpointed);
  }
  private readonly pointed = (e: PointerEvent): void => {
    this.mouse = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : null;
  };
  private readonly unpointed = (): void => {
    this.mouse = null;
  };

  get ink(): "dark" {
    return "dark";
  }
  protected figure(address: string, me: boolean, name: string): Figure {
    return new Figure(this.stage, address, me, name, 0x2f74ad);
  }

  protected begin(): void {
    this.rooms.clear();
    this.scratches = [];
    this.stops = [];
    this.bump = this.aimed = this.knocks = null;
    this.slid = this.shaken = 0;
    this.done.clear();
    this.floats.clear();
    this.globe.visible = this.arrow.visible = false;
    this.keep(this.v);
    this.ice = this.slider()?.ice ?? -1;
    this.used = this.slider()?.pushes ?? 0;
    this.solved = null;
    if (this.box) dropPresent(this.box.box);
    this.box = null;
    this.fresh = true;
    this.around = Number.NaN;
  }
  private slider(): Slider | undefined {
    return this.v.sliders.find((s) => s.a === this.me);
  }
  private keep(v: View): void {
    let grew = false;
    for (const r of v.rooms) if (!this.rooms.has(r.n)) (grew = true), this.rooms.set(r.n, r);
    if (grew) this.open = iceMap([...this.rooms.values()]);
  }
  protected told(v: View, before: View | null): void {
    this.keep(v);
    const s = this.slider();
    // Nothing is on its way any more: what the server says counts.
    if (s && before && this.t > this.track.landsAt + 500) this.ice = s.ice;
  }

  timeLeft(): number | null {
    return this.v.ends ? 1 - part(this.t, 0, this.v.ends) : null;
  }

  /** A player on the way, with the time at which they are seen. */
  private seen(a: string): { track: Track; t: number } {
    return { track: a === this.me ? this.track : (this.tracks.get(a) ?? this.track), t: this.seenAt(a) };
  }
  /** What a room gives to whoever comes into it. */
  private gift(room: number): number {
    return (this.rooms.get(room)?.pushes ?? 0) + spareIn(room);
  }
  /**
   * The crystals somebody has at this moment: one goes with each push, and those of the next room come at its gate.
   * -1: here pushes cost nothing. The number that is known counts all pushes, also those that are not seen yet.
   */
  private crystals(s: Slider): number {
    let n = s.a === this.me && !this.kit.watched ? this.ice : s.ice;
    if (s.ice < 0) return -1;
    const { track: { hops }, t } = this.seen(s.a);
    for (let i = hops.length - 1; i > 0; i--) {
      const gate = gateOf(hops[i - 1]!, hops[i]!);
      const gift = gate ? this.gift(gate.room + 1) : 0;
      if (hops[i]!.at > t) n += 1 - gift;
      else {
        if (gate && gate.at > t) n -= gift;
        break;
      }
    }
    return Math.max(0, n);
  }

  meters(): Meters {
    const { v } = this;
    const mine = this.slider();
    if (!mine) return {};
    const n = this.crystals(mine);
    const { pushes, moves } = mine;
    const counts = moves !== undefined;
    const at = this.here() + 1;
    // The first push of all shows what a push costs, and the first gate what comes back.
    const { hops } = this.track;
    const first = at === 1 && (pushes === 1 || (hops.length > 1 && !!gateOf(hops.at(-2)!, hops.at(-1)!)));
    const few = n >= 0 && n <= FEW;
    // The last one may lead through a gate.
    const rests = this.seen(this.me).t >= this.track.landsAt;
    const hint = n === 0 ? (rests ? "out" : null) : few ? "few" : first ? (mine.moves !== undefined || v.of ? "daily" : v.ends ? "race" : "cost") : n > 0 && pushes === 0 && (at === 2 || at === 3) ? (at === 2 ? "new" : "best") : null;
    // How the last room went is where its points came from.
    const { solved } = this;
    const how = solved && (!v.ends || counts) && !few && !this.kit.watched && this.t >= solved.at && this.t < solved.at + HOW_MS ? solved : null;
    const left = Math.max(0, Math.ceil((v.ends - Math.max(0, this.t)) / 1000));
    return {
      ...(counts ? { unit: say("hall.unit.rooms", { n: this.run.players.find((p) => p.address === this.me)?.points ?? 0 }) } : {}),
      stage: counts ? say("hall.moves", { n: moves }) : v.of ? say("hall.stage.roomOf", { n: Math.min(v.of, at), of: v.of }) : say("hall.stage.room", { n: at }),
      ...(n >= 0 ? { store: { icon: "crystal" as const, n, low: few, label: say("hall.hint.slide.left", { n }) } } : {}),
      ...(v.ends ? { store: { icon: "clock" as const, n: left, low: left <= 10, label: say("hall.hint.slide.seconds", { n: left }) }, ...(this.v.sliders.length > 1 ? { people: this.ahead() } : {}) } : {}),
      // Whoever has slid once knows what it is about.
      hint: how ? say(`hall.hint.slide.${how.more ? "longer" : "shortest"}`, { n: how.more }) : hint ? say(`hall.hint.slide.${hint}`, { n }) : hops.length > 1 || at > 1 ? "" : null,
      ...(few && hint ? { tone: "bad" as const } : how && !how.more ? { tone: "good" as const } : {}),
    };
  }
  /** Who is furthest, and in which room everybody is. */
  private ahead(): Array<{ a: string; text: string }> {
    const points = new Map(this.run.players.map((p) => [p.address, p.points]));
    // On a phone held upright there is no space for more than the number.
    const short = this.stage.tall && points.size > 3;
    return [...this.v.sliders].sort((p, q) => (points.get(q.a) ?? 0) - (points.get(p.a) ?? 0)).map((s) => ({ a: s.a, text: short ? String(s.room + 1) : say("hall.stage.room", { n: s.room + 1 }) }));
  }

  protected free(): boolean {
    return this.ice !== 0 && !(this.v.of && roomAt(this.track.last.z) >= this.v.of);
  }
  protected leads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = slide(this.open, from, dir);
    // Nobody leaves before it begins.
    if (this.waiting && to.z <= -DEEP) return null;
    return to.tiles ? { x: to.x, z: to.z, ms: slideMs(to.tiles) } : null;
  }
  protected waitLeads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    return this.leads(from, dir);
  }
  protected waitTapped(on: Tile): void {
    this.tapped(on);
  }
  protected waitHopped(hop: Hop, dir: Dir): void {
    this.slides(hop, dir);
  }
  /** Which way a push goes that means this place. */
  private towardsIt(on: Tile): Dir | null {
    const { x, z } = this.track.last;
    const [dx, dz] = [on.x - x, on.z - z];
    if (Math.hypot(dx, dz) < 0.5) return null;
    return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0;
  }
  protected tapped(on: Tile): void {
    const dir = this.towardsIt(on);
    if (dir === null || !this.free()) return;
    if (this.leads(this.track.last, dir)) {
      this.way = [dir];
      this.aims(dir, true);
    } else if (this.t >= this.track.landsAt) this.bumped(dir);
  }
  private aims(dir: Dir, can: boolean): void {
    const { x, z } = this.track.last;
    this.aimed = { x, z, dir, at: this.now, can };
  }

  protected hopped(hop: Hop, dir: Dir): void {
    this.knocks = null;
    const from = this.track.hops.at(-2)!;
    const gate = gateOf(from, hop);
    this.used++;
    if (gate) {
      this.solved = { at: gate.at, more: Math.max(0, this.used - (this.rooms.get(gate.room)?.pushes ?? this.used)) };
      this.used = 0;
    }
    if (this.ice > 0) this.ice += (gate ? this.gift(gate.room + 1) : 0) - 1;
    this.slides(hop, dir);
  }
  /** What a push leaves on the ice, and what it sounds like. */
  private slides(hop: Hop, dir: Dir): void {
    const from = this.track.hops.at(-2)!;
    const tiles = Math.abs(hop.x - from.x) + Math.abs(hop.z - from.z);
    this.aimed = { x: from.x, z: from.z, dir, at: this.now, can: true };
    this.scratches.push({ x: from.x, z: from.z, long: tiles, dir, at: hop.at, ms: hop.ms });
    if (this.scratches.length > 120) this.scratches.shift();
    this.ear.air(1200, 3500, { a: 30, d: 60 + tiles * 60, g: 0.34 });
    this.stops.push({ at: hop.at + hop.ms, x: hop.x, z: hop.z, dir });
    const w = WAYS[dir]!;
    this.bits.burst({ x: from.x - w.x * 0.4, y: 0.05, z: from.z - w.z * 0.4, n: 9, color: [SNOW, 0x9fdcff], speed: 1.6, up: 1.5, ms: 460, size: 0.09, floor: 0 }, this.now);
  }
  /** What is pressed on the way waits until they come to rest, and the arrow is there already. */
  private remember(): void {
    if (this.t < this.track.landsAt) {
      const dir = this.steer.take(performance.now());
      if (dir === null || !this.free()) return;
      if (this.way.length) this.way = [...this.way, dir].slice(0, AHEAD);
      else if (this.leads(this.track.last, dir)) this.way = [dir];
      else this.knocks = dir;
    } else if (this.knocks !== null) {
      this.bumped(this.knocks);
      this.knocks = null;
    }
  }
  /** There is a wall: they lean against it, and it answers. It costs nothing. */
  protected bumped(dir: Dir): void {
    const { x, z } = this.track.last;
    const w = WAYS[dir]!;
    this.bump = { x, z, at: this.now, dir, pushed: true };
    this.aims(dir, false);
    this.bits.burst({ x: x + w.x * 0.5, y: 0.3, z: z + w.z * 0.5, n: 6, color: SNOW, speed: 1.1, up: 1.6, ms: 420, size: 0.09, floor: 0 }, this.now);
    if (this.ear.often("bump", 120)) this.ear.wood(246.9, { g: 0.09 });
  }
  /** Against a wall, a little of the way and back. With others, not all on the same spot. */
  protected beside(a: string): Tile {
    if (a !== this.me) {
      const i = this.run.players.filter((p) => p.address !== this.me).findIndex((p) => p.address === a);
      // Behind this player, who is always in front.
      const turn = Math.PI * (1 + (i + 0.5) / Math.max(1, this.run.players.length - 1));
      return { x: Math.cos(turn) * 0.24, z: Math.sin(turn) * 0.24 };
    }
    const { bump } = this;
    const p = bump ? part(this.now, bump.at, bump.at + (bump.pushed ? 190 : 130)) : 1;
    if (!bump || p >= 1 || this.stage.still) return { x: 0, z: 0 };
    const [w, far] = [WAYS[bump.dir]!, Math.sin(p * Math.PI) * (bump.pushed ? 0.2 : 0.07)];
    return { x: w.x * far, z: w.z * far };
  }

  /** They came to rest against something. */
  private stopped(): void {
    for (const s of this.stops.splice(0)) {
      if (s.at > this.t) {
        this.stops.push(s);
        continue;
      }
      this.bump = { x: s.x, z: s.z, at: this.now, dir: s.dir, pushed: false };
      const w = WAYS[s.dir]!;
      this.bits.burst({ x: s.x + w.x * 0.45, y: 0.15, z: s.z + w.z * 0.45, n: 12, color: [SNOW, 0xd4efff], speed: 1.9, up: 2.2, ms: 560, size: 0.1, floor: 0 }, this.now);
      this.ear.earn(rung(this.slid++), "glass", { g: 0.17 });
    }
  }
  /** Through a gate, by anybody. */
  private passed(): void {
    for (const [a, f] of this.figures) {
      const { track, t } = this.seen(a);
      const { from, to } = track.pose(t);
      const gate = gateOf(from, to);
      if (!gate || t < gate.at || t > gate.at + 400 || this.done.has(`${a}:${gate.at}`)) continue;
      this.done.add(`${a}:${gate.at}`);
      const r = this.rooms.get(gate.room);
      if (!r) continue;
      const z = frontOf(r.n) - DEEP;
      for (const side of [-0.62, 0.62]) this.bits.burst({ x: r.out + side, y: 1.2, z, n: a === this.me ? 30 : 12, color: CONFETTI, speed: 2.3, up: 3.4, ms: 1100, size: 0.13 }, this.now);
      if (a !== this.me) continue;
      this.slid = 0;
      for (const [i, hz] of [A5, D6, E6, A5 * 2].entries()) this.ear.glass(hz, { g: 0.11, in: i * 75, d: 900 });
      const s = this.slider();
      const more = s?.moves !== undefined ? 1 : this.v.ends ? 100 : s && s.ice >= 0 ? this.gift(gate.room + 1) : 0;
      if (more) this.floats.say(`+${more}`, { x: 0, y: 1, z: 0, on: f.at, color: this.v.ends ? "#ffe08a" : "#a9e2ff", size: 0.62, ms: 1500, rises: 0.4 }, this.now);
    }
  }

  /* ---------------- the picture ---------------- */

  protected draw(): void {
    if (this.endedAt !== null) return;
    this.remember();
    if (!this.kit.watched) this.stopped();
    this.passed();
    const many = [this.tiles, this.rocks, this.snow, this.lines, this.glow, this.crystal, this.flakes, this.palace, this.roofs, this.windows];
    for (const m of many) m.clear();
    this.globe.visible = false;
    this.place.scale.setScalar(1);
    this.place.position.set(0, 0, 0);
    this.everything();
    for (const m of many) m.done();
    this.pointer();
    this.camera(this.fresh ? 0 : 200);
    this.fresh = false;
  }
  /** The rooms, and everybody in them. */
  private everything(): void {
    const here = this.here();
    this.lit += (here - this.lit) * (this.fresh || Math.abs(here - this.lit) > 1.5 ? 1 : 1 - 0.5 ** (this.dt / 140));
    this.ground();
    this.walkAll();
    this.presents(here);
    for (const [a, f] of this.figures) this.carried(a, f);
    this.falls();
    this.floats.frame(this.now, this.stage.still);
  }

  /** It waits in the door, and whoever gets through has it. */
  private presents(here: number): void {
    const room = this.v.gift;
    if (room !== undefined && this.box?.room !== room && (!this.box || this.now > (this.box.at ?? Infinity) + COMES_MS)) {
      if (this.box) dropPresent(this.box.box);
      this.box = { room, box: present(), at: null };
      this.place.add(this.box.box);
    }
    const gift = this.box;
    if (!gift) return;
    const r = this.rooms.get(gift.room);
    if (here > gift.room && gift.at === null) {
      gift.at = this.now;
      const { x, z } = this.figures.get(this.me)?.at ?? { x: 0, z: 0 };
      this.bits.burst({ x, y: 0.9, z, n: 34, color: CONFETTI, speed: 2.6, up: 3.8, ms: 1000, size: 0.14 }, this.now);
    }
    const q = gift.at === null ? 0 : part(this.now, gift.at, gift.at + 240);
    gift.box.visible = !!r && q < 1 && Math.abs(gift.room - here) <= 1;
    if (!r || !gift.box.visible) return;
    const t = this.stage.still ? 0 : this.now / 1000;
    gift.box.position.set(r.out, 0.95 + Math.sin(t * 2.4) * 0.08, frontOf(r.n) - DEEP);
    gift.box.rotation.set(0, Math.sin(t * 1.3) * 0.5 + 0.5, Math.sin(t * 1.9) * 0.07);
    gift.box.scale.setScalar(1.15 * (1 - q * q));
  }

  /** The room this player is in, as it is seen: the next one from its gate on, and not from the push that leads there. */
  private here(): number {
    const { track, t } = this.seen(this.me);
    const { from, to } = track.pose(t);
    const gate = gateOf(from, to);
    return Math.max(0, !gate ? roomAt(to.z) : gate.room + (t >= gate.at - AHEAD_MS ? 1 : 0));
  }
  /** 1 in the room where they are, and 0 in the next ones. */
  private nearness(n: number): number {
    return clamp(1 - Math.abs(n - this.lit));
  }

  private ground(): void {
    const here = this.here();
    this.turn(here);
    for (const r of this.rooms.values()) {
      if (Math.abs(r.n - here) > 2) continue;
      const near = this.nearness(r.n);
      const look = lookOf(r.n);
      const front = frontOf(r.n);
      const rocks = new Set(r.rocks);
      for (let i = 0; i < WIDE * DEEP; i++) {
        const [x, z] = [i % WIDE, front - (DEEP - 1) + Math.floor(i / WIDE)];
        // What is behind them keeps its color. What is ahead has a little of it.
        this.color.setHex(look.ice[(x + z) & 1]!).lerp(this.mixed.setHex(0xf4f8fc), (r.n < here ? 0.25 : 0.55) * (1 - near));
        this.tiles.put({ x, y: 0, z, sx: 1, color: this.color });
        if (rocks.has(i)) this.rock(x, z, mix(0.85, 1, near), look);
      }
      this.wall(r, near);
      // The way out glows a little.
      const breath = this.stage.still ? 0.5 : 0.5 + 0.5 * Math.sin(this.now / 620);
      if (near > 0) this.glow.put({ x: r.out, y: 0.02, z: front - DEEP, sx: 2, color: this.color.setHex(0xffc27a).multiplyScalar((0.3 + 0.14 * breath) * near) });
    }
    for (const s of this.scratches) {
      if (roomAt(s.z) < here - 2) continue;
      const w = WAYS[s.dir]!;
      const long = s.long * part(this.t, s.at, s.at + s.ms) + 0.3;
      const mid = (long - 0.3) / 2;
      this.lines.put({ x: s.x + w.x * mid, y: 0.006, z: s.z + w.z * mid, sx: w.x ? long : 0.05, sz: w.x ? 0.05 : long, color: 0xffffff });
    }
  }

  /** The land and the light of the room they are in. What stands there is only built when they get to another one. */
  private turn(here: number): void {
    const k = this.fresh ? 1 : 1 - 0.5 ** (this.dt / 240);
    this.land.material.color.lerp(this.mixed.setHex(lookOf(here).land), k);
    if (this.around === here) return;
    this.around = here;
    this.land.position.set((WIDE - 1) / 2, -0.18, frontOf(here));
    const { top, mid, land } = lookOf(here);
    this.stage.sky.turn({ top, mid, low: land }, this.fresh);
    const all = [this.firs, this.caps, this.boxes, this.balls, this.panes, this.tops, this.shades];
    for (const m of all) m.clear();
    // One in front of the first room, too.
    for (let n = Math.max(-1, here - 2); n <= here + 2; n++) this.woods(n);
    for (const m of all) m.done();
  }
  private woods(n: number): void {
    const front = frontOf(n);
    const look = lookOf(n);
    for (let k = 0; k <= DEEP; k++)
      for (let i = -WOODS; i < WIDE + WOODS; i++) {
        // Around the rooms, and before the first one all over, but not right in front of somebody.
        if (n < 0 ? k > DEEP - 3 : i > -3 && i < WIDE + 1) continue;
        const c = chance(n * 977 + k * 131 + i * 17 + 5);
        const far = i < 0 ? -i : i - WIDE + 1;
        const [x, z] = [i + chance(c * 991) * 0.7 - 0.35, front - k + chance(c * 773) * 0.7 - 0.35];
        // One house on each side of a room, and between them the firs leave it some space.
        const home = (k === 2 || k === 3) && far >= 3 && far <= 5;
        if (home && n >= 0) {
          if (k === 2 && far === 4) this.house(i, front - k - 0.5, chance(n * 53 + i), i < 0 ? 1 : -1);
        } else if (n >= 0 && k === 6 && far === 2 && chance(n * 71 + (i < 0 ? 1 : 2)) > 0.5) this.snowman(x, z);
        else if (c > (far <= 2 ? 0.8 : 0.6)) this.fir(x, z, 0.75 + chance(c * 551) * 0.75, look.fir);
      }
  }
  private fir(x: number, z: number, size: number, color: number): void {
    const y = -0.18;
    this.shades.put({ x: x + 0.12 * size, y: y + 0.01, z, sx: 1.7 * size });
    for (const [up, wide, high] of [[0.1, 1, 0.75], [0.52, 0.76, 0.68], [0.92, 0.5, 0.62]] as const) {
      this.firs.put({ x, y: y + up * size, z, sx: wide * size, sy: high * size, sz: wide * size, ry: x * 3, color });
      this.caps.put({ x, y: y + (up + high * 0.5) * size, z, sx: wide * 0.56 * size, sy: high * 0.54 * size, sz: wide * 0.56 * size, ry: x * 3, color: SNOW });
    }
  }
  private house(x: number, z: number, c: number, faces: 1 | -1): void {
    const y = -0.18;
    this.shades.put({ x, y: y + 0.01, z, sx: 3.4 });
    this.boxes.put({ x, y, z, sx: 1.5, sy: 0.95, sz: 1.3, color: WALLS[Math.floor(c * WALLS.length)]! });
    this.boxes.put({ x: x + 0.4 * faces, y: y + 1.1, z: z - 0.25, sx: 0.24, sy: 0.75, sz: 0.24, color: 0x8b5a4a });
    this.tops.put({ x, y: y + 0.9, z, sx: 1.9, sy: 0.95, sz: 1.7, color: SNOW });
    for (const dx of [-0.38, 0.38]) this.panes.put({ x: x + dx, y: y + 0.5, z: z + 0.66, sx: 0.32, sy: 0.36, sz: 0.04, color: 0xffd36b });
    this.panes.put({ x: x + 0.76 * faces, y: y + 0.5, z, sx: 0.04, sy: 0.36, sz: 0.34, color: 0xffd36b });
  }
  private snowman(x: number, z: number): void {
    const y = -0.18;
    this.shades.put({ x, y: y + 0.01, z, sx: 1.5 });
    for (const [up, r] of [[0.3, 0.84], [0.85, 0.6], [1.26, 0.42]] as const) this.balls.put({ x, y: y + up, z, sx: r, color: SNOW });
    for (const dx of [-0.08, 0.08]) this.balls.put({ x: x + dx, y: y + 1.33, z: z + 0.19, sx: 0.06, color: 0x1f2348 });
    this.balls.put({ x, y: y + 1.24, z: z + 0.26, sx: 0.08, sy: 0.08, sz: 0.3, color: 0xff8a3c });
    this.boxes.put({ x, y: y + 1.42, z, sx: 0.46, sy: 0.05, sz: 0.46, color: 0x2a2f55 });
    this.boxes.put({ x, y: y + 1.44, z, sx: 0.28, sy: 0.28, sz: 0.28, color: 0x2a2f55 });
  }

  /** Which way a push would go, or has just gone. Not where it ends: that is the riddle. */
  private pointer(): void {
    const { aimed, mouse, now } = this;
    const m = this.arrow;
    const rests = this.t >= this.track.landsAt;
    let show: { x: number; z: number; dir: Dir; can: boolean; strong: number } | null = null;
    const age = aimed ? now - aimed.at : Infinity;
    if (aimed && age < 420) show = { ...aimed, strong: 1 - part(age, 220, 420) };
    else if (this.way.length) show = { x: this.track.last.x, z: this.track.last.z, dir: this.way[0]!, can: true, strong: 0.8 };
    else if (mouse && rests && !this.kit.watched && this.run.phase === "go" && this.free()) {
      const on = this.stage.ground(mouse.x, mouse.y);
      const dir = on && this.towardsIt(on);
      if (dir !== null) show = { x: this.track.last.x, z: this.track.last.z, dir, can: !!this.leads(this.track.last, dir), strong: 0.6 };
    }
    m.visible = !!show;
    if (!show) return;
    const w = WAYS[show.dir]!;
    m.position.set(show.x + w.x * 0.62, 0.03, show.z + w.z * 0.62);
    m.rotation.y = Math.atan2(-w.x, -w.z);
    m.scale.set(1, 1, show.can ? 1 : 0.5);
    // Where there is a wall, it lies on top of it.
    m.material.depthTest = show.can;
    m.renderOrder = show.can ? 3 : 8;
    m.material.color.setHex(show.can ? 0x1f6fb4 : 0xd0526a);
    m.material.opacity = show.strong * (show.can ? 1 : 0.8);
  }

  /** What they came against gives a little, and swings back. */
  private shakes(x: number, z: number): [number, number] {
    const { bump } = this;
    if (!bump || this.stage.still) return [0, 0];
    const w = WAYS[bump.dir]!;
    if (bump.x + w.x !== x || bump.z + w.z !== z) return [0, 0];
    const far = (bump.pushed ? 0.13 : 0.1) * Math.max(0, swing(this.now - bump.at, 9, 30));
    return [w.x * far, w.z * far];
  }

  private rock(x: number, z: number, size: number, look: Look): void {
    const [dx, dz] = this.shakes(x, z);
    const c = chance(x * 13 + z * 7);
    this.rocks.put({ x: x + dx, y: 0.26, z: z + dz, sx: 0.94 * size, sy: 0.86, sz: 0.94 * size, ry: c * 6, rx: c, color: look.rock[c > 0.5 ? 0 : 1] });
    this.snow.put({ x: x + dx, y: 0.56, z: z + dz, sx: 0.74 * size, sy: 0.3, sz: 0.7 * size, color: SNOW });
  }

  /** Snow around a room. In the wall at its back is the way out, with a gate over it. */
  private wall(r: IceRoom, near: number): void {
    const front = frontOf(r.n);
    const ball = (x: number, z: number, i: number): void => {
      const c = chance(i * 3.3 + r.n);
      const [dx, dz] = this.shakes(x, z);
      this.snow.put({ x: x + dx + (c - 0.5) * 0.12, y: 0.08, z: z + dz, sx: 1.08 + c * 0.25, sy: 0.74 + c * 0.3, sz: 1.06 + c * 0.2, color: this.color.setHex(0xf3f8fc).lerp(this.mixed.setHex(0xffffff), near) });
    };
    for (let i = -1; i <= WIDE; i++) if (i !== r.out) ball(i, front - DEEP, i + 40);
    for (let k = -1; k < DEEP; k++) {
      ball(-1, front - k, k + 10);
      ball(WIDE, front - k, k + 20);
    }
    if (!r.n) for (let i = 0; i < WIDE; i++) ball(i, 1, i + 60);
    this.tiles.put({ x: r.out, y: 0, z: front - DEEP, sx: 1, color: 0xffe9cf });
    for (const side of [-0.62, 0.62]) {
      this.palace.put({ x: r.out + side, y: 0, z: front - DEEP, sx: 0.24, sy: 1.15, sz: 0.24, color: 0xb9dcf0 });
      this.crystal.put({ x: r.out + side, y: 1.32, z: front - DEEP, sx: 0.24, sy: 0.36, sz: 0.24, ry: this.stage.still ? 0 : this.now / 900, color: 0xffd9a0 });
    }
  }

  /** The crystals somebody carries are their pushes: one breaks off with each of them, and new ones come from a gate. */
  private carried(a: string, f: Figure): void {
    f.hop = 0;
    const s = this.v.sliders.find((k) => k.a === a);
    if (a !== this.me || !s || s.ice < 0) return;
    const { track, t } = this.seen(a);
    const { x, z } = f.at;
    const all = this.crystals(s);
    const n = Math.min(CRYSTALS, all);
    const few = all <= FEW;
    const turns = this.stage.still ? 0 : this.now / 2600;
    const gap = (2 * Math.PI) / Math.max(1, n);
    this.gap += (gap - this.gap) * (this.fresh ? 1 : 1 - 0.5 ** (this.dt / 90));
    const { from, to } = track.pose(t);
    const gate = gateOf(from, to);
    // The last ones have just come.
    const old = gate && t >= gate.at ? n - this.gift(gate.room + 1) : n;
    for (let i = 0; i < n; i++) {
      const turn = i * this.gap + turns;
      const beat = few && !this.stage.still ? 1 + 0.25 * Math.sin(this.now / 110) : 1;
      const q = i < old || !gate ? 1 : easeBoth(part(t, gate.at + (i - old) * 45, gate.at + (i - old) * 45 + COMES_MS));
      const [cx, cy, cz] = [x + Math.cos(turn) * 0.62, 0.22 + (this.stage.still ? 0 : 0.04 * Math.sin(this.now / 300 + i * 2)), z + Math.sin(turn) * 0.62];
      // They fly off the two that light the gate.
      const [gx, gz] = [(this.rooms.get(gate?.room ?? -1)?.out ?? x) + (i % 2 ? 0.62 : -0.62), frontOf(gate?.room ?? 0) - DEEP];
      this.crystal.put({ x: mix(gx, cx, q), y: mix(1.32, cy, q) + Math.sin(q * Math.PI) * 0.6, z: mix(gz, cz, q), sx: 0.23 * beat, sy: 0.42 * beat, sz: 0.23 * beat, ry: -turn + (1 - q) * 9, color: few ? 0xff8a66 : 0x58bdf7 });
    }
    // Each push breaks one off, and it shoots away behind them.
    const { hops } = track;
    for (let i = hops.length - 1; i > 0 && t - hops[i]!.at < BREAKS_MS; i--) {
      const [was, hop] = [hops[i - 1]!, hops[i]!];
      const q = part(t, hop.at, hop.at + BREAKS_MS);
      const far = Math.hypot(hop.x - was.x, hop.z - was.z);
      if (q <= 0 || q >= 1 || !far) continue;
      const back = 0.6 + 1.5 * easeOut(q);
      const size = 1.5 * (1 - q * q);
      this.crystal.put({ x: was.x - ((hop.x - was.x) / far) * back, y: 0.2 + Math.sin(q * Math.PI) * 0.55, z: was.z - ((hop.z - was.z) / far) * back, sx: 0.23 * size, sy: 0.42 * size, sz: 0.23 * size, rx: q * 9, rz: q * 5, color: few ? 0xff8a66 : 0x58bdf7 });
    }
    // Out of crystals, and at rest: it sinks into its own puddle.
    if (all || t < track.landsAt) return;
    f.flat = 0.22 * easeOut(part(t, track.landsAt, track.landsAt + 500));
    this.glow.put({ x, y: 0.015, z, sx: 1.7, color: this.color.setHex(0x3f9fe0).multiplyScalar(0.3) });
    if (this.done.has("out") || t > track.landsAt + 700) return;
    this.done.add("out");
    this.floats.say(say("hall.hint.slide.out"), { x, y: 1.05, z, color: "#ffb29a", size: 0.42, ms: 2000, rises: 0.25 }, this.now);
    if (this.kit.watched) return;
    for (const [i, hz] of [A5, E6 / 2, D6 / 2].entries()) this.ear.glass(hz, { g: 0.12, in: 120 + i * 130, d: 800 });
  }
  private gap = 0.5;

  /** A few flakes, always. */
  private falls(): void {
    if (this.stage.still) return;
    const { x, z } = this.stage.target;
    for (let i = 0; i < 70; i++) {
      const drop = 7 - ((this.now / (900 + chance(i) * 900) + chance(i + 5) * 7) % 7);
      this.flakes.put({ x: x - 8 + chance(i + 11) * 16 + Math.sin(this.now / 1300 + i) * 0.4, y: drop, z: z - 8 + chance(i + 17) * 15, sx: 0.05 + chance(i + 23) * 0.05, rx: i, color: 0xffffff });
    }
  }

  private camera(soft: number): void {
    const front = frontOf(this.here());
    const tall = this.stage.tall;
    this.look({ minX: tall ? -1 : -2, maxX: tall ? WIDE : WIDE + 1, minZ: front - DEEP - 0.8, maxZ: front + 0.9, minY: 0, maxY: 0.7 }, soft);
  }

  /* ---------------- the end ---------------- */

  protected endMs(end: End | undefined): number {
    const rooms = Math.max(0, ...(end?.ways ?? []).map((w) => w.rooms.length / 2));
    return 1500 + Math.min(1700, rooms * 190) + this.waits;
  }
  /** Whoever ran out of crystals sees that first. */
  private get waits(): number {
    return this.slider()?.ice === 0 ? OUT_MS : 0;
  }
  /** Shaken, and it snows. */
  turned(dx: number, dy: number): void {
    super.turned(dx, dy);
    this.shaken = Math.min(1.6, this.shaken + Math.hypot(dx, dy) * 3);
  }

  protected finale(end: End | undefined, since: number): void {
    const ms = since - this.waits * this.hurry;
    const many = [this.tiles, this.rocks, this.snow, this.lines, this.glow, this.crystal, this.flakes, this.palace, this.roofs, this.windows];
    for (const m of many) m.clear();
    this.arrow.visible = false;
    const grows = easeBoth(this.step(ms, 500, 1300));
    const mid = { x: (WIDE - 1) / 2, z: frontOf(this.here()) - (DEEP - 1) / 2 };
    // First the room, then all of them, small, under glass.
    const small = 1 - easeBoth(this.step(ms, 350, 850));
    this.place.scale.setScalar(Math.max(0.001, small));
    this.place.position.set(mid.x * (1 - small), 0, mid.z * (1 - small));
    if (small) this.everything();
    if (small < 1) {
      this.floats.clear();
      // The lights of the gates are built from what the palace is built from, and stay behind.
      for (const m of [this.palace, this.roofs, this.windows]) m.clear();
    }
    if (small && small < 1) for (const f of this.figures.values()) f.put(mix(mid.x, f.at.x, small), f.at.y, mix(mid.z, f.at.z, small), 0, null, this.now);
    const each = Math.min(190, 1700 / Math.max(1, ...(end?.ways ?? []).map((w) => w.rooms.length / 2)));
    const glass = pop(this.step(ms, 650, 1150));
    this.globe.visible = glass > 0.01;
    this.globe.position.set(mid.x, 0, mid.z);
    this.globe.scale.setScalar(Math.max(0.01, glass));
    const ways = end?.ways ?? [];
    const mine = ways.findIndex((w) => w.a === this.me);
    // One scale for all of them: whoever got further has the higher palace.
    const high = highOf(Math.max(1, ...ways.map((w) => w.rooms.length / 2))) * (ways.length > 1 ? 0.8 : 1);
    const order = [...ways.keys()].sort((a, b) => (a === mine ? -1 : b === mine ? 1 : 0));
    order.forEach((i, k) => {
      const w = ways[i]!;
      const n = w.rooms.length / 2;
      const own = k === 0;
      // The own palace in front, the others behind it and at its sides. All of them stand under the glass.
      const turn = ways.length === 2 ? -1 : mix(-1.85, 1.85, (k - 1) / Math.max(1, ways.length - 2));
      const [x, z] = own ? [mid.x, mid.z + (ways.length > 1 ? 0.5 : 0)] : [mid.x + Math.sin(turn) * 1.6, mid.z - Math.cos(turn) * 1.6];
      const size = ways.length === 1 ? 1 : own ? 0.58 : 0.36;
      this.tower(x, z, size, high, w.rooms, (f) => pop(this.step(ms, 1000 + f * each, 1000 + f * each + 300)), own);
      const f = this.figures.get(w.a);
      if (!f || ms < 1000 * this.hurry) return;
      const top = Math.min(n, Math.floor((ms / this.hurry - 1000) / each) + 1);
      f.size = own ? 1.15 : 0.6;
      f.flat = 0;
      f.show(true);
      f.shade.visible = false;
      if (f.ring) f.ring.visible = false;
      f.put(x, top * high + (n ? 0.42 * size : 0.1), z, own ? Math.max(0, swing(ms - 1200, 3, 10)) * 0.2 : 0, null, this.now);
    });
    // Snow in the globe. It settles, and goes up again when somebody shakes it.
    this.shaken *= 0.5 ** (this.dt / 900);
    const first = 1 - part(ms, 1200, 7000);
    const stir = Math.max(this.shaken, first * 0.8);
    for (let i = 0; i < 220; i++) {
      const falls = this.stage.still ? 0 : this.now / (2600 - 1500 * Math.min(1, stir)) + chance(i);
      const high = (1 - (falls % 1)) * 6.2;
      const r = Math.sqrt(chance(i + 50)) * Math.sqrt(Math.max(0, 3.3 ** 2 - (high - 2.6) ** 2)) * 0.96;
      const a = chance(i + 90) * 6.283 + (this.stage.still ? 0 : this.now / 4000) * (1 + stir);
      const there = i < 40 + 180 * Math.min(1, stir) ? 1 : 0;
      if (grows > 0.6 && there && high > 0.1) this.flakes.put({ x: mid.x + Math.cos(a) * r, y: high, z: mid.z + Math.sin(a) * r, sx: 0.07 + chance(i + 7) * 0.05, rx: i, color: 0xffffff });
    }
    for (const m of many) m.done();
    const room = { minX: -1, maxX: WIDE, minZ: mid.z - 4.4, maxZ: mid.z + 4.4, minY: 0, maxY: 0.7 };
    const under = { minX: mid.x - 3.7, maxX: mid.x + 3.7, minZ: mid.z - 1.5, maxZ: mid.z + 1.5, minY: -1.1, maxY: 6.4 };
    const box = Object.fromEntries((Object.keys(room) as Array<keyof typeof room>).map((k) => [k, mix(room[k], under[k], grows)])) as typeof room;
    this.look(box, grows > 0 && grows < 1 ? 60 : 250, { pitch: mix(0.94, 0.3, grows) });
    if (ms < 1000 * this.hurry || this.done.has("heard")) return;
    this.done.add("heard");
    this.ear.playback(12, (each * this.hurry * Math.max(1, ways[mine]?.rooms.length ?? 2)) / 2 / 2);
  }

  /** `rooms`: pushes they took, and the fewest it takes, for each floor. */
  private tower(x: number, z: number, size: number, high: number, rooms: readonly number[], grown: (floor: number) => number, own: boolean): void {
    const n = rooms.length / 2;
    let y = 0;
    for (let i = 0; i < n; i++) {
      const p = grown(i);
      if (p <= 0) break;
      const wide = wideAt(i, n) * size;
      const best = rooms[2 * i]! <= rooms[2 * i + 1]!;
      this.palace.put({ x, y, z, sx: wide * p, sy: high * p, sz: wide * p, ry: i * 0.3, color: own ? (i & 1 ? 0xd3ecfa : 0xeaf7ff) : 0xbcd3e6 });
      this.palace.put({ x, y: y + high * p - 0.06 * size, z, sx: wide * 1.14 * p, sy: 0.08 * size, sz: wide * 1.14 * p, ry: i * 0.3, color: SNOW });
      // Light in the windows of a room that was solved with the fewest pushes.
      for (let k = 0; k < 8; k++) {
        const turn = i * 0.3 + ((k + 0.5) / 8) * 2 * Math.PI;
        const r = wide * 0.472;
        this.windows.put({ x: x + Math.sin(turn) * r, y: y + high * 0.48 * p, z: z + Math.cos(turn) * r, sx: 0.17 * size * p, sy: high * 0.4, sz: 0.06, ry: turn, color: best ? 0xffc24d : 0x7fb2d4 });
      }
      y += high * p;
      if (i === n - 1) {
        this.roofs.put({ x, y, z, sx: wide * 1.1 * p, sy: 0.5 * size * p, sz: wide * 1.1 * p, color: own ? 0x5aa9dc : 0x8fb4d2 });
      }
    }
    if (n < 2 || !own) return;
    // Four small towers stand around it, as high as the lower floors.
    for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const p = grown(1);
      const [r, h] = [wideAt(0, n) * size * 0.52, high * Math.min(2.4, n * 0.6)];
      this.palace.put({ x: x + dx * r, y: 0, z: z + dz * r, sx: 0.5 * size * p, sy: h * p, sz: 0.5 * size * p, color: 0xdff2fd });
      this.roofs.put({ x: x + dx * r, y: h * p, z: z + dz * r, sx: 0.66 * size * p, sy: 0.75 * size * p, sz: 0.66 * size * p, color: 0x5aa9dc });
    }
  }

  dispose(): void {
    super.dispose();
    this.floats.dispose();
    const { canvas } = this.stage;
    canvas.removeEventListener("pointermove", this.pointed);
    canvas.removeEventListener("pointerleave", this.unpointed);
  }
}

/** From its middle towards -z, a tile and a bit long. */
function arrow(): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  const shape = new THREE.Shape(([[-0.11, 0], [-0.11, 0.6], [-0.3, 0.6], [0, 1.02], [0.3, 0.6], [0.11, 0.6], [0.11, 0]] as const).map(([x, y]) => new THREE.Vector2(x, y)));
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2) as THREE.ShapeGeometry, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
  mesh.renderOrder = 3;
  mesh.visible = false;
  return mesh;
}

/** All of a palace fits under the glass, however many floors it has. */
const highOf = (n: number): number => Math.min(0.85, 4 / Math.max(1, n));
const wideAt = (i: number, n: number): number => 2.7 - (1.7 * i) / Math.max(3, n);

function globe(): THREE.Group {
  const root = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.SphereGeometry(3.4, 48, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: "varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying vec3 n, v; void main() { float rim = pow(1.0 - abs(dot(n, v)), 2.6); float shine = smoothstep(0.93, 0.985, dot(n, normalize(vec3(-0.45, 0.62, 0.64)))); gl_FragColor = vec4(mix(vec3(0.7, 0.86, 0.97), vec3(1.0), shine), rim * 0.75 + shine * 0.55 + 0.05); }",
  }));
  glass.position.y = 2.6;
  glass.renderOrder = 8;
  const snow = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.16, 48), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  snow.position.y = -0.04;
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.75, 0.8, 48), new THREE.MeshLambertMaterial({ color: 0x8a5a44 }));
  wood.position.y = -0.5;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.16, 48), new THREE.MeshLambertMaterial({ color: 0xe0b464 }));
  band.position.y = -0.92;
  root.add(glass, snow, wood, band);
  return root;
}

const maker: WorldMaker = { make: (kit) => new Slide(kit) };
export default maker;
