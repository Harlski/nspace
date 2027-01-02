/** Hidden Path: a lake in the mist, stones that light up one after the other, and night at the end, when the way they knew stands in the sky. */
import * as THREE from "three";
import { t as say } from "@nspace/i18n";
import type { Meters } from "../hallMeter.js";
import { rung } from "./ear.js";
import { Arc, FIGURE, Many, chance, easeBoth, easeOut, flatPlane, light, mix, part, softTexture, swing, type Figure } from "./things.js";
import type { Insets } from "./stage.js";
import { Beside } from "./beside.js";
import { WorldGame, nextTo, type Told, type WorldMaker } from "./world.js";
import { keyOf, wayTo, type Dir, type Hop, type Tile } from "./shared/hops.js";
import { BACK_MS, CROSSED_MS, LAKE_WIDE, LAST_STONES, MORE_STONES, RESTS, SPLASHES, STEP_MS, WET_MS, lightsAt, restBefore, walked } from "./shared/lake.js";

/** Somebody is on a stone that was wrong. `i`: the one that would have been right. */
type Splash = Tile & { a: string; at: number; i: number };
type View = Told & {
  path: number[]; known: number; shows: number; walks: number; times: number; crossed: number; /** With others: crossings in all. */ of?: number; /** In percent, where it is not as usual. */ pace?: number;
  /** The last stone that has answered, and from when on hops count for the next one. */
  on: Record<string, [number, number]>;
  lost: Record<string, number>; splashes: Splash[];
  /** With others: when it closes, whether somebody is across already, and who. Which way they went, nobody is told. */
  closes?: number; rushes?: boolean; across?: string[];
  /** With others: how the last crossing was for this player. `place`: from 0 on, -1 for whoever did not get across. */
  got?: { stones: number; place: number; extra: number };
  /** In recordings from when everybody chose the next stone at the same time. */
  choice?: { i: number; from: number; until: number; chose: string[]; mine: number[] | null } | null;
  last?: { i: number; goes: number; at: number; picks: Record<string, [number, number]> } | null;
  end?: { path: number[] };
};
/** `there`: across before the others. `went`: all of them went to what they had chosen at the same time (old recordings). */
type Phase = "watch" | "turn" | "wet" | "there" | "went" | "across";

/** With others, as long as nobody has chosen something else. */
const CROSSINGS = 3;
const GLOW = 0x8ff5e2;
const WARM = 0xffd38a;
/** What to look at: stones that are new, and the right one after a mistake. */
const GOLD = 0xffc83d;
const LONG_AGO = -1e9;
/** A press that comes a little too early still counts, so nobody is told off for it. */
const EARLY_MS = 300;
/** With others so early the first choice can be made. */
const SOON_MS = 900;
/** Rows that are in the picture at once. Further ones come when they are walked. */
const DEEPEST = 11;
/** With others: the last moments of the time there is. */
const LAST_MS = 8000;
/** The rows that can be walked on until somebody starts it. */
const WAIT_ROWS = 3;

class HiddenPath extends WorldGame<View> {
  private readonly stones: Many;
  private readonly glow: Many;
  private readonly rings: Many;
  private readonly bank: Many;
  private readonly lamps: Many;
  private readonly mist: Many;
  private readonly lines: Many;
  private readonly water: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly timer: Arc;
  private readonly color = new THREE.Color();
  private readonly dark = new THREE.Color();
  private path: Tile[] = [];
  /** When a stone answered, for those that were seen doing it. */
  private readonly answered = new Map<string, number>();
  private ripples: Array<Tile & { at: number; big: boolean }> = [];
  /** What has been heard and seen once, and does not come again. */
  private readonly sung = new Set<string>();
  private pick: (Tile & { i: number }) | null = null;
  /** With others: what they want next, while all of them still go. It counts as soon as there is something to choose. */
  private wish: (Tile & { i: number }) | null = null;
  /** When they last pressed something that does not go now, on the clock of this screen. */
  private shook = LONG_AGO;
  private stepwise = LONG_AGO;
  /** From 0 to 1: it is their turn. */
  private bright = 0;
  private fresh = true;

