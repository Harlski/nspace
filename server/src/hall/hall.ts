/**
 * The Experience Hall: games that belong to the server. Players choose one from the menu or at its
 * doorway in the hall, alone or in a line with others. Every run gets a room of its own that is gone
 * afterwards, and everybody goes back to where they came from.
 * How it fits together, and how to add a game: docs/experience-hall.md.
 */
import { keepGoing } from "../connected/database.js";
import { HALL_GAMES, hallGame, type HallGameId, type HallGameInfo } from "./catalog.js";
import { colorCall } from "./colorCall.js";
import type { GameMaker, HallGame, Paint } from "./game.js";
import { EXPERIENCE_HALL_ROOM_ID, HALL_DOORWAYS, hallRunRoomId, hallWith, isHallRunRoomId, type HallLayout, type Tile } from "./rooms.js";
import { HallStore, type Standing } from "./store.js";
import type { HallCard, HallLive, HallMessage, HallMode, HallNote, HallRecorded, HallRow, HallRun } from "./wire.js";

export type { HallMessage } from "./wire.js";

const MAKERS: Record<HallGameId, GameMaker> = { "color-call": colorCall };

/** `y`: how high they stood, for whoever is on top of a block. */
export type HallSpot = Tile & { roomId: string; y?: number };

export type HallHost = {
  now(): number;
  /** Something nobody can guess, for layouts and rooms. */
  key(): string;
  /** The hall, or this game of it, is open to a player. */
  open(address: string, game?: HallGameId): boolean;
  /** This game has a doorway in the hall. */
  doorway(game: HallGameId): boolean;
  name(address: string): string;
  send(address: string, msg: HallMessage): void;
  /** Into the recording of a room, if there is one. */
  record(roomId: string, msg: HallRecorded): void;
  /** Where they play right now, or null when they are not connected. */
  where(address: string): HallSpot | null;
  /** In something they must not be taken out of. */
  busy(address: string): boolean;
  /** Everybody in a room who gets messages. */
  people(roomId: string): Iterable<string>;
  lay(roomId: string, layout: HallLayout): void;
  paint(roomId: string, tiles: readonly Paint[]): void;
  /** The run is over: nothing of the room stays. */
  clear(roomId: string): void;
  /** Move a player to a room, or on a tile of the one they are in. */
  bring(address: string, to: HallSpot): void;
  /** Back to where they came from, or to the Hub when they cannot go there any more. `door`: out of this banner. */
  back(address: string, to: HallSpot | null, door?: string): void;
  /** They jumped into a banner, and do not get in after all. */
  bounceBack(address: string, door: string): void;
  /** Who is in a game, or how far somebody has got in it, is not what it was. */
  boardChanged(game: HallGameId): void;
  /** Somebody has just got points. */
  scored(address: string, game: HallGameId): void;
  put(roomId: string, address: string, at: Tile): void;
  log(address: string, event: string, data: Record<string, unknown>): void;
};

const LINE_MS = 20_000;
/** At the latest after this it starts, also for people who do not see the room yet. */
const GATHER_MS = 8_000;
const READY_MS = 4_000;
/** They know the room already. */
const AGAIN_MS = 2_500;
const OVER_MS = 60_000;
/** For somebody who looks at the ways to play and does nothing. */
const CHOOSE_MS = 180_000;
/** The room sees them jump into a banner before they are gone. The same as `GAMES_LIMITS.leapMs`. */
const LEAP_MS = 1_000;
/** How long a lost connection keeps its place. */
const AWAY_MS = 10_000;
/** Where somebody came from is known this long after the connection was lost. */
const ORIGIN_MS = 30 * 60_000;
const RUNS_MAX = 60;
const SEND_EVERY_MS = 100;
const SYNC_EVERY_MS = 3_000;
const LIVE_EVERY_MS = 1_000;
export const HALL_MESSAGE_MAX_BYTES = 1024;

const DAY_MS = 86_400_000;
const utcDay = (now: number): string => new Date(now).toISOString().slice(0, 10);
const compact = (a: string): string => a.replace(/\s+/g, "").toUpperCase();
const isMode = (m: unknown): m is HallMode => m === "alone" || m === "daily" || m === "together";

