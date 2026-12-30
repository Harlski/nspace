/** The Vault: a museum at night. Lamps go over the floor, and whoever is seen had better be a statue. In the morning one of them is. */
import * as THREE from "three";
import { t as say } from "@nspace/i18n";
import type { Meters } from "../hallMeter.js";
import { Beside } from "./beside.js";
import { A5, F5, rung, type Held } from "./ear.js";
import { Floats } from "./floats.js";
import { Seconds } from "./seconds.js";
import { Arc, Many, chance, clamp, easeBoth, easeOut, flatPlane, light, mix, part, softTexture, swing, type Figure } from "./things.js";
import type { Insets } from "./stage.js";
import { WorldGame, nextTo, type Told, type WorldMaker } from "./world.js";
import { LAG_MS, type Dir, type Hop, type Tile } from "./shared/hops.js";
import {
  DAWN_LATE_MS, DAWN_ROW_MS, FREEZE_MS, GEM_POINTS, REST_MS, ROOM_POINTS, VAULT_DEEP, VAULT_WIDE, dawnAfter, dawnRows, hueOf, isLit, lampAt, loadMs, lookMs, movedIn, tileIn, vaultAt,
  vaultFront, vaultMap, type Lamp, type Look, type VaultRoom,
} from "./shared/lamps.js";

type Pose = Look & { room: number; lamp: number };
/** `room`: so many they have gone through. */
type Thief = { a: string; room?: number; bag: number[]; safe: number; looks: number; pose: Pose | null };
/** `dawn`: it was the morning, not a lamp. */
type Caught = Tile & { a: string; at: number; room: number; dawn?: boolean };
type View = Told & {
  rooms: VaultRoom[]; of: number; taken: number[]; dawns: number[]; thieves: Thief[]; caught: Caught[]; ends: number; end?: End;
};
/** The light of a lamp on the floor. `x`, `z`: where it counts. `dx`, `dz`: so far beside it is still seen, when news have moved it. */
type Spot = { l: Lamp; x: number; z: number; dx: number; dz: number; mood: Mood };
/** It looks at this player. It goes about, or looks at somebody else. One of them has just looked at this player, and none minds them for a while. */
type Mood = "looks" | "goes" | "knows";
type End = { of: number; thieves: Array<{ a: string; safe: number; /** A digit for the color of each. */ hues?: string; lost: number; rooms: number; free: boolean }> };

const GEMS = [0xff4d74, 0x45cdfb, 0xffcc3d, 0x6fec8f, 0xbd82ff, 0xff9350] as const;
const STONE = 0xd8cfc0;
const LIGHT: Record<Mood, number> = { looks: 0xff7d55, goes: 0xffe3a0, knows: 0x9fdcbb };
const DOOR = 0x7cf0b0;
/** So long before its rows the morning is seen to come. */
const DAWN_SEEN = 6000;
/** What this player saw and the server did not say is forgotten after so long. */
const DOUBT_MS = 900;
/** The server decides in steps of this length, so the own guess does, too. */
const JUDGE_MS = 25;
/** So long it stands there why somebody was caught. */
const WHY_MS = 2600;
/** So long before a lamp minds them again it looks like the others. */
const WARNS_MS = 550;
/** A tap leads around the light that comes there within this time. */
const AROUND_MS = 1500;
/** So long is a word about something new. */
const WORD_MS = 3600;
const HEAVY = 3;

class Vault extends WorldGame<View> {
  private readonly floor: Many;
  private readonly walls: Many;
  private readonly glass: Many;
  private readonly gems: Many;
  private readonly glow: Many;
  private readonly disks: Many;
  private readonly cones: Many;
  private readonly things: Many;
  /** Things that shine by themselves. */
  private readonly signs: Many;
  private readonly arrows: Many;
  private readonly timer: Arc;
  private readonly plate: Seconds;
  private readonly floats: Floats;
  private readonly sides = new Beside();
  private readonly hemi = new THREE.HemisphereLight(0xffd9b0, 0x2a1a14, 0.9);
  private readonly sun = new THREE.DirectionalLight(0xffd9a8, 0.5);
  private readonly color = new THREE.Color();
  private readonly other = new THREE.Color();
  private open: (x: number, z: number) => boolean = () => false;
  /** The look of a lamp at this player, there before the server has said it. */
  private pose: (Pose & { said: boolean; /** Until then no key counts. */ calm: number; /** How many there were before it. */ before: number }) | null = null;
  /** The look that was the last, and when it was over. */
  private looked = -1e9;
  /** Where the last tap leads, and where they go on to when the lamp looks away. */
  private goal: Tile | null = null;
  private then: Tile | null = null;
  /** Up to here this player's own guess has gone. */
  private seenTo = 0;
  /** They moved in the light, and the server has not said it yet. */
  private guess: Caught | null = null;
  /** Points for a door that the server has not counted yet. */
  private due: { points: number; at: number } | null = null;
  /** When the bag got heavy for the first time. */
  private heavy = 1e9;
  /** No lamp looks at them until then. */
  private restsTo = -1e9;
  /** Gems that this player has stepped on, and when they are in the bag. */
  private picks: Array<{ n: number; i: number; at: number; rang: boolean }> = [];
  private room = 0;
  private toldRoom = 0;
  /** What was carried out of each room lies on the wall behind. */
  private readonly stored = new Map<number, { gems: number[]; at: number }>();
  /** Lamps as they were in the last picture, and how far what is seen of them is behind. */
  private readonly spots = new Map<string, { l: Lamp; dx: number; dz: number }>();
  private readonly high = new Map<number, number>();
  private hum: Held | null = null;
  private ticked = 0;
  private caughtAt: (Tile & { at: number }) | null = null;
  private readonly rang = new Set<string>();

