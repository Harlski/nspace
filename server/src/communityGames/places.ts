/**
 * Games in a world of their own: one world for each addon, for the people of all rooms together. They
 * come in one by one, without an invitation, and go when they like. The room that each of them came from
 * sees them jump where they stood.
 *
 * A world has halls, so that a crowd does not get in its own way. Most kinds are always open: whoever
 * comes is put into the fullest hall that still has room. A kind with `rooms` begins on the clock: some
 * halls always wait, one begins every minute, and people choose between them. A kind with `modes` has
 * halls for each way to play it.
 */
import { gameWorldRoomId } from "../gameWorlds.js";
import { behindHallBanner } from "../hall/catalog.js";
import { isArcadeGuest, isGuest } from "../guests/ids.js";
import type { GameLogEntry, GamesHost, GamesMsg, Refusal } from "./engine.js";
import { GAMES_LIMITS, mostOf } from "./engine.js";
import { isPlaceKind, type GuestRef, type Place, type PlaceKind } from "./kinds/types.js";
import type { Addon } from "./manifest.js";
import type { PlaceBook } from "./placeBook.js";

export type PlaceGuest = { ref: GuestRef; address: string; name: string; here: boolean; points: number };
/** Somebody's best of today, or with `ever` the best there ever was. `ref`: they are here right now. */
export type PlaceMark = { address: string; name: string; points: number; ever: boolean; ref?: GuestRef };
export type PlaceRun = { address: string; name: string; points: number; days: number; run: unknown };
/** One way to play it, and who does so now. `best`: the mark to beat. */
export type PlaceMode = { id: string; people: { address: string; name: string }[]; best: Omit<PlaceMark, "ref"> | null; mine: boolean };
/** A hall that begins at `startsAt`, which is in `inMs`, and who waits in it. */
export type PlaceRoom = { startsAt: number; inMs: number; people: { address: string; name: string }[]; mine: boolean };

export type PlaceStateMsg = {
  type: "addonPlace";
  gameId: string;
  addonId: string;
  version: string;
  me: GuestRef;
  people: PlaceGuest[];
  game: Record<string, unknown>;
  marks: PlaceMark[];
  /** Real runs from before, for when there are few people. */
  earlier: PlaceRun[];
  best: { ever: number; today: number };
  /** How many people have been here today. */
  visitors: number;
  /** Only for a kind with rooms, while this player can choose one: before it begins, and once it is over. */
  rooms?: PlaceRoom[];
  /** Only for a kind with modes. */
  modes?: PlaceMode[];
  /** They have not chosen one of `modes` yet. */
  choose?: true;
  over?: true;
};
/** What has changed. `people`, `marks`, `rooms` and `modes` are whole when they are there. `rooms` is null once it has begun. */
export type PlaceNewsMsg = { type: "addonNews"; gameId: string; game?: Record<string, unknown>; people?: PlaceGuest[]; marks?: PlaceMark[]; rooms?: PlaceRoom[] | null; modes?: PlaceMode[]; over?: true };
/** Somebody who is in another world, for the room they came from. `y`: missing on the floor. */
export type AwayGuest = { address: string; name: string; addonId: string; x: number; z: number; y?: number };
export type PlaceRoomMsg = { type: "addonAway"; roomId: string; people: AwayGuest[]; playing: Record<string, number>; boards?: PlaceBoard[] };
/** What the banner of a game shows: who plays it now, and how far somebody has got today or ever, for each way to play it. */
export type PlaceBoard = { addonId: string; people: { address: string; name: string }[]; best: Omit<PlaceMark, "ref">[] };
export type PlaceHopMsg = { type: "addonHop"; roomId: string; address: string; height: number; ms: number; turns: number };

/** In a recording a name is a `displayName`, which is where `replay/scrub.ts` looks for it. */
type Written<T extends { name: string }> = Omit<T, "name"> & { displayName: string };
/** For the Room Recording of a world: all of a hall now and then, and what changed in it since. Nobody is sent these. */
export type HallMsg =
  | { type: "addonHall"; hall: string; addonId: string; version: string; people: Written<PlaceGuest>[]; marks: Written<PlaceMark>[]; game: Record<string, unknown>; startsAt?: number; over?: true }
  | { type: "addonHallNews"; hall: string; people?: Written<PlaceGuest>[]; marks?: Written<PlaceMark>[]; game?: Record<string, unknown>; over?: true };