type Member = {
  address: string;
  ready: boolean;
  away: number | null;
};
type Run = {
  id: number;
  info: HallGameInfo;
  mode: HallMode;
  day: string;
  roomId: string;
  game: HallGame;
  phase: HallRun["phase"];
  phaseEndsAt: number;
  members: Map<string, Member>;
  /** Also of people who left since. */
  names: Map<string, string>;
  /** What the results say to each player. */
  ends: Map<string, { record: boolean; standing: Standing }>;
  /** Points that the banners know of. */
  points: Map<string, number>;
  told: number;
  sentAt: number;
};
/** In the air in front of a banner. */
type Leaping = { info: HallGameInfo; door: string; from: string; at: number };
/** Who is in a game now, for its banner, and the most points anybody got alone. */
export type HallBoard = { people: Array<{ address: string; name: string }>; best: { address: string; name: string; points: number } | null };
type Line = {
  info: HallGameInfo;
  members: Map<string, { away: number | null }>;
  startsAt: number | null;
  /** Who was told about it, and what. */
  told: Set<string>;
  said: string;
};

export class ExperienceHall {
  private readonly runs = new Map<string, Run>();
  private readonly runOf = new Map<string, Run>();
  private readonly lines = new Map<HallGameId, Line>();
  private readonly lineOf = new Map<string, Line>();
  /** Where players go back to. */
  private readonly origins = new Map<string, { spot: HallSpot; at: number; door?: string }>();
  private readonly leaping = new Map<string, Leaping>();
  private readonly boards = new Map<HallGameId, string>();
  /** Read again after a result. */
  private readonly tops = new Map<HallGameId, HallBoard["best"]>();
  /** People with the window open. Those in the hall are told anyway. */
  private readonly looking = new Set<string>();
  private readonly budget = new Map<string, { tokens: number; at: number }>();
  private nextId = 1;
  private liveAt = 0;
  private liveSaid = "";
  /** Games with a doorway, as the hall is laid now. */
  private doorways: string | null = null;

  constructor(private readonly host: HallHost, private readonly store = new HallStore()) {}

  /* ---------------- from the room ---------------- */

  /** In a run, so other games have to wait. */
  isPlaying(address: string): boolean {
    const run = this.runOf.get(address);
    return this.leaping.has(address) || (!!run && !idle(run));
  }

  /** In a run, looking at its results, or on the way in. */
  inRun(address: string): boolean {
    return this.runOf.has(address) || this.leaping.has(address);
  }

  /** Walking has to wait. */
  holds(address: string): boolean {
    if (this.leaping.has(address)) return true;
    const run = this.runOf.get(address);
    if (!run || run.phase === "over") return false;
    return run.phase === "gather" || run.phase === "choose" || this.safely("standing still", run, false, () => run.game.holds(address));
  }

  walked(address: string, tiles: readonly Tile[]): void {
    const run = this.runOf.get(address);
    if (run && tiles.length) this.safely("walking", run, undefined, () => run.game.walked(address, tiles, this.host.now()));
  }

  arrive(address: string, roomId: string): void {
    this.safely("arriving", this.runOf.get(address), undefined, () => this.arrived(address, roomId));
  }

  private arrived(address: string, roomId: string): void {
    const run = this.runOf.get(address);
    if (run && run.roomId !== roomId) this.depart(address);
    if (this.leaping.get(address)?.from !== roomId) this.leaping.delete(address);
    // A client that arrives somewhere has forgotten the line.
    for (const line of this.lines.values()) line.told.delete(address);
    if (!this.host.open(address)) return;
    const waiting = this.lineOf.get(address)?.members.get(address);
    if (waiting) waiting.away = null;
    const m = run?.roomId === roomId ? run.members.get(address) : undefined;
    if (run && m) {
      m.away = null;
      if (run.phase === "choose") this.showWays(run, address);
      this.sendRun(run, address);
      return;
    }
    if (roomId === EXPERIENCE_HALL_ROOM_ID) this.sendGames(address);
    this.tellLines();
  }

  /** Went to another room by themselves. */
  depart(address: string): void {
    this.leaping.delete(address);
    const run = this.runOf.get(address);
    if (!run) return;
    this.drop(run, address);
    this.origins.delete(address);
    this.host.send(address, { type: "hall", kind: "run", run: null });
  }

