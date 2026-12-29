/**
 * Experiences that owners build in their rooms: who edits them, who plays, and what happens on
 * every tile of a run. The room itself stays as it is. A closed gate sends a player of the run a
 * step back, a platform walks them across, a falling tile sends them back to the last checkpoint,
 * and nobody outside a run is ever touched.
 * How it fits together: docs/experiences.md.
 */
import { CourseStore } from "./coursesStore.js";
import { keepGoing } from "./database.js";
import {
  courseProblems, dropAt, isKey, meets, normalizeCourse, partTiles, platformAt, rollCourse, teamsOf, wallTiles,
  type Course, type CoursePart, type CourseProblem, type PartOf,
} from "./coursesRules.js";

export type { Course, CoursePart, CourseProblem } from "./coursesRules.js";

export type CourseNote =
  | "saveFirst" | "notReady" | "busy" | "full" | "cannotStart" | "waiting" | "runsFull" | "alone"
  | "published" | "unpublished" | "gate" | "order" | "finishNeeds" | "back" | "fell" | "idle" | "gone" | "slowDown";

export type CourseBest = { name: string; ms: number; score: number; me: boolean };
export type CourseLobby = { names: string[]; need: number; max: number; startsInMs: number; joined: boolean };
export type CourseRunPlayer = { name: string; team: number; score: number; step: number; done: boolean; me: boolean };
export type CourseResult = { names: string[]; team: number; place: number; ms: number | null; score: number; me: boolean };

export type CourseRunState = {
  id: number;
  test: boolean;
  phase: "ready" | "go" | "over";
  /** Into the run. Negative while it counts down. */
  elapsedMs: number;
  leftMs: number;
  /** Ids of the plates, switches and timers that are on. */
  on: string[];
  score: number;
  /** Checkpoints taken, so the next one is `step` + 1. */
  step: number;
  /** Parts that are gone for this player: coins somebody took. */
  taken: string[];
  /** People on each plate that has any. */
  plates: Record<string, number>;
  /** Falling tiles that somebody stepped on, and when in the run. */
  drops: Record<string, number>;
  done: boolean;
  riding: boolean;
  team: number;
  players: CourseRunPlayer[];
  results?: CourseResult[];
};

export type CourseListing = { roomId: string; room: string; name: string; people: number };

export type CoursesMessage = { type: "courses" } & (
  | {
      kind: "room"; roomId: string; canEdit: boolean; mine: boolean; course: Course | null; version: number;
      by: string; best: CourseBest[]; plays: number;
    }
  | { kind: "lobby"; roomId: string; lobby: CourseLobby | null; runs: number }
  /** `doorOnly`: a private home whose code lets nobody in. */
  | { kind: "draft"; roomId: string; course: Course; rev: number; problems: CourseProblem[]; live: boolean; changed: boolean; doorOnly: boolean }
  /** `run` null: the player is not in a run any more. `course` comes with the first one. */
  | { kind: "run"; roomId: string; run: CourseRunState | null; course?: Course }
  /** Rooms open to everybody that have an experience to play. */
  | { kind: "list"; rooms: CourseListing[] }
  | { kind: "note"; note: CourseNote; n?: number }
);

export type CoursesHost = {
  now(): number;
  /** Experiences are open to this player (`access.ts`). */
  open(address: string): boolean;
  /** The wallet a room belongs to, or null for rooms that are nobody's. */
  owner(roomId: string): string | null;
  isAdmin(address: string): boolean;
  name(address: string): string;
  /** A private home that nobody enters by its code (`homes.ts`). */
  doorOnly(roomId: string): boolean;
  /** Rooms that anybody may find and enter, by id. The id of a private room is its code, so it must not get out. */
  publicRooms(): ReadonlyMap<string, { name: string; people: number }>;
  /** Everyone in the room who gets messages. */
  people(roomId: string): Iterable<string>;
  send(address: string, msg: CoursesMessage): void;
  /** The tile a player is on, or null when they are not in the room. */
  tile(roomId: string, address: string): { x: number; z: number } | null;
  /** Floor to stand on, with nothing built on it. */
  usable(roomId: string, x: number, z: number): boolean;
  /** Nothing built there, floor or not. */
  clear(roomId: string, x: number, z: number): boolean;
  /** False when only a gate or something to pay for keeps the player from walking there. */
  allowed(roomId: string, address: string, x: number, z: number): boolean;
  canWalk(roomId: string, address: string, x: number, z: number): boolean;
  put(roomId: string, address: string, x: number, z: number): void;
  /** Walk straight to a tile, over whatever is or is not there. */
  carry(roomId: string, address: string, x: number, z: number, tilesPerSec: number): void;
  /** In a game or match that a run must not get in the way of. */
  busy(roomId: string, address: string): boolean;
  clean(text: string): string;
};

