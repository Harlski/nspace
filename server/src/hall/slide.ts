/**
 * Slide: on ice there is no stopping, and the way out of a room has to be seen before the first push. There is
 * all the time in the world for that. Alone, every push costs a crystal, and a room solved well leaves some over
 * for the next ones. On the layout of the day and with others there is a clock instead, and pushes cost nothing: it
 * is who gets furthest in the time there is. Of two who got equally far, the one with fewer pushes is ahead on the
 * board of the day, and with others the one who was there first.
 */
import { NOWHERE_LAYOUT } from "./crossfire.js";
import type { GameMaker, GameSetup } from "./game.js";
import type { Rng } from "./random.js";
import type { Tile } from "./rooms.js";
import { keyOf, type Dir } from "./shared/hops.js";
import { DEEP, WIDE, frontOf, gateOf, iceMap, roomAt, slide, slideMs, spareIn, type IceRoom } from "./shared/ice.js";
import { World, type Person } from "./world.js";

/** Pushes to spare in the beginning. */
const SPARE = 4;
/** With a clock. */
export const TIME_MS = 90_000;
/** The fewest pushes it takes, room by room, with a rest now and then. */
const PUSHES = [2, 3, 3, 4, 5, 4, 6, 7, 5, 8] as const;
const wantedIn = (n: number): number => PUSHES[n] ?? (n % 3 === 2 ? 6 : 8);
/** With the fewest pushes it is worth half as much again. */
export const roomPoints = (pushes: number, best: boolean): number => (40 + 20 * pushes) * (best ? 1.5 : 1);
export const TOGETHER_POINTS = 100;
/** The fewest pushes from here out of the room, for every place where somebody can come to rest. Null when some of them have no way out. */
export function solve(room: IceRoom): { pushes: number; places: number } | null {
  const open = iceMap([room]);
  const front = frontOf(room.n);
  const first = slide(open, { x: room.into, z: front + 1 }, 0);
  const isOut = (t: Tile): boolean => t.z <= front - DEEP;
  if (first.tiles === 0 || isOut(first)) return null;
  const nexts = new Map<string, Tile[]>();
  const queue: Tile[] = [first];
  const steps = new Map([[keyOf(first.x, first.z), 0]]);
  let pushes = Infinity;
  for (const at of queue) {
    const key = keyOf(at.x, at.z);
    const to = ([0, 1, 2, 3] as Dir[]).map((d) => slide(open, at, d)).filter((s) => s.tiles > 0);
    nexts.set(key, to);
    for (const s of to) {
      if (isOut(s)) pushes = Math.min(pushes, steps.get(key)! + 1);
      else if (!steps.has(keyOf(s.x, s.z))) {
        steps.set(keyOf(s.x, s.z), steps.get(key)! + 1);
        queue.push(s);
      }
    }
  }
  // Wherever they end up, there is a way out.
  const good = new Set<string>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const [key, to] of nexts) {
      if (good.has(key) || !to.some((s) => isOut(s) || good.has(keyOf(s.x, s.z)))) continue;
      good.add(key);
      grew = true;
    }
  }
  return pushes === Infinity || good.size < nexts.size ? null : { pushes, places: nexts.size };
}

export function makeRoom(rng: Rng, n: number, into: number): IceRoom {
  const wanted = wantedIn(n);
  let best: { room: IceRoom; off: number } | null = null;
  for (let tries = 0; tries < 500; tries++) {
    const count = 5 + rng.int(4 + Math.min(4, n));
    const rocks = rng.shuffle(Array.from({ length: WIDE * DEEP }, (_, i) => i)).slice(0, count)
      // They always come in.
      .filter((i) => i !== (DEEP - 1) * WIDE + into).sort((a, b) => a - b);
    for (const out of rng.shuffle(Array.from({ length: WIDE }, (_, i) => i)).slice(0, 4)) {
      const room: IceRoom = { n, into, out, rocks, pushes: 0 };
      const way = solve(room);
      if (!way) continue;
      room.pushes = way.pushes;
      const off = Math.abs(way.pushes - wanted) - Math.min(0.5, way.places / 40);
      if (!best || off < best.off) best = { room, off };
      if (way.pushes === wanted && way.places > wanted + 1) return room;
    }
  }
  // An empty room with a way around the corner, should none have been found.
  return best?.room ?? { n, into, out: into === 0 ? WIDE - 1 : 0, rocks: [into], pushes: 2 };
}

/** `ahead`: the room they are on the way to, or in. `pushes`: in each room. `since`: when they came into this one. */
type Slider = { room: number; ahead: number; /** Crystals, and so pushes, that are left. */ ice: number; pushes: number[]; since: number };

class Slide extends World {
  /** With a clock: so long. */
  private readonly lasts = this.together ? 1000 * this.rule("slide", "time") : TIME_MS;
  private readonly rooms: IceRoom[] = [];
  private open: (x: number, z: number) => boolean = () => false;
  private readonly sliders = new Map<string, Slider>();