  disconnect(address: string): void {
    this.budget.delete(address);
    this.looking.delete(address);
    this.leaping.delete(address);
    const now = this.host.now();
    for (const line of this.lines.values()) line.told.delete(address);
    const waiting = this.lineOf.get(address)?.members.get(address);
    if (waiting) waiting.away = now;
    const m = this.runOf.get(address)?.members.get(address);
    if (m) m.away = now;
  }

  /** For somebody who connects again to a run: into it, or back to where they were before. */
  comeBack(address: string, roomId: string): HallSpot | null {
    if (!isHallRunRoomId(roomId)) return null;
    const run = this.runOf.get(address);
    const into = run?.roomId === roomId ? this.safely("coming back", run, null, () => run.game.spot(address)) : null;
    return into ? { roomId, ...into } : (this.origins.get(address)?.spot ?? null);
  }

  /** A switch was changed (`connected/access.ts`). Whoever lost something by it goes back. */
  accessChanged(): void {
    for (const [address, line] of [...this.lineOf]) if (!this.host.open(address, line.info.id)) this.leaveLine(address);
    for (const [address, run] of [...this.runOf]) {
      if (this.host.open(address, run.info.id)) continue;
      const note = this.host.open(address) ? "gameClosed" : "closed";
      this.safely("closing", run, undefined, () => this.sendHome(run, address, note));
    }
    for (const address of [...this.host.people(EXPERIENCE_HALL_ROOM_ID)]) if (!this.host.open(address)) this.host.back(address, null);
    if (this.doorways !== null) this.layHall();
    for (const address of this.looking) if (this.host.open(address)) this.sendGames(address);
  }

  /** Puts the hall itself in place, with a doorway for every game that has one now. */
  layHall(): void {
    const games = new Set(HALL_GAMES.flatMap((g) => (this.host.doorway(g.id) ? [g.id] : [])));
    const doorways = [...games].join(" ");
    if (doorways === this.doorways) return;
    this.doorways = doorways;
    // Nobody stays in what becomes a wall.
    for (const address of [...this.host.people(EXPERIENCE_HALL_ROOM_ID)]) {
      const at = this.host.where(address);
      const door = at && HALL_DOORWAYS.find((d) => !games.has(d.game) && d.at.x === at.x && d.at.z === at.z);
      if (door) this.host.put(EXPERIENCE_HALL_ROOM_ID, address, door.front);
    }
    this.host.lay(EXPERIENCE_HALL_ROOM_ID, hallWith(games));
  }

  message(address: string, msg: Record<string, unknown>): void {
    if (!this.host.open(address) || address.startsWith("guest:")) return;
    // Costs nothing and must not get lost: others wait for it.
    if (msg.op === "ready") return this.seen(address);
    // Nobody is kept in a game because they pressed too often.
    if (msg.op !== "leave" && !this.spend(address)) return;
    const run = msg.op === "play" || msg.op === "leave" || msg.op === "choose" ? this.runOf.get(address) : undefined;
    this.safely(`"${String(msg.op)}"`, run, undefined, () => this.asked(address, msg));
  }

  private asked(address: string, msg: Record<string, unknown>): void {
    const known = hallGame(msg.game);
    const info = known && this.host.open(address, known.id) ? known : null;
    switch (msg.op) {
      case "look":
        this.looking.add(address);
        return this.sendGames(address);
      case "away":
        this.looking.delete(address);
        return;
      case "boards":
        if (info) this.sendBoards(address, info.id);
        return;
      case "play":
        if (info && isMode(msg.mode)) this.play(address, info, msg.mode);
        else if (known) this.note(address, "gameClosed");
        return;
      case "choose": return this.chooseAgain(address);
      case "leaveLine": return this.leaveLine(address);
      case "leave": {
        const run = this.runOf.get(address);
        if (run) this.sendHome(run, address);
        return;
      }
    }
  }

  tick(now: number): void {
    for (const line of [...this.lines.values()]) this.safely("the line", undefined, undefined, () => this.tickLine(line, now));
    for (const [address, l] of [...this.leaping]) if (now >= l.at) this.safely("through a banner", undefined, undefined, () => this.landIn(address, l));
    for (const run of [...this.runs.values()]) this.safely("the run", run, undefined, () => this.tickRun(run, now));
    if (now - this.liveAt < LIVE_EVERY_MS) return;
    this.liveAt = now;
    this.safely("telling who plays", undefined, undefined, () => {
      this.tellLines();
      this.tellLive();
      this.tellBoards();
    });
    for (const [address, o] of this.origins) {
      if (now - o.at > ORIGIN_MS && !this.runOf.has(address)) this.origins.delete(address);
    }
  }

