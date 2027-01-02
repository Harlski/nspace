/**
 * The Vault: a museum at night. Gems lie in its rooms, and every one in the bag makes the way to the door slower.
 * Lamps go over the floor. When one stops at somebody, whoever stands still passes for a statue, and whoever moves
 * is caught. What was carried out of a room is safe.
 */
import { NOWHERE_LAYOUT } from "./crossfire.js";
import type { GameMaker, GameSetup } from "./game.js";
import type { Rng } from "./random.js";
import type { Tile } from "./rooms.js";
import { wayTo, type Dir } from "./shared/hops.js";
import {
  DAWN_LATE_MS, GEM_POINTS, ROOM_POINTS, REST_MS, VAULT_DEEP, VAULT_WIDE, dawnAfter, dawnRows, hueOf, isLit, lampAt, loadMs, lookMs, movedIn, tileIn, vaultAt, vaultFront, vaultMap,
  type Lamp, type VaultRoom,
} from "./shared/lamps.js";
import { World, next, type Person } from "./world.js";

export const VAULT_ROOMS = 8;
/** With others only the time ends it: nobody gets through so many. */
const ENDLESS = 60;
const BACK_MS = 2600;
const LEARNS_MS = 1500;
/** Caught, and it is over: so long they see why. */
const SEEN_MS = 1500;

const lampsIn = (n: number): number => (n < 2 ? 1 : n < 5 ? 2 : 3);
const gemsIn = (n: number): number => Math.min(6, 3 + Math.floor(n / 2));

const cell = (x: number, row: number): number => row * VAULT_WIDE + x;

/** `more`: gems for those who are in it together. `pace`: of the lamps, in percent. */
export function makeVaultRoom(rng: Rng, n: number, into: number, more = 0, pace = 100): VaultRoom {
  const mid = VAULT_WIDE >> 1;
  for (let tries = 0; ; tries++) {
    const out = rng.int(VAULT_WIDE);
    // The same on both sides, as in a museum. The first and the last row stay free.
    const cases = new Set<number>();
    for (let k = Math.max(0, 3 + rng.int(3) - Math.floor(tries / 20)); k > 0; k--) {
      const x = rng.int(mid + 1);
      const row = 1 + rng.int(VAULT_DEEP - 3);
      cases.add(cell(x, row)).add(cell(VAULT_WIDE - 1 - x, row));
    }
    const free = Array.from({ length: VAULT_WIDE * VAULT_DEEP }, (_, i) => i).filter((i) => !cases.has(i));
    const room: VaultRoom = { n, into, out, cases: [...cases].sort((a, b) => a - b), gems: [], lamps: [] };
    const open = vaultMap([room]);
    const door = tileIn(n, cell(into, VAULT_DEEP - 1));
    const reach = (i: number): boolean => wayTo(door, tileIn(n, i), open) !== null;
    if (wayTo(door, { x: out, z: vaultFront(n) - VAULT_DEEP }, open) === null || !free.every(reach)) continue;
    // Not in front of the door, and not next to each other.
    for (const i of rng.shuffle(free.filter((i) => i < (VAULT_DEEP - 2) * VAULT_WIDE))) {
      if (room.gems.length >= gemsIn(n) + more) break;
      const [x, row] = [i % VAULT_WIDE, Math.floor(i / VAULT_WIDE)];
      if (room.gems.every((g) => Math.abs((g % VAULT_WIDE) - x) + Math.abs(Math.floor(g / VAULT_WIDE) - row) > 2)) room.gems.push(i);
    }
    room.lamps = Array.from({ length: lampsIn(n) }, (_, k) => makeLamp(rng, n, k, pace));
    return room;
  }
}

/** Along a row, along a column, or around. In the first row it is always dark: from there one can watch. */
function makeLamp(rng: Rng, n: number, k: number, faster: number): Lamp {
  const back = VAULT_DEEP - 3;
  const kind = (k + rng.int(3)) % 3;
  let way: Tile[];
  if (kind === 0) {
    const z = 1 + rng.int(back - 1);
    way = [{ x: 0, z }, { x: VAULT_WIDE - 1, z }];
  } else if (kind === 1) {
    const x = 1 + rng.int(VAULT_WIDE - 2);
    way = [{ x, z: 0 }, { x, z: back }];
  } else {
    const [x, z] = [rng.int(2), rng.int(2)];
    way = [{ x, z }, { x: VAULT_WIDE - 1 - x, z }, { x: VAULT_WIDE - 1 - x, z: back }, { x, z: back }];
  }
  if (rng.int(2)) way.reverse();
  return { way, pace: ((1.5 + Math.min(1.1, n * 0.14) + k * 0.2) * faster) / 100, wide: n > 5 && k === 0 ? 1.5 : 1.2, turn: rng.int(9000), lost: 0, stops: 0, goes: 0 };
}