const LOBBY_MS = 20_000;
const LOBBY_MAX_MS = 120_000;
const READY_MS = 3_000;
const OVER_MS = 12_000;
/** Once somebody has finished a race, the others have this long. */
const LAST_CALL_MS = 60_000;
const IDLE_MS = 90_000;
/** How long a lost connection keeps its place. */
const AWAY_MS = 20_000;
const RUNS_PER_ROOM = 4;
const RUNS_MAX = 100;
const SEND_EVERY_MS = 100;
const SYNC_EVERY_MS = 5_000;
const NOTE_EVERY_MS = 1_500;
const LIST_MAX = 20;
/** Largest message a course can need, with room to spare. */
export const COURSES_MESSAGE_MAX_BYTES = 32 * 1024;

type Tile = { x: number; z: number };
type Side = {
  team: number;
  score: number;
  on: Set<string>;
  step: number;
  coins: Set<string>;
  switches: Set<string>;
  /** Plates that stay on until a moment. */
  until: Map<string, number>;
  /** Where its players go back to. Null until the first checkpoint. */
  back: Tile | null;
  finishedMs: number | null;
};
type Member = {
  address: string;
  side: Side;
  start: Tile;
  /** Where they stood before the run. */
  from: Tile;
  tile: Tile;
  /** Tile before this one, to step back to. */
  prev: Tile;
  doneMs: number | null;
  ride: { to: Tile; until: number } | null;
  away: number | null;
  movedAt: number;
  noteAt: number;
  arrived: Tile[];
};
type Run = {
  id: number;
  roomId: string;
  test: boolean;
  version: number;
  /** What the owner built. */
  plan: Course;
  /** What of it there is in this run (`rollCourse`). */
  course: Course;
  at: Map<string, CoursePart>;
  walls: Set<string>;
  phase: "ready" | "go" | "over";
  startsAt: number;
  endsAt: number;
  overAt: number;
  members: Map<string, Member>;
  sides: Side[];
  shared: Set<string>;
  trips: Map<string, number>;
  /** Falling tiles that somebody stepped on, and when. */
  drops: Map<string, number>;
  results: Array<{ side: Side; row: CourseResult }> | null;
  /** Everyone who started, also those who left since. */
  started: Map<Side, string[]>;
  dirty: boolean;
  sentAt: number;
};
type Lobby = { members: Set<string>; openedAt: number; startsAt: number };

const key = (t: Tile): string => `${t.x},${t.z}`;
const same = (a: Tile, b: Tile): boolean => a.x === b.x && a.z === b.z;
const compact = (a: string): string => a.replace(/\s+/g, "").toUpperCase();
const newSide = (team: number): Side => ({
  team, score: 0, on: new Set(), step: 0, coins: new Set(), switches: new Set(), until: new Map(), back: null, finishedMs: null,
});

export class Courses {
  private readonly lobbies = new Map<string, Lobby>();
  private readonly runs = new Map<number, Run>();
  /** Which run or lobby a player is in. */
  private readonly runOf = new Map<string, Run>();
  private readonly lobbyOf = new Map<string, string>();
  private readonly budget = new Map<string, { tokens: number; at: number }>();
  private nextId = 1;

  constructor(private readonly host: CoursesHost, private readonly store = new CourseStore()) {}

  /* ---------------- from the room ---------------- */

  /** In a run, so other games have to wait. */
  isPlaying(address: string): boolean {
    return this.runOf.has(address);
  }

  /** Counting down or on a platform: walking has to wait. */
  holds(address: string): boolean {
    const run = this.runOf.get(address);
    return !!run && (run.phase === "ready" || !!run.members.get(address)?.ride);
  }

  /** Tiles a player of a run cannot be sent over: walls, gates that are shut to them right now, and tiles that fell. */
  blocked(address: string): { walls: ReadonlySet<string>; gates: string[] } | null {
    const run = this.runOf.get(address);
    const m = run?.members.get(address);
    if (!run || !m || m.doneMs !== null || run.phase !== "go") return null;
    const now = this.host.now();
    const shut = run.course.parts.filter((p) => (p.kind === "gate" ? !meets(p.needs, m.side.on, m.side.score) : p.kind === "drop" && this.fell(run, p, now)));
    return { walls: run.walls, gates: shut.map(key) };
  }

  /** Tiles a player reached in this tick, in order. */
  walked(address: string, tiles: readonly Tile[]): void {
    if (!tiles.length || !this.runOf.size) return;
    this.runOf.get(address)?.members.get(address)?.arrived.push(...tiles.slice(-64));
  }

  arrive(address: string, roomId: string): void {
    const owner = this.host.owner(roomId);
    const run = this.runOf.get(address);
    if (run && run.roomId !== roomId) this.depart(address);
    if (!owner || !this.host.open(address)) return;
    this.sendRoom(address, roomId);
    this.sendLobby(address, roomId);
    const m = run?.members.get(address);
    if (!run || !m || run.roomId !== roomId) return;
    m.away = null;
    m.arrived = [];
    m.movedAt = this.host.now();
    if (m.doneMs === null && run.phase !== "over") this.putBack(run, m);
    this.sendRun(run, m, true);
  }

  /** Left for another room, or cannot take part any more. */
  depart(address: string): void {
    this.leaveLobby(address);
    const run = this.runOf.get(address);
    if (run) this.drop(run, address);
  }