  /**
   * An error in a game must never stop the game server, which everything else runs on as well. It ends
   * the run it happened in: everybody goes back, and nothing of it counts.
   */
  private safely<T>(what: string, run: Run | undefined, otherwise: T, work: () => T): T {
    try {
      return work();
    } catch (error) {
      console.error(`[hall] ${run ? `${run.info.id}: ` : ""}${what} failed`, error);
      if (run) this.fail(run);
      return otherwise;
    }
  }

  private fail(run: Run): void {
    // From here on the game is not asked anything any more.
    run.phase = "over";
    for (const address of [...run.members.keys()]) {
      this.safely("the way back", undefined, undefined, () => this.sendHome(run, address, "failed"));
      if (this.runOf.get(address) === run) this.runOf.delete(address);
    }
    if (!this.runs.delete(run.roomId)) return;
    this.safely("clearing up", undefined, undefined, () => this.host.clear(run.roomId));
  }

  /** For the doorway of a game: who plays and who waits. */
  live(): HallLive[] {
    const now = this.host.now();
    return HALL_GAMES.map(({ id }) => {
      const line = this.lines.get(id);
      let playing = 0;
      for (const r of this.runs.values()) if (r.info.id === id && !idle(r)) playing += r.members.size;
      return {
        id, playing, waiting: line ? this.present(line).length : 0,
        startsInMs: line?.startsAt ? Math.max(0, line.startsAt - now) : null,
      };
    });
  }

  /* ---------------- through a banner ---------------- */

  /** What the banner of a game shows. */
  board({ id }: HallGameInfo): HallBoard {
    const people: HallBoard["people"] = [];
    for (const r of this.runs.values()) {
      if (r.info.id !== id) continue;
      for (const m of r.members.values()) if (m.away === null) people.push({ address: m.address, name: r.names.get(m.address) ?? "" });
    }
    if (!this.tops.has(id)) {
      const [top] = this.store.bestTop(id, 1);
      this.tops.set(id, top ? { address: top.wallet, name: this.host.name(top.wallet), points: top.points } : null);
    }
    return { people, best: this.tops.get(id)! };
  }

  private tellBoards(): void {
    for (const info of HALL_GAMES) {
      const said = JSON.stringify(this.board(info));
      if (this.boards.get(info.id) === said) continue;
      this.boards.set(info.id, said);
      this.host.boardChanged(info.id);
    }
  }

  /** Somebody jumps into the banner of a game. The room sees that for a moment, and then they stand on its floor. */
  enter(address: string, info: HallGameInfo, door: string): "off" | "busy" | null {
    const from = this.host.where(address);
    if (!from || address.startsWith("guest:") || !this.host.open(address, info.id)) return "off";
    if (this.inRun(address) || this.host.busy(address) || this.runs.size >= RUNS_MAX) return "busy";
    this.leaping.set(address, { info, door, from: from.roomId, at: this.host.now() + LEAP_MS });
    return null;
  }

  private landIn(address: string, { info, door }: Leaping): void {
    this.leaping.delete(address);
    const open = this.host.open(address, info.id);
    const run = open && !this.host.busy(address) ? this.start(info, "alone", [address], door) : null;
    if (run) return;
    this.host.bounceBack(address, door);
    // Why a game could not start has been said already.
    if (!open) this.note(address, "gameClosed");
  }

  /** What stands on each way to play it. */
  private showWays(run: Run, address: string): void {
    this.sendGames(address);
    this.sendBoards(address, run.info.id);
  }

  /** From the results back to the ways to play it, for whoever came through a banner. */
  private chooseAgain(address: string): void {
    const run = this.runOf.get(address);
    const door = this.origins.get(address)?.door;
    if (!run || run.phase !== "over" || !door) return;
    // Others may still look at the results in this room.
    if (run.mode === "together") return void this.start(run.info, "alone", [address], door);
    this.fresh(run, "alone", address);
    this.to(run, "choose", this.host.now() + CHOOSE_MS);
    this.showWays(run, address);
  }

  /* ---------------- choosing and waiting ---------------- */