type Guest = {
  ref: GuestRef;
  address: string;
  name: string;
  from: string;
  /** When they leave their room; null once they have. */
  moveAt: number | null;
  awayUntil: number | null;
  points: number;
  since: number;
  /** The end of this run is in the log. */
  logged: boolean;
  /** The banner they jumped into. */
  via?: string;
  /** They have yet to choose a mode. They are in a hall, and have not begun to play. */
  chooses: boolean;
};
type Hall = {
  id: string;
  /** Only with `rooms`. */
  startsAt: number | null;
  /** Only with `modes`. */
  mode: string | null;
  begun: boolean;
  over: boolean;
  place: Place;
  guests: Guest[];
  serial: number;
  peopleChanged: boolean;
  marksChanged: boolean;
  marksAt: number;
  /** When all of it was last written down. */
  wroteAt: number;
};
/** `rooms`: which halls waited, and with whom, when it was last told. `modes`: who played what. */
type World = { id: string; addon: Addon; kind: PlaceKind; halls: Hall[]; rooms: string; modes: string };

const TICK_MS = 100;
/** Marks move at most that often. */
const MARKS_MS = 3000;
/** Somebody who comes in has at least so long to look around before it begins. */
const LOOK_AROUND_MS = 8000;
/** Marks that nobody has beaten are put in order again only after so long. */
const KNOWN_MS = 1000;
/** Somebody can go to another hall so often. */
const SWITCH_MS = 500;
/** A hall that begins sooner is not offered any more. */
const TOO_LATE_MS = 1500;
/** All of a hall is written down so often, so that a replay can begin anywhere. */
const WRITE_MS = 10_000;

const written = <T extends { name: string }>(list: T[]): Written<T>[] => list.map(({ name, ...x }) => ({ ...x, displayName: name }));
/** Under what the marks of a mode are kept. Those of the first one have the name of the addon itself. */
const bookId = (addonId: string, kind: PlaceKind | null, mode: string | null): string => (mode === null || mode === kind?.place.modes?.[0] ? addonId : `${addonId}~${mode}`);
const personOf = ({ address, name }: Guest): { address: string; name: string } => ({ address, name });

export class OpenPlaces {
  private readonly worlds = new Map<string, World>();
  private serial = 0;
  private nextTick = 0;
  private lastPlaying = "{}";
  /** There can be thousands of marks, and all who are here ask for the same ones. */
  private readonly inOrder = new Map<string, { at: number; marks: Omit<PlaceMark, "ref">[] }>();

  constructor(
    private readonly host: GamesHost,
    private readonly book: PlaceBook,
    private readonly count: (addonId: string) => { started: number; finished: number; refused: number },
    private readonly kindOf: (addonId: string) => PlaceKind | null
  ) {}

  private find(address: string): { w: World; h: Hall; g: Guest } | null {
    for (const w of this.worlds.values()) {
      for (const h of w.halls) {
        const g = h.guests.find((x) => x.address === address);
        if (g) return { w, h, g };
      }
    }
    return null;
  }

  has(address: string): boolean {
    return this.find(address) !== null;
  }

  gameOf(address: string): string | null {
    return this.find(address)?.w.id ?? null;
  }

  playedBy(address: string): string | undefined {
    return this.find(address)?.w.addon.id;
  }

  worldOf(address: string): string | null {
    const at = this.find(address);
    return at && gameWorldRoomId(at.w.id);
  }

  private worldIn(roomId: string): World | undefined {
    return [...this.worlds.values()].find((w) => gameWorldRoomId(w.id) === roomId);
  }

  addonIn(roomId: string): string | null {
    return this.worldIn(roomId)?.addon.id ?? null;
  }

  /** By addon: how many are in it now. */
  playing(): Record<string, number> {
    return Object.fromEntries([...this.worlds.values()].map((w) => [w.addon.id, w.halls.reduce((n, h) => n + h.guests.length, 0)]));
  }

  running(): { addonId: string }[] {
    return [...this.worlds.values()].flatMap((w) => w.halls.map(() => ({ addonId: w.addon.id })));
  }

  // ---- halls -------------------------------------------------------------------------------------