  /** For the World map: what visitors can play in a room, and whether somebody is at it. */
  activity(roomId: string): { name: string; phase: "open" | "live" | "available"; players: number } | null {
    const { live } = this.store.get(roomId);
    if (!live) return null;
    const { name } = live;
    const waiting = this.lobbies.get(roomId)?.members.size;
    if (waiting) return { name, phase: "open", players: waiting };
    let players = 0;
    for (const r of this.runs.values()) if (r.roomId === roomId && !r.test && r.phase !== "over") players += r.members.size;
    return { name, phase: players ? "live" : "available", players };
  }

  /** Experiences were opened or closed for some players (`access.ts`). Whoever lost them stops playing. */
  accessChanged(): void {
    for (const address of [...this.lobbyOf.keys(), ...this.runOf.keys()]) if (!this.host.open(address)) this.depart(address);
  }

  /** Lost the connection. Called before the room forgets the player, so they can be put on safe ground. */
  disconnect(address: string): void {
    this.budget.delete(address);
    this.leaveLobby(address);
    const run = this.runOf.get(address);
    const m = run?.members.get(address);
    if (!run || !m) return;
    this.home(run, m);
    m.away = this.host.now();
    m.ride = null;
    m.arrived = [];
    run.dirty = true;
  }

  message(address: string, roomId: string, msg: Record<string, unknown>): void {
    if (!this.host.open(address) || !this.spend(address)) return;
    // From anywhere, also from rooms that cannot have one.
    if (msg.op === "look") this.host.send(address, { type: "courses", kind: "list", rooms: this.list() });
    if (!this.host.owner(roomId)) return;
    const now = this.host.now();
    const canEdit = this.canEdit(address, roomId);
    switch (msg.op) {
      case "look":
        this.sendRoom(address, roomId);
        this.sendLobby(address, roomId);
        return;
      case "edit":
        if (canEdit) this.sendDraft(address, roomId);
        return;
      case "save": {
        if (!canEdit) return;
        // Somebody else saved in the meantime: they get what is there instead.
        if (msg.rev === this.store.get(roomId).rev) this.store.saveDraft(roomId, normalizeCourse(msg.course, this.host.clean), now);
        else this.note(address, "saveFirst");
        this.sendDraft(address, roomId);
        return;
      }
      case "publish": {
        if (!canEdit) return;
        if (msg.rev !== this.store.get(roomId).rev) this.note(address, "saveFirst");
        else if (this.problems(roomId, this.store.get(roomId).draft).length) this.note(address, "notReady");
        else {
          this.store.setLive(roomId, true, now);
          this.closeLobby(roomId);
          this.tellRoom(roomId);
          this.note(address, "published");
        }
        this.sendDraft(address, roomId);
        return;
      }
      case "unpublish":
        if (!canEdit || !this.store.get(roomId).live) return;
        this.store.setLive(roomId, false, now);
        this.closeLobby(roomId);
        this.tellRoom(roomId);
        this.note(address, "unpublished");
        this.sendDraft(address, roomId);
        return;
      case "test": {
        if (!canEdit || !this.free(address, roomId)) return;
        const { draft, version } = this.store.get(roomId);
        // How many people it takes does not matter when trying it out alone.
        if (this.problems(roomId, draft).some((p) => p.code !== "noName" && p.code !== "tooManyPeople" && p.code !== "fewTeams")) {
          return this.note(address, "notReady");
        }
        this.begin(roomId, draft, version, [address], true);
        return;
      }
      case "join": return this.join(address, roomId);
      case "begin": {
        const lobby = this.lobbies.get(roomId);
        if (!lobby?.members.has(address)) return;
        const live = this.store.get(roomId).live;
        if (live && lobby.members.size < live.minPlayers) return this.note(address, "waiting", live.minPlayers - lobby.members.size);
        this.startLobby(roomId, lobby);
        return;
      }
      case "leave": {
        const run = this.runOf.get(address);
        this.leaveLobby(address);
        if (run) this.drop(run, address);
        return;
      }
      case "reset": {
        const run = this.runOf.get(address);
        const m = run?.members.get(address);
        if (run?.phase === "go" && m && m.doneMs === null && !m.ride) this.putBack(run, m);
        return;
      }
      case "restart": {
        const run = this.runOf.get(address);
        if (!run) return;
        const { plan: course, version, test } = run;
        if (run.members.size > 1 || (!test && course.minPlayers > 1)) return this.note(address, "alone");
        if (!test && version !== this.store.get(roomId).version) return this.note(address, "gone");
        const from = run.members.get(address)!.from;
        this.drop(run, address, true);
        this.begin(roomId, course, version, [address], test, from);
        if (this.runOf.has(address)) return;
        this.host.send(address, { type: "courses", kind: "run", roomId, run: null });
        this.host.put(roomId, address, from.x, from.z);
        return;
      }
    }
  }

  /* ---------------- waiting for players ---------------- */

  private free(address: string, roomId: string): boolean {
    if (this.runOf.has(address)) return false;
    if (!this.host.busy(roomId, address)) return true;
    this.note(address, "busy");
    return false;
  }