  constructor(...args: ConstructorParameters<typeof WorldGame>) {
    super(...args);
    const { scene, sky } = this.stage;
    scene.add(new THREE.HemisphereLight(0xb9d8e8, 0x1c3a4a, 1.7));
    const moon = new THREE.DirectionalLight(0xd9e8ff, 1.1);
    moon.position.set(-5, 8, -3);
    scene.add(moon);
    sky.turn(DUSK, true);
    this.water = new THREE.Mesh(flatPlane().scale(120, 1, 120), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT }));
    this.water.position.set(2, -0.16, -20);
    this.water.renderOrder = -4;
    scene.add(this.water);
    this.stones = new Many(scene, new THREE.CylinderGeometry(0.4, 0.44, 0.24, 9, 1).translate(0, -0.12, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 300);
    this.bank = new Many(scene, new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 80);
    this.ground = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 0.5, 90), new THREE.MeshLambertMaterial({ color: 0x2f5a4c }));
    this.ground.position.set(2, -0.36, 31.55);
    scene.add(this.ground);
    this.glow = new Many(scene, flatPlane(), light(softTexture()), 300, { order: 3 });
    this.rings = new Many(scene, new THREE.RingGeometry(0.43, 0.5, 40).rotateX(-Math.PI / 2), light(), 60, { order: 2 });
    this.lamps = new Many(scene, new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshBasicMaterial({ toneMapped: false }), 120, { order: 5 });
    this.lines = new Many(scene, new THREE.BoxGeometry(1, 1, 1), light(null, 0.55), 60, { order: 4 });
    this.mist = new Many(scene, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softTexture(), transparent: true, dithering: true, depthWrite: false, depthTest: false, opacity: 0.2 }), 16, { order: 7 });
    this.timer = new Arc(scene, 0xffffff, 0.52, 0.6);
  }
  private readonly ground: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshLambertMaterial>;
  private readonly u = { time: { value: 0 }, night: { value: 0 } };

  protected begin(): void {
    // A press is one stone, however long it is: one too many costs a life.
    // They know the way and may press it as quickly as they can: each of them counts, one after the other.
    Object.assign(this.steer, { patience: Infinity, swipe: Infinity, ahead: 16, keeps: 2000 });
    this.answered.clear();
    this.ripples = [];
    this.sung.clear();
    this.pick = this.wish = null;
    this.shook = this.stepwise = LONG_AGO;
    this.bright = 0;
    this.stage.sky.turn(DUSK, true);
    this.ground.material.color.setHex(LAND);
    this.path = tilesOf(this.v.path);
    this.over = false;
    this.water.scale.setScalar(1);
    this.fresh = true;
    this.u.night.value = 0;
    // Those who were here before got their full size back.
    for (const [a, f] of this.figures) f.size = this.sizeOf(a);
    this.rush = null;
    this.sides.clear();
  }
  private over = false;
  private get together(): boolean {
    return this.run.mode === "together";
  }
  /** Everybody chose the next stone at the same time, and went there together. Only in old recordings. */
  private get turns(): boolean {
    return this.together && this.v.choice !== undefined;
  }
  /** Each at their own pace, over the same stones. */
  private get race(): boolean {
    return this.together && !this.turns && !this.waiting;
  }
  /** The others are smaller, so that they cover no stone. */
  private sizeOf(a: string): number {
    return this.turns || (this.together && a !== this.me) ? FIGURE * 0.72 : FIGURE;
  }
  private readonly sides = new Beside();
  /** Somebody is across: since when, and until when the others can go on. */
  private rush: { from: number; until: number } | null = null;

  protected told(v: View): void {
    this.path = tilesOf(v.path);
    if (!v.rushes || !v.closes) this.rush = null;
    else if (this.rush?.until !== v.closes) this.rush = { from: this.rush?.from ?? this.t, until: v.closes };
    if (this.pick && this.pick.i !== v.choice?.i) this.pick = null;
    if (this.wish && this.wish.i !== v.choice?.i) this.wish = null;
  }

  /* ---------------- how it stands ---------------- */

  /** Alone it is about one player. */
  private get hero(): string {
    return this.me || (this.run.players[0]?.address ?? "");
  }
  private get at(): number {
    return this.seenAt(this.hero);
  }

  /** What the stones said to the steps of the one who walks. It comes from the steps, so however quickly they come, each has its answer. */
  private steps(): { on: number; wrong: Splash | null; from: number } {
    if (this.waiting) return { on: -1, wrong: null, from: 0 };
    const [i, from] = this.v.on[this.hero] ?? [-1, 0];
    const track = this.kit.watched ? this.tracks.get(this.hero) : this.track;
    const { on, wrong, answers } = walked(this.path, i, (track?.hops ?? []).filter((h) => h.at >= from));
    for (const k of answers) this.answered.set(`${from}:${k.i}`, k.at);
    return { on, from, wrong: wrong && { a: this.hero, x: wrong.x, z: wrong.z, at: wrong.at + wrong.ms, i: on + 1 } };
  }
  private answerOf(i: number, from: number): number {
    return this.answered.get(`${from}:${i}`) ?? LONG_AGO;
  }

  /** All that sank, also the last one that the server has not judged yet. */
  private falls(): Splash[] {
    const wrong = this.turns ? null : this.steps().wrong;
    return wrong ? [...this.v.splashes, wrong] : this.v.splashes;
  }
  /** They are under water, or on their way back. */
  private fall(a: string): Splash | null {
    const t = this.seenAt(a);
    return this.falls().filter((s) => s.a === a && t >= s.at && t < s.at + WET_MS + BACK_MS).at(-1) ?? null;
  }

  /** They got all the way across. `of`: as many stones as it had then. `told`: the server counts it already. */
  private across(): { at: number; of: number; told: boolean } | null {
    const { v } = this;
    const { on, from } = this.steps();
    if (!this.together && on === this.path.length - 1) return { at: this.answerOf(on, from), of: this.path.length, told: false };
    return v.crossed ? { at: v.crossed, of: v.known, told: true } : null;
  }

  /** With others: when they got across themselves. Until all are, or the time is over, they see how the others do. */
  private there(): number | null {
    if (!this.race) return null;
    const { on, from } = this.steps();
    return on === this.path.length - 1 ? this.answerOf(on, from) : null;
  }

  /** The last crossing, for somebody who was in it. */
  private get got(): View["got"] {
    return this.race ? this.v.got : undefined;
  }

  private phase(): Phase {
    const { v, at: t } = this;
    if (this.waiting) return "turn";
    const l = v.last;
    // The next choice is told at once, and begins when this one is over.
    if (this.turns && l && t >= l.goes - 500 && t < (v.choice?.i ? v.choice.from : v.crossed)) return "went";
    const c = this.across();
    if (c && t >= c.at && t < c.at + CROSSED_MS + BACK_MS) return "across";
    if (t < v.walks) return "watch";
    const there = this.there();
    if (there !== null && t >= there) return "there";
    return !this.turns && this.fall(this.hero) ? "wet" : "turn";
  }

  /** Stones that are done, from the bank on. */
  private done(phase: Phase): { done: number; of: number } {
    const { v, at: t, path } = this;
    if (phase === "watch") return { done: 0, of: path.length };
    if (phase === "across") return { done: this.got?.stones ?? this.across()!.of, of: this.across()!.of };
    if (phase === "there") return { done: path.length, of: path.length };
    if (phase === "went") return { done: v.last!.i + (t >= v.last!.at ? 1 : 0), of: v.choice?.i ? path.length : v.known };
    if (this.turns) return { done: v.choice?.i ?? 0, of: path.length };
    const { on, from } = this.steps();
    const wet = this.fall(this.hero);
    return { done: wet ? (t < wet.at + WET_MS ? wet.i : restBefore(wet.i) + 1) : on + (this.answerOf(on, from) > t ? 0 : 1), of: path.length };
  }

  meters(): Meters {
    const { v, at: t } = this;
    const phase = this.phase();
    // With others the last stone is counted a moment before anybody sees it.
    const n = v.times + (v.crossed && t < v.crossed + CROSSED_MS + BACK_MS ? 0 : 1);
    const wrong = this.turns ? null : this.steps().wrong;
    return {
      lives: this.together ? undefined : { left: Math.max(0, SPLASHES - (v.lost[this.hero] ?? 0) - (wrong && t >= wrong.at ? 1 : 0)), of: SPLASHES },
      ...(this.race ? { people: this.ranks() } : {}),
      stage: this.together ? say("hall.stage.crossingOf", { n, of: v.of ?? CROSSINGS })
        : this.roomy ? say("hall.stage.crossing", { n }) : undefined,
      goal: this.done(phase),
      ...this.hint(phase),
    };
  }
  /** By their points, with a mark at whoever is across. */
  private ranks(): Array<{ a: string; text: string }> {
    return [...this.run.players].sort((a, b) => b.points - a.points).map((p) => ({ a: p.address, text: `${this.v.across?.includes(p.address) ? "✓ " : ""}${p.points.toLocaleString()}` }));
  }
  /** There is room for more words beside the stones. */
  private get roomy(): boolean {
    return !this.stage.tall && this.stage.h >= 480;
  }
  private hint(phase: Phase): Pick<Meters, "hint" | "tone"> {
    const { v, at: t, now } = this;
    // Between the last step and the word of the server the new way is not there yet.
    const more = phase === "across" && !this.across()!.told ? (this.path.length < LAST_STONES ? MORE_STONES : 0) : this.path.length - v.known;
    const bad = (key: string) => ({ hint: say(`hall.hint.hidden-path.${key}`), tone: "bad" as const });
    const good = (key: string, vars = {}) => ({ hint: say(`hall.hint.hidden-path.${key}`, vars), tone: "good" as const });
    const plain = (key: string, vars = {}) => ({ hint: say(`hall.hint.hidden-path.${key}`, vars) });
    if (phase === "across" && this.race) {
      const got = this.got;
      if (!got) return { hint: null };
      if (got.place < 0) return plain("timeUp", { n: got.stones, of: v.known });
      return !got.extra ? good("done") : got.place ? good("nth", { place: got.place + 1, n: got.extra }) : good("firstAcross", { n: got.extra });
    }
    if (phase === "across") return more > 0 ? good("across", { n: more }) : good("done");
    if (phase === "watch") {
      if (now - this.shook < 1300) return bad("wait");
      // Where the bar has no room for it, it is said here which one it is.
      return !v.known ? plain("watch") : this.roomy ? plain("more", { n: more }) : plain("moreIn", { n: more, crossing: v.times + 1 });
    }
    if (phase === "wet") return bad("wrong");
    if (phase === "there") {
      // The server hears of it a moment later.
      const rest = this.run.players.filter((p) => !p.out && p.address !== this.hero && !v.across?.includes(p.address)).length;
      return rest > 0 ? good("there", { n: rest }) : good("done");
    }
    if (this.rush && !(now - this.stepwise < 1600)) return plain("rush");
    if (this.race && !this.rush && v.closes && t < v.closes && v.closes - t < LAST_MS) return plain("soon");
    if (phase === "went") {
      const pick = v.last!.picks[this.hero];
      const right = this.path[v.last!.i]!;
      if (t < v.last!.at || (!this.me && this.kit.watched)) return { hint: null };
      return !pick ? bad("late") : pick[0] === right.x && pick[1] === right.z ? good("right") : bad("wrong");
    }
    if (this.turns) {
      if (this.kit.watched || !v.choice || t < v.choice.from || t > v.choice.until) return { hint: null };
      return this.picked() ? good("chosen") : plain(v.choice.i ? "choose" : "first");
    }
    const { on, from } = this.steps();
    if (now - this.stepwise < 1600) return plain("step");
    const back = this.falls().at(-1);
    if (back && t >= back.at && t < from + 2600) return plain(restBefore(back.i) >= 0 ? "lamp" : "bank");
    // The first one that is not the end of the way says what it is there for.
    const lamp = this.answerOf(RESTS - 1, from);
    if (v.times === 1 && on >= RESTS - 1 && t >= lamp && t < lamp + 2600) return good("safe");
    return on < 0 || t < v.walks + 2500 ? plain("turn") : { hint: null };
  }

  timeLeft(): number | null {
    const { choice, closes, walks } = this.v;
    const { at: t, rush } = this;
    if (this.race) {
      if (!closes || t < walks || t >= closes) return null;
      return rush ? (closes - t) / Math.max(1, rush.until - rush.from) : closes - t < LAST_MS ? (closes - t) / LAST_MS : null;
    }
    return this.turns && choice && t >= choice.from && t < choice.until ? this.left(choice) : null;
  }
  /** It gets less evenly, also when everybody has chosen and the end comes closer all at once. */
  private left(c: NonNullable<View["choice"]>): number {
    return Math.max(0, Math.min(1, (c.until - this.at) / (c.i ? 2000 : 2600)));
  }

  /* ---------------- walking ---------------- */

  private get ready(): boolean {
    if (this.turns) return false;
    const { on, wrong, from } = this.steps();
    return this.t >= Math.max(this.v.walks, from) && !wrong && on < this.path.length - 1;
  }
  protected free(): boolean {
    return this.ready;
  }
  protected leads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = nextTo(from, dir);
    if (!this.stands(to.x, to.z) || (to.z === 1 && from.z !== 1)) return null;
    return { ...to, ms: to.z === 1 ? 150 : STEP_MS };
  }
  protected stands(x: number, z: number): boolean {
    return x >= 0 && x < LAKE_WIDE && z <= 1 && z >= this.far - 1;
  }
  private get far(): number {
    if (this.waiting) return 1 - WAIT_ROWS;
    // The longer way is there when the old one is done.
    const seen = this.at < this.v.crossed ? this.path.slice(0, this.v.known) : this.path;
    return Math.min(0, ...seen.map((p) => p.z));
  }
  protected hopped(hop: Hop): void {
    this.ear.wood(293.7, { g: 0.05, in: hop.ms });
  }
  /** Pressed, and it cannot be done: they shake their head. */
  private nudge(): void {
    if (this.now - this.shook < 180) return;
    this.shook = this.now;
    this.ear.wood(220, { g: 0.09 });
  }
  protected bumped(): void {
    this.nudge();
  }

  protected tapped(on: Tile): void {
    const to = { x: Math.round(on.x), z: Math.round(on.z) };
    if (this.turns) return this.pointed(to);
    const way = this.ready ? this.leadsOver(to) : null;
    this.mark(to, way !== null);
    if (way) this.way = way;
    else if (!this.stands(to.x, to.z) || !this.ready) this.nudge();
    else {
      this.nudge();
      this.stepwise = this.now;
    }
  }
  /** Over stones that have answered, and one new stone at a time. It never goes over a stone that they did not point at. */
  private leadsOver(to: Tile): Dir[] | null {
    if (!this.stands(to.x, to.z)) return null;
    const { last } = this.track;
    const end = this.way.reduce<Tile>((k, d) => nextTo(k, d), last);
    const next = ([0, 1, 2, 3] as const).find((d) => same(nextTo(end, d), to));
    if (this.way.length && next !== undefined && to.z < 1) return [...this.way, next];
    const { on } = this.steps();
    const dry = (x: number, z: number): boolean => (z === 1 ? last.z === 1 && x >= 0 && x < LAKE_WIDE : this.path.slice(0, on + 1).some((s) => same(s, { x, z })));
    return wayTo(last, to, (x, z) => dry(x, z) || same(to, { x, z }));
  }

  /* ---------------- choosing, with others ---------------- */

  private picked(): Tile | null {
    const told = this.v.choice?.mine;
    return this.pick ?? (told ? { x: told[0]!, z: told[1]! } : null);
  }
  /** What can be chosen: from the bank all that is in front of it, later what is beside the stone they are on. */
  private options(): Array<Tile & { d: Dir | null }> {
    const { choice } = this.v;
    if (!choice) return [];
    if (!choice.i) return Array.from({ length: LAKE_WIDE }, (_, x) => ({ x, z: 0, d: null }));
    const [on, before] = [this.path[choice.i - 1]!, this.path[choice.i - 2]];
    return ([0, 1, 2, 3] as const).map((d) => ({ ...nextTo(on, d), d })).filter((o) => o.x >= 0 && o.x < LAKE_WIDE && o.z <= 0 && !(before && same(o, before)));
  }
  private get chooses(): boolean {
    const { choice } = this.v;
    return !!choice && this.t >= choice.from && this.t <= choice.until;
  }
  /** With others a press chooses, and everybody goes at the same time. */
  private chosen(): void {
    const { choice } = this.v;
    const { t, wish } = this;
    if (wish && this.chooses) {
      this.wish = null;
      this.pointed(wish);
    }
    const clock = performance.now();
    if (this.steer.peek(clock) === null) return;
    // They have chosen, and what comes next is not told yet.
    if (choice && t > choice.until && this.pick) return this.steer.stay(clock);
    const dir = this.steer.take(clock)!;
    if (!this.chooses && !this.comes) return this.nudge();
    if (choice!.i) return this.pointed(nextTo(this.path[choice!.i - 1]!, dir));
    const x = (this.picked() ?? this.wish)?.x ?? this.track.last.x;
    this.pointed({ x: Math.min(LAKE_WIDE - 1, Math.max(0, x + (dir === 1 ? 1 : dir === 3 ? -1 : 0))), z: 0 });
  }
  /** The next choice is known, and begins in a moment. The first one of a way not before most of it has been shown. */
  private get comes(): boolean {
    const { choice } = this.v;
    return !!choice && this.t < choice.from && (choice.i > 0 || choice.from - this.t < SOON_MS);
  }
  private pointed(to: Tile): void {
    const { choice } = this.v;
    const o = this.chooses || this.comes ? this.options().find((k) => same(k, to)) : undefined;
    if (!o) return this.nudge();
    if (this.comes) {
      this.wish = { x: o.x, z: o.z, i: choice!.i };
      return this.ear.wood(587, { g: 0.06 });
    }
    this.pick = { x: o.x, z: o.z, i: this.v.choice!.i };
    this.act(o.d === null ? { a: "pick", x: o.x } : { a: "pick", d: o.d });
    this.ear.wood(587, { g: 0.09 });
  }

  /** The lake is what counts, not the bank. */
  protected insets(): Insets {
    const free = super.insets();
    return this.endedAt === null && this.stage.tall ? { ...free, top: this.stage.h * 0.2 } : free;
  }
  protected figure(address: string, me: boolean, name: string): Figure {
    const f = super.figure(address, me, name);
    f.size = this.sizeOf(address);
    return f;
  }
  protected beside(a: string): Tile {
    const since = this.now - this.shook;
    const shakes = a === this.me && since < 240 && !this.stage.still ? Math.sin(since / 20) * 0.07 * (1 - since / 240) : 0;
    const n = this.run.players.length;
    if (!this.turns) return a === this.me || n < 2 ? { x: shakes, z: 0 } : this.sides.of(a);
    if (n < 2) return { x: shakes, z: 0 };
    // On the bank everybody has a stone of their own.
    const { from, to, p } = (a === this.me && !this.kit.watched ? this.track : (this.tracks.get(a) ?? this.track)).pose(this.seenAt(a));
    const k = mix(from.z === 1 ? 0 : 1, to.z === 1 ? 0 : 1, p);
    // One's own figure is always in front, the others stand side by side behind it.
    if (a === this.me) return { x: shakes, z: 0.17 * k };
    const others = this.run.players.filter((q) => q.address !== this.me);
    const i = others.findIndex((q) => q.address === a);
    const x = others.length < 2 ? 0.3 : (i / (others.length - 1) - 0.5) * (others.length < 4 ? 0.7 : 0.9);
    return { x: x * k, z: -0.2 * k };
  }

  /* ---------------- what is heard, and seen only once ---------------- */

  /** True one time, when this moment comes. Not when it had long passed, as in a recording after a jump. */
  private once(key: string, at: number): boolean {
    if (this.at < at || this.sung.has(key)) return false;
    this.sung.add(key);
    return this.at < at + 500;
  }

  private events(phase: Phase): void {
    const { v } = this;
    if (phase === "watch") {
      this.path.forEach((p, i) => {
        const at = v.shows + lightsAt(i, v.known, v.pace);
        if (!this.once(`s${v.shows}:${i}`, at)) return;
        this.ear.bell(this.note(i), { g: 0.16, d: i < v.known ? 260 : 520 });
        this.ripples.push({ ...p, at, big: false });
      });
    }
    if (this.once(`t${v.walks}`, v.walks)) {
      this.ear.wood(587, { g: 0.12 });
      this.ear.wood(880, { g: 0.12, in: 110 });
      if (!this.turns) this.ripples.push({ x: this.track.last.x, z: 1, at: v.walks, big: false });
    }
    if (this.turns) {
      const l = v.last;
      if (l && this.once(`l${l.at}`, l.at) && Object.values(l.picks).some(([x, z]) => same({ x, z }, this.path[l.i]!))) this.right(l.i, l.at);
    } else {
      const { on, from } = this.steps();
      for (let i = 0; i <= on; i++) if (this.once(`r${from}:${i}`, this.answerOf(i, from))) this.right(i, this.answerOf(i, from));
    }
    for (const s of this.falls()) if (this.once(`f${s.a}:${s.at}`, s.at) && s.z <= 0) this.splash(s, s.a === this.me);
    // Across before the others: that is their own moment. When all of them go back, it is one more only for those who did not get there.
    const there = this.there();
    if (there !== null && this.once(`w${v.times}`, there)) {
      this.sung.add(`own${v.times}`);
      this.crossed(this.path.length);
    }
    const c = this.across();
    if (c && this.once(`a${c.at}`, c.at)) {
      if (this.sung.has(`own${v.times - 1}`)) this.ear.chord({ g: 0.07 });
      else if ((this.got?.place ?? 0) < 0) this.theWay(c.of);
      else this.crossed(c.of);
    }
  }

  private splash({ x, z, at }: Splash, mine: boolean): void {
    this.ripples.push({ x, z, at, big: true });
    this.bits.burst({ x, y: 0, z, n: 26, color: [0xd8fbff, 0x8fdcea], speed: 1.9, up: 4, ms: 750, size: 0.12, floor: -0.3 }, this.now);
    this.ear.air(2500, 500, { a: 8, d: 260, g: mine ? 0.32 : 0.12 });
    if (mine) this.ear.glide(440, 220, { g: 0.06, d: 380, in: 60 });
  }
  private right(i: number, at: number): void {
    const p = this.path[i]!;
    this.ripples.push({ ...p, at, big: false });
    this.ear.earn(this.note(i), "bell", { g: 0.18 });
    if (this.turns || i % RESTS !== RESTS - 1) return;
    this.ear.bell(this.note(i) / 2, { g: 0.1, d: 900 });
    this.bits.burst({ x: p.x + LAMP.x, y: LAMP.y, z: p.z + LAMP.z, n: 7, color: [WARM, 0xffffff], speed: 0.6, up: 1.6, g: 3, ms: 700, size: 0.06 }, this.now);
  }
  /** The whole tune, and light over the whole way. */
  private crossed(of: number): void {
    this.path.slice(0, of).forEach((p, i) => {
      this.ear.bell(this.note(i), { g: 0.12, d: 320, in: 180 + (i * 620) / of });
      this.bits.burst({ x: p.x, y: 0.1, z: p.z, n: 5, color: [GLOW, 0xffffff], speed: 0.7, up: 2.6, g: 3, ms: 1100, size: 0.07 }, this.now);
    });
    this.ear.chord({ g: 0.1, in: 850 });
  }
  /** Somebody who did not get there hears how it goes, and nobody pretends that they did. */
  private theWay(of: number): void {
    for (let i = 0; i < of; i++) this.ear.bell(this.note(i) / 2, { g: 0.07, d: 320, in: 180 + (i * 620) / of });
  }
  /** Up and to the right it goes up, so the way is a tune. */
  private note(i: number): number {
    const p = this.path[i] ?? { x: 0, z: 0 };
    return rung((((p.x - p.z) % 8) + 8) % 8);
  }

  /* ---------------- the picture ---------------- */

  /** How bright a stone of the path is, and whether it is one to look at. */
  private shine(i: number, phase: Phase): { k: number; gold: boolean } {
    const { v, at: t } = this;
    const flash = (at: number): number => (t < at ? 0 : 0.55 + 0.45 * Math.exp(-(t - at) / 280));
    if (phase === "watch") {
      const since = t - v.shows - lightsAt(i, v.known, v.pace);
      const fresh = i >= v.known;
      const long = fresh ? 900 : 420;
      const k = since < 0 ? 0 : easeOut(part(since, 0, 80)) * (1 - easeBoth(part(since, long * 0.35, long)));
      // The first time a trail stays until the end, so that it is seen that they belong together.
      const trail = v.known || since < 0 ? 0 : 0.3 * part(since, 0, 80) * (1 - part(t, v.walks - 500, v.walks - 100));
      return { k: Math.max(k, trail), gold: fresh && v.known > 0 };
    }
    if (phase === "across") {
      const { at, of } = this.across()!;
      const wave = at + 150 + (i * 620) / of;
      return { k: i < of ? Math.max(0.5, flash(wave)) * (1 - part(t, at + CROSSED_MS, at + CROSSED_MS + BACK_MS)) : 0, gold: false };
    }
    // The one that would have been right, and all that was right before it.
    const wet = this.fall(this.hero);
    if (wet && i === wet.i) {
      const p = part(t, wet.at + 330, wet.at + 480) * (this.turns ? 1 : 1 - part(t, wet.at + WET_MS, wet.at + WET_MS + BACK_MS));
      return { k: p * (this.stage.still ? 1 : 0.8 + 0.2 * Math.cos((t - wet.at) / 80)), gold: true };
    }
    if (wet && !this.turns) return { k: i < wet.i ? 0.55 * (i <= restBefore(wet.i) ? 1 : 1 - part(t, wet.at + WET_MS, wet.at + WET_MS + BACK_MS)) : 0, gold: false };
    if (this.turns) return { k: i < this.done(phase).done ? (v.last?.i === i ? flash(v.last.at) : 0.55) : 0, gold: false };
    const { on, from } = this.steps();
    return { k: i <= on ? flash(this.answerOf(i, from)) : 0, gold: false };
  }

  protected draw(): void {
    const { now, v, at: t } = this;
    if (this.endedAt !== null) return;
    this.u.time.value = this.stage.still ? 0 : now;
    if (this.turns && !this.kit.watched) this.chosen();
    const phase = this.phase();
    // Whoever cannot wait is told so. A press right before it starts counts.
    if (phase === "watch" && !this.turns && !this.kit.watched && v.walks - t > EARLY_MS && this.steer.take(performance.now()) !== null) this.nudge();
    // What they pressed too much is not for the next time.
    const wet = phase === "wet" ? this.fall(this.hero) : null;
    if (phase === "across" || phase === "there" || (wet && t < wet.at + WET_MS + BACK_MS - EARLY_MS)) this.steer.skip();
    this.events(phase);
    const { stones, glow, rings } = this;
    for (const m of [stones, glow, rings, this.bank, this.lamps, this.lines]) m.clear();
    const back = this.far - 1;
    const at = new Map(this.path.map((p, i) => [`${p.x},${p.z}`, i]));
    const sunk = this.falls().filter((s) => t >= s.at && t < s.at + WET_MS + 900);
    // What is beside them, while they walk on their own.
    const { last } = this.kit.watched ? (this.tracks.get(this.hero) ?? this.track) : this.track;
    const near = phase === "turn" && !this.turns;
    const soft = (goal: number, was: number): number => was + (goal - was) * (this.rests ? 1 : Math.min(1, this.dt / 160));
    this.bright = soft(phase === "watch" ? 0 : 1, this.bright);
    for (let z = 0; z >= back; z--) {
      for (let x = 0; x < LAKE_WIDE; x++) {
        const i = at.get(`${x},${z}`);
        const { k, gold } = i === undefined ? { k: 0, gold: false } : this.shine(i, phase);
        const large = !this.turns && phase !== "watch" && i !== undefined && i % RESTS === RESTS - 1 && k > 0;
        const down = Math.max(0, ...sunk.filter((s) => same(s, { x, z })).map((s) => easeBoth(part(t, s.at, s.at + 420)) * (1 - easeBoth(part(t, s.at + WET_MS + 200, s.at + WET_MS + 800)))));
        const size = 0.94 + chance(x * 5 + z * 3) * 0.12 + (large ? 0.16 : 0);
        const y = -0.05 + (this.stage.still ? 0 : Math.sin(now / 900 + x * 2 + z) * 0.012) + k * 0.03 - this.pressed(x, z) - down * 0.75;
        const color = gold ? GOLD : GLOW;
        const step = near && Math.abs(last.x - x) + Math.abs(last.z - z) === 1;
        this.color.setHex(step ? 0x5f8593 : 0x4b6b78).lerp(this.dark.setHex(color), k * 0.85);
        stones.put({ x, y, z, sx: size, sy: 1, ry: chance(x + z * 9) * 3, color: this.color });
        if (k > 0.02) glow.put({ x, y: 0.03, z, sx: gold ? 2.3 : 1.9, color: this.color.setHex(color).multiplyScalar(k * 0.42) });
        if (gold && k > 0.4) rings.put({ x, y: 0.04, z, sx: 1.12, color: this.color.setHex(GOLD).multiplyScalar(k) });
        if (large && k > 0.3) this.lamp(x + LAMP.x, LAMP.y, z + LAMP.z, 0.17);
      }
    }
    this.shore(phase);
    this.waves();
    this.chooser(phase);
    this.haze();
    this.sides.frame([this.me, ...[...this.tracks.keys()].filter((a) => a !== this.me)].flatMap((a) => (this.tracks.has(a) ? [[a, (a === this.me ? this.track : this.tracks.get(a)!).tile(this.seenAt(a))] as const] : [])), this.dt);
    this.walkAll();
    for (const [a, f] of this.figures) this.drown(a, f, phase);
    this.chose(phase);
    for (const m of [stones, glow, rings, this.bank, this.lamps, this.lines]) m.done();
    this.camera(phase === "watch");
  }

  /** A stone gives way under a foot, a little. */
  private pressed(x: number, z: number): number {
    const { to, p } = this.track.pose(this.t);
    return p >= 1 && to.x === x && to.z === z ? 0.03 : 0;
  }

  /** Whoever gets wet comes back to the last one of these. */
  private lamp(x: number, y: number, z: number, size: number): void {
    const flicker = this.stage.still ? 0 : 0.03 * Math.sin(this.now / 90 + x * 2 + z);
    this.bank.put({ x, y: -0.2, z, sx: 0.09, sy: y + 0.25, sz: 0.09, color: 0x6d5a48 });
    this.lamps.put({ x, y, z, sx: size, sy: size * 1.2, sz: size, color: 0xffdc8f });
    this.glow.put({ x, y: 0.05, z, sx: size * 5, color: this.color.setHex(0xffb84d).multiplyScalar(0.36 + flicker) });
  }

  /** The bank. It lights up when it is their turn. */
  private shore(phase: Phase): void {
    this.land(LAND, 0x3f7059);
    const on = this.kit.watched ? this.tracks.get(this.hero)?.last.z : this.track.last.z;
    const lit = on === 1 && phase === "turn" ? this.bright : 0;
    for (let x = 0; x < LAKE_WIDE; x++) {
      this.color.setHex(x % 2 ? 0x8a8f86 : 0x7d837c).lerp(this.dark.setHex(0x3c4a4c), 0.45 * (1 - this.bright)).lerp(this.dark.setHex(WARM), lit * 0.45);
      this.stones.put({ x, y: 0, z: 1, sx: 1.12, sy: 1.3, ry: x, color: this.color });
    }
    if (!this.turns) this.lamp(-0.95, 0.62, 1.05, 0.26);
  }

  /** Dry land in front, with reeds along its edge. */
  private land(ground: number, reeds: number): void {
    this.ground.material.color.lerp(this.dark.setHex(ground), Math.min(1, this.dt / 300));
    for (let i = 0; i < 34; i++) {
      const x = -9 + i * 0.68 + chance(i) * 0.5;
      const low = x > -0.8 && x < 4.8;
      const sway = this.stage.still ? 0 : Math.sin(this.now / 800 + i) * 0.06;
      this.bank.put({ x, y: -0.12, z: (low ? 2.25 : 1.5) + chance(i + 4) * 0.7, sx: 0.09, sy: (low ? 0.35 : 0.9) + chance(i + 7) * 0.7, sz: 0.09, rz: sway + (chance(i + 2) - 0.5) * 0.4, color: i % 3 ? reeds : ground });
    }
  }

  private waves(): void {
    this.ripples = this.ripples.filter((r) => this.at - r.at < 1500);
    for (const r of this.ripples) {
      for (const [late, k] of r.big ? [[0, 1], [170, 0.7], [340, 0.4]] as const : [[0, 0.4]] as const) {
        const p = part(this.at - r.at, late, late + 1100);
        if (p > 0 && p < 1) this.rings.put({ x: r.x, y: -0.02, z: r.z, sx: 1 + easeOut(p) * (r.big ? 1.9 : 0.9), color: this.color.setHex(0xc8f7ff).multiplyScalar((1 - p) * k * (r.big ? 0.5 : 0.42)) });
      }
    }
  }

  /** The stones to choose from, how long there is, and what they chose. */
  private chooser(phase: Phase): void {
    const { choice, last } = this.v;
    const { at: t, now } = this;
    this.timer.show(0);
    if (!this.turns) return;
    if (this.wish) this.rings.put({ x: this.wish.x, y: 0.04, z: this.wish.z, sx: 1.1, color: this.color.setHex(0xffffff).multiplyScalar(0.7) });
    if (phase === "went") {
      // Now everybody sees where everybody goes.
      const gone = 1 - part(t, last!.at, last!.at + 200);
      for (const [a, [x, z]] of Object.entries(last!.picks)) {
        const mine = a === this.me;
        this.rings.put({ x, y: 0.04, z, sx: mine ? 1.1 : 0.94, color: this.color.setHex(mine ? 0xffffff : GLOW).multiplyScalar(gone * (mine ? 1 : 0.6)) });
      }
      return;
    }
    if (!choice || t < choice.from || t > choice.until) return;
    const mine = this.kit.watched ? null : this.picked();
    for (const o of this.options()) {
      const chosen = !!mine && same(mine, o);
      const pulse = this.stage.still ? 0 : 0.05 * Math.sin(now / 160);
      this.rings.put({ x: o.x, y: 0.04, z: o.z, sx: chosen ? 1.12 : 0.92 + pulse, color: this.color.setHex(chosen ? 0xffffff : 0x8ff5e2).multiplyScalar(chosen ? 1 : mine ? 0.3 : 0.65) });
      if (chosen) this.glow.put({ x: o.x, y: 0.05, z: o.z, sx: 1.7, color: this.color.setHex(0xffffff).multiplyScalar(0.35) });
    }
    const on = choice.i ? this.path[choice.i - 1]! : { x: this.track.last.x, z: 1 };
    this.timer.show(this.left(choice), on.x, 0.06, on.z, 1.35);
  }

  /** A light over everybody who has chosen. What, nobody is told. */
  private chose(phase: Phase): void {
    if (!this.turns || phase !== "turn") return;
    const all = new Set(this.v.choice?.chose);
    if (this.pick) all.add(this.me);
    for (const a of all) {
      const f = this.figures.get(a);
      if (f) this.lamps.put({ x: f.at.x, y: f.size + 0.2, z: f.at.z, sx: 0.17, color: 0x9ff5b0 });
    }
  }

  private haze(spread = 1): void {
    this.mist.clear();
    const { x, z } = this.stage.target;
    const drift = this.stage.still ? 0 : this.now / 2600;
    for (let i = 0; i < 12; i++) {
      const wide = 26 * spread;
      const at = ((chance(i) * wide + drift * (0.4 + chance(i + 3))) % wide) - wide / 2;
      this.mist.put({ x: x + at, y: 0.5 + chance(i + 6) * 1.5, z: z - 9 + chance(i + 9) * 16, sx: (9 + chance(i + 12) * 7) * spread, sy: (2.6 + chance(i + 15) * 2) * spread, rx: -0.94, color: 0xa9ccd6 });
    }
    this.mist.done();
  }

  /** Whether they have a stone without any of the other names. Names on one stone would only cover each other. */
  private apart(a: string): boolean {
    const on = (b: string): string => {
      const { to } = this.tracks.get(b)!.pose(this.seenAt(b));
      return keyOf(to.x, to.z);
    };
    return this.tracks.has(a) && [...this.tracks.keys()].every((b) => b === a || b === this.me || on(b) !== on(a));
  }

  /** The stone goes down, and they with it. A moment later they are back on something dry. */
  private drown(a: string, f: Figure, phase: Phase): void {
    const t = this.seenAt(a);
    const s = this.fall(a);
    // Nor over the stones to choose from.
    if (f.name) f.name.visible = this.waiting || (f.at.z > 0.5 && !/watch|turn|wet/.test(phase)) || (/went|there|across/.test(phase) && this.apart(a)) || this.endedAt !== null;
    // Not their turn yet: they are only half there, and do not cover the stones.
    if (!s || s.z > 0) {
      f.lift = 0;
      return f.fade(this.endedAt === null && f.at.z > 0.5 ? mix(0.6, 1, this.bright) : 1);
    }
    const p = part(t, s.at + 40, s.at + 460);
    // Nobody sees them go back over the water. After the last one they do not come back.
    const lost = (this.v.lost[a] ?? 0) + (this.v.splashes.some((k) => k.a === a && k.at === s.at) ? 0 : 1);
    const up = !this.together && lost >= SPLASHES ? 0 : part(t, s.at + WET_MS + BACK_MS * 0.55, s.at + WET_MS + BACK_MS);
    f.lift = up > 0 ? 0 : -easeBoth(p) * 0.95;
    f.fade(up > 0 ? up : 1 - p ** 3);
  }

  private camera(showing: boolean): void {
    const rows = -this.far;
    const tall = this.stage.tall;
    const most = tall ? DEEPEST : 7;
    let [near, far] = [1.7, this.far - 0.6];
    if (rows > most) {
      // More than fits: it goes with the light, and then with them. Right after the last light it goes back to where they stand.
      let mid = (this.kit.watched ? (this.tracks.get(this.hero) ?? this.track) : this.track).tile(this.at).z;
      const shown = this.at - this.v.shows;
      if (showing && shown < lightsAt(this.path.length - 1, this.v.known, this.v.pace) + 380) {
        let i = 0;
        while (i < this.path.length - 1 && shown > lightsAt(i + 1, this.v.known, this.v.pace)) i++;
        mid = this.path[i]!.z;
      }
      far = Math.max(this.far - 0.6, Math.min(-most + 1, mid - most * 0.6));
      near = far + most + 2;
    }
    this.look({ minX: tall ? -1.3 : -2.5, maxX: tall ? 4.6 : 6.5, minZ: far, maxZ: near, minY: 0, maxY: 0.8 }, this.fresh || this.t < -600 ? 0 : showing ? 300 : 420);
    this.fresh = false;
  }

  /* ---------------- the end ---------------- */

  protected endMs(end: End | undefined): number {
    return 1500 + Math.min(1600, (end?.path.length ?? 0) * 45);
  }

  /** The stones they knew rise out of the lake, and the way stands in the night as a constellation. */
  protected finale(end: End | undefined, ms: number): void {
    if (!this.over) {
      this.over = true;
      this.stage.sky.turn(NIGHT);
    }
    this.u.time.value = this.stage.still ? 0 : this.now;
    this.u.night.value += (1 - this.u.night.value) * (1 - 0.5 ** (this.dt / 400));
    for (const m of [this.stones, this.glow, this.rings, this.bank, this.lamps, this.lines]) m.clear();
    this.timer.show(0);
    this.waves();
    const path = tilesOf(end?.path ?? []);
    const turn = easeBoth(this.step(ms, 500, 1500));
    const deep = Math.max(1, ...path.map((p) => -p.z));
    const tall = 1 + Math.min(1, 7 / deep);
    const top = 1.5 + deep * tall * 0.8 + 0.8;
    // From so far away the lake would have an edge.
    const wide = mix(1, Math.max(1, top / 16), turn);
    this.water.scale.set(wide * wide, 1, wide * wide);
    this.haze(wide);
    const each = Math.min(110, 1600 / path.length);
    const star = (p: Tile, k: number): THREE.Vector3 => new THREE.Vector3(mix(p.x, 2 + (p.x - 2) * 1.35, k), mix(0, 1.5 - p.z * tall * 0.8, k), mix(p.z, -9, k));
    let before: THREE.Vector3 | null = null;
    path.forEach((p, i) => {
      const from = 700 + i * each;
      const up = easeBoth(this.step(ms, from, from + 700));
      const at = star(p, up);
      const shine = this.step(ms, from, from + 250);
      if (shine > 0 && !this.sung.has(`e${i}`)) {
        this.sung.add(`e${i}`);
        if (path.length <= 16 || i % Math.ceil(path.length / 16) === 0) this.ear.bell(this.note(i), { g: 0.11, d: 600 });
      }
      const big = i % RESTS === RESTS - 1;
      const pulse = this.stage.still ? 1 : 1 + 0.12 * Math.sin(this.now / 380 + i * 1.7);
      this.lamps.put({ x: at.x, y: at.y + 0.02, z: at.z, sx: mix(0.3, big ? 0.34 : 0.22, up) * shine * pulse, color: big ? 0xffe9bd : 0xe6fffb });
      this.billboard(at, (big ? 2.4 : 1.5) * shine * pulse, big ? WARM : GLOW, 0.5 * shine);
      // The lake has it as well.
      const mirror = at.z + 1.5 + at.y * 1.2;
      if (mirror < 0.8) this.glow.put({ x: at.x, y: -0.1, z: mirror, sx: 0.8, sz: 1.5, color: this.color.setHex(big ? WARM : GLOW).multiplyScalar(0.16 * up) });
      if (before && up > 0.02) {
        const [mid, d] = [before.clone().add(at).multiplyScalar(0.5), at.clone().sub(before)];
        this.lines.put({ x: mid.x, y: mid.y, z: mid.z, sx: d.length() - 0.2, sy: 0.028, sz: 0.028, ry: Math.atan2(-d.z, Math.hypot(d.x, 0.0001)) * (d.x < 0 ? -1 : 1), rz: Math.atan2(d.y, d.x), color: this.color.setHex(0xbff3ee).multiplyScalar(0.8 * up) });
      }
      before = at;
    });
    this.land(0x16302f, 0x1d3f39);
    const phase = this.phase();
    for (const [a, f] of this.figures) {
      const i = this.run.players.findIndex((p) => p.address === a);
      const n = this.run.players.length;
      f.lift = 0;
      if (!this.together) f.size = FIGURE * wide;
      f.fade(this.step(ms, 500, 900) || (this.fall(a) ? 0 : 1));
      if (ms > 500 * this.hurry) f.put(2 + (i - (n - 1) / 2) * 1.05, 0, 1, a === this.me ? Math.max(0, swing(ms - 700, 5, 12)) * 0.2 : 0, null, this.now);
      else this.drown(a, f, phase);
    }
    for (const m of [this.stones, this.glow, this.rings, this.bank, this.lamps, this.lines]) m.done();
    const near = { minX: -1.3, maxX: 4.6, minZ: -5, maxZ: 1.7, minY: 0, maxY: 0.8 };
    const all = { minX: -1.6, maxX: 5.6, minZ: -9, maxZ: 1.6, minY: 0, maxY: top };
    const box = Object.fromEntries((Object.keys(near) as Array<keyof typeof near>).map((k) => [k, mix(near[k], all[k], turn)])) as typeof near;
    this.look(box, turn > 0 && turn < 1 ? 70 : 300, { pitch: mix(0.94, 0.13, turn), yaw: mix(0.26, 0, turn) });
  }
  /** A soft light that faces the camera at the end. */
  private billboard(at: THREE.Vector3, size: number, color: number, strength: number): void {
    this.glow.put({ x: at.x, y: at.y, z: at.z + 0.05, sx: size, rx: Math.PI / 2, color: this.color.setHex(color).multiplyScalar(strength) });
  }
}
type End = { path: number[] };
const LAND = 0x2f5a4c;
/** Where the lamp of a large stone stands on it. */
const LAMP = { x: 0.37, y: 0.42, z: -0.27 } as const;
const same = (a: Tile, b: Tile): boolean => a.x === b.x && a.z === b.z;
const DUSK = { top: 0x3d5a78, mid: 0x86a9b4, low: 0x24434f, stars: 0 };
const NIGHT = { top: 0x070b26, mid: 0x15294a, low: 0x0a1830, stars: 1 };