  private play(address: string, info: HallGameInfo, mode: HallMode): void {
    if (this.isPlaying(address) || this.host.busy(address)) return this.note(address, "busy");
    if (mode === "together") return this.joinLine(address, info);
    const day = utcDay(this.host.now());
    if (mode === "daily" && this.store.playedDaily(info.id, day, compact(address))) return this.note(address, "dailyDone");
    this.leaveLine(address);
    const last = this.runOf.get(address);
    if (last && last.info === info && last.mode !== "together") this.again(last, mode, address);
    else this.start(info, mode, [address]);
  }

  private joinLine(address: string, info: HallGameInfo): void {
    const at = this.lineOf.get(address);
    if (at?.info === info) return;
    if (at) this.leaveLine(address);
    let line = this.lines.get(info.id);
    if (!line) this.lines.set(info.id, (line = { info, members: new Map(), startsAt: null, told: new Set(), said: "" }));
    line.members.set(address, { away: null });
    this.lineOf.set(address, line);
    this.host.log(address, "line", { game: info.id, waiting: line.members.size });
    this.tickLine(line, this.host.now());
    this.tellLines();
    this.tellLive();
  }

  private leaveLine(address: string): void {
    const line = this.lineOf.get(address);
    if (!line) return;
    line.members.delete(address);
    this.lineOf.delete(address);
    this.tickLine(line, this.host.now());
    this.tellLines();
    this.tellLive();
  }

  private present(line: Line): string[] {
    return [...line.members].flatMap(([address, m]) => (m.away === null ? [address] : []));
  }

  /** Starts when it is full, or a while after there are enough. */
  private tickLine(line: Line, now: number): void {
    for (const [address, m] of [...line.members]) {
      if (m.away === null || now - m.away < AWAY_MS) continue;
      line.members.delete(address);
      this.lineOf.delete(address);
    }
    const here = this.present(line);
    if (here.length < line.info.min) line.startsAt = null;
    else line.startsAt ??= now + LINE_MS;
    if (line.startsAt === null || (here.length < line.info.max && now < line.startsAt)) return;
    // Somebody may have started something else while they were waiting.
    const free = here.filter((a) => {
      if (!this.host.busy(a) && !this.isPlaying(a)) return true;
      line.members.delete(a);
      this.lineOf.delete(a);
      this.note(a, "missed");
      return false;
    });
    line.startsAt = null;
    if (free.length < line.info.min) return;
    const going = free.slice(0, line.info.max);
    for (const a of going) {
      line.members.delete(a);
      this.lineOf.delete(a);
    }
    this.start(line.info, "together", going);
  }

  /** The line, for everybody in it and for whoever is in a room with one of them. */
  private tellLines(): void {
    for (const line of this.lines.values()) {
      const here = this.present(line);
      const rooms = new Set(here.flatMap((a) => this.host.where(a)?.roomId ?? []));
      const audience = new Set(here);
      // Also among the results of a run, where somebody wants to go again.
      for (const roomId of rooms) {
        for (const a of this.host.people(roomId)) if (this.host.open(a, line.info.id) && !a.startsWith("guest:") && !this.lineOf.has(a)) audience.add(a);
      }
      for (const a of line.told) {
        if (!audience.has(a) && !this.lineOf.has(a)) this.host.send(a, { type: "hall", kind: "line", line: null });
      }
      const names = here.map((a) => this.host.name(a));
      const said = JSON.stringify([names, line.startsAt]);
      const news = [...audience].filter((a) => said !== line.said || !line.told.has(a));
      line.told = audience;
      line.said = said;
      if (!news.length) continue;
      const startsInMs = line.startsAt === null ? null : Math.max(0, line.startsAt - this.host.now());
      for (const a of news) {
        this.host.send(a, {
          type: "hall", kind: "line",
          line: { game: line.info.id, names, min: line.info.min, max: line.info.max, startsInMs, joined: line.members.has(a) },
        });
      }
    }
  }

  private tellLive(): void {
    const games = this.live();
    // The clock of a line runs on by itself.
    const said = JSON.stringify(games.map((g) => [g.id, g.waiting, g.playing, g.startsInMs !== null]));
    if (said === this.liveSaid) return;
    this.liveSaid = said;
    const choosing = [...this.runs.values()].flatMap((r) => (r.phase === "choose" ? [...r.members.keys()] : []));
    for (const a of new Set([...this.looking, ...choosing, ...this.host.people(EXPERIENCE_HALL_ROOM_ID)])) {
      if (this.host.open(a)) this.host.send(a, { type: "hall", kind: "live", games: games.filter((g) => this.host.open(a, g.id)) });
    }
  }