  /** The next times at which a hall begins. */
  private starts(w: World, now: number): number[] {
    const { count, everyMs } = w.kind.place.rooms!;
    const first = (Math.floor((now + TOO_LATE_MS) / everyMs) + 1) * everyMs;
    return Array.from({ length: count }, (_, i) => first + i * everyMs);
  }

  /** They are in it and can still go to another one: it waits, or it is over. */
  private canChoose(h: Hall): boolean {
    return h.startsAt !== null && (!h.begun || h.over);
  }

  /** The fullest hall that still has a place, so that people meet. Guests of the Arcade meet each other: nobody else has said yes to them. Halls that begin on the clock keep people apart who blocked each other. */
  private hallFor(w: World, address: string, startsAt: number | null, mode: string | null): Hall | undefined {
    const most = mostOf(w.addon);
    return w.halls
      .filter((h) => h.startsAt === startsAt && h.mode === mode && h.guests.length < most && h.guests.every((g) => isArcadeGuest(g.address) === isArcadeGuest(address)) && (startsAt === null || !h.guests.some((g) => this.apart(address, g.address))))
      .sort((a, b) => b.guests.length - a.guests.length)[0];
  }

  private openHall(w: World, startsAt: number | null, mode: string | null, now: number): Hall {
    const place = w.kind.open(w.addon.rules, { now, random: () => this.host.random(), ...(startsAt === null ? {} : { startsAt }), ...(mode === null ? {} : { mode }) });
    const h: Hall = { id: `h${++this.serial}`, startsAt, mode, begun: false, over: false, place, guests: [], serial: 0, peopleChanged: false, marksChanged: false, marksAt: 0, wroteAt: 0 };
    w.halls.push(h);
    return h;
  }

  private rooms(w: World, address: string, now: number): PlaceRoom[] {
    let starts = this.starts(w, now);
    const own = w.halls.find((h) => h.guests.some((g) => g.address === address))!;
    // Too late for others, but not for who waits in it.
    if (!own.begun && own.startsAt! < starts[0]!) starts = [own.startsAt!, ...starts.slice(0, -1)];
    return starts.map((startsAt) => {
      const mine = own.startsAt === startsAt ? own : undefined;
      const h = mine ?? this.hallFor(w, address, startsAt, null);
      return { startsAt, inMs: startsAt - now, people: h?.guests.map(personOf) ?? [], mine: !!mine };
    });
  }

  /** The ways to play it. Who has yet to choose is in none of them. */
  private modes(w: World, address: string, now: number): PlaceMode[] {
    return w.kind.place.modes!.map((id) => {
      const inIt = w.halls.filter((h) => h.mode === id).flatMap((h) => h.guests);
      return {
        id,
        people: this.forViewer(address, inIt.filter((g) => !g.chooses && g.awayUntil === null).map(personOf)),
        best: this.forViewer(address, this.known(bookId(w.addon.id, w.kind, id), now))[0] ?? null,
        mine: inIt.some((g) => g.address === address),
      };
    });
  }

  private seat(w: World, h: Hall, g: Guest, now: number): void {
    Object.assign(g, { ref: `p${++h.serial}`, points: 0, since: now, logged: false });
    h.guests.push(g);
    h.place.enter(g.ref, now);
    h.peopleChanged = true;
    if (!g.chooses) this.logStart(w, h, g);
    this.write(w, h, now);
    this.sendState(w, h, g);
  }

  private standUp(w: World, h: Hall, g: Guest, now: number): void {
    h.place.leave(g.ref, now);
    this.keepRuns(w, h, now);
    h.guests = h.guests.filter((x) => x !== g);
    h.peopleChanged = true;
    if (!g.chooses) {
      this.count(w.addon.id).finished++;
      this.logEnd(w, h, g, "left");
    }
    if (h.guests.length === 0) w.halls = w.halls.filter((x) => x !== h);
  }

  // ---- in and out --------------------------------------------------------------------------------