  private join(address: string, roomId: string): void {
    const { live } = this.store.get(roomId);
    if (!live || this.lobbyOf.has(address) || !this.free(address, roomId)) return;
    const now = this.host.now();
    let lobby = this.lobbies.get(roomId);
    if (lobby && lobby.members.size >= live.maxPlayers) return this.note(address, "full");
    if (!lobby) {
      lobby = { members: new Set(), openedAt: now, startsAt: now + LOBBY_MS };
      this.lobbies.set(roomId, lobby);
    }
    lobby.members.add(address);
    this.lobbyOf.set(address, roomId);
    const { members } = lobby;
    // Nobody else is there to wait for.
    const others = live.maxPlayers > 1 && this.people(roomId).some((a) => !members.has(a) && !this.runOf.has(a));
    if (!others && members.size >= live.minPlayers) this.startLobby(roomId, lobby);
    else this.tellLobby(roomId);
  }

  private leaveLobby(address: string): void {
    const roomId = this.lobbyOf.get(address);
    if (roomId === undefined) return;
    this.lobbyOf.delete(address);
    const lobby = this.lobbies.get(roomId);
    lobby?.members.delete(address);
    if (lobby && !lobby.members.size) this.lobbies.delete(roomId);
    this.tellLobby(roomId);
  }

  private closeLobby(roomId: string): void {
    const lobby = this.lobbies.get(roomId);
    if (!lobby) return;
    this.lobbies.delete(roomId);
    for (const a of lobby.members) this.lobbyOf.delete(a);
    this.tellLobby(roomId);
  }

  private startLobby(roomId: string, lobby: Lobby): void {
    const { live, version } = this.store.get(roomId);
    const now = this.host.now();
    if (!live) return this.closeLobby(roomId);
    if (this.runsIn(roomId) >= RUNS_PER_ROOM || this.runs.size >= RUNS_MAX) {
      for (const a of lobby.members) this.note(a, "runsFull");
      lobby.startsAt = now + LOBBY_MS;
      return this.tellLobby(roomId);
    }
    const members = [...lobby.members];
    this.closeLobby(roomId);
    this.begin(roomId, live, version, members, false);
  }

  /* ---------------- a run ---------------- */

  private begin(roomId: string, plan: Course, version: number, addresses: string[], test: boolean, cameFrom?: Tile): void {
    const now = this.host.now();
    const fail = (list: string[]): void => list.forEach((a) => this.note(a, "cannotStart"));
    if (test && (this.runsIn(roomId) >= RUNS_PER_ROOM + 1 || this.runs.size >= RUNS_MAX)) return this.note(addresses[0]!, "runsFull");
    // The owner may have built on it since.
    const broken = this.problems(roomId, plan).some((p) => p.code === "badTile" || p.code === "badPlatform");
    if (broken) return fail(addresses);

    const course = rollCourse(plan);
    const spawns = course.parts.filter((p) => p.kind === "spawn");
    const own = course.mode === "teams" ? teamsOf(course) : [0];
    const teams = own.length ? own : [1];
    const sides = course.mode === "race" ? [] : teams.map(newSide);
    const members = new Map<string, Member>();
    const used = new Map<number, number>();
    const refused: string[] = [];
    for (const address of addresses) {
      const from = this.host.tile(roomId, address);
      if (!from || this.host.busy(roomId, address)) {
        refused.push(address);
        continue;
      }
      const side = course.mode === "race" ? newSide(0) : sides[members.size % sides.length]!;
      const starts = spawns.filter((p) => course.mode !== "teams" || p.team === side.team || p.team === 0);
      const n = used.get(side.team) ?? 0;
      const spot = starts.map((_, i) => starts[(n + i) % starts.length]!).find((p) => this.host.allowed(roomId, address, p.x, p.z));
      if (!spot) {
        refused.push(address);
        continue;
      }
      used.set(side.team, n + 1);
      if (course.mode === "race") sides.push(side);
      const start = { x: spot.x, z: spot.z };
      members.set(address, {
        address, side, start, from: cameFrom ?? from, tile: start, prev: start, doneMs: null, ride: null, away: null, movedAt: now, noteAt: 0, arrived: [],
      });
    }
    fail(refused);
    if (!members.size) return;
    if (!test && members.size < course.minPlayers) return fail([...members.keys()]);

    const at = new Map<string, CoursePart>();
    const walls = new Set<string>();
    for (const p of course.parts) if (p.kind === "wall") for (const t of wallTiles(p)) at.set(key(t), p) && walls.add(key(t));
    // A part in a wall makes a hole in it.
    for (const p of course.parts) for (const t of partTiles(p)) walls.delete(key(t)) && at.delete(key(t));
    for (const p of course.parts) if (p.kind !== "platform" && p.kind !== "wall") at.set(key(p), p);
    const run: Run = {
      id: this.nextId++, roomId, test, version, plan, course, at, walls, phase: "ready",
      startsAt: now + READY_MS, endsAt: now + READY_MS + course.seconds * 1000, overAt: 0,
      members, sides: sides.filter((s) => [...members.values()].some((m) => m.side === s)),
      shared: new Set(), trips: new Map(), drops: new Map(), results: null, started: new Map(), dirty: false, sentAt: now,
    };
    for (const m of members.values()) {
      const names = run.started.get(m.side);
      if (names) names.push(m.address);
      else run.started.set(m.side, [m.address]);
      this.runOf.set(m.address, run);
      this.host.put(roomId, m.address, m.start.x, m.start.z);
    }
    this.runs.set(run.id, run);
    if (!test) keepGoing("experience count", () => this.store.addPlay(roomId));
    for (const m of members.values()) this.sendRun(run, m, true);
    this.tellLobby(roomId);
  }