  /* ---------------- runs ---------------- */

  /** `door`: through this banner, so they have yet to choose how to play. */
  private start(info: HallGameInfo, mode: HallMode, players: string[], door?: string): Run | null {
    if (this.runs.size >= RUNS_MAX) {
      for (const a of players) this.note(a, "busy");
      return null;
    }
    const now = this.host.now();
    const roomId = hallRunRoomId(this.host.key());
    const day = utcDay(now);
    const game = this.safely(`starting ${info.id}`, undefined, null, () => this.game(info, mode, day, roomId, players));
    if (!game) {
      for (const a of players) this.note(a, "failed");
      return null;
    }
    const run: Run = {
      id: this.nextId++, info, mode, day, roomId, phase: door ? "choose" : "gather", phaseEndsAt: now + (door ? CHOOSE_MS : GATHER_MS), game,
      members: new Map(players.map((address) => [address, { address, ready: false, away: null }])),
      names: new Map(players.map((address) => [address, this.host.name(address)])),
      ends: new Map(), points: new Map(), told: 0, sentAt: now,
    };
    this.runs.set(roomId, run);
    this.safely("going in", run, undefined, () => this.goIn(run, players, now, door));
    this.tellLive();
    return run;
  }

  private goIn(run: Run, players: readonly string[], now: number, door?: string): void {
    const { info, mode, roomId } = run;
    this.host.lay(roomId, MAKERS[info.id].layout());
    for (const address of players) {
      this.looking.delete(address);
      const before = this.runOf.get(address);
      // From one run into the next, they still go back to where they first came from.
      if (before) this.drop(before, address);
      else {
        const from = this.host.where(address);
        if (from) this.origins.set(address, { spot: outOfDoorway(from), at: now, ...(door ? { door } : {}) });
      }
      this.runOf.set(address, run);
      if (door) this.showWays(run, address);
      this.host.bring(address, { roomId, ...run.game.spot(address) });
      if (door && !before) this.host.log(address, "banner", { game: info.id });
      else if (!door) this.host.log(address, "start", { game: info.id, mode, players: players.length });
    }
  }

  /** Another run in the same room. */
  private again(run: Run, mode: HallMode, address: string): void {
    const first = run.phase === "choose";
    this.fresh(run, mode, address);
    this.to(run, "ready", this.host.now() + (first ? READY_MS : AGAIN_MS));
    this.host.log(address, "start", { game: run.info.id, mode, players: 1 });
    this.tellLive();
  }

  /** The whole floor again, and nobody has done anything yet. */
  private fresh(run: Run, mode: HallMode, address: string): void {
    run.id = this.nextId++;
    run.mode = mode;
    run.day = utcDay(this.host.now());
    run.ends.clear();
    run.points.clear();
    this.host.paint(run.roomId, MAKERS[run.info.id].layout().floor);
    run.game = this.game(run.info, mode, run.day, run.roomId, [address]);
    this.host.put(run.roomId, address, run.game.spot(address));
  }

  private game(info: HallGameInfo, mode: HallMode, day: string, roomId: string, players: readonly string[]): HallGame {
    return MAKERS[info.id].create({
      seed: mode === "daily" ? `${info.id}:${this.store.daySeed(day, this.host.key())}` : this.host.key(),
      together: mode === "together",
      players,
      host: {
        paint: (tiles) => this.host.paint(roomId, tiles),
        put: (address, at) => this.host.put(roomId, address, at),
        tile: (address) => {
          const at = this.host.where(address);
          return at?.roomId === roomId ? { x: at.x, z: at.z } : null;
        },
      },
    });
  }

  /** Their screen shows the room now. */
  private seen(address: string): void {
    const m = this.runOf.get(address)?.members.get(address);
    if (m) m.ready = true;
  }