  enter(addon: Addon, address: string, name: string, from: string, via?: string): Refusal | null {
    if (!isPlaceKind(addon.game)) return "off";
    const now = this.host.now();
    let w = [...this.worlds.values()].find((x) => x.addon.id === addon.id);
    if (!w) {
      const id = `o${++this.serial}${Math.floor(this.host.random() * 36 ** 6).toString(36)}`;
      this.worlds.set(id, (w = { id, addon, kind: addon.game, halls: [], rooms: "", modes: "" }));
    }
    const startsAt = w.kind.place.rooms ? this.starts(w, now).find((t) => t - now >= LOOK_AROUND_MS)! : null;
    const mode = w.kind.place.modes?.[0] ?? null;
    const h = this.hallFor(w, address, startsAt, mode) ?? this.openHall(w, startsAt, mode, now);
    if (!isArcadeGuest(address)) this.book.visit(addon.id, address, now);
    this.seat(w, h, { ref: "p0", address, name, from, moveAt: now + (via ? GAMES_LIMITS.leapMs : GAMES_LIMITS.curtainMs), awayUntil: null, points: 0, since: now, logged: false, chooses: mode !== null, ...(via ? { via } : {}) }, now);
    return null;
  }

  /** Into the hall that begins at `startsAt`. */
  change(address: string, startsAt: unknown): Refusal | null {
    const at = this.find(address);
    const now = this.host.now();
    if (!at || !this.canChoose(at.h)) return "not-now";
    const { w, h } = at;
    if (h.startsAt === startsAt) return "already";
    if (now - at.g.since < SWITCH_MS) return "not-now";
    if (typeof startsAt !== "number" || !this.starts(w, now).includes(startsAt)) return "not-now";
    return this.go(at, this.hallFor(w, address, startsAt, h.mode) ?? this.openHall(w, startsAt, h.mode, now), now);
  }

  private go({ w, h, g }: { w: World; h: Hall; g: Guest }, next: Hall, now: number): null {
    this.standUp(w, h, g, now);
    g.chooses = false;
    this.seat(w, next, g, now);
    return null;
  }

  /** They play it in this way from now on. */
  choose(address: string, mode: unknown): Refusal | null {
    const at = this.find(address);
    if (!at) return "not-now";
    const { w, h, g } = at;
    if (typeof mode !== "string" || !w.kind.place.modes?.includes(mode)) return "not-allowed";
    const now = this.host.now();
    if (h.mode !== mode && !g.chooses && now - g.since < SWITCH_MS) return "not-now";
    if (h.mode !== mode) return this.go(at, this.hallFor(w, address, h.startsAt, mode) ?? this.openHall(w, h.startsAt, mode, now), now);
    if (g.chooses) {
      g.chooses = false;
      g.since = now;
      this.logStart(w, h, g);
      this.sendState(w, h, g);
    }
    return null;
  }

  /** `bring`: back to their room as well, when they are still here. */
  leave(address: string, bring = true, why: "over" | "stopped" = "over"): void {
    const at = this.find(address);
    if (!at) return;
    const { w, h, g } = at;
    this.standUp(w, h, g, this.host.now());
    this.host.send(address, { type: "addonGone", gameId: w.id, why });
    if (bring && g.moveAt === null && g.awayUntil === null) this.comeHome(w, g);
    if (w.halls.length === 0) {
      this.worlds.delete(w.id);
      this.host.closeWorld(gameWorldRoomId(w.id));
    }
    this.tellRoom(g.from);
    this.tellCounts();
  }

  /** Back to the room they came from, and out of the banner when they came through one. */
  private comeHome(w: World, { address, from, via }: Guest): void {
    const world = gameWorldRoomId(w.id);
    // The room hears of the leap before they are there: nobody sees them stand first and then jump.
    const leap = via && this.host.playerName(world, address) !== null ? ({ type: "addonLeap", roomId: from, address, banner: via, out: true } as const) : null;
    if (leap) this.host.broadcast(from, leap);
    this.host.fromWorld(world, from, address);
    if (leap && this.host.playerName(from, address) !== null) this.host.send(address, leap);
  }

  /** Gone from the world to `to`: only for them it may be the way in. */
  depart(address: string, to?: string): void {
    const world = this.worldOf(address);
    if (world && world !== to) this.leave(address, to === undefined);
  }

  disconnect(address: string): void {
    const at = this.find(address);
    if (!at) return;
    const now = this.host.now();
    at.g.awayUntil = now + GAMES_LIMITS.awayMs;
    at.h.place.away(at.g.ref, now);
    at.h.peopleChanged = true;
  }