  /** Take a player out. `quiet`: they go straight into another run. */
  private drop(run: Run, address: string, quiet = false): void {
    const m = run.members.get(address);
    if (!m) return;
    if (!quiet && m.away === null) this.home(run, m);
    run.members.delete(address);
    if (this.runOf.get(address) === run) this.runOf.delete(address);
    run.dirty = true;
    if (!quiet) this.host.send(address, { type: "courses", kind: "run", roomId: run.roomId, run: null });
    if (!run.members.size) {
      this.runs.delete(run.id);
      this.tellLobby(run.roomId);
    }
  }

  /** Nobody is left where a platform took them: without a way back on foot they go back to where they were. */
  private home(run: Run, m: Member): void {
    const at = this.host.tile(run.roomId, m.address);
    if (!at) return;
    if (!m.ride && this.host.canWalk(run.roomId, m.address, m.from.x, m.from.z)) return;
    m.ride = null;
    this.host.put(run.roomId, m.address, m.from.x, m.from.z);
  }

  /** To the last checkpoint, or the start. */
  private putBack(run: Run, m: Member): void {
    this.place(run, m, m.side.back ?? m.start);
  }

  private place(run: Run, m: Member, to: Tile): void {
    m.tile = m.prev = { x: to.x, z: to.z };
    m.ride = null;
    m.arrived = [];
    m.movedAt = this.host.now();
    this.host.put(run.roomId, m.address, to.x, to.z);
  }

  tick(now: number): void {
    for (const [roomId, lobby] of this.lobbies) {
      if (now < lobby.startsAt) continue;
      const live = this.store.get(roomId).live;
      if (live && lobby.members.size >= live.minPlayers) this.startLobby(roomId, lobby);
      else if (now - lobby.openedAt >= LOBBY_MAX_MS) {
        for (const a of lobby.members) this.note(a, "gone");
        this.closeLobby(roomId);
      }
    }
    for (const run of this.runs.values()) this.tickRun(run, now);
  }

  private tickRun(run: Run, now: number): void {
    if (run.phase === "over") {
      // Whoever is still on a platform gets to the other side.
      for (const m of run.members.values()) if (m.ride && m.away === null) this.follow(run, m, now);
      if (now >= run.overAt) for (const a of [...run.members.keys()]) this.drop(run, a);
      else this.flush(run, now);
      return;
    }
    for (const m of [...run.members.values()]) {
      if (m.away !== null) {
        if (now - m.away >= AWAY_MS) this.drop(run, m.address);
      } else if (!this.host.tile(run.roomId, m.address)) this.drop(run, m.address);
    }
    if (!this.runs.has(run.id)) return;
    if (run.phase === "ready") {
      if (now >= run.startsAt) {
        run.phase = "go";
        for (const m of run.members.values()) m.movedAt = now;
        run.dirty = true;
      }
      return this.flush(run, now);
    }

    for (const m of run.members.values()) if (m.away === null) this.follow(run, m, now);
    this.platforms(run, now);
    this.fallingTiles(run, now);
    for (const s of run.sides) this.keys(run, s, now);
    // The finish can open while somebody is standing on it.
    for (const m of run.members.values()) {
      if (m.doneMs === null && m.away === null && !m.ride && run.at.get(key(m.tile))?.kind === "finish") this.enter(run, m, now);
    }
    for (const m of [...run.members.values()]) {
      const holding = run.at.get(key(m.tile))?.kind === "plate";
      if (m.away === null && m.doneMs === null && !holding && !run.test && now - m.movedAt >= IDLE_MS) {
        this.note(m.address, "idle");
        this.drop(run, m.address);
      }
    }
    if (this.runs.has(run.id)) {
      this.finishSides(run, now);
      this.flush(run, now);
    }
  }