  constructor(...args: ConstructorParameters<typeof WorldGame>) {
    super(...args);
    const { scene, sky } = this.stage;
    this.sun.position.set(-3, 6, 7);
    scene.add(this.hemi, this.sun);
    sky.turn(NIGHT, true);
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    this.floor = new Many(scene, new THREE.BoxGeometry(0.97, 0.2, 0.97).translate(0, -0.1, 0), new THREE.MeshLambertMaterial(), 400);
    this.walls = new Many(scene, box, new THREE.MeshLambertMaterial(), 420);
    this.things = new Many(scene, new THREE.CylinderGeometry(0.32, 0.5, 1, 10).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 90);
    const shine = new THREE.MeshPhongMaterial({ flatShading: true, shininess: 80 });
    // They have a light of their own, each in its color.
    shine.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight += diffuseColor.rgb * 0.42;\n#include <opaque_fragment>");
    };
    this.gems = new Many(scene, new THREE.OctahedronGeometry(0.5), shine, 160);
    this.glass = new Many(scene, box, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false }), 60, { order: 5 });
    this.glow = new Many(scene, flatPlane(), light(softTexture()), 160, { order: 2 });
    this.disks = new Many(scene, new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2), light(null, 1), 24, { order: 3 });
    this.cones = new Many(scene, new THREE.CylinderGeometry(0.06, 1, 1, 40, 1, true).translate(0, 0.5, 0), light(null, 1), 12, { order: 7 });
    const shines = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
    this.signs = new Many(scene, box, shines(), 40);
    const arrow = new THREE.Shape([[-0.34, 0], [0, 0.32], [0.34, 0], [0.34, 0.2], [0, 0.52], [-0.34, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)));
    this.arrows = new Many(scene, new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2), light(null, 1), 12, { order: 4 });
    this.timer = new Arc(scene, 0xffffff, 0.5, 0.64, 6);
    this.plate = new Seconds(scene);
    this.floats = new Floats(scene);
  }

  private get together(): boolean {
    return this.run.mode === "together";
  }
  private get many(): Many[] {
    return [this.floor, this.walls, this.things, this.gems, this.glass, this.glow, this.disks, this.cones, this.signs, this.arrows];
  }

  /** The morning is light. */
  get ink(): "light" | "dark" {
    return this.endedAt === null ? "light" : "dark";
  }

  protected begin(): void {
    this.pose = this.guess = this.due = this.goal = this.then = null;
    this.sides.clear();
    this.looked = this.restsTo = -1e9;
    this.heavy = 1e9;
    this.seenTo = Math.max(0, Math.floor(this.t / JUDGE_MS) * JUDGE_MS);
    this.floats.clear();
    this.picks = [];
    this.stored.clear();
    this.spots.clear();
    this.high.clear();
    this.hum = null;
    this.ticked = 0;
    this.caughtAt = null;
    this.rang.clear();
    this.hemi.intensity = 0.9;
    this.sun.intensity = 0.5;
    this.stage.sky.turn(NIGHT, true);
    this.keep(this.v);
    this.room = Math.max(0, vaultAt(this.track.last.z));
    this.toldRoom = this.room;
    this.camera(0);
  }

  private keep(v: View): void {
    this.open = vaultMap(v.rooms);
  }
  private thief(a = this.me): Thief | undefined {
    return this.v.thieves.find((k) => k.a === a);
  }

  protected told(v: View, before: View | null): void {
    this.keep(v);
    const now = this.thief();
    /** Up to here the server has decided everything. */
    const decided = (v.t ?? 0) - LAG_MS;
    if (v.t !== null) this.toldRoom = now?.room ?? vaultAt(this.track.tile(decided).z);
    if (!this.kit.watched) this.heard(now?.pose ?? null, decided);
    const known = now?.bag ?? [];
    this.picks = this.picks.filter((p) => decided < p.at + 60 || known.includes(p.i));
    if (!before) return;
    const was = before.thieves.find((k) => k.a === this.me);
    if (now && was && now.safe > was.safe && !this.stored.has(this.toldRoom - 1)) this.store(this.toldRoom - 1, was.bag, 0);
    for (const c of v.caught) {
      if (before.caught.some((k) => k.a === c.a && k.at === c.at)) continue;
      const guessed = c.a === this.me && this.guess !== null && this.guess.room === c.room;
      if (!guessed) this.fell(c);
      if (c.a !== this.me) continue;
      this.caughtAt = c;
      this.guess = this.pose = null;
    }
    if (this.guess && decided > this.guess.at + 100) this.guess = null;
  }

  /** What the server says about the look of a lamp at this player, a moment after they saw it themselves. */
  private heard(told: Pose | null, decided: number): void {
    const { pose } = this;
    if (this.guess) return;
    // One that is over here is not taken up again.
    const on = this.track.tile(this.seenTo);
    if (told && told.until > this.seenTo && told.room === vaultAt(on.z) && !this.inDoor(on)) {
      if (!pose) this.seen();
      // Whoever hears of it late has as long to let go of a key.
      this.pose = { ...told, said: true, calm: Math.max(told.from + FREEZE_MS, pose?.calm ?? this.t + FREEZE_MS), before: (this.thief()?.looks ?? 1) - 1 };
      return;
    }
    if (!pose || pose.said || decided < pose.from + 200) return;
    // It has stopped at somebody else, or not at all.
    this.pose = null;
    this.goOn();
  }

  /** Somebody was seen, and is a statue now. */
  private fell(c: Caught): void {
    const mine = c.a === this.me;
    const gems = mine ? this.bag(c.room).map((i) => GEMS[hueOf(c.room, i)]!) : [];
    if (mine) {
      this.picks = [];
      this.pose = this.then = null;
      this.way = [];
      if (this.room > c.room && this.due) this.stored.delete(this.room - 1);
      this.due = null;
    }
    this.ear.thud(146.8, { g: mine ? 0.26 : 0.08, d: 420 });
    if (mine) this.ear.glide(F5, 293.7, { g: 0.07, d: 600, in: 80 });
    this.bits.burst({ x: c.x, y: 0.4, z: c.z, n: 14, color: [STONE, 0xa89c8a], speed: 1.4, up: 2.4, ms: 700, size: 0.12, floor: 0.02 }, this.now);
    if (gems.length) this.bits.burst({ x: c.x, y: 1, z: c.z, n: gems.length * 4, color: gems, speed: 1.6, up: 3.2, ms: 900, size: 0.15, floor: 0.04 }, this.now);
  }

  /** What was carried out flies to the wall behind them, and beside the door it says what it was worth. */
  private store(n: number, gems: number[], wait: number): void {
    this.stored.set(n, { gems, at: this.now + wait });
    const out = this.outOf(n);
    this.floats.say(`+${gems.length * GEM_POINTS + ROOM_POINTS}`, { x: out + (out > 3 ? -1.3 : 1.3), y: 0.7, z: vaultFront(n) - VAULT_DEEP, color: "#a5f7c6", size: 0.6, ms: 1600, rises: 0.8 }, this.now);
  }

  /* ---------------- walking ---------------- */

  /** What is in the bag, with what the server has not heard of yet. */
  private bag(n: number, t = Infinity): number[] {
    // Whoever is out has lost it, also while the server still says what was in it.
    const lost = this.guess ? this.guess.at < t : t < Infinity && this.mine?.out != null;
    const known = this.toldRoom === n && !lost ? (this.thief()?.bag ?? []) : [];
    return [...known, ...this.picks.filter((p) => p.n === n && p.at <= t && !known.includes(p.i)).map((p) => p.i)];
  }
  protected leads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = nextTo(from, dir);
    if (dir === 2 && vaultAt(to.z) < vaultAt(from.z)) return null;
    return this.stands(to.x, to.z) ? { ...to, ms: Math.round(loadMs(this.bag(vaultAt(from.z)).length)) } : null;
  }
  /** Not into the light: where the lamps of this room are, and where they will be when somebody can be there. */
  protected avoids(x: number, z: number): boolean {
    const n = vaultAt(z);
    const lamps = this.v.rooms.find((r) => r.n === n)?.lamps ?? [];
    const row = z - (vaultFront(n) - (VAULT_DEEP - 1));
    for (let ms = 0; ms <= AROUND_MS; ms += 250) if (this.t + ms >= this.restsTo && lamps.some((l) => isLit(l, lampAt(l, this.t + ms), x, row))) return true;
    return false;
  }
  protected stands(x: number, z: number): boolean {
    const { of, rooms } = this.v;
    return this.open(x, z) || (z === vaultFront(of) && rooms.some((r) => r.n === of - 1 && r.out === x));
  }
  /** Seen by a lamp they stand still, whatever is pressed: whoever lets go in time is not caught by a key they still held. */
  protected free(): boolean {
    const { pose, t } = this;
    if (!this.guess && !(pose && t <= pose.calm)) return true;
    const clock = performance.now();
    while (this.steer.take(clock) !== null);
    return false;
  }
  /** Through a door it goes only one way, and one step further than it looks. */
  protected tapped(on: Tile, x: number, y: number): void {
    const [tx, tz] = [Math.round(on.x), Math.round(on.z)];
    this.goal = { x: tx, z: tz };
    // While they must not move, a tap only says where to go on to.
    if (this.pose && this.t <= this.pose.calm) {
      this.then = this.goal;
      return this.mark(this.goal);
    }
    const door = this.v.rooms.some((r) => r.out === tx && tz === vaultFront(r.n) - VAULT_DEEP);
    super.tapped(door ? { x: tx, z: tz - 1 } : on, x, y);
    if (door) this.mark(this.goal, this.way.length > 0);
  }
  /** The lamp has looked away, and the tap still counts. */
  private goOn(): void {
    const { then } = this;
    this.then = null;
    if (then) this.tapped(then, 0, 0);
  }
  private inDoor({ x, z }: Tile): boolean {
    const n = vaultAt(z);
    return z === vaultFront(n) - VAULT_DEEP && x === this.outOf(n);
  }
  protected hopped(hop: Hop): void {
    const n = vaultAt(hop.z);
    const lands = hop.at + hop.ms;
    this.ear.wood(293.7, { g: 0.045, in: hop.ms });
    const bag = this.bag(this.room);
    if (bag.length) this.ear.glass(rung(bag.length) * 2, { g: 0.012 * bag.length, d: 120, in: hop.ms });
    const gem = this.v.rooms.find((r) => r.n === n)?.gems.find((i) => tileIn(n, i).x === hop.x && tileIn(n, i).z === hop.z && !this.gone(n, i));
    if (gem !== undefined) {
      this.picks.push({ n, i: gem, at: lands, rang: false });
      if (n && bag.length + 1 >= HEAVY) this.heavy = Math.min(this.heavy, lands);
    }
    if (n <= this.room || this.stored.has(this.room)) return;
    // Out of the door: the bag is empty, and all of it theirs.
    bag.forEach((_, k) => this.ear.earn(rung(k), "glass", { g: 0.16, in: hop.ms + k * 60 }));
    this.ear.bell(A5, { g: 0.16, in: hop.ms + bag.length * 60 });
    this.due = { points: this.points + bag.length * GEM_POINTS + ROOM_POINTS, at: lands };
    this.store(this.room, bag, hop.ms);
    this.room = n;
  }
  /** With what the server has not counted yet. */
  private get points(): number {
    const has = this.run.players.find((p) => p.address === this.me)?.points ?? 0;
    const { due, t } = this;
    return due && t >= due.at && t < due.at + DOUBT_MS * 2 ? Math.max(has, due.points) : has;
  }
  private gone(n: number, i: number): boolean {
    const { taken } = this.v;
    for (let k = 0; k < taken.length; k += 2) if (taken[k] === n && taken[k + 1] === i) return true;
    return this.picks.some((p) => p.n === n && p.i === i && p.at <= this.t);
  }

  /** The same as on the server, a moment before it and in the same steps (`vault.ts`, `watch`). */
  private watch(): void {
    const { t } = this;
    if (this.run.phase !== "go") return;
    if (t - this.seenTo > 2000) this.seenTo = Math.floor(t / JUDGE_MS) * JUDGE_MS;
    while (this.seenTo + JUDGE_MS <= t) this.judge((this.seenTo += JUDGE_MS));
  }
  private judge(s: number): void {
    const on = this.track.tile(s);
    const n = vaultAt(on.z);
    const room = this.v.rooms.find((r) => r.n === n);
    const w = this.mine;
    if (!room || !w || w.out !== null || s < w.down || this.guess) return;
    const row = on.z - (vaultFront(n) - (VAULT_DEEP - 1));
    if (this.pose) {
      const { from, until, said } = this.pose;
      if (row >= 0 && movedIn(this.track.hops, this.pose, s)) return this.caughtNow(on, s, n, false);
      if (row >= 0 && s < until && (said || s < from + DOUBT_MS)) return;
      this.pose = null;
      if (said || row < 0) {
        this.looked = s;
        this.restsTo = s + REST_MS;
        this.ear.bell(A5, { g: 0.07, d: 260 });
      }
      this.goOn();
    }
    if (VAULT_DEEP - 1 - row < dawnRows(this.dawn(n), s - DAWN_LATE_MS)) return this.caughtNow(on, s, n, true);
    if (row < 0) return;
    room.lamps.forEach((l, k) => {
      if (this.pose || s < l.goes || this.restsTo > s || !isLit(l, lampAt(l, s), on.x, row)) return;
      const before = this.thief()?.looks ?? 0;
      this.pose = { room: n, lamp: k, from: s, until: s + lookMs(before), said: false, calm: s + FREEZE_MS, before };
      this.seen();
    });
  }
  /** A lamp has stopped at this player. */
  private seen(): void {
    this.then = this.way.length ? this.goal : null;
    this.way = [];
    this.ear.thud(246.9, { g: 0.26 });
    const f = this.figures.get(this.me);
    if (f) this.floats.say("!", { x: 0, y: 0.95, z: 0, on: f.at, size: 0.9, ms: 800, rises: 0.2 }, this.now);
  }
  private caughtNow(on: Tile, at: number, room: number, dawn: boolean): void {
    const c = { a: this.me, x: on.x, z: on.z, at, room, dawn };
    this.fell(c);
    this.guess = c;
  }

  /* ---------------- what is counted, and what to do ---------------- */

  meters(): Meters {
    const { t, v } = this;
    const n = Math.min(v.of - 1, this.room);
    const gems = v.rooms.find((r) => r.n === n)?.gems ?? [];
    const has = this.bag(n, t).length;
    const word = this.word(n, has);
    return {
      points: this.points,
      store: { icon: "gem", n: has, label: say("hall.hint.vault.bag", { n: has }) },
      stage: v.ends ? say("hall.stage.room", { n: n + 1 }) : say("hall.stage.roomOf", { n: n + 1, of: v.of }),
      // On a narrow screen the gems themselves have to do.
      ...(gems.length && !this.stage.tall ? { goal: { done: gems.filter((i) => this.gone(n, i)).length, of: gems.length } } : {}),
      // Whoever has been through a door needs no word about the game any more.
      hint: word ? say(`hall.hint.vault.${word.key}`, word.with) : n ? "" : null,
      tone: word?.tone,
    };
  }
  private word(n: number, has: number): { key: string; with?: Record<string, number>; tone?: "good" | "bad" } | null {
    const { t, pose, together } = this;
    const c = this.guess ?? this.v.caught.filter((k) => k.a === this.me).at(-1);
    if (c && t >= c.at && t < c.at + WHY_MS) return { key: c.dawn ? "dawned" : together ? "back" : c.room ? "moved" : "again", tone: "bad" };
    if (pose && t >= pose.from && t < pose.until) return { key: pose.before === 1 ? "longer" : "still", tone: "bad" };
    if (t < this.looked + 1000 && t >= this.looked) return { key: "go", tone: "good" };
    // With others the morning ends it for everybody: what is in the bag then is lost.
    const left = this.v.ends ? (has ? this.v.ends - t : null) : this.untilDawn(n);
    if (left !== null && left <= 0) return { key: "morning", tone: "bad" };
    if (left !== null && left < DAWN_SEEN) return { key: "dawn", with: { n: Math.max(1, Math.ceil(left / 1000)) }, tone: "bad" };
    const first = !this.thief()?.safe && n === 0;
    if (first && has) return { key: "door" };
    if (!has && this.empty(n)) return { key: "empty" };
    const came = this.dawn(1) - dawnAfter(1);
    if (n === 1 && !together && came > 0 && t < came + WORD_MS) return { key: "once" };
    return t >= this.heavy && t < this.heavy + WORD_MS && has >= HEAVY ? { key: "heavy" } : null;
  }
  /** Nothing is left to fetch in it. */
  private empty(n: number): boolean {
    return !!this.v.rooms.find((r) => r.n === n)?.gems.every((i) => this.gone(n, i));
  }
  /** Alone. Null when no morning comes into this room yet. */
  private untilDawn(n: number): number | null {
    const dawn = this.dawn(n);
    return dawn ? dawn - Math.max(0, this.t) : null;
  }

  /* ---------------- the picture ---------------- */

  protected draw(): void {
    if (this.endedAt !== null) return this.floats.frame(this.now, this.stage.still);
    const { t, v } = this;
    for (const m of this.many) m.clear();
    if (!this.kit.watched) this.watch();
    else this.pose = this.thief()?.pose ? { ...this.thief()!.pose!, said: true, calm: 0, before: this.thief()!.looks - 1 } : null;
    this.room = Math.max(0, Math.min(v.of - 1, vaultAt(this.track.tile(t).z)));
    // Nobody stops in the door.
    if (!this.kit.watched && !this.way.length && t >= this.track.landsAt && this.inDoor(this.track.last)) this.way = [0];
    for (const r of v.rooms) this.build(r, 1);
    this.collected();
    this.walkAll();
    this.people();
    this.sounds();
    this.hourglass();
    this.floats.frame(this.now, this.stage.still);
    for (const m of this.many) m.done();
    this.camera(300);
  }

  /** Where the light of a lamp is, and what it is about. What counts jumps when news come, what is seen of it follows. */
  private spot(r: VaultRoom, k: number): Spot {
    const { t, pose } = this;
    const key = `${r.n}:${k}`;
    const mine = pose?.room === r.n && pose.lamp === k && t < pose.until ? pose : null;
    const told = r.lamps[k]!;
    const l = mine && told.goes < mine.until ? { ...told, lost: told.lost + told.goes - told.stops, stops: mine.from, goes: mine.until } : told;
    const p = lampAt(l, t);
    let was = this.spots.get(key);
    if (was && (was.l.goes !== l.goes || was.l.stops !== l.stops)) {
      const old = lampAt(was.l, t);
      was = { l, dx: was.dx + old.x - p.x, dz: was.dz + old.z - p.z };
    }
    const soft = 0.5 ** (this.dt / 50);
    const at = { l, dx: (was?.dx ?? 0) * soft, dz: (was?.dz ?? 0) * soft };
    this.spots.set(key, at);
    return { l, x: p.x, z: p.z + vaultFront(r.n) - (VAULT_DEEP - 1), dx: at.dx, dz: at.dz, mood: mine ? "looks" : r.n === this.room && this.restsTo - WARNS_MS > t ? "knows" : "goes" };
  }

  /** `night`: 1 with its lamps, 0 when the morning is there. */
  private build(r: VaultRoom, night: number): void {
    const { t } = this;
    const front = vaultFront(r.n);
    const back = front - (VAULT_DEEP - 1);
    const here = r.n === this.room;
    const dawn = this.dawn(r.n);
    const rows = this.endedAt === null ? dawnRows(dawn, t) : 0;
    const next = dawn && rows <= VAULT_DEEP ? part(t, dawn + (rows ? rows * DAWN_ROW_MS : 0) - 500, dawn + rows * DAWN_ROW_MS) : 0;
    const lamps = r.lamps.map((_, k) => this.spot(r, k));
    for (let i = 0; i < VAULT_WIDE * VAULT_DEEP; i++) {
      const { x, z } = tileIn(r.n, i);
      const fromFront = front - z;
      this.color.setHex((x + z) & 1 ? 0x6b4a38 : 0x5a3d2f);
      if (night < 1) this.color.lerp(this.other.setHex((x + z) & 1 ? 0xe2bf98 : 0xd2ab83), 1 - night);
      // Exactly the tiles that count: on one that is dark nobody is seen.
      let mood: Mood | null = null;
      if (night > 0 && r.n >= this.room) for (const s of lamps) if (isLit(s.l, s, x, z) && mood !== "looks") mood = s.mood === "knows" ? (mood ?? "knows") : s.mood;
      if (mood) this.color.lerp(this.other.setHex(LIGHT[mood]), (mood === "knows" ? 0.38 : 0.82) * night * (here ? 1 : 0.5));
      if (fromFront < rows) this.color.lerp(this.other.setHex(0xffd27a), 0.95);
      else if (fromFront === rows && next > 0) this.color.lerp(this.other.setHex(0xffd27a), next * 0.45);
      this.floor.put({ x, y: 0, z, sx: 1, color: this.color });
      if (r.cases.includes(i)) this.showcase(x, z, i + r.n * 63);
    }
    // The way out.
    const door = back - 1;
    if (rows > 0) this.glow.put({ x: (VAULT_WIDE - 1) / 2, y: 0.03, z: front + 0.5 - rows / 2, sx: VAULT_WIDE * 1.5, sz: rows * 1.6, color: this.color.setHex(0xff9d3c).multiplyScalar(0.4) });
    // Behind them it is closed.
    this.floor.put({ x: r.out, y: 0, z: door, sx: 1, color: rows > VAULT_DEEP ? 0xffd27a : r.n < this.room ? 0x5a3d2f : 0xa8e6c0 });
    if (this.endedAt === null && r.n >= this.room) this.door(r, door, here);
    this.wall(r, door, this.endedAt === null && r.n >= this.room ? 1.05 : 0.2, r.out);
    if (!r.n) this.wall(null, front + 1, 0.2, -9);
    for (const side of [-0.72, VAULT_WIDE - 0.28]) this.walls.put({ x: side, y: -0.2, z: (front + back) / 2, sx: 0.36, sy: 0.55, sz: VAULT_DEEP, color: 0x7d3f36 });
    for (const i of r.gems) if (!this.gone(r.n, i)) this.gem(tileIn(r.n, i), r.n, i);
    if (night <= 0 || (!here && r.n !== this.room + 1)) return;
    for (const { l, x, z, dx, dz, mood } of lamps) {
      const strong = night * (here ? 1 : 0.45) * (mood === "looks" ? 1.9 : mood === "knows" ? 0.6 : 1);
      const at = { x: x + dx, z: z + dz };
      // Inside the tiles that count: nobody is caught by one that it only touches.
      const wide = l.wide - 0.3;
      this.disks.put({ ...at, y: 0.03, sx: wide, color: this.color.setHex(LIGHT[mood]).multiplyScalar(0.05 * strong) });
      this.cones.put({ ...at, y: 0.04, sx: wide, sy: 5.5, color: this.color.setHex(LIGHT[mood]).multiplyScalar(0.024 * strong) });
      this.glow.put({ ...at, y: 0.05, sx: wide * 1.7, color: this.color.setHex(LIGHT[mood]).multiplyScalar(0.2 * strong) });
    }
  }

  /** The way out has a frame of light. With gems in the bag, or none to fetch any more, arrows lead into it. */
  private door(r: VaultRoom, z: number, here: boolean): void {
    const beat = this.stage.still ? 0 : Math.sin(this.now / 420);
    const full = here && (this.bag(r.n, this.t).length > 0 || this.empty(r.n));
    this.glow.put({ x: r.out, y: 0.02, z: z + 0.25, sx: full ? 3.1 : 2.3, color: this.color.setHex(DOOR).multiplyScalar((full ? 0.6 : 0.4) + 0.08 * beat) });
    if (!here) return;
    const hue = this.color.setHex(DOOR).multiplyScalar(full ? 1 : 0.62);
    for (const side of [-0.5, 0.5]) this.signs.put({ x: r.out + side, y: 0, z: z + 0.5, sx: 0.09, sy: 1.2, sz: 0.09, color: hue });
    this.signs.put({ x: r.out, y: 1.15, z: z + 0.5, sx: 1.09, sy: 0.09, sz: 0.09, color: hue });
    if (!full) return;
    for (let k = 0; k < 3; k++) {
      const p = this.stage.still ? (k + 0.5) / 3 : (this.now / 1100 + k / 3) % 1;
      this.arrows.put({ x: r.out, y: 0.06, z: z + 1.75 - p * 1.7, sx: 0.9, color: this.color.setHex(DOOR).multiplyScalar(0.85 * Math.sin(p * Math.PI)) });
    }
  }

  private wall(r: VaultRoom | null, z: number, goal: number, gap: number): void {
    const key = r?.n ?? -1;
    const was = this.high.get(key) ?? goal;
    const high = mix(was, goal, 1 - 0.5 ** (this.dt / 120));
    this.high.set(key, high);
    for (let x = 0; x < VAULT_WIDE; x++) {
      if (x === gap) {
        // The door behind them has closed.
        if (r && r.n < this.room && high < 0.6) this.walls.put({ x, y: -0.2, z, sx: 1, sy: high + 0.2, sz: 0.9, color: 0x4a2c26 });
        continue;
      }
      this.walls.put({ x, y: -0.2, z, sx: 1, sy: high + 0.2, sz: 0.9, color: 0x8a463b });
      this.walls.put({ x, y: high, z, sx: 1, sy: 0.07, sz: 0.94, color: 0xd9a94e });
      if (high < 0.7 || x % 2 === (gap & 1)) continue;
      // Pictures, each one another.
      const c = chance(x * 7 + key * 31);
      this.walls.put({ x, y: high * 0.28, z: z + 0.46, sx: 0.66, sy: high * 0.5, sz: 0.05, color: 0xc4923f });
      this.walls.put({ x, y: high * 0.33, z: z + 0.49, sx: 0.54, sy: high * 0.4, sz: 0.05, color: this.color.setHSL(c, 0.35, 0.42) });
      this.walls.put({ x: x + (c - 0.5) * 0.24, y: high * 0.33, z: z + 0.52, sx: 0.2, sy: high * (0.14 + c * 0.2), sz: 0.04, color: this.color.setHSL((c + 0.45) % 1, 0.45, 0.6) });
    }
    for (const side of [-0.72, VAULT_WIDE - 0.28]) this.walls.put({ x: side, y: -0.2, z, sx: 0.44, sy: high + 0.3, sz: 0.94, color: 0x9a5145 });
  }

  private showcase(x: number, z: number, seed: number): void {
    const c = chance(seed);
    this.walls.put({ x, y: 0, z, sx: 0.84, sy: 0.34, sz: 0.84, color: 0x3c2923 });
    this.walls.put({ x, y: 0.34, z, sx: 0.88, sy: 0.05, sz: 0.88, color: 0xc4923f });
    this.color.setHSL(0.06 + c * 0.12, 0.3, 0.5 + c * 0.2);
    // Something old: a jar, a cup, a peak.
    this.things.put({ x, y: 0.39, z, sx: 0.4 + c * 0.2, sy: 0.32, color: this.color });
    this.things.put({ x, y: 0.7, z, sx: 0.3 + c * 0.12, sy: 0.16, rx: c > 0.5 ? Math.PI : 0, color: this.color });
    this.glass.put({ x, y: 0.39, z, sx: 0.8, sy: 0.66, sz: 0.8, color: 0xdff1ff });
  }

  private gem({ x, z }: Tile, n: number, i: number): void {
    const hue = GEMS[hueOf(n, i)]!;
    const up = this.stage.still ? 0 : Math.sin(this.now / 520 + i) * 0.04;
    this.walls.put({ x, y: 0, z, sx: 0.4, sy: 0.08, sz: 0.4, color: 0x8a6a3a });
    this.gems.put({ x, y: 0.46 + up, z, sx: 0.46, sy: 0.62, ry: this.stage.still ? i : this.now / 1100 + i, color: hue });
    this.glow.put({ x, y: 0.12, z, sx: 1.5, color: this.color.setHex(hue).multiplyScalar(0.3) });
  }

  private dawn(n: number): number {
    const { dawns } = this.v;
    for (let k = 0; k < dawns.length; k += 2) if (dawns[k] === n) return dawns[k + 1]!;
    return 0;
  }
  /** What is left of the time in this room, or with others of the whole night: from 1 to 0. */
  private get night(): { left: number; ms: number } | null {
    const { ends } = this.v;
    const n = this.room;
    const dawn = ends || this.dawn(n);
    // It does not run before they can.
    const ms = dawn - Math.max(0, this.t);
    return dawn ? { left: clamp(ms / (ends || dawnAfter(n))), ms } : null;
  }
  /** Along the front the light of the morning grows, with the seconds until it comes in. */
  private hourglass(): void {
    const night = this.night;
    this.plate.sprite.visible = false;
    if (!night) return;
    const { left, ms } = night;
    const front = vaultFront(this.room) + 1.27;
    const p = 1 - left;
    const [a, wide] = [-0.72, VAULT_WIDE + 0.44];
    const soon = ms < DAWN_SEEN;
    const beat = this.stage.still ? 1 : 1 - (((ms % 1000) + 1000) % 1000) / 1000;
    this.signs.put({ x: a + wide / 2, y: 0.27, z: front, sx: wide, sy: 0.04, sz: 0.26, color: 0x33262a });
    if (p > 0.002) this.signs.put({ x: a + (wide * p) / 2, y: 0.28, z: front, sx: wide * p, sy: 0.08 + (soon ? 0.14 * Math.exp(-beat * 4) : 0), sz: 0.3, color: this.color.setHex(0xff9d3c).lerp(this.other.setHex(0xffe08a), p) });
    this.glow.put({ x: a + wide * p, y: 0.42, z: front, sx: 2, color: this.color.setHex(0xffb347).multiplyScalar(0.5) });
    // The whole front gets warm before it comes in.
    const near = 1 - part(ms, 0, DAWN_SEEN);
    if (!this.v.ends && near > 0 && ms > -500) this.glow.put({ x: (VAULT_WIDE - 1) / 2, y: 0.03, z: front - 0.9, sx: VAULT_WIDE * 1.5, sz: 1 + 2.2 * near, color: this.color.setHex(0xff9d3c).multiplyScalar(0.45 * near) });
    const warm = this.v.ends ? 0 : p;
    this.stage.sky.turn({ top: NIGHT.top, mid: mixHex(NIGHT.mid, 0x5a2f28, warm), low: mixHex(NIGHT.low, 0x8a4a2c, warm) });
    const s = Math.ceil(ms / 1000);
    if (s > 0) {
      // As large as it has to be to be read, also on a phone.
      const unit = this.stage.h / (2 * Math.max(1, this.stage.target.dist) * Math.tan((this.stage.camera.fov * Math.PI) / 360));
      const size = clamp(30 / Math.max(1, unit), 0.55, 1.2);
      this.plate.show(s, soon, a + clamp(wide * p, 0.3, wide - 0.3), 0.36, front, size * (1 + (soon ? 0.25 * Math.exp(-beat * 4) : 0)));
    }
    if (s > 5 || s < 1 || this.kit.watched) return;
    if (s !== this.ticked) this.ear.wood(s % 2 ? 1975.5 : 1760, { g: 0.05 });
    this.ticked = s;
  }

  /** What was carried out lies on the wall behind. */
  private collected(): void {
    for (const [n, { gems, at }] of this.stored) {
      gems.forEach((i, k) => {
        const p = easeOut(part(this.now, at + k * 60, at + k * 60 + 380));
        if (p <= 0) return;
        const goal = { x: 0.6 + k * 0.42 + (k >= 0 && this.outOf(n) < 3.5 ? VAULT_WIDE - 1 - gems.length * 0.42 : 0), z: vaultFront(n) - VAULT_DEEP - 0.2 };
        const me = this.track.tile(this.t);
        this.gems.put({ x: mix(me.x, goal.x, p), y: 0.45 + Math.sin(p * Math.PI) * 1.2, z: mix(me.z, goal.z, p), sx: 0.24, sy: 0.3, ry: k, color: GEMS[hueOf(n, i)]! });
      });
    }
  }
  private outOf(n: number): number {
    return this.v.rooms.find((r) => r.n === n)?.out ?? 3;
  }

  protected beside(a: string): Tile {
    const c = this.stuck(a);
    if (!c) return this.sides.of(a);
    // Their last step does not lead anywhere any more.
    const { from, to, p } = (a === this.me ? this.track : this.tracks.get(a)!).pose(this.seenAt(a));
    return { x: c.x - mix(from.x, to.x, p), z: c.z - mix(from.z, to.z, p) };
  }
  /** A statue stands where the light has seen it. */
  private stuck(a: string): Caught | null {
    const mine = a === this.me;
    const c = (mine ? this.guess : null) ?? this.v.caught.filter((k) => k.a === a).at(-1);
    const [at, w] = [this.seenAt(a), this.v.who.find((k) => k.a === a)];
    if (!c || at < c.at) return null;
    return (mine && this.guess) || w?.out != null || (w?.down ?? 0) > at ? c : null;
  }

  private people(): void {
    const { t, now, pose } = this;
    const { me } = this;
    // Their own stays in the middle.
    const all = [me, ...[...this.figures.keys()].filter((a) => a !== me)];
    this.sides.frame(all.flatMap((a) => {
      const on = (a === me ? this.track : this.tracks.get(a))?.tile(a === me ? t : this.seenAt(a));
      return on ? [[a, on] as const] : [];
    }), this.dt);
    for (const [a, f] of this.figures) {
      const mine = a === this.me;
      const p = mine ? pose : (this.thief(a)?.pose ?? null);
      const at = this.seenAt(a);
      const down = this.v.who.find((w) => w.a === a)?.down ?? 0;
      const stone = down > Math.max(0, at) || (mine && (this.guess !== null || this.mine?.out != null));
      const still = p && at >= p.from && at < p.until ? part(at, p.from, p.from + 260) : 0;
      const goal = stone ? 1 : still * 0.8;
      f.look.gray.value += (goal - f.look.gray.value) * (1 - 0.5 ** (this.dt / 40));
      f.look.stone.value.setHex(STONE);
      const n = mine ? this.room : vaultAt(this.tracks.get(a)?.tile(at).z ?? 0);
      const bag = mine ? this.bag(n, t) : (this.thief(a)?.bag ?? []);
      // The more there is in it, the lower they hop.
      f.hop = stone ? 0 : 0.34 - 0.03 * bag.length;
      this.carried(f, bag, n);
      if (!mine) continue;
      for (const k of this.picks) {
        if (k.rang || t < k.at) continue;
        k.rang = true;
        this.ear.glass(rung(this.bag(k.n, t).length - 1), { g: 0.19 });
        this.bits.burst({ x: f.at.x, y: 0.5, z: f.at.z, n: 9, color: [GEMS[hueOf(k.n, k.i)]!, 0xffffff], speed: 1.1, up: 2.6, ms: 520, size: 0.09 }, now);
      }
      if (!p || at < p.from || at >= p.until) this.timer.show(0);
      else {
        // The ring closes: so long is it looked at.
        this.timer.mesh.material.color.setHex(LIGHT.looks).lerp(WHITE, 0.55);
        this.timer.show((p.until - at) / (p.until - p.from), f.at.x, 0.06, f.at.z, 1 + 0.25 * (1 - easeOut(part(at, p.from, p.from + 160))));
      }
    }
  }

  /** The bag, for everybody to see. */
  private carried(f: Figure, bag: readonly number[], n: number): void {
    const { side } = this.stage;
    bag.forEach((i, k) => {
      const a = (k - (bag.length - 1) / 2) * 0.29;
      this.gems.put({ x: f.at.x + side.x * a, y: f.body.position.y + f.size * 1.02 + 0.3 - Math.abs(a) * 0.12, z: f.at.z + side.z * a, sx: 0.29, sy: 0.38, ry: k, color: GEMS[hueOf(n, i)]! });
    });
  }

  private sounds(): void {
    if (this.run.phase !== "go" || this.kit.watched) return;
    this.hum ??= this.ear.hum(F5 / 2, 1.6);
    let near = 9;
    const on = this.track.tile(this.t);
    const row = on.z - (vaultFront(this.room) - (VAULT_DEEP - 1));
    for (const { l } of [...this.spots].flatMap(([key, s]) => (key.startsWith(`${this.room}:`) ? [s] : []))) {
      const at = lampAt(l, this.t);
      near = Math.min(near, Math.hypot(at.x - on.x, at.z - row) - l.wide);
    }
    this.hum.gain(mix(0.05, 0.008, clamp(near / 3.5)), 120);
  }

  timeLeft(): number | null {
    return this.run.phase === "go" ? (this.night?.left ?? null) : null;
  }

  /** On a low screen the line above has two rows, and the door is right below it. */
  protected insets(): Insets {
    const free = super.insets();
    return this.endedAt === null && this.stage.h < 480 ? { ...free, top: 52 } : free;
  }

  private camera(soft: number): void {
    const front = vaultFront(this.room);
    this.look({ minX: -0.9, maxX: VAULT_WIDE - 0.1, minZ: front - VAULT_DEEP - 0.4, maxZ: front + 1.5, minY: 0, maxY: 0.6 }, soft);
  }

  /* ---------------- the end ---------------- */

  protected endMs(end: End | undefined): number {
    return 1900 + Math.min(1300, Math.max(0, ...(end?.thieves.map((k) => k.safe) ?? [])) * 70);
  }

  /** It gets light. Who was caught stands on a plinth, and what they had saved lies around it. */
  protected finale(end: End | undefined, ms: number): void {
    if (!end) return;
    this.hum?.gain(0, 300);
    this.timer.show(0);
    this.plate.sprite.visible = false;
    for (const m of this.many) m.clear();
    const up = easeBoth(this.step(ms, 500, 1500));
    this.room = Math.max(0, Math.min(this.v.of - 1, this.room));
    this.stage.sky.turn(MORNING);
    this.hemi.intensity = mix(0.9, 2, up);
    this.sun.intensity = mix(0.5, 1.7, up);
    for (const r of this.v.rooms) this.build({ ...r, gems: [], cases: [] }, 1 - up);
    const n = this.run.players.length;
    const own = this.caughtAt && !this.together ? this.caughtAt : null;
    const front = vaultFront(this.room);
    const mid = own ? { x: clamp(own.x, 1, VAULT_WIDE - 2), z: clamp(own.z, front - VAULT_DEEP + 2, front - 1) } : { x: (VAULT_WIDE - 1) / 2, z: front - 4 };
    // By points, as the places are: also a room without a gem counts.
    const worth = (k: End["thieves"][number]): number => k.safe * GEM_POINTS + k.rooms * ROOM_POINTS;
    const best = Math.max(1, ...end.thieves.map(worth));
    const rows = this.run.players.map((p) => end.thieves.find((k) => k.a === p.address)!);
    rows.forEach((k, i) => {
      const f = this.figures.get(k.a);
      if (!f) return;
      const spot = n === 1 ? mid : { x: mid.x + (i - (n - 1) / 2) * 1.5, z: mid.z };
      const free = !this.together && k.free;
      const high = (n > 1 ? 0.35 + (worth(k) / best) * 0.75 : 0.95) * easeOut(this.step(ms, 500, 1050));
      const place = n > 1 ? worth(k) === best : !!this.run.results?.record;
      this.things.put({ x: spot.x, y: 0, z: spot.z, sx: 1.25, sy: high * 0.18, color: 0x9d8a78 });
      this.things.put({ x: spot.x, y: high * 0.16, z: spot.z, sx: 1, sy: high * 0.72, color: 0xe9ddcc });
      this.things.put({ x: spot.x, y: high, z: spot.z, sx: 1.05, sy: high * 0.14, rx: Math.PI, color: 0xf3e9da });
      // A plate with nothing on it.
      if (high > 0.2) this.walls.put({ x: spot.x, y: high * 0.4, z: spot.z + 0.4, sx: 0.34, sy: 0.13, sz: 0.12, color: place ? 0xffc940 : 0xc4923f });
      const gray = this.together || free ? 0 : 1;
      f.look.gray.value += (gray - f.look.gray.value) * (1 - 0.5 ** (this.dt / 60));
      f.look.stone.value.setHex(this.run.results?.record && gray ? 0xffcf5a : STONE);
      const from = (k.a === this.me ? this.track : this.tracks.get(k.a))?.last ?? spot;
      const go = easeBoth(this.step(ms, 200, 1050));
      const joy = place ? Math.max(0, swing(ms - this.endMs(end) * this.hurry, 3, 11)) * 0.25 : 0;
      f.size = mix(0.86, 1.05, go);
      if (free) f.put(mix(from.x, spot.x + 1.3, go), 0, mix(from.z, spot.z + 0.8, go), joy, null, this.now);
      else f.put(mix(from.x, spot.x, go), high, mix(from.z, spot.z, go), n > 1 ? joy : 0, null, this.now);
      this.pile(k.hues ?? "0".repeat(k.safe), spot, free ? high : 0, ms, i);
    });
    // The sun comes in through the front, in stripes.
    for (let i = 0; i < 4 && up > 0; i++) this.glow.put({ x: 0.9 + i * 1.4, y: 0.04, z: mid.z + 1.2, sx: 1.3, sz: 7, ry: 0.35, color: this.color.setHex(0xffd08a).multiplyScalar(0.16 * up) });
    for (const m of this.many) m.done();
    const wide = n > 1 ? n * 0.8 + 0.3 : 1.9;
    this.look({ minX: mid.x - wide, maxX: mid.x + wide, minZ: mid.z - 0.8, maxZ: mid.z + 1.6, minY: 0, maxY: 2.2 }, up > 0 && up < 1 ? 160 : 260, { pitch: mix(0.94, 0.3, up), yaw: mix(0.26, 0.12, up) });
    if (ms > this.endMs(end) * this.hurry && !this.rang.has("end")) {
      this.rang.add("end");
      if (this.run.results?.record) this.ear.chord();
    }
  }

  /** Gems fall one after the other, and lie in a heap around the plinth. */
  private pile(hues: string, at: Tile, high: number, ms: number, who: number): void {
    const count = hues.length;
    const each = Math.min(70, 1300 / Math.max(1, count));
    for (let k = 0; k < Math.min(48, count); k++) {
      const from = 1100 + k * each;
      const p = this.step(ms, from, from + 300);
      if (p <= 0) continue;
      const key = `${who}:${k}`;
      if (!this.rang.has(key) && p > 0.8) {
        this.rang.add(key);
        if (who === this.run.players.findIndex((q) => q.address === this.me) && k % Math.max(1, Math.ceil(count / 16)) === 0) this.ear.glass(rung(Math.floor((k / Math.max(1, count - 1)) * 7)), { g: 0.12, d: 420 });
      }
      const a = k * 2.4;
      const hue = GEMS[Number(hues[k])] ?? GEMS[0];
      const far = high ? 0.12 + 0.04 * Math.sqrt(k) : 0.62 + 0.085 * Math.sqrt(k);
      const y = (high || 0.13) + (high ? 0.14 + 0.05 * (k % 4) : 0);
      this.gems.put({ x: at.x + Math.cos(a) * far, y: y + (1 - p * p) * 3, z: at.z + Math.sin(a) * far * 0.8 + 0.12, sx: 0.2, sy: 0.26, ry: a + this.now / 3000, rz: 0.3 * Math.sin(a), color: hue });
      if (k < 20) this.glow.put({ x: at.x + Math.cos(a) * far, y: 0.03 + high, z: at.z + Math.sin(a) * far * 0.8 + 0.12, sx: 0.55, color: this.color.setHex(hue).multiplyScalar(0.18 * p) });
    }
  }
}

const NIGHT = { top: 0x0d0812, mid: 0x160d10, low: 0x120a0a };
const MORNING = { top: 0xf5cf9e, mid: 0xefb988, low: 0xc98f66 };
const WHITE = new THREE.Color(0xffffff);
const A = new THREE.Color();
const mixHex = (a: number, b: number, p: number): number => A.setHex(a).lerp(new THREE.Color(b), p).getHex();

const maker: WorldMaker = { make: (kit) => new Vault(kit) };
export default maker;