  resume(address: string): void {
    const at = this.find(address);
    if (!at) return;
    if (at.g.awayUntil !== null) {
      at.g.awayUntil = null;
      at.h.peopleChanged = true;
    }
    this.sendState(at.w, at.h, at.g);
  }

  stop(allowed: (addonId: string, from: string) => boolean): void {
    for (const { addon, g } of this.everybody()) if (!allowed(addon.id, g.from)) this.leave(g.address, true, "stopped");
  }

  private everybody(): { addon: Addon; g: Guest }[] {
    return [...this.worlds.values()].flatMap((w) => w.halls.flatMap((h) => h.guests.map((g) => ({ addon: w.addon, g }))));
  }

  move(address: string, fn: string, args: unknown): Refusal | null {
    const at = this.find(address);
    if (!at || at.g.chooses) return "not-now";
    if (!at.w.addon.calls.includes(fn)) return "undeclared";
    return at.h.place.move(at.g.ref, fn, args, this.host.now());
  }

  // ---- time --------------------------------------------------------------------------------------

  tick(now: number): void {
    if (now < this.nextTick) return;
    this.nextTick = now + TICK_MS;
    for (const w of [...this.worlds.values()]) {
      const changed = this.roomsChanged(w, now);
      const modes = this.modesChanged(w);
      for (const h of [...w.halls]) {
        try {
          this.step(w, h, now, changed, modes);
        } catch (e) {
          console.error(`[games] ${w.addon.id} stopped`, e);
          for (const g of [...h.guests]) this.leave(g.address, true, "stopped");
        }
      }
    }
  }

  /** Other halls wait, or other people in them. */
  private roomsChanged(w: World, now: number): boolean {
    if (!w.kind.place.rooms) return false;
    const starts = this.starts(w, now);
    const rooms = JSON.stringify([starts, w.halls.filter((h) => starts.includes(h.startsAt!)).map((h) => [h.id, h.guests.map((g) => g.address)])]);
    const changed = rooms !== w.rooms;
    w.rooms = rooms;
    return changed;
  }

  private modesChanged(w: World): boolean {
    if (!w.kind.place.modes) return false;
    const modes = JSON.stringify(w.halls.map((h) => [h.mode, h.guests.map((g) => [g.address, g.chooses, g.awayUntil === null])]));
    const changed = modes !== w.modes;
    w.modes = modes;
    return changed;
  }

  private step(w: World, h: Hall, now: number, roomsChanged: boolean, modesChanged: boolean): void {
    for (const g of [...h.guests]) {
      if (g.awayUntil !== null && now >= g.awayUntil) this.leave(g.address, false);
      else if (g.moveAt !== null && now >= g.moveAt) {
        g.moveAt = null;
        this.host.toWorld(gameWorldRoomId(w.id), g.from, g.address);
        this.tellRoom(g.from);
        this.tellCounts();
      }
    }
    h.place.tick(now);
    this.keepRuns(w, h, now);
    const hops = h.place.hops();
    const boards = hops.length > 0 ? this.host.bannerRooms(w.addon.id) : [];
    for (const { ref, ...hop } of hops) {
      const g = h.guests.find((x) => x.ref === ref);
      if (g?.moveAt !== null) continue;
      for (const roomId of new Set([...boards, ...(g.via ? [] : [g.from])])) this.host.broadcast(roomId, { type: "addonHop", roomId, address: g.address, ...hop });
    }
    const begins = h.startsAt !== null && !h.begun && now >= h.startsAt;
    if (begins) h.begun = true;
    const ends = !h.over && !!h.place.over?.();
    if (ends) {
      h.over = true;
      for (const g of h.guests) this.logEnd(w, h, g, "over");
    }
    const game = h.place.news();
    const people = h.peopleChanged ? this.people(h) : undefined;
    const marks = h.marksChanged && (ends || now - h.marksAt >= MARKS_MS) ? this.marks(w, h, now) : undefined;
    const rooms = begins ? null : this.canChoose(h) && (roomsChanged || ends) ? "tell" : undefined;
    h.peopleChanged = false;
    if (marks) {
      [h.marksChanged, h.marksAt] = [false, now];
      // The best of each way to play is in there, too.
      w.modes = "";
      this.boardChanged(w.addon.id);
    }
    const what = { ...(game ? { game } : {}), ...(people ? { people } : {}), ...(ends ? { over: true as const } : {}) };
    const told = Object.keys(what).length > 0;
    if (told || marks) this.host.record(gameWorldRoomId(w.id), { type: "addonHallNews", hall: h.id, ...what, ...(people ? { people: written(people) } : {}), ...(marks ? { marks: written(marks) } : {}) } as HallMsg);
    if (now - h.wroteAt >= WRITE_MS) this.write(w, h, now);
    if (!told && !marks && rooms === undefined && !modesChanged) return;
    for (const g of h.guests) {
      if (g.awayUntil !== null) continue;
      this.host.send(g.address, {
        type: "addonNews",
        gameId: w.id,
        ...what,
        ...(marks ? { marks: this.forViewer(g.address, marks) } : {}),
        ...(rooms === undefined ? {} : { rooms: rooms && this.rooms(w, g.address, now) }),
        ...(modesChanged ? { modes: this.modes(w, g.address, now) } : {}),
      });
    }
  }