  /** Everything a player stepped on since the last tick, in order. */
  private follow(run: Run, m: Member, now: number): void {
    const at = this.host.tile(run.roomId, m.address);
    if (!at) return;
    if (m.ride) {
      m.arrived = [];
      if (!same(at, m.ride.to) && now < m.ride.until) return;
      const to = m.ride.to;
      m.ride = null;
      m.movedAt = now;
      run.dirty = true;
      if (!same(at, to)) this.place(run, m, to);
      else m.tile = m.prev = to;
      return;
    }
    const path = m.arrived;
    m.arrived = [];
    path.push(at);
    for (const t of path) {
      if (same(t, m.tile)) continue;
      m.movedAt = now;
      // Players walk one tile at a time. Anything further came from a teleporter, or from joining the room again.
      if (Math.abs(t.x - m.tile.x) + Math.abs(t.z - m.tile.z) > 3) {
        if (m.doneMs === null) {
          this.note(m.address, "back");
          this.putBack(run, m);
        } else m.tile = m.prev = { x: t.x, z: t.z };
        return;
      }
      m.prev = m.tile;
      m.tile = { x: t.x, z: t.z };
      if (run.at.get(key(m.prev))?.kind === "plate" || run.at.get(key(t))?.kind === "plate") run.dirty = true;
      if (m.doneMs === null && !this.enter(run, m, now)) return;
    }
  }

  /** A player steps on a tile. False when it threw them back. */
  private enter(run: Run, m: Member, now: number): boolean {
    const p = run.at.get(key(m.tile));
    const s = m.side;
    if (!p) return true;
    switch (p.kind) {
      case "gate":
        if (meets(p.needs, s.on, s.score)) return true;
        this.noteSometimes(m, now, "gate");
        this.place(run, m, m.prev);
        return false;
      case "wall":
        this.place(run, m, m.prev);
        return false;
      case "coin": {
        const taken = p.shared ? run.shared : s.coins;
        if (taken.has(p.id)) return true;
        taken.add(p.id);
        s.score += p.points;
        run.dirty = true;
        return true;
      }
      case "drop":
        if (this.fell(run, p, now)) {
          this.fallDown(run, m);
          return false;
        }
        if (!run.drops.has(p.id)) {
          run.drops.set(p.id, now);
          run.dirty = true;
        }
        return true;
      case "switch":
        if (!s.switches.has(p.id)) s.switches.add(p.id);
        else if (p.flip) s.switches.delete(p.id);
        run.dirty = true;
        return true;
      case "checkpoint":
        if (p.n === s.step + 1) {
          s.step = p.n;
          s.back = { x: p.x, z: p.z };
          run.dirty = true;
        } else if (p.n > s.step) this.noteSometimes(m, now, "order", s.step + 1);
        return true;
      case "finish":
        if (this.stepsLeft(run, s)) this.noteSometimes(m, now, "order", s.step + 1);
        else if (!meets(p.needs, s.on, s.score)) this.noteSometimes(m, now, "finishNeeds");
        else {
          m.doneMs = now - run.startsAt;
          run.dirty = true;
        }
        return true;
      default:
        return true;
    }
  }

  private fell(run: Run, p: PartOf<"drop">, now: number): boolean {
    const since = run.drops.get(p.id);
    return since !== undefined && dropAt(p, now - since) === "gone";
  }

  private fallDown(run: Run, m: Member): void {
    this.note(m.address, "fell");
    this.putBack(run, m);
    run.dirty = true;
  }

  private fallingTiles(run: Run, now: number): void {
    for (const p of run.course.parts) {
      const since = p.kind === "drop" ? run.drops.get(p.id) : undefined;
      if (p.kind !== "drop" || since === undefined) continue;
      const how = dropAt(p, now - since);
      if (how === "shakes") continue;
      for (const m of run.members.values()) if (m.away === null && m.doneMs === null && !m.ride && same(m.tile, p)) this.fallDown(run, m);
      if (how === "back") {
        run.drops.delete(p.id);
        run.dirty = true;
      }
    }
  }

  private stepsLeft(run: Run, s: Side): number {
    let last = 0;
    for (const p of run.course.parts) if (p.kind === "checkpoint" && p.n > last) last = p.n;
    return last - s.step;
  }

  private platforms(run: Run, now: number): void {
    for (const p of run.course.parts) {
      if (p.kind !== "platform") continue;
      const { trip, docked, sinceLeft } = platformAt(p, now - run.startsAt);
      if (docked !== null || run.trips.get(p.id) === trip) continue;
      run.trips.set(p.id, trip);
      // After a stall of the server it is too far away to still jump on.
      if (sinceLeft > 400) continue;
      const [home, far] = partTiles(p) as [Tile, Tile];
      const [from, to] = trip % 2 === 0 ? [home, far] : [far, home];
      for (const m of run.members.values()) {
        if (m.away !== null || m.ride || m.doneMs !== null || !same(m.tile, from)) continue;
        if (!this.canRide(run, m, p, to)) {
          this.note(m.address, "cannotStart");
          continue;
        }
        const ms = (Math.abs(p.dx + p.dz) / p.speed) * 1000;
        m.ride = { to, until: now + ms + 1000 };
        this.host.carry(run.roomId, m.address, to.x, to.z, p.speed);
        run.dirty = true;
      }
    }
  }

  /** The room may have changed under the run: a platform never goes through walls or past a gate. */
  private canRide(run: Run, m: Member, p: PartOf<"platform">, to: Tile): boolean {
    const n = Math.abs(p.dx + p.dz);
    for (let i = 0; i <= n; i++) {
      if (!this.host.clear(run.roomId, p.x + Math.sign(p.dx) * i, p.z + Math.sign(p.dz) * i)) return false;
    }
    return this.host.usable(run.roomId, to.x, to.z) && this.host.allowed(run.roomId, m.address, to.x, to.z);
  }