  constructor(setup: GameSetup) {
    super(setup);
    this.more(2);
    const first = slide(this.open, { x: this.rooms[0]!.into, z: 1 }, 0);
    this.enter(() => first);
    for (const address of setup.players) this.sliders.set(address, { room: 0, ahead: 0, ice: this.rooms[0]!.pushes + SPARE, pushes: [0], since: 0 });
  }

  private more(until: number): void {
    if (this.rooms.length > until) return;
    while (this.rooms.length <= until) this.rooms.push(makeRoom(this.rng, this.rooms.length, this.rooms[this.rooms.length - 1]?.out ?? this.rng.int(WIDE)));
    this.open = iceMap(this.rooms);
    this.mention();
  }

  protected hopTo(p: Person, from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const s = this.sliders.get(p.address)!;
    const to = slide(this.open, from, dir);
    if (!to.tiles || (this.melts && s.ice <= 0)) return null;
    s.pushes[s.ahead]!++;
    s.ice--;
    // Counted with the push itself: the next one may come before anybody has judged where this one ends.
    while (roomAt(to.z) > s.ahead) {
      s.ahead++;
      s.pushes.push(0);
      s.ice += this.rooms[s.ahead]!.pushes + spareIn(s.ahead);
    }
    return { x: to.x, z: to.z, ms: slideMs(to.tiles) };
  }

  /** The first room, with its door closed: so everybody gets to know the ice. */
  protected waitsOn(): Tile[] {
    const { rocks } = this.rooms[0]!;
    return Array.from({ length: WIDE * DEEP }, (_, i) => i).filter((i) => !rocks.includes(i)).map((i) => ({ x: i % WIDE, z: Math.floor(i / WIDE) - (DEEP - 1) }));
  }
  protected waitHop(_p: Person, from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = slide(this.open, from, dir);
    return to.tiles && to.z > -DEEP ? { x: to.x, z: to.z, ms: slideMs(to.tiles) } : null;
  }
  protected waitLook(): object {
    return { rooms: this.rooms.slice(0, 2), sliders: [...this.people.keys()].map((a) => ({ a, room: 0, pushes: 0, ice: -1 })), ends: 0 };
  }

  /** Without a clock, every push costs a crystal. */
  private get melts(): boolean {
    return !this.together && !this.setup.daily;
  }
  /** Of the day: all pushes in these rooms. */
  private pushesOf(s: Slider, rooms = Infinity): number {
    return s.pushes.slice(0, rooms).reduce((a, b) => a + b, 0);
  }

  protected prepare(): void {
    this.more(Math.max(...[...this.sliders.values()].map((s) => s.ahead)) + 2);
  }

  protected landed(p: Person, _on: Tile, at: number): void {
    const s = this.sliders.get(p.address)!;
    // The last push is played to its end: it may lead out.
    if (this.melts && s.ice <= 0 && p.track.landsAt <= at) this.beat(p, at);
  }

  protected judge(t: number): void {
    // A room is solved at its gate, and not only where the slide ends.
    for (const p of this.active()) {
      const s = this.sliders.get(p.address)!;
      const { from, to } = p.track.pose(t);
      const gate = gateOf(from, to);
      if (!gate || gate.room < s.room || gate.at > t) continue;
      const room = this.rooms[s.room]!;
      const used = s.pushes[s.room]!;
      s.room++;
      s.since = gate.at;
      p.steps = s.room;
      this.gain(p, this.together ? TOGETHER_POINTS : this.setup.daily ? 1 : roomPoints(room.pushes, used <= room.pushes));
      this.say();
    }
    if (!this.melts && t >= this.lasts) this.end();
  }

  /** What it took them in the room that they did not get out of does not count against them. */
  protected movesOf(p: Person): number | undefined {
    const s = this.sliders.get(p.address)!;
    return this.setup.daily ? this.pushesOf(s, s.room) : undefined;
  }
  protected rank(p: Person): number[] {
    return [p.points, -this.sliders.get(p.address)!.since];
  }

  protected look(): object {
    const at = [...this.sliders.values()].map((s) => s.ahead);
    const from = Math.max(0, Math.min(...at) - 1);
    return {
      rooms: this.rooms.filter((r) => r.n >= from && r.n <= Math.max(...at) + 2),
      sliders: [...this.sliders].map(([a, s]) => ({ a, room: s.room, pushes: s.pushes[s.ahead], ice: this.melts ? s.ice : -1, ...(this.setup.daily ? { moves: this.pushesOf(s) } : {}) })),
      ends: this.melts ? 0 : this.lasts,
    };
  }

  protected ending(): object {
    const most = Math.max(...[...this.sliders.values()].map((s) => s.room));
    return { rooms: this.rooms.slice(0, most + 1), ways: [...this.sliders].map(([a, s]) => ({ a, rooms: s.pushes.slice(0, s.room).flatMap((n, k) => [n, this.rooms[k]!.pushes]) })) };
  }
}

export const slideGame: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new Slide(setup) };