  private keepRuns(w: World, h: Hall, now: number): void {
    for (const { ref, points, run } of h.place.runs()) {
      const g = h.guests.find((x) => x.ref === ref);
      if (!g) continue;
      if (points > g.points) [g.points, h.peopleChanged] = [points, true];
      if (isGuest(g.address) || points <= 0) continue;
      const id = bookId(w.addon.id, w.kind, h.mode);
      if (this.book.points(id, g.address, points, now)) {
        h.marksChanged = true;
        this.inOrder.delete(id);
      }
      if (run) this.book.run(id, g.address, points, run, now);
      this.host.marked?.(g.address, id, points);
    }
  }

  /** For the rooms with a banner of this game. */
  boardChanged(addonId: string): void {
    for (const roomId of this.host.bannerRooms(addonId)) this.tellRoom(roomId);
  }

  // ---- what others see ---------------------------------------------------------------------------

  private people(h: Hall): PlaceGuest[] {
    return h.guests.map(({ ref, address, name, awayUntil, points }) => ({ ref, address, name, here: awayUntil === null, points }));
  }

  /** Today's come first, as long as there are any: those can be beaten. */
  private known(id: string, now: number): Omit<PlaceMark, "ref">[] {
    const before = this.inOrder.get(id);
    if (before && now - before.at < KNOWN_MS) return before.marks;
    const marks = this.book.marks(id, now).flatMap((m) => {
      const name = this.host.nameOf(m.address);
      return name === null ? [] : [{ ...m, name }];
    });
    this.inOrder.set(id, { at: now, marks });
    return marks;
  }

  private marks(w: World, h: Hall, now: number): PlaceMark[] {
    return this.known(bookId(w.addon.id, w.kind, h.mode), now).map((m) => {
      const ref = h.guests.find((g) => g.address === m.address)?.ref;
      return ref ? { ...m, ref } : m;
    });
  }

  private apart(a: string, b: string): boolean {
    return this.host.blocked(a, b) || this.host.blocked(b, a);
  }

  private forViewer<T extends { address: string }>(viewer: string, list: T[]): T[] {
    return list.filter((m) => !this.apart(viewer, m.address));
  }

  private sendState(w: World, h: Hall, g: Guest): void {
    const now = this.host.now();
    const id = bookId(w.addon.id, w.kind, h.mode);
    const best = this.book.best(id, g.address, now);
    // Those who are here jump themselves. Your own best run may jump beside you.
    const here = new Set(h.guests.flatMap((x) => (x === g ? [] : [x.address])));
    const earlier = this.book.earlier(id, best.ever, now, (a) => here.has(a) || this.apart(g.address, a) || this.host.nameOf(a) === null);
    this.host.send(g.address, {
      type: "addonPlace",
      gameId: w.id,
      addonId: w.addon.id,
      version: w.addon.version,
      me: g.ref,
      people: this.people(h),
      game: h.place.view(now),
      marks: this.forViewer(g.address, this.marks(w, h, now)),
      earlier: earlier.map((r) => ({ ...r, name: this.host.nameOf(r.address)! })),
      best: { ever: Math.max(best.ever, g.points), today: Math.max(best.today, g.points) },
      visitors: this.book.visitors(w.addon.id, now),
      ...(this.canChoose(h) ? { rooms: this.rooms(w, g.address, now) } : {}),
      ...(w.kind.place.modes ? { modes: this.modes(w, g.address, now) } : {}),
      ...(g.chooses ? { choose: true as const } : {}),
      ...(h.over ? { over: true as const } : {}),
    });
  }