  /** Which plates, switches and timers are on for a player or team. */
  private keys(run: Run, s: Side, now: number): void {
    const mates = [...run.members.values()].filter((m) => m.side === s && m.away === null);
    const isOn = (p: CoursePart): boolean => {
      if (p.kind === "switch") return s.switches.has(p.id);
      if (p.kind === "timer") return (now - run.startsAt) % ((p.on + p.off) * 1000) < p.on * 1000;
      if (p.kind !== "plate") return false;
      const there = mates.filter((m) => !m.ride && same(m.tile, p)).length;
      // People may leave on the way, so a plate never asks for more than are left.
      if (there > 0 && there >= Math.min(p.people, mates.length)) s.until.set(p.id, now + p.hold * 1000);
      return (s.until.get(p.id) ?? -1) >= now;
    };
    const on = new Set(run.course.parts.filter((p) => isKey(p) && isOn(p)).map((p) => p.id));
    if (on.size === s.on.size && [...on].every((id) => s.on.has(id))) return;
    s.on = on;
    run.dirty = true;
  }

  private finishSides(run: Run, now: number): void {
    const { course } = run;
    const members = [...run.members.values()];
    for (const s of run.sides) {
      if (s.finishedMs !== null) continue;
      const mine = members.filter((m) => m.side === s);
      const done = mine.filter((m) => m.doneMs !== null);
      if (done.length && (course.finishBy === "one" || done.length === mine.length)) {
        s.finishedMs = Math.max(...done.map((m) => m.doneMs!));
        run.dirty = true;
        if (course.win === "finish" && course.mode === "race") run.endsAt = Math.min(run.endsAt, now + LAST_CALL_MS);
      }
      if (course.win === "score" && course.target > 0 && s.score >= course.target) {
        s.finishedMs ??= now - run.startsAt;
        return this.end(run, now);
      }
    }
    const active = run.sides.filter((s) => members.some((m) => m.side === s));
    // With nothing left to collect there is nothing to wait for.
    const collected = course.win === "score"
      && course.parts.every((p) => p.kind !== "coin" || (p.shared ? run.shared.has(p.id) : active.every((s) => s.coins.has(p.id))));
    const allDone = collected || active.every((s) => s.finishedMs !== null);
    const teamWon = course.win === "finish" && course.mode === "teams" && active.some((s) => s.finishedMs !== null);
    if (allDone || teamWon || now >= run.endsAt) this.end(run, now);
  }

  private end(run: Run, now: number): void {
    const { course } = run;
    const byScore = course.win === "score";
    const ran = Math.min(now, run.endsAt) - run.startsAt;
    const rows = run.sides
      .map((side) => ({ side, ms: side.finishedMs ?? (byScore ? ran : null) }))
      .sort((a, b) => (byScore ? b.side.score - a.side.score : 0) || (a.ms ?? Infinity) - (b.ms ?? Infinity) || b.side.step - a.side.step || b.side.score - a.side.score);
    let place = 0;
    run.results = rows.map(({ side, ms }, i) => {
      const last = rows[i - 1];
      if (!last || last.ms !== ms || (byScore && last.side.score !== side.score) || ms === null) place = i + 1;
      const names = run.started.get(side)!.map((a) => this.host.name(a));
      return { side, row: { names, team: side.team, place, ms, score: side.score, me: false } };
    });
    run.phase = "over";
    run.overAt = now + OVER_MS;
    for (const m of run.members.values()) this.sendRun(run, m, false);
    // Only results on the course as it is now, and only from people who were there to the end.
    if (run.test || run.version !== this.store.get(run.roomId).version || !this.store.get(run.roomId).live) return;
    let kept = false;
    for (const { side, ms } of rows) {
      if (ms === null || (byScore && side.score === 0)) continue;
      for (const m of run.members.values()) {
        if (m.side !== side || m.address.startsWith("guest:")) continue;
        keepGoing("experience result", () => {
          kept = this.store.addResult(run.roomId, course.win, { wallet: compact(m.address), ms, score: side.score }, now) || kept;
        });
      }
    }
    if (kept) this.tellRoom(run.roomId);
  }

  /* ---------------- telling people ---------------- */

  private flush(run: Run, now: number): void {
    const since = now - run.sentAt;
    if (since < SEND_EVERY_MS || (!run.dirty && since < SYNC_EVERY_MS)) return;
    run.dirty = false;
    run.sentAt = now;
    for (const m of run.members.values()) this.sendRun(run, m, false);
  }