const tilesOf = (packed: readonly number[]): Tile[] => Array.from({ length: packed.length / 2 }, (_, i) => ({ x: packed[2 * i]!, z: packed[2 * i + 1]! }));

const WATER_VERTEX = "varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";
/** Long, slow waves that are lost farther out, where it gets lighter under the mist. */
const WATER_FRAGMENT = `
varying vec3 at; uniform float time, night;
void main() {
  float s = time * 0.0005;
  float w = 0.6 * sin(at.z * 1.3 + s * 1.5 + 1.5 * sin(at.x * 0.31 - s * 0.6)) + 0.4 * sin(at.z * 2.9 - s * 1.1 + 1.2 * sin(at.x * 0.53 + s * 0.7 + 2.0));
  w *= smoothstep(-22.0, -3.0, at.z);
  float far = smoothstep(-2.0, -34.0, at.z);
  vec3 dusk = mix(vec3(0.016, 0.075, 0.1), vec3(0.2, 0.37, 0.42), far);
  vec3 dark = mix(vec3(0.003, 0.012, 0.03), vec3(0.008, 0.026, 0.07), far);
  float shine = smoothstep(0.55, 1.0, w) * 0.012;
  gl_FragColor = vec4(mix(dusk, dark, night) * (1.0 + 0.1 * w) + shine * mix(1.0, 0.3, night), 1.0);
  #include <colorspace_fragment>
}`;

const maker: WorldMaker = { make: (kit) => new HiddenPath(kit) };
export default maker;