  private whole(w: World, h: Hall, now: number): HallMsg {
    return { type: "addonHall", hall: h.id, addonId: w.addon.id, version: w.addon.version, people: written(this.people(h)), marks: written(this.marks(w, h, now)), game: h.place.view(now), ...(h.startsAt === null ? {} : { startsAt: h.startsAt }), ...(h.over ? { over: true as const } : {}) };
  }

  private write(w: World, h: Hall, now: number): void {
    h.wroteAt = now;
    this.host.record(gameWorldRoomId(w.id), this.whole(w, h, now));
  }

  /** For a Room Recording that begins now. */
  recording(roomId: string): HallMsg[] {
    const w = this.worldIn(roomId);
    return w ? w.halls.map((h) => this.whole(w, h, this.host.now())) : [];
  }

  /** For somebody who comes into a room, and for all in it when one of these people changes. */
  roomMsg(roomId: string): PlaceRoomMsg {
    const people = this.everybody().flatMap(({ addon, g }): AwayGuest[] => {
      // Who jumped into a banner is seen in there.
      const at = g.from === roomId && g.moveAt === null && !g.via ? this.host.stood(g.address) : null;
      return at ? [{ address: g.address, name: g.name, addonId: addon.id, ...at }] : [];
    });
    const boards = this.host.bannersIn(roomId).map((id) => this.board(id));
    return { type: "addonAway", roomId, people, playing: this.playing(), ...(boards.length ? { boards } : {}) };
  }

  private board(addonId: string): PlaceBoard {
    if (behindHallBanner(addonId)) return this.host.hall.board(addonId);
    const people = this.everybody().flatMap(({ addon, g }) => (addon.id === addonId && g.moveAt === null && g.awayUntil === null ? [personOf(g)] : []));
    const kind = this.kindOf(addonId);
    const best = (kind?.place.modes ?? [null]).flatMap((mode) => this.known(bookId(addonId, kind, mode), this.host.now()).slice(0, 1));
    return { addonId, people, best };
  }

  /** What one of them gets of it: nothing about somebody they blocked, nor of a game that is not open to them. */
  forRoom(viewer: string, msg: PlaceRoomMsg): PlaceRoomMsg {
    if (!msg.boards) return msg;
    const boards = msg.boards.filter((b) => !behindHallBanner(b.addonId) || this.host.hall.open(viewer, b.addonId));
    return { ...msg, boards: boards.map((b) => ({ ...b, people: this.forViewer(viewer, b.people), best: this.forViewer(viewer, b.best) })) };
  }

  tellRoom(roomId: string): void {
    this.host.broadcast(roomId, this.roomMsg(roomId));
  }

  /** Everywhere: how many are playing. */
  private tellCounts(): void {
    const playing = JSON.stringify(this.playing());
    if (playing === this.lastPlaying) return;
    this.lastPlaying = playing;
    for (const roomId of this.host.liveRooms()) this.tellRoom(roomId);
  }

  private logStart(w: World, h: Hall, g: Guest): void {
    this.count(w.addon.id).started++;
    this.log(w, h, g, "start");
  }

  private logEnd(w: World, h: Hall, g: Guest, why: string): void {
    if (g.logged) return;
    g.logged = true;
    this.log(w, h, g, "end", { why, points: w.kind.place.tenths ? g.points / 10 : g.points, seconds: Math.round((this.host.now() - g.since) / 1000) });
  }

  private log(w: World, h: Hall, g: Guest, event: GameLogEntry["event"], more: Partial<GameLogEntry> = {}): void {
    // They are still, or already, in the room they came from.
    const roomId = g.moveAt === null ? gameWorldRoomId(w.id) : g.from;
    this.host.log({ address: g.address, roomId, event, addonId: w.addon.id, gameId: `${w.id}-${h.id}`, ...(h.mode === null ? {} : { mode: h.mode }), ...more });
  }
}

export type PlacesMsg = PlaceStateMsg | PlaceNewsMsg | PlaceRoomMsg | PlaceHopMsg;
/** Keeps the two lists of messages in step. */
export type _Checked = PlacesMsg extends GamesMsg ? true : never;