  private sendRun(run: Run, m: Member, withCourse: boolean): void {
    if (m.away !== null) return;
    const now = this.host.now();
    const s = m.side;
    const plates: Record<string, number> = {};
    for (const p of run.course.parts) {
      if (p.kind !== "plate") continue;
      const n = [...run.members.values()].filter((o) => o.side === s && o.away === null && same(o.tile, p)).length;
      if (n) plates[p.id] = n;
    }
    this.host.send(m.address, {
      type: "courses",
      kind: "run",
      roomId: run.roomId,
      ...(withCourse ? { course: run.course } : {}),
      run: {
        id: run.id, test: run.test, phase: run.phase,
        elapsedMs: now - run.startsAt, leftMs: Math.max(0, run.endsAt - Math.max(now, run.startsAt)),
        on: [...s.on], score: s.score, step: s.step, taken: [...s.coins, ...run.shared], plates,
        drops: Object.fromEntries([...run.drops].map(([id, at]) => [id, at - run.startsAt])),
        done: m.doneMs !== null, riding: !!m.ride, team: s.team,
        players: [...run.members.values()].map((o) => ({
          name: this.host.name(o.address), team: o.side.team, score: o.side.score, step: o.side.step, done: o.doneMs !== null, me: o === m,
        })),
        ...(run.results ? { results: run.results.map(({ side, row }) => ({ ...row, me: side === s })) } : {}),
      },
    });
  }

  private sendRoom(address: string, roomId: string, best = this.bestRows(roomId)): void {
    const c = this.store.get(roomId);
    const me = compact(address);
    const owner = this.host.owner(roomId) ?? "";
    this.host.send(address, {
      type: "courses", kind: "room", roomId, canEdit: this.canEdit(address, roomId), mine: me === compact(owner),
      course: c.live, version: c.version, by: this.host.name(owner), plays: c.plays,
      best: best.map(({ wallet, ...b }) => ({ ...b, me: wallet === me })),
    });
  }

  /** Where there is something to play: first where people are, then what was played most. */
  private list(): CourseListing[] {
    const open = this.host.publicRooms();
    return this.store.live()
      .flatMap(({ roomId, name }) => {
        const room = open.get(roomId);
        return room ? [{ roomId, name, room: room.name, people: room.people }] : [];
      })
      .sort((a, b) => b.people - a.people)
      .slice(0, LIST_MAX);
  }

  private bestRows(roomId: string): Array<{ wallet: string; name: string; ms: number; score: number }> {
    const { live } = this.store.get(roomId);
    return live ? this.store.best(roomId, live.win).map((b) => ({ ...b, name: this.host.name(b.wallet) })) : [];
  }

  private tellRoom(roomId: string): void {
    const best = this.bestRows(roomId);
    for (const a of this.people(roomId)) this.sendRoom(a, roomId, best);
  }

  private sendLobby(address: string, roomId: string): void {
    const lobby = this.lobbies.get(roomId);
    const live = this.store.get(roomId).live;
    this.host.send(address, {
      type: "courses", kind: "lobby", roomId, runs: this.runsIn(roomId),
      lobby: lobby && live
        ? {
            names: [...lobby.members].map((a) => this.host.name(a)), need: live.minPlayers, max: live.maxPlayers,
            startsInMs: Math.max(0, lobby.startsAt - this.host.now()), joined: lobby.members.has(address),
          }
        : null,
    });
  }

  private tellLobby(roomId: string): void {
    for (const a of this.people(roomId)) this.sendLobby(a, roomId);
  }

  private sendDraft(address: string, roomId: string): void {
    const c = this.store.get(roomId);
    this.host.send(address, {
      type: "courses", kind: "draft", roomId, course: c.draft, rev: c.rev, live: !!c.live,
      changed: !!c.live && JSON.stringify(c.live) !== JSON.stringify(c.draft), problems: this.problems(roomId, c.draft),
      doorOnly: this.host.doorOnly(roomId),
    });
  }

  private note(address: string, note: CourseNote, n?: number): void {
    this.host.send(address, { type: "courses", kind: "note", note, ...(n === undefined ? {} : { n }) });
  }

  private noteSometimes(m: Member, now: number, note: CourseNote, n?: number): void {
    if (now - m.noteAt < NOTE_EVERY_MS) return;
    m.noteAt = now;
    this.note(m.address, note, n);
  }

  /* ---------------- small things ---------------- */

  private people(roomId: string): string[] {
    return [...this.host.people(roomId)].filter((a) => this.host.open(a));
  }

  private canEdit(address: string, roomId: string): boolean {
    const owner = this.host.owner(roomId);
    return !!owner && (compact(address) === compact(owner) || this.host.isAdmin(address));
  }

  private problems(roomId: string, c: Course): CourseProblem[] {
    return courseProblems(c, (x, z) => this.host.usable(roomId, x, z), (x, z) => this.host.clear(roomId, x, z));
  }

  private runsIn(roomId: string): number {
    let n = 0;
    for (const r of this.runs.values()) if (r.roomId === roomId && r.phase !== "over") n++;
    return n;
  }

  private spend(address: string): boolean {
    const now = this.host.now();
    const b = this.budget.get(address) ?? { tokens: 12, at: now };
    b.tokens = Math.min(12, b.tokens + ((now - b.at) / 1000) * 4);
    b.at = now;
    this.budget.set(address, b);
    if (b.tokens < 1) {
      this.note(address, "slowDown");
      return false;
    }
    b.tokens -= 1;
    return true;
  }
}