type Pose = { room: number; lamp: number; from: number; until: number };
type Thief = { bag: number[]; /** How often a lamp has looked. */ looks: number; pose: Pose | null; /** No lamp looks at them until then. */ rests: number; /** The colors of what was carried out. */ safe: number[] };

class Vault extends World {
  /** With others it takes so long. */
  private readonly lasts = 1000 * this.rule("vault", "time");
  private readonly rooms: VaultRoom[] = [];
  private open: (x: number, z: number) => boolean = () => false;
  private readonly thieves = new Map<string, Thief>();
  /** Gems that somebody has, by room and tile. */
  private readonly taken = new Set<string>();
  /** When the morning comes into each room, 0 before somebody is in it. */
  private readonly dawns: number[] = [];
  /** `dawn`: it was the morning, not a lamp. */
  private readonly caught: Array<Tile & { a: string; at: number; room: number; dawn: boolean }> = [];
  /** Alone: caught, and then it is over. */
  private closes = Infinity;

  constructor(setup: GameSetup) {
    super(setup);
    this.more(1);
    const { into } = this.rooms[0]!;
    this.enter((i, of) => ({ x: of === 1 ? into : (into + i) % VAULT_WIDE, z: 0 }));
    for (const a of setup.players) this.thieves.set(a, { bag: [], looks: 0, pose: null, rests: 0, safe: [] });
    if (!this.together) this.dawns[0] = dawnAfter(0);
  }

  private get of(): number {
    return this.together ? ENDLESS : VAULT_ROOMS;
  }
  private more(until: number): void {
    const last = Math.min(until, this.of - 1);
    if (this.rooms.length > last) return;
    while (this.rooms.length <= last) this.rooms.push(makeVaultRoom(this.rng, this.rooms.length, this.rooms[this.rooms.length - 1]?.out ?? VAULT_WIDE >> 1, this.setup.players.length - 1, this.rule("vault", "pace")));
    this.open = vaultMap(this.rooms);
    this.mention();
  }

  protected hopMs(p: Person): number {
    return Math.round(loadMs(this.carries(p)));
  }
  /** So many gems are in the bag when they push off, as they see it: also what the last steps, which are not judged yet, will have done. */
  private carries(p: Person): number {
    const n = vaultAt(p.track.last.z);
    const on = new Set(p.track.hops.slice(p.landed).flatMap((h) => (vaultAt(h.z) === n ? [`${h.x},${h.z}`] : [])));
    const picks = this.rooms[n]?.gems.filter((i) => !this.taken.has(`${n}:${i}`) && on.has(`${tileIn(n, i).x},${tileIn(n, i).z}`)) ?? [];
    return (n === p.steps ? this.thieves.get(p.address)!.bag.length : 0) + picks.length;
  }

  protected hopTo(_p: Person, from: Tile, dir: Dir): Tile | null {
    const to = next(from, dir);
    // Doors only open one way.
    if (dir === 2 && vaultAt(to.z) < vaultAt(from.z)) return null;
    return this.open(to.x, to.z) || (to.z === vaultFront(this.rooms.length) && this.rooms.length === this.of) ? to : null;
  }

  /** The first room, by day: nothing to fetch, and nobody who looks. */
  protected waitsOn(): Tile[] {
    return Array.from({ length: VAULT_WIDE * VAULT_DEEP }, (_, i) => i).filter((i) => !this.rooms[0]!.cases.includes(i)).map((i) => tileIn(0, i));
  }
  protected waitLook(): object {
    const thieves = [...this.people.keys()].map((a) => ({ a, room: 0, bag: [], safe: 0, looks: 0, pose: null }));
    return { ...this.look(), rooms: this.rooms.slice(0, 2).map((r) => ({ ...r, gems: [], lamps: [] })), thieves };
  }

  protected landed(p: Person, on: Tile, at: number): void {
    const thief = this.thieves.get(p.address)!;
    const n = vaultAt(on.z);
    if (n > p.steps) return this.through(p, thief, n, at);
    const gem = this.rooms[n]?.gems.find((i) => {
      const g = tileIn(n, i);
      return g.x === on.x && g.z === on.z && !this.taken.has(`${n}:${i}`);
    });
    if (gem === undefined) return;
    this.taken.add(`${n}:${gem}`);
    thief.bag.push(gem);
    this.say();
  }

  /** Through the door: what is in the bag is theirs now. */
  private through(p: Person, thief: Thief, n: number, at: number): void {
    p.steps = n;
    thief.safe.push(...thief.bag.map((i) => hueOf(n - 1, i)));
    this.gain(p, thief.bag.length * GEM_POINTS + ROOM_POINTS);
    thief.bag = [];
    thief.pose = null;
    this.more(n + 1);
    this.refill(n);
    if (!this.together) this.dawns[n] = Math.round(at + dawnAfter(n));
    this.say();
    // The last door leads out into the open.
    if (n >= this.of) this.end();
  }