  private tickRun(run: Run, now: number): void {
    for (const m of [...run.members.values()]) {
      if (m.away !== null && now - m.away >= AWAY_MS) this.drop(run, m.address);
    }
    if (!run.members.size) {
      this.runs.delete(run.roomId);
      this.host.clear(run.roomId);
      return;
    }
    switch (run.phase) {
      case "choose":
        // Whoever waits for others does do something.
        if ([...run.members.keys()].some((a) => this.lineOf.has(a))) run.phaseEndsAt = now + CHOOSE_MS;
        if (now >= run.phaseEndsAt) for (const address of [...run.members.keys()]) this.sendHome(run, address);
        break;
      case "gather":
        if (now < run.phaseEndsAt && [...run.members.values()].some((m) => !m.ready)) break;
        this.to(run, "ready", now + READY_MS);
        break;
      case "ready":
        if (now < run.phaseEndsAt) break;
        run.phase = "go";
        run.phaseEndsAt = 0;
        run.game.go(now);
        break;
      case "go":
        run.game.tick(now);
        break;
      case "over":
        if (now >= run.phaseEndsAt) for (const address of [...run.members.keys()]) this.sendHome(run, address);
        break;
    }
    if (run.phase === "go" && run.game.over) this.finish(run, now);
    this.flush(run, now);
  }

  private to(run: Run, phase: Run["phase"], endsAt: number): void {
    run.phase = phase;
    run.phaseEndsAt = endsAt;
    run.told = -1;
  }

  private finish(run: Run, now: number): void {
    const { info } = run;
    const { results } = run.game.over!;
    this.to(run, "over", now + OVER_MS);
    this.tops.delete(info.id);
    for (const r of results) {
      const wallet = compact(r.address);
      const end = { record: false, standing: null as Standing };
      run.ends.set(r.address, end);
      keepGoing("result of the Experience Hall", () => {
        if (run.mode === "together") {
          this.store.addGame(info.id, wallet, r.place === 1, now);
          end.standing = this.store.winsOf(info.id, wallet);
        } else if (run.mode === "daily") {
          this.store.addDaily(info.id, run.day, wallet, r.points, now);
          end.standing = this.store.dailyOf(info.id, run.day, wallet);
        } else {
          end.record = this.store.addBest(info.id, wallet, r.points, now);
          end.standing = this.store.bestOf(info.id, wallet);
        }
      });
      this.host.log(r.address, "end", { game: info.id, mode: run.mode, place: r.place, points: r.points, left: r.left });
    }
    this.tellLive();
  }

  /** Takes a player out of a run. What a run alone got to still counts. */
  private drop(run: Run, address: string): void {
    if (!run.members.delete(address)) return;
    if (this.runOf.get(address) === run) this.runOf.delete(address);
    // When the game breaks here, whoever leaves still gets back.
    if (run.phase !== "over") this.safely("leaving", run, undefined, () => run.game.leave(address));
    if (run.phase === "gather" || run.phase === "ready") {
      // Nobody has done anything yet, so a run with too few does not happen.
      if (run.mode === "together" && run.members.size < run.info.min) {
        for (const other of [...run.members.keys()]) this.sendHome(run, other, "dropped");
      }
    } else if (run.phase === "go" && run.game.over) this.finish(run, this.host.now());
    run.told = -1;
  }

  private sendHome(run: Run, address: string, note?: HallNote): void {
    const { spot: from = null, door } = this.origins.get(address) ?? {};
    const here = run.members.get(address)?.away === null;
    this.drop(run, address);
    // Whoever lost the connection finds the way back when they connect again.
    if (!here) return;
    this.origins.delete(address);
    this.host.send(address, { type: "hall", kind: "run", run: null });
    this.host.back(address, from, door);
    if (note) this.note(address, note);
  }

  /* ---------------- telling people ---------------- */

  private flush(run: Run, now: number): void {
    const since = now - run.sentAt;
    const news = run.told !== run.game.version;
    if (!news && since < SYNC_EVERY_MS) return;
    // The floor changes at the same moment, so the news about it must not come later.
    if (run.phase !== "go" && since < SEND_EVERY_MS && run.told !== -1) return;
    run.told = run.game.version;
    run.sentAt = now;
    for (const m of run.members.values()) if (m.away === null) this.sendRun(run, m.address);
    if (news) this.host.record(run.roomId, { type: "hallRun", run: this.stateOf(run, null) });
    if (news && run.phase === "go") this.tellScores(run);
  }

  private tellScores(run: Run): void {
    for (const { address, points } of run.game.standing()) {
      const before = run.points.get(address) ?? 0;
      run.points.set(address, points);
      if (points > before && run.members.has(address)) this.host.scored(address, run.info.id);
    }
  }