  /** With others: whoever comes into a room that is as good as empty finds gems in it again, and not only an empty way to the end. */
  private refill(n: number): void {
    const gems = this.rooms[n]?.gems ?? [];
    if (!this.together || gems.filter((i) => !this.taken.has(`${n}:${i}`)).length * 2 >= gems.length) return;
    const carried = new Set(this.active().flatMap((p) => (p.steps === n ? this.thieves.get(p.address)!.bag : [])));
    for (const i of gems) if (!carried.has(i)) this.taken.delete(`${n}:${i}`);
  }

  protected judge(t: number): void {
    for (const p of this.active()) {
      if (t >= this.closes) this.beat(p, t);
      else if (!this.isDown(p)) this.watch(p, this.thieves.get(p.address)!, t);
    }
    if (this.together && t >= this.lasts) this.end();
  }

  private watch(p: Person, thief: Thief, t: number): void {
    const on = p.track.tile(t);
    const n = vaultAt(on.z);
    const room = this.rooms[n];
    if (!room) return;
    const row = on.z - (vaultFront(n) - (VAULT_DEEP - 1));
    const { pose } = thief;
    if (pose) {
      // Whoever still gets into the door is out of its light.
      if (row >= 0 && movedIn(p.track.hops, pose, t)) return this.catchThem(p, thief, on, t, false);
      if (row >= 0 && t < pose.until) return;
      thief.pose = null;
      thief.rests = t + REST_MS;
      this.say();
    }
    // Rows are counted from the front. No lamp goes into the door, but the morning does.
    if (VAULT_DEEP - 1 - row < dawnRows(this.dawns[n] ?? 0, t - DAWN_LATE_MS)) return this.catchThem(p, thief, on, t, true);
    room.lamps.forEach((l, k) => {
      if (thief.pose || t < l.goes || thief.rests > t || row < 0) return;
      if (!isLit(l, lampAt(l, t), on.x, row)) return;
      const until = t + lookMs(thief.looks++);
      l.lost += l.goes - l.stops;
      l.stops = t;
      l.goes = until;
      thief.pose = { room: n, lamp: k, from: t, until };
      this.say();
    });
  }

  private catchThem(p: Person, thief: Thief, on: Tile, t: number, dawn: boolean): void {
    const n = vaultAt(on.z);
    this.caught.push({ a: p.address, x: on.x, z: on.z, at: t, room: n, dawn });
    // The first room is there to learn it, until the morning comes.
    const learns = !this.together && n === 0 && t < this.dawns[0]!;
    // Then the gems lie where they were, and with others, too.
    if (this.together || learns) for (const i of thief.bag.splice(0)) this.taken.delete(`${n}:${i}`);
    thief.pose = null;
    if (!this.together && !learns) {
      this.closes = t + SEEN_MS;
      // They are a statue until the end is there.
      p.down = this.closes + BACK_MS;
      p.landed = p.track.hops.length;
      return this.say();
    }
    this.beat(p, t, { at: t + (learns ? LEARNS_MS : BACK_MS), on: { x: this.rooms[n]!.into, z: vaultFront(n) }, ms: 400, learns });
  }

  protected farOf(p: Person): number {
    return Math.min(p.steps, this.of - 1);
  }
  protected rank(p: Person): number[] {
    return [p.points, p.steps];
  }

  protected look(): object {
    // At the end nobody is active any more, but the room they were in is still there.
    const there = this.active();
    const at = (there.length ? there : [...this.people.values()]).map((p) => vaultAt(p.track.last.z));
    const [from, to] = [Math.max(0, Math.min(...at, this.of) - 1), Math.max(...at, 0) + 1];
    const rooms = this.rooms.filter((r) => r.n >= Math.min(from, this.rooms.length - 2) && r.n <= to);
    return {
      rooms,
      of: this.of,
      taken: rooms.flatMap((r) => r.gems.flatMap((g) => (this.taken.has(`${r.n}:${g}`) ? [r.n, g] : []))),
      dawns: rooms.flatMap((r) => (this.dawns[r.n] ? [r.n, this.dawns[r.n]!] : [])),
      thieves: [...this.thieves].map(([a, s]) => ({ a, room: this.people.get(a)!.steps, bag: s.bag, safe: s.safe.length, looks: s.looks, pose: s.pose && { room: s.pose.room, lamp: s.pose.lamp, from: s.pose.from, until: s.pose.until } })),
      caught: this.caught.slice(-6),
      ends: this.together ? this.lasts : 0,
    };
  }

  protected ending(): object {
    return { of: this.of, thieves: [...this.people.values()].map((p) => ({ a: p.address, safe: this.thieves.get(p.address)!.safe.length, hues: this.thieves.get(p.address)!.safe.join(""), lost: this.thieves.get(p.address)!.bag.length, rooms: p.steps, free: p.out === null })) };
  }
}

export const vault: GameMaker = { layout: () => NOWHERE_LAYOUT, create: (setup) => new Vault(setup) };