  private sendRun(run: Run, address: string): void {
    this.host.send(address, { type: "hall", kind: "run", run: this.stateOf(run, address) });
  }

  /** `address` null: for a recording, without names. */
  private stateOf(run: Run, address: string | null): HallRun {
    const now = this.host.now();
    const over = run.game.over;
    // Whoever plays alone is the only one it can be about.
    const end = address !== null ? run.ends.get(address) : run.mode === "together" ? undefined : [...run.ends.values()][0];
    const door = address === null ? undefined : this.origins.get(address)?.door;
    const who = (a: string): { name: string; me: boolean } => ({ name: address === null ? "" : (run.names.get(a) ?? ""), me: a === address });
    return {
      id: run.id, game: run.info.id, mode: run.mode, phase: run.phase, leftMs: Math.max(0, run.phaseEndsAt - now),
      players: run.game.standing().flatMap((p) => (run.members.has(p.address) || run.phase === "over" ? [{ ...p, ...who(p.address) }] : [])),
      view: run.game.view(address, now),
      ...(door ? { door } : {}),
      ...(over
        ? {
            results: {
              dropped: over.dropped, trail: over.trail, record: end?.record ?? false, standing: end?.standing ?? null,
              rows: over.results.map((r) => ({ ...r, ...who(r.address) })),
            },
          }
        : {}),
    };
  }

  /** The run in this room as it is now, for a recording that begins. */
  recording(roomId: string): HallRecorded | null {
    const run = this.runs.get(roomId);
    // The run goes on, whatever becomes of the recording.
    return run ? this.safely("recording", undefined, null, () => ({ type: "hallRun", run: this.stateOf(run, null) })) : null;
  }

  private sendGames(address: string): void {
    const now = this.host.now();
    const day = utcDay(now);
    const wallet = compact(address);
    const live = this.live();
    this.host.send(address, {
      type: "hall", kind: "games", dayEndsInMs: DAY_MS - (now % DAY_MS),
      doorways: HALL_DOORWAYS.flatMap(({ game, at }) => (this.host.doorway(game) ? [{ game, at }] : [])),
      games: HALL_GAMES.flatMap((g, i): HallCard[] => {
        if (!this.host.open(address, g.id)) return [];
        const [leader] = this.store.dailyTop(g.id, day, 1);
        return [{
          ...live[i]!, min: g.min, max: g.max,
          best: this.store.bestOf(g.id, wallet), today: this.store.dailyOf(g.id, day, wallet), wins: this.store.winsOf(g.id, wallet),
          dailyDone: this.store.playedDaily(g.id, day, wallet),
          leader: leader ? { name: this.host.name(leader.wallet), points: leader.points } : null,
        }];
      }),
    });
  }

  private sendBoards(address: string, game: HallGameId): void {
    const now = this.host.now();
    const me = compact(address);
    const row = ({ wallet, points }: { wallet: string; points: number }): HallRow => ({ name: this.host.name(wallet), points, me: wallet === me });
    const [first] = this.store.dailyTop(game, utcDay(now - DAY_MS), 1);
    this.host.send(address, {
      type: "hall", kind: "boards", game,
      boards: {
        alone: this.store.bestTop(game).map(row),
        daily: this.store.dailyTop(game, utcDay(now)).map(row),
        together: this.store.winsTop(game).map(row),
        yesterday: first ? row(first) : null,
      },
    });
  }

  private note(address: string, note: HallNote): void {
    this.host.send(address, { type: "hall", kind: "note", note });
  }

  private spend(address: string): boolean {
    const now = this.host.now();
    const b = this.budget.get(address) ?? { tokens: 10, at: now };
    b.tokens = Math.min(10, b.tokens + ((now - b.at) / 1000) * 3);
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

/** Nothing goes on in it: they look at the results, or at the ways to play. */
const idle = (run: Run): boolean => run.phase === "over" || run.phase === "choose";

/** Coming back into the doorway of a game would open its window again. */
function outOfDoorway(from: HallSpot): HallSpot {
  const door = from.roomId === EXPERIENCE_HALL_ROOM_ID && HALL_DOORWAYS.find((d) => d.at.x === from.x && d.at.z === from.z);
  return door ? { roomId: from.roomId, ...door.front } : from;
}
