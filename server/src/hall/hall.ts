/**
 * The Experience Hall: games that belong to the server. Players choose one from the menu, at its
 * doorway in the hall, or through a banner. Alone, a run has a room of its own. For a game with others
 * they meet in its lobby: there somebody invites, others join, and whoever invited starts it. Everybody
 * else in the lobby can watch. All these rooms are gone afterwards, and everybody goes back to where
 * they came from.
 * How it fits together, and how to add a game: docs/experience-hall.md.
 */
import { keepGoing } from "../connected/database.js";
import { hallEvent, partyFeats, scoreFeats, type HallAchievementEvent } from "./achievements.js";
import { ARCADE_ROOM_IDS } from "../guests/arcadeRoom.js";
import { isGuest } from "../guests/ids.js";
import { HALL_GAMES, hallGame, type HallGameId, type HallGameInfo } from "./catalog.js";
import { blendIn } from "./blendIn.js";
import { colorCall } from "./colorCall.js";
import { crossfire } from "./crossfire.js";
import type { GameMaker, HallGame, Paint } from "./game.js";
import { hiddenPath } from "./hiddenPath.js";
import { Invites, type Invite as InviteTo, type Party } from "./invites.js";
import { KeptRuns, type KeptLine } from "./kept.js";
import { longRun } from "./longRun.js";
import { paintRush } from "./paintRush.js";
import { EXPERIENCE_HALL_ROOM_ID, HALL_DOORWAYS, hallRunRoomId, hallWith, isHallRunRoomId, lobbyFloor, standOf, type HallLayout, type Tile } from "./rooms.js";
import { LEFT, SKIP, type Act, type Own, type State } from "./shared/news.js";
import { isCustom, readRules } from "./shared/rules.js";
import { slideGame } from "./slide.js";
import { HallStore, NAMED_PLACES, type Around, type BoardRow, type ReplayOf, type ReplayRow, type Standing } from "./store.js";
import { Tape, type TapeLine } from "./tape.js";
import { vault } from "./vault.js";
import { HALL_CHEERS, type HallBeat, type HallCard, type HallDay, type HallFace, type HallInvite, type HallLive, type HallLobby, type HallMessage, type HallMode, type HallNote, type HallReplay, type HallRow, type HallRun } from "./wire.js";

export type { HallMessage } from "./wire.js";

const MAKERS: Record<HallGameId, GameMaker> = {
  "color-call": colorCall, crossfire, "long-run": longRun, vault, slide: slideGame, "hidden-path": hiddenPath, "paint-rush": paintRush, "blend-in": blendIn,
};

/** `y`: how high they stood, for whoever is on top of a block. */
export type HallSpot = Tile & { roomId: string; y?: number };

export type HallHost = {
  now(): number;
  /** Something nobody can guess, for layouts and rooms. */
  key(): string;
  /** The hall, or this game of it, is open to a player. */
  open(address: string, game?: HallGameId): boolean;
  /** They can let people without an account into their games: that is open at all. */
  letsGuests(address: string): boolean;
  /** This game has a doorway in the hall. */
  doorway(game: HallGameId): boolean;
  name(address: string): string;
  send(address: string, msg: HallMessage): void;
  /** This room is being recorded now. */
  records(roomId: string): boolean;
  /** Into that recording. */
  record(roomId: string, line: KeptLine): void;
  /** Where they play right now, or null when they are not connected. */
  where(address: string): HallSpot | null;
  /** In something they must not be taken out of. */
  busy(address: string): boolean;
  /** One of them has blocked the other. */
  apart(a: string, b: string): boolean;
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
  /** Over their head, for everybody in the room. */
  bubble(roomId: string, address: string, text: string): void;
  log(address: string, event: string, data: Record<string, unknown>): void;
  /** They have done something that is an achievement, maybe not for the first time. */
  achieved(address: string, what: readonly HallAchievementEvent[]): void;
  /** Where on the internet they play from, or null when nobody knows. */
  from(address: string): string | null;
};

/** So many people fit in a lobby. Whoever comes then goes into another one. */
const LOBBY_MAX = 24;
/** So many steps across the screen from one to the next, and no name covers another, not even on a phone. */
const NAME_WIDE = 4.5;
/** Somebody who invited and then does nothing for so long, while there are enough to start, passes it on. */
const OWNER_IDLE_MS = 60_000;
/** The floor of a lobby shows how a game ended for so long. Then it is there for the next one. */
const AFTER_MS = 6_000;
/** At the latest after this it starts, also for people who do not see the room yet. */
const GATHER_MS = 8_000;
const READY_MS = 4_000;
/** Alone nobody waits for anybody, so there is nothing to count. In a room they first have to see where they stand. */
const ALONE_READY_MS = 700;
const ALONE_IN_ROOM_MS = 1500;
/** Until the end of the last run has left the screen. */
const ALONE_AGAIN_MS = 700;
/** What somebody does in a world comes much more often than anything else, and has a budget of its own. */
const ACTS = { most: 40, perSecond: 18 } as const;
const OVER_MS = 60_000;
/** Emojis have a budget of their own. */
const CHEERS = { most: 6, perSecond: 1.5 } as const;
/** A replay is much to send. */
const REPLAYS = { most: 4, perSecond: 0.25 } as const;
/** A run of the day goes on for a while after midnight, and nobody may watch the others until everybody is done. */
const DAY_ENDS_MS = 30 * 60_000;
/** So many days of the Daily Challenge on one page, and so many of their best. */
const DAYS = 7;
const DAY_ROWS = 5;
/** The room sees them jump into a banner before they are gone. The same as `GAMES_LIMITS.leapMs`. */
const LEAP_MS = 1_000;
/** How long a lost connection keeps its place. */
const AWAY_MS = 10_000;
/** Where somebody came from is known this long after the connection was lost. */
const ORIGIN_MS = 30 * 60_000;
const RUNS_MAX = 60;
/** Guests have rooms of their own, so that they never take the last one from a player. */
const GUEST_RUNS_MAX = 160;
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
  /** Guests may be in it, and watch it. */
  guests: boolean;
  /** With others: who they are, and what they play by. */
  party: Party | null;
  day: string;
  roomId: string;
  /** It is played on the floor of this lobby, in front of everybody there. */
  lobby: Lobby | null;
  game: HallGame;
  phase: HallRun["phase"];
  phaseEndsAt: number;
  members: Map<string, Member>;
  /** People from the lobby who look at a game that is played somewhere else. */
  watchers: Set<string>;
  /** Also of people who left since. */
  names: Map<string, string>;
  /** What the results say to each player. */
  ends: Map<string, { record: boolean; standing: Standing; climb?: { of: string; from: number | null; rows: Around } }>;
  /** Alone: what there is to beat. */
  beat: HallBeat | null;
  /** Points that the banners know of. */
  points: Map<string, number>;
  /** Whoever wants to go again first invites the others. */
  next: Invite | null;
  told: number;
  sentAt: number;
};
/** Where people of a game meet. */
type Lobby = {
  roomId: string;
  info: HallGameInfo;
  /** Where guests meet while nobody has let them in. Everybody else has other lobbies. */
  guests: boolean;
  people: Map<string, { away: number | null }>;
  /** Where they stand and walk, and the middle of it. */
  stand: readonly Tile[];
  spawn: Tile;
  /** The game on its floor. Null while nobody plays there, and for games that have a world of their own. */
  floor: Run | null;
  /** Shows the floor while nobody plays on it. */
  bare: HallGame | null;
};
type Invite = InviteTo<Lobby>;
/** In the air in front of a banner. */
type Leaping = { info: HallGameInfo; door: string; from: string; at: number };
/** Who is in a game now, for its banner, and the most points anybody got alone. */
export type HallBoard = { people: Array<{ address: string; name: string }>; best: { address: string; name: string; points: number } | null };
export class ExperienceHall {
  private readonly runs = new Set<Run>();
  private readonly runOf = new Map<string, Run>();
  private readonly lobbies = new Set<Lobby>();
  private readonly lobbyOf = new Map<string, Lobby>();
  private readonly invites = new Invites<Lobby>();
  private readonly watching = new Map<string, Run>();
  /** When somebody in a lobby last did something. */
  private readonly stirredAt = new Map<string, number>();
  /** What each person in a lobby was told last. */
  private readonly lobbySaid = new Map<string, string>();
  /** The same for invites, which people in other rooms are told about. */
  private readonly inviteSaid = new Map<string, string>();
  /** Where players go back to. */
  private readonly origins = new Map<string, { spot: HallSpot; at: number; door?: string }>();
  private readonly leaping = new Map<string, Leaping>();
  private readonly boards = new Map<HallGameId, string>();
  /** Read again after a result. */
  private readonly tops = new Map<HallGameId, HallBoard["best"]>();
  /** People with the window open. Those in the hall are told anyway. */
  private readonly looking = new Set<string>();
  private readonly budget = new Map<string, { tokens: number; at: number }>();
  private readonly acts = new Map<string, { tokens: number; at: number }>();
  private readonly cheers = new Map<string, { tokens: number; at: number }>();
  private readonly replaysOf = new Map<string, { tokens: number; at: number }>();
  /** Results from before there were achievements have been looked at. */
  private readonly lookedBack = new Set<string>();
  /** Of runs that may be among the best, by room. */
  private readonly tapes = new Map<string, Tape>();
  /** What a guest got to before, as their page says: only for their own screen. */
  private readonly guestBests = new Map<string, number>();
  private readonly kept = new KeptRuns((roomId, line) => this.write(roomId, line));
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

  /** In a run, looking at its results, in a lobby, or on the way in. */
  inRun(address: string): boolean {
    return this.runOf.has(address) || this.lobbyOf.has(address) || this.leaping.has(address);
  }

  /** Walking has to wait. */
  holds(address: string): boolean {
    if (this.leaping.has(address)) return true;
    const run = this.runOf.get(address);
    if (!run || run.phase === "over") return false;
    return run.phase === "gather" || this.safely("standing still", run, false, () => run.game.holds(address));
  }

  /** They did something. */
  stirred(address: string): void {
    if (this.lobbyOf.has(address)) this.stirredAt.set(address, this.host.now());
  }

  walked(address: string, tiles: readonly Tile[]): void {
    this.stirred(address);
    const run = this.runOf.get(address);
    if (!run || !tiles.length) return;
    if (!run.info.world) this.tape(run.roomId, { type: "hallWalk", address, to: tiles.map(({ x, z }) => ({ x, z })) });
    this.safely("walking", run, undefined, () => run.game.walked(address, tiles, this.host.now()));
  }

  arrive(address: string, roomId: string): void {
    this.safely("arriving", this.runOf.get(address), undefined, () => this.arrived(address, roomId));
  }

  private arrived(address: string, roomId: string): void {
    const ours = this.runOf.get(address)?.roomId ?? this.lobbyOf.get(address)?.roomId;
    if (ours && ours !== roomId) this.depart(address);
    if (this.leaping.get(address)?.from !== roomId) this.leaping.delete(address);
    // A client that arrives somewhere has forgotten what it was told.
    this.lobbySaid.delete(address);
    this.inviteSaid.delete(address);
    if (!this.host.open(address)) return;
    const [run, lobby] = [this.runOf.get(address), this.lobbyOf.get(address)];
    const m = run?.members.get(address);
    if (m) m.away = null;
    const person = lobby?.people.get(address);
    if (lobby && person) {
      person.away = null;
      this.showWays(lobby.info, address);
      this.tellLobbies();
    }
    if (run) this.sendRun(run, address);
    else if (lobby) this.showFloor(lobby, address);
    if (roomId === EXPERIENCE_HALL_ROOM_ID) this.sendGames(address);
    this.tellInvites();
  }

  /** Went to another room by themselves. */
  depart(address: string): void {
    this.leaping.delete(address);
    if (!this.runOf.has(address) && !this.lobbyOf.has(address)) return;
    this.takeOut(address);
    this.origins.delete(address);
    this.sendOut(address);
    this.tellAll();
  }

  disconnect(address: string): void {
    this.budget.delete(address);
    this.acts.delete(address);
    this.cheers.delete(address);
    this.replaysOf.delete(address);
    this.lookedBack.delete(address);
    this.looking.delete(address);
    this.leaping.delete(address);
    this.lobbySaid.delete(address);
    this.inviteSaid.delete(address);
    if (isGuest(address)) for (const g of HALL_GAMES) this.guestBests.delete(`${g.id}:${address}`);
    const now = this.host.now();
    const person = this.lobbyOf.get(address)?.people.get(address);
    if (person) person.away = now;
    const m = this.runOf.get(address)?.members.get(address);
    if (m) m.away = now;
  }

  /** For somebody who connects again to a run or a lobby: into it, or back to where they were before. */
  comeBack(address: string, roomId: string): HallSpot | null {
    if (!isHallRunRoomId(roomId)) return null;
    const run = this.runOf.get(address);
    if (run?.roomId === roomId && run.phase !== "over") {
      const into = this.safely("coming back", run, null, () => run.game.spot(address));
      if (into) return { roomId, ...into };
    }
    const lobby = this.lobbyOf.get(address);
    if (lobby?.roomId === roomId) return { roomId, ...this.seat(lobby) };
    if (run?.roomId === roomId && this.runOf.has(address)) return { roomId, ...run.game.spot(address) };
    return this.origins.get(address)?.spot ?? null;
  }

  /** A switch was changed (`connected/access.ts`). Whoever lost something by it goes back. */
  accessChanged(): void {
    for (const address of new Set([...this.runOf.keys(), ...this.lobbyOf.keys()])) {
      const run = this.runOf.get(address);
      const { id } = (run ?? this.lobbyOf.get(address)!).info;
      if (this.host.open(address, id)) continue;
      const note = this.host.open(address) ? "gameClosed" : "closed";
      this.safely("closing", run, undefined, () => this.sendHome(address, note));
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
    if (!this.host.open(address)) return;
    // Costs nothing and must not get lost: others wait for it.
    if (msg.op === "ready") return this.seen(address);
    if (msg.op === "act") return this.act(address, msg);
    if (msg.op === "cheer") return this.cheer(address, msg.cheer);
    this.stirred(address);
    // Nobody is kept in a game because they pressed too often.
    if (msg.op !== "leave" && msg.op !== "choose" && !this.spend(address)) return;
    const run = msg.op === "play" || msg.op === "leave" || msg.op === "choose" ? this.runOf.get(address) : undefined;
    this.safely(`"${String(msg.op)}"`, run, undefined, () => this.asked(address, msg));
  }

  private act(address: string, msg: Record<string, unknown>): void {
    const run = this.runOf.get(address);
    const skips = run?.phase === "over" && msg.a === SKIP;
    if (!run || (run.phase !== "go" && !skips) || !take(this.acts, address, this.host.now(), ACTS.most, ACTS.perSecond)) return;
    // Hops are in the state of the run. Of anything else that would only show what came of it.
    const act = run.info.world && msg.a !== "hop" ? plainAct(msg) : null;
    if (act) this.write(run.roomId, { type: "hallAct", address, act });
    if (skips) return;
    this.safely("a move", run, undefined, () => run.game.act?.(address, msg, this.host.now()));
  }

  private asked(address: string, msg: Record<string, unknown>): void {
    const known = hallGame(msg.game);
    const info = known && this.host.open(address, known.id) ? known : null;
    switch (msg.op) {
      case "look":
        this.looking.add(address);
        this.lookBack(address);
        return this.sendGames(address);
      case "away":
        this.looking.delete(address);
        return;
      case "boards":
        if (info) this.sendBoards(address, info.id);
        return;
      case "play":
        if (info && isGuest(address) && typeof msg.best === "number" && msg.best > 0 && Number.isSafeInteger(msg.best)) this.guestBests.set(`${info.id}:${address}`, msg.best);
        if (info && isMode(msg.mode)) this.play(address, info, msg.mode);
        else if (known) this.note(address, "gameClosed");
        return;
      case "choose": return this.chooseAgain(address);
      case "join": return this.join(address, this.invites.byId(msg.id));
      case "quit": return this.quit(address);
      case "guests": return this.letGuestsIn(address, msg.on === true);
      case "start": return this.startInvite(address);
      case "remove": return this.remove(address, msg.address);
      case "rules": return this.setRules(address, msg.rules);
      case "link": return this.follow(address, msg.code);
      case "history":
        if (info) this.sendHistory(address, info.id, msg.before);
        return;
      case "replay": return this.sendReplay(address, msg.id);
      case "share": return this.shareReplay(address, msg.id);
      case "watch": return this.watch(address, msg.id);
      case "unwatch": return this.unwatch(address);
      case "leave":
        if (this.runOf.has(address) || this.lobbyOf.has(address)) this.sendHome(address);
        return;
    }
  }

  tick(now: number): void {
    for (const lobby of [...this.lobbies]) this.safely("the lobby", undefined, undefined, () => this.tickLobby(lobby, now));
    for (const invite of [...this.invites.open()]) this.safely("an invite", undefined, undefined, () => this.tickInvite(invite, now));
    for (const [address, l] of [...this.leaping]) if (now >= l.at) this.safely("through a banner", undefined, undefined, () => this.landIn(address, l));
    for (const run of [...this.runs]) this.safely("the run", run, undefined, () => this.tickRun(run, now));
    if (now - this.liveAt < LIVE_EVERY_MS) return;
    this.liveAt = now;
    this.safely("telling who plays", undefined, undefined, () => {
      this.tellLobbies();
      this.tellInvites();
      this.tellLive();
      this.tellBoards();
    });
    for (const [address, o] of this.origins) {
      if (now - o.at > ORIGIN_MS && !this.runOf.has(address) && !this.lobbyOf.has(address)) this.origins.delete(address);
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
      this.safely("the way back", undefined, undefined, () => this.sendHome(address, "failed"));
      if (this.runOf.get(address) === run) this.runOf.delete(address);
    }
    this.safely("clearing up", undefined, undefined, () => this.close(run));
  }

  /**
   * For the doorway of a game: who plays, and who waits where they would come to. Guests and everybody else have
   * their own, so nobody is told about a game that they are not shown.
   */
  live(guest = false): HallLive[] {
    return HALL_GAMES.map(({ id }) => {
      let [playing, waiting] = [0, 0];
      for (const r of this.runs) if (r.info.id === id && !idle(r)) playing += r.members.size;
      for (const i of this.invites.open()) if (i.at.info.id === id && i.guests === guest) waiting += i.members.length;
      return { id, playing, waiting };
    });
  }

  /* ---------------- through a banner ---------------- */

  /** What the banner of a game shows. */
  board({ id }: HallGameInfo): HallBoard {
    const people = new Map<string, string>();
    for (const l of this.lobbies) if (l.info.id === id) for (const [a, p] of l.people) if (p.away === null) people.set(a, this.host.name(a));
    for (const r of this.runs) if (r.info.id === id) for (const m of r.members.values()) if (m.away === null) people.set(m.address, r.names.get(m.address) ?? "");
    if (!this.tops.has(id)) {
      const [top] = this.store.bestTop(id, 1);
      this.tops.set(id, top ? { address: top.wallet, name: this.host.name(top.wallet), points: top.points } : null);
    }
    return { people: [...people].map(([address, name]) => ({ address, name })), best: this.tops.get(id)! };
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
    if (!from || !this.host.open(address, info.id)) return "off";
    if (this.inRun(address) || this.host.busy(address) || this.crowded(isGuest(address))) return "busy";
    this.leaping.set(address, { info, door, from: from.roomId, at: this.host.now() + LEAP_MS });
    return null;
  }

  private landIn(address: string, { info, door }: Leaping): void {
    this.leaping.delete(address);
    const open = this.host.open(address, info.id);
    if (open && !this.host.busy(address) && this.toLobby(address, info, { door })) return;
    this.host.bounceBack(address, door);
    // Why a game could not start has been said already.
    if (!open) this.note(address, "gameClosed");
  }

  /** What stands on each way to play it. */
  private showWays(info: HallGameInfo, address: string): void {
    this.sendGames(address);
    this.sendBoards(address, info.id);
  }

  /** From the results back to the ways to play it. */
  private chooseAgain(address: string): void {
    const run = this.runOf.get(address);
    if (run) this.toLobby(address, run.info);
  }

  /* ---------------- lobbies ---------------- */

  /** So many rooms are laid already that nobody gets another one. */
  private crowded(guests: boolean): boolean {
    let n = 0;
    for (const l of this.lobbies) if (l.guests === guests) n++;
    for (const r of this.runs) if ((r.mode !== "together" && [...r.members.keys()].some(isGuest)) === guests) n++;
    return n >= (guests ? GUEST_RUNS_MAX : RUNS_MAX);
  }

  /** Where something goes on, so that people find each other. */
  private lobbyFor(info: HallGameInfo, address: string): Lobby | null {
    const worth = (l: Lobby): number => (this.invitesFor(address, info.id).some((i) => i.at === l) ? 100 : 0) + (l.floor ? 50 : 0) + l.people.size;
    const [best] = [...this.lobbies].filter((l) => l.info === info && l.guests === isGuest(address) && l.people.size < LOBBY_MAX).sort((a, b) => worth(b) - worth(a));
    return best ?? this.newLobby(info, isGuest(address));
  }

  private newLobby(info: HallGameInfo, guests: boolean): Lobby | null {
    if (this.crowded(guests)) return null;
    const roomId = hallRunRoomId(this.host.key());
    const layout = info.world ? lobbyFloor(info.rgb) : MAKERS[info.id].layout(true);
    const bare = info.world ? null : this.safely(`the lobby of ${info.id}`, undefined, null, () => this.game(info, "together", utcDay(this.host.now()), roomId, [], null));
    if (!info.world && !bare) return null;
    const lobby: Lobby = { roomId, info, guests, people: new Map(), stand: standOf(layout), spawn: layout.spawn, floor: null, bare };
    this.lobbies.add(lobby);
    this.host.lay(roomId, layout);
    return lobby;
  }

  /** A free place on the stand, as close to `near` as there is one. */
  private seat({ roomId, stand, spawn }: Lobby, near: Tile = spawn): Tile {
    const taken = [...this.host.people(roomId)].flatMap((a) => this.host.where(a) ?? []);
    // On screen. Names are wide and stand below their players, so at the sides they need more room.
    const room = (t: Tile): number => Math.min(NAME_WIDE, ...taken.map((o) => Math.max(Math.abs(t.x - o.x - (t.z - o.z)), 1.5 * Math.abs(t.x - o.x + (t.z - o.z)))));
    const better = (a: Tile, b: Tile): number => room(b) - room(a) || steps(a, near) - steps(b, near);
    return stand.reduce((a, b) => (better(a, b) > 0 ? b : a));
  }

  /** Into the lobby of a game, from anywhere. False when there is no room for it. */
  private toLobby(address: string, info: HallGameInfo, { door, into }: { door?: string; into?: Lobby } = {}, known = this.inRun(address)): boolean {
    const now = this.host.now();
    const was = this.lobbyOf.get(address);
    // Back from a run, they are where they were before if they can.
    const lobby = into ?? (was?.info === info ? was : this.lobbyFor(info, address));
    if (!lobby) {
      this.note(address, this.crowded(isGuest(address)) ? "busy" : "failed");
      return false;
    }
    const from = this.host.where(address);
    this.takeOut(address, lobby);
    // From a run or another lobby, they still go back to where they first came from.
    if (!known && from) this.origins.set(address, { spot: outOfDoorway(from), at: now, ...(door ? { door } : {}) });
    this.looking.delete(address);
    this.stirredAt.set(address, now);
    if (lobby !== was) lobby.people.set(address, { away: null });
    this.lobbyOf.set(address, lobby);
    if (from?.roomId !== lobby.roomId) {
      this.host.bring(address, { roomId: lobby.roomId, ...this.seat(lobby) });
      if (door && !known) this.host.log(address, "banner", { game: info.id });
    } else {
      if (!lobby.stand.some((t) => t.x === from.x && t.z === from.z)) this.host.put(lobby.roomId, address, this.seat(lobby, from));
      this.showWays(info, address);
      this.showFloor(lobby, address);
    }
    this.tellAll();
    return true;
  }

  /** Out of the run, the invite and the lobby they are in, except for the one they are to be in. */
  private takeOut(address: string, stays?: Lobby): void {
    const run = this.runOf.get(address);
    if (run) this.drop(run, address);
    this.unlook(address);
    this.leaveInvite(address);
    const lobby = this.lobbyOf.get(address);
    if (!lobby || lobby === stays) return;
    lobby.people.delete(address);
    this.lobbyOf.delete(address);
    this.stirredAt.delete(address);
    this.lobbySaid.delete(address);
  }

  /** What is on the floor now, for somebody who does not play. In a lobby without a floor there is nothing to see. */
  private showFloor(lobby: Lobby, address: string): void {
    if (lobby.floor) this.sendRun(lobby.floor, address);
    else this.host.send(address, { type: "hall", kind: "run", run: this.bareFloor(lobby, address) });
  }

  /** The floor while nobody plays on it. */
  private bareFloor(lobby: Lobby, address: string | null): HallRun | null {
    if (!lobby.bare) return null;
    const door = address === null ? undefined : this.origins.get(address)?.door;
    return {
      id: 0, game: lobby.info.id, mode: "together", phase: "choose", leftMs: 0, players: [], view: lobby.bare.view(null, this.host.now()),
      ...(door ? { door } : {}), ...(address === null ? {} : { watching: true }),
    };
  }

  private tickLobby(lobby: Lobby, now: number): void {
    for (const [address, p] of [...lobby.people]) if (p.away !== null && now - p.away >= AWAY_MS) this.takeOut(address);
    const { floor } = lobby;
    if (floor?.phase === "over" && now >= floor.phaseEndsAt - OVER_MS + AFTER_MS) this.freeFloor(lobby);
    if (lobby.people.size) return;
    if (floor) this.runs.delete(floor);
    this.lobbies.delete(lobby);
    this.kept.forget(lobby.roomId);
    this.host.clear(lobby.roomId);
  }

  /** The game on it is over. Whoever played may still look at how it ended. */
  private freeFloor(lobby: Lobby): void {
    lobby.floor = null;
    this.host.paint(lobby.roomId, MAKERS[lobby.info.id].layout(true).floor);
    for (const address of lobby.people.keys()) {
      const at = this.host.where(address);
      if (at && at.roomId === lobby.roomId && !lobby.stand.some((t) => t.x === at.x && t.z === at.z)) this.host.put(lobby.roomId, address, this.seat(lobby, at));
      if (!this.runOf.has(address)) this.showFloor(lobby, address);
    }
    const run = this.bareFloor(lobby, null);
    if (run && this.host.records(lobby.roomId)) this.kept.news(lobby.roomId, { run });
  }

  /* ---------------- invites ---------------- */

  /** Open to a player: nobody they keep away from owns it, and a guest is let in. */
  private invitesFor(address: string, game: HallGameId): Invite[] {
    return [...this.invites.open()].filter((i) => i.at.info.id === game && (i.members.includes(address) || this.mayCome(i, address)));
  }
  private mayCome({ guests, party, members }: Invite, address: string): boolean {
    return (guests || !isGuest(address) || party.linked.has(address)) && !party.removed.has(address) && !this.host.apart(members[0]!, address);
  }

  /** With others: they come to whoever has invited already, or into the lobby of the game with an invite of their own. */
  private together(address: string, info: HallGameInfo): void {
    const run = this.runOf.get(address);
    const again = run?.phase === "over" && run.mode === "together" ? run : null;
    const inside = !again && this.lobbyOf.get(address)?.info === info;
    if (!inside) {
      const open = this.invitesFor(address, info.id).filter((i) => i.members.length < info.max);
      // Those who played together find each other again. Into a game with guests somebody else goes only when they choose it.
      const invite = open.find((i) => i === again?.next) ?? open.find((i) => isGuest(address) || !i.guests);
      if (invite) return this.join(address, invite);
      if (!this.toLobby(address, info)) return;
    }
    // Only somebody with an account can invite.
    if (isGuest(address)) return this.note(address, again ? "waitForHost" : "signIn");
    const mine = this.raise(address, again);
    if (again) again.next = mine;
  }

  /** `again`: they were in this game together, and it goes on as they had it. */
  private raise(address: string, again: Run | null = null): Invite {
    const at = this.lobbyOf.get(address)!;
    const mine = this.invites.with(address);
    if (mine?.members[0] === address) return mine;
    const invite = this.invites.raise(at, [address], again?.party ?? { code: `${at.info.id}-${this.host.key().slice(0, 12)}`, rules: {}, removed: new Set(), linked: new Set() }, again?.guests);
    this.host.log(address, "invite", { game: at.info.id });
    this.tellAll();
    return invite;
  }

  private join(address: string, invite: Invite | null): void {
    if (!invite || !this.host.open(address, invite.at.info.id)) return this.note(address, "gone");
    if (invite.members.includes(address)) return;
    if (!this.mayCome(invite, address)) return this.note(address, invite.party.removed.has(address) ? "removed" : "gone");
    if (invite.members.length >= invite.at.info.max) return this.note(address, "full");
    if (this.isPlaying(address) || this.host.busy(address)) return this.note(address, "busy");
    if (!this.toLobby(address, invite.at.info, { into: invite.at })) return;
    this.invites.join(invite, address);
    this.host.log(address, "join", { game: invite.at.info.id, waiting: invite.members.length });
    this.tickInvite(invite, this.host.now());
    this.tellAll();
  }

  private quit(address: string): void {
    if (this.leaveInvite(address)) this.tellAll();
  }

  /** The next one has it then, but never a guest: without anybody else in it, it is over. */
  private leaveInvite(address: string): Invite | null {
    const invite = this.invites.leave(address);
    if (!invite?.members.length || !isGuest(invite.members[0]!)) return invite;
    const host = invite.members.find((a) => !isGuest(a));
    if (host) {
      this.invites.pass(invite, host);
      return invite;
    }
    this.invites.close(invite);
    for (const a of invite.members) this.note(a, "hostLeft");
    return invite;
  }

  /** Whoever invited says whether guests may come. Nobody else is asked, so it is off until then. */
  private letGuestsIn(address: string, on: boolean): void {
    const invite = this.invites.with(address);
    if (!invite || invite.members[0] !== address || invite.guests === on || (on && !this.host.letsGuests(address))) return;
    invite.guests = on;
    if (!on) {
      for (const a of invite.members.filter(isGuest)) {
        this.invites.leave(a);
        this.note(a, "gone");
      }
    }
    this.host.log(address, "guests", { game: invite.at.info.id, on });
    this.tellAll();
  }

  /** Whoever invited does not want them in it. They are still in the lobby, and can watch or play something else. */
  private remove(address: string, who: unknown): void {
    const invite = this.invites.with(address);
    if (!invite || invite.members[0] !== address || who === address || !invite.members.includes(String(who))) return;
    this.invites.leave(who as string);
    invite.party.removed.add(who as string);
    invite.party.linked.delete(who as string);
    this.note(who as string, "removed");
    this.host.log(address, "remove", { game: invite.at.info.id });
    this.tellAll();
  }

  private setRules(address: string, rules: unknown): void {
    const invite = this.invites.with(address);
    if (!invite || invite.members[0] !== address) return;
    invite.party.rules = readRules(invite.at.info.id, rules);
    this.tellAll();
  }

  /**
   * They came with a link that somebody in a game has sent them. Into that game, or next to it when it goes on
   * already, or to where the next one begins. A guest gets in with it wherever guests can play at all.
   */
  private follow(address: string, code: unknown): void {
    if (typeof code !== "string") return;
    const info = hallGame(code.slice(0, Math.max(0, code.lastIndexOf("-"))));
    if (!info) return this.note(address, "linkGone");
    if (!this.host.open(address, info.id)) return this.note(address, "gameClosed");
    const invite = this.invites.byCode(code);
    if (invite?.members.includes(address) || this.runOf.get(address)?.party?.code === code) return;
    if (this.isPlaying(address) || this.host.busy(address)) return this.note(address, "busy");
    const run = invite ? null : ([...this.runs].find((r) => r.party?.code === code) ?? null);
    const party = (invite ?? run)?.party;
    if (party?.removed.has(address)) return this.note(address, "removed");
    if (party && isGuest(address)) {
      if (!(invite ? invite.members : [...run!.members.keys()]).some((a) => this.host.letsGuests(a))) return this.note(address, "noGuests");
      party.linked.add(address);
    }
    if (invite && invite.members.length < info.max) return this.join(address, invite);
    if (invite) {
      if (this.toLobby(address, info, { into: invite.at })) this.note(address, "full");
      return;
    }
    if (!this.toLobby(address, info, run?.lobby ? { into: run.lobby } : {})) return;
    if (run && !idle(run)) {
      if (!run.lobby) this.watch(address, run.id);
      this.note(address, "begun");
    } else this.note(address, "linkGone");
  }

  /**
   * A guest has an account now. In a lobby they go on where they were, also in a game that has not begun: whoever
   * invited sees them under their name, in the same place. Out of a game that goes on they come to its lobby.
   */
  handOver(guest: string, account: string): void {
    const [run, lobby] = [this.runOf.get(guest), this.lobbyOf.get(guest)];
    const info = (run ?? lobby)?.info;
    if (!info || this.inRun(account)) return;
    const here = (run?.members.get(guest) ?? lobby?.people.get(guest))?.away === null;
    const [origin, now] = [this.origins.get(guest), this.host.now()];
    if (this.host.open(account, info.id)) {
      const invite = this.invites.with(guest);
      // The account may be somebody the owner has blocked, or has taken out already.
      const goesOn = invite && !invite.party.removed.has(account) && !this.host.apart(invite.members[0]!, account) ? this.invites.swap(guest, account) : null;
      const into = goesOn?.at ?? (lobby && !lobby.guests ? lobby : this.lobbyFor(info, account));
      if (into) {
        // Until their game has connected again.
        into.people.set(account, { away: now });
        this.lobbyOf.set(account, into);
        this.stirredAt.set(account, now);
        if (origin) this.origins.set(account, { ...origin, at: now });
      }
    }
    this.takeOut(guest);
    this.origins.delete(guest);
    if (here) {
      this.sendOut(guest);
      this.host.back(guest, null);
    }
    this.tellAll();
  }

  /** The room of the lobby that they are in, for somebody who is about to connect. */
  lobbyRoom(address: string): string | null {
    return this.lobbyOf.get(address)?.roomId ?? null;
  }

  private present(invite: Invite): string[] {
    return invite.members.filter((a) => invite.at.people.get(a)?.away === null);
  }

  /** Nobody can keep the others waiting: it goes to somebody who is there. */
  private tickInvite(invite: Invite, now: number): void {
    const here = this.present(invite);
    if (here.length < invite.at.info.min) invite.enough = null;
    else invite.enough ??= now;
    const { enough } = invite;
    if (enough === null) return;
    const awake = (a: string): boolean => now - Math.max(this.stirredAt.get(a) ?? 0, enough) < OWNER_IDLE_MS;
    if (awake(invite.members[0]!)) return;
    const next = here.find((a) => awake(a) && !isGuest(a));
    if (!next) return;
    this.invites.pass(invite, next);
    this.tellAll();
  }

  /** Whoever invited says when it begins. */
  private startInvite(address: string): void {
    const invite = this.invites.with(address);
    if (!invite || invite.members[0] !== address) return;
    const { info } = invite.at;
    const going = this.present(invite).slice(0, info.max);
    if (going.length < info.min) return;
    if (this.crowded(false)) return this.note(address, "busy");
    let lobby: Lobby | null = null;
    if (!info.world) {
      lobby = invite.at;
      if (lobby.floor?.phase === "over") this.freeFloor(lobby);
      // Somebody plays here already: they get a floor of their own.
      if (lobby.floor) lobby = this.newLobby(info, false);
      if (!lobby) return this.note(address, "busy");
    }
    this.invites.close(invite);
    this.start(info, "together", going, lobby, invite);
    this.tellAll();
  }

  /** Too few are left before it has begun: those who are there wait for more. */
  private waitAgain(run: Run): void {
    // One of those with an account has the invite again.
    const rest = [...run.members.values()].sort((a, b) => Number(isGuest(a.address)) - Number(isGuest(b.address)));
    let into = run.lobby ?? undefined;
    if (into) this.freeFloor(into);
    const there: string[] = [];
    for (const { address, away } of rest) {
      this.drop(run, address);
      // They keep where they came from: whoever lost the connection still finds the way back.
      if (away !== null || !this.toLobby(address, run.info, into ? { into } : {}, true)) continue;
      into = this.lobbyOf.get(address);
      there.push(address);
    }
    if (into && there.length && !isGuest(there[0]!)) this.invites.raise(into, there, run.party!, run.guests);
    else for (const a of there) this.note(a, "hostLeft");
    this.tellAll();
  }

  /* ---------------- watching ---------------- */

  /** A game that is played in a world of its own. What is on the floor of a lobby everybody there sees anyway. */
  private watch(address: string, id: unknown): void {
    const run = [...this.runs].find((r) => r.id === id);
    if (!run || idle(run) || run.lobby || run.mode !== "together" || (isGuest(address) && !run.guests && !run.party!.linked.has(address)) || this.lobbyOf.get(address)?.info !== run.info || this.runOf.has(address)) return this.note(address, "gone");
    this.unlook(address);
    run.watchers.add(address);
    this.watching.set(address, run);
    this.sendRun(run, address);
  }

  private unlook(address: string): Run | undefined {
    const run = this.watching.get(address);
    run?.watchers.delete(address);
    this.watching.delete(address);
    return run;
  }

  private unwatch(address: string): void {
    if (this.unlook(address)) this.host.send(address, { type: "hall", kind: "run", run: null });
  }

  /** From somebody who does not play right now. Everybody in the lobby sees it over their head, and those who play next to the game. */
  private cheer(address: string, n: unknown): void {
    const text = typeof n === "number" ? HALL_CHEERS[n] : undefined;
    const own = this.runOf.get(address);
    const plays = !!own && !idle(own) && !own.game.standing().some((p) => p.address === address && p.out);
    const roomId = own?.roomId ?? this.lobbyOf.get(address)?.roomId;
    if (!text || !roomId || plays || !take(this.cheers, address, this.host.now(), CHEERS.most, CHEERS.perSecond)) return;
    this.stirred(address);
    this.host.bubble(roomId, address, text);
    const run = this.watching.get(address) ?? own ?? this.lobbyOf.get(address)?.floor;
    if (!run) return;
    this.host.record(run.roomId, { type: "hallCheer", cheer: n as number, address });
    const { name } = this.face(address);
    for (const a of new Set([...run.members.keys(), ...run.watchers])) {
      if (a !== address && !this.host.apart(a, address)) this.host.send(a, { type: "hall", kind: "cheer", cheer: n as number, address, name });
    }
  }

  /* ---------------- choosing ---------------- */

  private play(address: string, info: HallGameInfo, mode: HallMode): void {
    if (this.isPlaying(address) || this.host.busy(address)) return this.note(address, "busy");
    if (mode === "together") return this.together(address, info);
    // The one layout of the day is a contest, and nobody can take part under a new name every time.
    if (mode === "daily" && isGuest(address)) return this.note(address, "signIn");
    const day = utcDay(this.host.now());
    if (mode === "daily" && this.store.playedDaily(info.id, day, compact(address))) return this.note(address, "dailyDone");
    const last = this.runOf.get(address);
    if (last && last.info === info && last.mode !== "together") this.again(last, mode, address);
    else this.start(info, mode, [address]);
    this.tellAll();
  }

  /* ---------------- telling people who wait ---------------- */

  private tellAll(): void {
    this.tellLobbies();
    this.tellInvites();
    this.tellLive();
  }

  private face(address: string): HallFace {
    return { address, name: this.host.name(address) };
  }
  private inviteFor(invite: Invite, address: string): HallInvite {
    return {
      id: invite.id, players: invite.members.map((a) => this.face(a)), joined: invite.members.includes(address), mine: invite.members[0] === address, ...(invite.guests ? { guests: true as const } : {}),
      ...(invite.members.includes(address) ? { code: invite.party.code } : {}), ...(isCustom(invite.party.rules) ? { rules: invite.party.rules } : {}),
    };
  }

  private tellLobbies(): void {
    for (const [address, { info, people }] of this.lobbyOf) {
      if (people.get(address)?.away !== null) continue;
      const door = this.origins.get(address)?.door;
      const lobby: HallLobby = {
        game: info.id, min: info.min, max: info.max, ...(door ? { door } : {}), ...(this.host.letsGuests(address) ? { guests: true as const } : {}),
        invites: this.invitesFor(address, info.id).map((i) => this.inviteFor(i, address)),
        runs: [...this.runs].flatMap((r) => (r.info === info && r.mode === "together" && (r.guests || !isGuest(address) || r.party!.linked.has(address)) && !r.lobby && !idle(r) ? [{ id: r.id, ...(r.guests ? { guests: true as const } : {}), players: [...r.members.keys()].map((a) => this.face(a)) }] : [])),
      };
      const said = JSON.stringify(lobby);
      if (this.lobbySaid.get(address) === said) continue;
      this.lobbySaid.set(address, said);
      this.host.send(address, { type: "hall", kind: "lobby", lobby });
    }
  }

  /** Where somebody was before they invited, and in the hall, everybody sees it and can come. */
  private tellInvites(): void {
    const news = new Map<string, Invite>();
    // What is open to guests as well is only told while there is nothing else.
    for (const invite of [...this.invites.open()].sort((a, b) => Number(b.guests) - Number(a.guests))) {
      if (invite.members.length >= invite.at.info.max) continue;
      const rooms = new Set([EXPERIENCE_HALL_ROOM_ID, ...(invite.guests ? ARCADE_ROOM_IDS : []), ...invite.members.flatMap((a) => this.origins.get(a)?.spot.roomId ?? [])]);
      for (const roomId of rooms) {
        for (const a of this.host.people(roomId)) {
          // The newest one is the one that is told.
          if (!this.inRun(a) && this.host.open(a, invite.at.info.id) && this.mayCome(invite, a)) news.set(a, invite);
        }
      }
    }
    for (const a of [...this.inviteSaid.keys()]) {
      if (news.has(a)) continue;
      this.inviteSaid.delete(a);
      this.host.send(a, { type: "hall", kind: "invite", invite: null });
    }
    for (const [a, i] of news) {
      const invite = { ...this.inviteFor(i, a), game: i.at.info.id, max: i.at.info.max };
      const said = JSON.stringify(invite);
      if (this.inviteSaid.get(a) === said) continue;
      this.inviteSaid.set(a, said);
      this.host.send(a, { type: "hall", kind: "invite", invite });
    }
  }

  private tellLive(): void {
    const [games, forGuests] = [this.live(), this.live(true)];
    const said = JSON.stringify([games, forGuests]);
    if (said === this.liveSaid) return;
    this.liveSaid = said;
    for (const a of new Set([...this.looking, ...this.lobbyOf.keys(), ...this.host.people(EXPERIENCE_HALL_ROOM_ID)])) {
      if (this.host.open(a)) this.host.send(a, { type: "hall", kind: "live", games: (isGuest(a) ? forGuests : games).filter((g) => this.host.open(a, g.id)) });
    }
  }

  /* ---------------- runs ---------------- */

  /** `lobby`: on its floor. Without one it gets a room of its own. */
  private start(info: HallGameInfo, mode: HallMode, players: readonly string[], lobby: Lobby | null = null, invite: Pick<Invite, "guests" | "party"> | null = null): Run | null {
    if (this.crowded(mode !== "together" && players.some(isGuest))) {
      for (const a of players) this.note(a, "busy");
      return null;
    }
    const now = this.host.now();
    const roomId = lobby?.roomId ?? hallRunRoomId(this.host.key());
    const day = utcDay(now);
    const game = this.safely(`starting ${info.id}`, undefined, null, () => this.game(info, mode, day, roomId, players, lobby, invite?.party));
    if (!game) {
      for (const a of players) this.note(a, "failed");
      return null;
    }
    // Whoever is in the lobby already sees the floor.
    const seen = (a: string): boolean => !!lobby && this.lobbyOf.get(a) === lobby;
    const run: Run = {
      id: this.nextId++, info, mode, guests: invite?.guests ?? false, party: invite?.party ?? null, day, roomId, lobby, phase: "gather", phaseEndsAt: now + GATHER_MS, game,
      members: new Map(players.map((address) => [address, { address, ready: seen(address), away: null }])), watchers: new Set(),
      names: new Map(players.map((address) => [address, this.host.name(address)])),
      ends: new Map(), beat: this.toBeat(info, mode, day, players[0]!), points: new Map(), next: null, told: 0, sentAt: now,
    };
    this.runs.add(run);
    if (lobby) lobby.floor = run;
    this.startTape(run);
    this.safely("going in", run, undefined, () => this.goIn(run, players, now));
    this.tellLive();
    return run;
  }

  private goIn(run: Run, players: readonly string[], now: number): void {
    const { info, mode, roomId, lobby } = run;
    if (!lobby) this.host.lay(roomId, MAKERS[info.id].layout(mode === "together"));
    for (const address of players) {
      this.looking.delete(address);
      const from = this.host.where(address);
      // From one run into the next, or out of a lobby, they still go back to where they first came from.
      const known = this.runOf.has(address) || this.lobbyOf.has(address);
      this.takeOut(address, lobby ?? undefined);
      if (!known && from) this.origins.set(address, { spot: outOfDoorway(from), at: now });
      if (lobby) {
        if (!lobby.people.has(address)) lobby.people.set(address, { away: null });
        this.lobbyOf.set(address, lobby);
      }
      this.runOf.set(address, run);
      const spot = run.game.spot(address);
      this.tapeSpot(run, address, spot);
      if (from?.roomId === roomId) this.host.put(roomId, address, spot);
      else this.host.bring(address, { roomId, ...spot });
      this.host.log(address, "start", { game: info.id, mode, players: players.length });
    }
  }

  /** Another run in the same room. */
  private again(run: Run, mode: HallMode, address: string): void {
    this.fresh(run, mode, address);
    this.to(run, "ready", this.host.now() + ALONE_AGAIN_MS);
    this.host.log(address, "start", { game: run.info.id, mode, players: 1 });
    this.tellLive();
  }

  /** The whole floor again, and nobody has done anything yet. */
  private fresh(run: Run, mode: HallMode, address: string): void {
    run.id = this.nextId++;
    run.mode = mode;
    run.day = utcDay(this.host.now());
    run.ends.clear();
    run.beat = this.toBeat(run.info, mode, run.day, address);
    run.points.clear();
    this.host.paint(run.roomId, MAKERS[run.info.id].layout(false).floor);
    run.game = this.game(run.info, mode, run.day, run.roomId, [address], null);
    this.startTape(run);
    this.host.put(run.roomId, address, run.game.spot(address));
    this.tapeSpot(run, address, run.game.spot(address));
  }

  /** Their own best in runs like this one. A guest has only what their page says. */
  private bestOf(info: HallGameInfo, address: string): number | null {
    return isGuest(address) ? (this.guestBests.get(`${info.id}:${address}`) ?? null) : (this.store.bestOf(info.id, compact(address))?.points ?? null);
  }
  private toBeat(info: HallGameInfo, mode: HallMode, day: string, address: string): HallBeat | null {
    if (mode === "together") return null;
    // Without the board nobody plays any less.
    return this.safely("what there is to beat", undefined, null, () => {
      const [first] = isGuest(address) ? [] : mode === "daily" ? this.store.dailyTop(info.id, day, 1) : this.store.bestTop(info.id, 1);
      return { own: mode === "daily" ? null : this.bestOf(info, address), top: first?.points ?? null };
    });
  }

  private game(info: HallGameInfo, mode: HallMode, day: string, roomId: string, players: readonly string[], lobby: Lobby | null, party?: Party): HallGame {
    const [first] = players;
    const best = mode === "together" ? null : this.bestOf(info, first!);
    return MAKERS[info.id].create({
      // What they have called it brings the same game every time, but never the one of a day.
      seed: party?.rules.seed !== undefined ? `custom:${info.id}:${party.rules.seed.toLowerCase()}` : mode === "daily" ? `${info.id}:${this.store.daySeed(day, this.host.key())}` : this.host.key(),
      together: mode === "together",
      daily: mode === "daily",
      best,
      players,
      ...(party ? { rules: party.rules } : {}),
      host: {
        paint: (tiles) => this.host.paint(roomId, tiles),
        put: (address, at) => {
          this.host.put(roomId, address, at);
          this.tape(roomId, { type: "hallWalk", address, to: [{ x: at.x, z: at.z }], put: true });
        },
        tile: (address) => {
          const at = this.host.where(address);
          return at?.roomId === roomId ? { x: at.x, z: at.z } : null;
        },
        seat: (near) => (lobby ? this.seat(lobby, near) : near),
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
    if (!run.members.size) return this.close(run);
    // Too few came, or somebody left again before it began.
    if ((run.phase === "gather" || run.phase === "ready") && run.mode === "together" && run.members.size < run.info.min) return this.waitAgain(run);
    switch (run.phase) {
      case "gather":
        if (now < run.phaseEndsAt && [...run.members.values()].some((m) => !m.ready)) break;
        this.to(run, "ready", now + (run.mode === "together" ? READY_MS : run.info.id === "color-call" ? ALONE_IN_ROOM_MS : ALONE_READY_MS));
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
        if (now >= run.phaseEndsAt) for (const address of [...run.members.keys()]) this.timeUp(run, address);
        break;
    }
    if (run.phase === "go" && run.game.over) this.finish(run, now);
    this.flush(run, now);
  }

  /** They have looked at the results long enough: back to the others, or home. */
  private timeUp(run: Run, address: string): void {
    if (run.mode !== "together" || run.members.get(address)?.away !== null || !this.toLobby(address, run.info)) this.sendHome(address);
  }

  private close(run: Run): void {
    if (!this.runs.delete(run)) return;
    for (const a of [...run.watchers]) this.unwatch(a);
    if (!run.lobby || run.lobby.floor === run) this.tapes.delete(run.roomId);
    if (!run.lobby) {
      this.kept.forget(run.roomId);
      return this.host.clear(run.roomId);
    }
    if (run.lobby.floor === run) this.freeFloor(run.lobby);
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
    // Against guests alone nobody wins anything: whoever likes can be ten of them. And what they have made easier is another game.
    const counts = run.mode !== "together" || (results.filter((r) => !isGuest(r.address)).length > 1 && !isCustom(run.party!.rules));
    for (const r of results) {
      const wallet = compact(r.address);
      const end: NonNullable<ReturnType<Run["ends"]["get"]>> = { record: false, standing: null };
      run.ends.set(r.address, end);
      this.host.log(r.address, "end", { game: info.id, mode: run.mode, place: r.place, points: r.points, ...(r.moves === undefined ? {} : { moves: r.moves }), left: r.left });
      if (isGuest(r.address)) {
        // Theirs is kept on their own page.
        const key = `${info.id}:${r.address}`;
        end.record = run.mode === "alone" && r.points > (this.guestBests.get(key) ?? 0);
        if (end.record) this.guestBests.set(key, r.points);
        continue;
      }
      if (!counts) continue;
      keepGoing("result of the Experience Hall", () => {
        if (run.mode === "together") {
          this.store.addGame(info.id, wallet, r.place === 1, now);
          end.standing = this.store.winsOf(info.id, wallet);
        } else if (run.mode === "daily") {
          this.store.addDaily(info.id, run.day, wallet, r.points, now, r.moves);
          end.standing = this.store.dailyOf(info.id, run.day, wallet);
          const { place = Infinity } = end.standing ?? {};
          if (place <= NAMED_PLACES) end.climb = { of: wallet, from: null, rows: this.store.dailyAround(info.id, run.day, place) };
        } else {
          const before = this.store.bestOf(info.id, wallet);
          end.record = this.store.addBest(info.id, wallet, r.points, now);
          end.standing = this.store.bestOf(info.id, wallet);
          const { place = Infinity } = end.standing ?? {};
          if (end.record && place <= NAMED_PLACES) end.climb = { of: wallet, from: before?.place ?? null, rows: this.store.bestAround(info.id, place) };
        }
      });
    }
    if (counts) this.safely("achievements", undefined, undefined, () => this.reward(run));
    this.safely("the replay", undefined, undefined, () => this.keepTape(run, counts, now));
    this.tellLive();
  }

  /* ---------------- achievements ---------------- */

  private reward(run: Run): void {
    const { info, mode } = run;
    const { results } = run.game.over!;
    if (mode === "together") {
      const seats = results.map((r) => ({ address: r.address, guest: isGuest(r.address), place: r.place, points: r.points, left: r.left, from: this.host.from(r.address) }));
      for (const [address, feats] of partyFeats(info.max, seats)) this.host.achieved(address, feats.map((f) => hallEvent(info.id, f)));
      return;
    }
    for (const r of results) {
      // Their best may be from before there were any.
      const points = mode === "alone" ? Math.max(r.points, run.ends.get(r.address)?.standing?.points ?? 0) : r.points;
      const feats = isGuest(r.address) ? [] : scoreFeats(info.id, mode, points);
      if (feats.length) this.host.achieved(r.address, feats.map((f) => hallEvent(info.id, f)));
    }
  }

  /** What they have done before there were achievements counts as well. */
  private lookBack(address: string): void {
    if (isGuest(address) || this.lookedBack.has(address)) return;
    this.lookedBack.add(address);
    const feats = HALL_GAMES.flatMap(({ id }) => scoreFeats(id, "alone", this.store.bestOf(id, compact(address))?.points ?? 0).map((f) => hallEvent(id, f)));
    if (feats.length) this.host.achieved(address, feats);
  }

  /* ---------------- replays ---------------- */

  /** Into the recording of this room, if there is one, and onto the tape of the run in it. */
  private write(roomId: string, line: KeptLine): void {
    if (this.host.records(roomId)) this.host.record(roomId, line);
    this.tape(roomId, line);
  }
  private tape(roomId: string, line: TapeLine): void {
    this.tapes.get(roomId)?.put(line, this.host.now());
  }

  /** Only of a run that can be on a board. */
  private startTape(run: Run): void {
    this.tapes.delete(run.roomId);
    const accounts = [...run.members.keys()].filter((a) => !isGuest(a)).length;
    if (accounts < (run.mode === "together" ? 2 : 1) || isCustom(run.party?.rules ?? {})) return;
    this.tapes.set(run.roomId, new Tape(this.host.now()));
    // It begins with all of it.
    this.kept.forget(run.roomId);
  }
  /** Nobody is seen in the worlds by where they stand in the room. */
  private tapeSpot(run: Run, address: string, { x, z }: Tile): void {
    if (!run.info.world) this.tape(run.roomId, { type: "hallWalk", address, to: [{ x, z }], put: true });
  }

  /** It is over. Kept when it is one of the best, and otherwise gone. */
  private keepTape(run: Run, counts: boolean, now: number): void {
    const { info, mode, roomId } = run;
    const tape = this.tapes.get(roomId);
    if (!tape) return;
    const { results } = run.game.over!;
    const first = results.find((r) => r.place === 1);
    if (counts && first && !isGuest(first.address)) {
      const it: ReplayOf = {
        game: info.id, kind: mode, day: mode === "daily" ? run.day : "", wallet: compact(first.address), points: first.points,
        ...(first.moves === undefined ? {} : { moves: first.moves }), who: results.map((r) => r.address), at: now, code: `${info.id}-${this.host.key().slice(0, 12)}`,
      };
      if (this.store.wantsReplay(it)) {
        this.kept.news(roomId, this.stands(run, new Map()));
        void tape.pack().then((packed) => {
          if (!packed) return;
          keepGoing("a replay of the Experience Hall", () => {
            this.store.keepReplay(it, packed);
            // Their board has been there for a moment, without it.
            for (const a of it.who) if ((this.runOf.get(a) ?? this.lobbyOf.get(a))?.info === info) this.sendBoards(a, info.id);
          });
        }, (error) => console.error("[hall] packing a replay failed", error));
      }
    }
    this.tapes.delete(roomId);
  }

  /** The replays of a day can be seen when nobody plays its layout any more. */
  private dayIsOver(day: string): boolean {
    return day < utcDay(this.host.now() - DAY_ENDS_MS);
  }

  private sendReplay(address: string, id: unknown): void {
    if (!take(this.replaysOf, address, this.host.now(), REPLAYS.most, REPLAYS.perSecond)) return this.note(address, "slowDown");
    const is = typeof id === "number" && Number.isSafeInteger(id) ? this.replayFor(address, this.store.replay(id), id) : null;
    if (is) this.host.send(address, { type: "hall", ...is });
    else this.note(address, "noReplay");
  }

  /** What whoever may see it gets of a replay. */
  private replayFor(address: string, r: ReturnType<HallStore["replay"]>, id: number): HallReplay | null {
    if (!r || !this.host.open(address, r.game) || (r.kind === "daily" && !this.dayIsOver(r.day))) return null;
    return {
      kind: "replay", id, game: r.game, mode: r.kind, ...(r.day ? { day: r.day } : {}), code: r.code, at: r.at,
      names: Object.fromEntries(r.who.map((a) => [a, this.host.name(a)])), tape: r.tape.toString("base64"),
    };
  }

  /** Somebody has the link to it: from now on it does not depend on the board. */
  private shareReplay(address: string, id: unknown): void {
    if (typeof id !== "number" || !Number.isSafeInteger(id)) return;
    if (this.replayFor(address, this.store.replay(id), id)) this.store.shareReplay(id, this.host.now());
  }

  /** For whoever opens a link to it. `address`: empty without an account; then the game has to be open to everybody. */
  sharedReplay(code: string, address: string): HallReplay | null {
    return this.replayFor(address, this.store.replayByCode(code), 0);
  }

  /** `before`: the last day they have been told of. */
  private sendHistory(address: string, game: HallGameId, before: unknown): void {
    const today = utcDay(this.host.now());
    const from = typeof before === "string" && /^\d{4}-\d\d-\d\d$/.test(before) && before < today ? before : today;
    const me = compact(address);
    const days = this.store.pastDays(game, from, DAYS + 1);
    this.host.send(address, {
      type: "hall", kind: "history", game, more: days.length > DAYS,
      days: days.slice(0, DAYS).map((day): HallDay => {
        const rows = this.rows(this.store.dailyTop(game, day, DAY_ROWS), me, this.dayIsOver(day) ? this.store.replays(game, "daily", day) : []);
        const own = isGuest(address) ? null : this.store.dailyOf(game, day, me);
        return { day, rows, me: own && own.place > DAY_ROWS ? own : null, of: this.store.playedOn(game, day) };
      }),
    });
  }

  /** Rows of a board as players see them, each with its replay if there is one of just this result. */
  private rows(rows: readonly BoardRow[], me: string, replays: readonly ReplayRow[] = []): HallRow[] {
    return rows.map(({ wallet, ...result }) => {
      const replay = replays.find((r) => r.wallet === wallet && r.points === result.points)?.id;
      return { name: this.host.name(wallet), ...result, me: wallet === me, ...(replay === undefined ? {} : { replay }) };
    });
  }

  /** Takes a player out of a run. What a run alone got to still counts. */
  private drop(run: Run, address: string): void {
    if (!run.members.delete(address)) return;
    if (this.runOf.get(address) === run) this.runOf.delete(address);
    // When the game breaks here, whoever leaves still gets back.
    if (run.phase !== "over") this.safely("leaving", run, undefined, () => run.game.leave(address));
    if (run.phase === "go" && run.game.over) this.finish(run, this.host.now());
    if (run.lobby) this.write(run.roomId, { type: "hallAct", address, act: { a: LEFT, run: run.id } });
    run.told = -1;
  }

  /** The lobby comes first: it says that they are on their way out while the game is still on their screen. */
  private sendOut(address: string): void {
    this.host.send(address, { type: "hall", kind: "lobby", lobby: null });
    this.host.send(address, { type: "hall", kind: "run", run: null });
  }

  private sendHome(address: string, note?: HallNote): void {
    const { spot: from = null, door } = this.origins.get(address) ?? {};
    const here = (this.runOf.get(address)?.members.get(address) ?? this.lobbyOf.get(address)?.people.get(address))?.away === null;
    this.takeOut(address);
    this.tellAll();
    // Whoever lost the connection finds the way back when they connect again.
    if (!here) return;
    this.origins.delete(address);
    this.sendOut(address);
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
    const told = new Map([...this.audience(run)].map((a) => [a, this.sendRun(run, a)]));
    // Whoever still looks at the end when the floor is free again sees nothing new there.
    if ((!run.lobby || run.lobby.floor === run) && (this.host.records(run.roomId) || this.tapes.has(run.roomId))) this.kept.news(run.roomId, this.stands(run, told), !news);
    if (news && run.phase === "go") this.tellScores(run);
  }

  /** Everybody who plays, and everybody who sees it. */
  private audience(run: Run): Set<string> {
    const all = new Set<string>(run.watchers);
    for (const m of run.members.values()) if (m.away === null) all.add(m.address);
    if (run.lobby?.floor === run) for (const [a, p] of run.lobby.people) if (p.away === null && !this.runOf.has(a)) all.add(a);
    return all;
  }

  /** For a recording: what everybody sees, and beside it what only one of them was told. */
  private stands(run: Run, told: ReadonlyMap<string, HallRun>): State<HallRun> {
    const all = this.stateOf(run, null);
    const own = [...run.members.keys()].flatMap((a): Own[] => {
      const view = onlyTheirs(all.view, (told.get(a) ?? this.stateOf(run, a)).view);
      // Alone the result is that of the one who played.
      const standing = run.mode === "together" ? run.ends.get(a)?.standing : null;
      return view || standing ? [{ a, ...(view ? { view } : {}), ...(standing ? { standing } : {}) }] : [];
    });
    return { run: all, ...(own.length ? { own } : {}) };
  }

  private tellScores(run: Run): void {
    for (const { address, points } of run.game.standing()) {
      const before = run.points.get(address) ?? 0;
      run.points.set(address, points);
      if (points > before && run.members.has(address)) this.host.scored(address, run.info.id);
    }
  }

  private sendRun(run: Run, address: string): HallRun {
    const state = this.stateOf(run, address);
    this.host.send(address, { type: "hall", kind: "run", run: state });
    return state;
  }

  /** `address` null: for a recording, without names. */
  private stateOf(run: Run, address: string | null): HallRun {
    const now = this.host.now();
    const over = run.game.over;
    const watching = address !== null && !run.members.has(address);
    // Whoever plays alone is the only one it can be about.
    const end = watching ? undefined : address !== null ? run.ends.get(address) : run.mode === "together" ? undefined : [...run.ends.values()][0];
    const door = address === null ? undefined : this.origins.get(address)?.door;
    const who = (a: string): { name: string; me: boolean } => ({ name: address === null ? "" : (run.names.get(a) ?? ""), me: a === address });
    return {
      id: run.id, game: run.info.id, mode: run.mode, phase: run.phase, leftMs: Math.max(0, run.phaseEndsAt - now),
      players: run.game.standing().flatMap((p) => (run.members.has(p.address) || run.phase === "over" ? [{ ...p, ...who(p.address) }] : [])),
      // Whoever watches is told what everybody sees, and nothing that only one player knows.
      view: run.game.view(watching ? null : address, now),
      ...(run.beat ? { beat: run.beat } : {}),
      ...(run.party && isCustom(run.party.rules) ? { rules: run.party.rules } : {}),
      ...(door ? { door } : {}),
      ...(watching ? { watching: true } : {}),
      ...(over
        ? {
            results: {
              dropped: over.dropped, trail: over.trail, record: end?.record ?? false, standing: end?.standing ?? null,
              rows: over.results.map((r) => ({ ...r, ...who(r.address) })),
              // The others on the board did not play here: a recording does not say who they are.
              ...(end?.climb ? { climb: { from: end.climb.from, rows: end.climb.rows.map(({ wallet, ...row }) => ({ ...row, name: address === null ? "" : this.host.name(wallet), me: wallet === end.climb!.of })) } } : {}),
            },
          }
        : {}),
    };
  }

  /** The run in this room as it is now, for a recording that begins. */
  recording(roomId: string): KeptLine | null {
    const lobby = [...this.lobbies].find((l) => l.roomId === roomId);
    const run = lobby ? lobby.floor : [...this.runs].find((r) => r.roomId === roomId);
    // The run goes on, whatever becomes of the recording.
    return this.safely("recording", undefined, null, () => {
      const bare = !run && lobby ? this.bareFloor(lobby, null) : null;
      const state = run ? this.stands(run, new Map()) : bare && { run: bare };
      const line = state && this.kept.whole(roomId, state);
      // What comes next is about this one, on the tape as well.
      if (line) this.tape(roomId, line);
      return line;
    });
  }

  private sendGames(address: string): void {
    const now = this.host.now();
    const day = utcDay(now);
    const wallet = compact(address);
    const guest = isGuest(address);
    const live = this.live(guest);
    this.host.send(address, {
      type: "hall", kind: "games", dayEndsInMs: DAY_MS - (now % DAY_MS),
      doorways: HALL_DOORWAYS.flatMap(({ game, at, front }) => (this.host.doorway(game) ? [{ game, at, front }] : [])),
      games: HALL_GAMES.flatMap((g, i): HallCard[] => {
        if (!this.host.open(address, g.id)) return [];
        if (guest) return [{ ...live[i]!, min: g.min, max: g.max, best: null, today: null, wins: null, dailyDone: false, leader: null }];
        const [leader] = this.store.dailyTop(g.id, day, 1);
        const shown = ({ wallet, ...row }: BoardRow): { name: string } & Omit<BoardRow, "wallet"> => ({ name: this.host.name(wallet), ...row });
        return [{
          ...live[i]!, min: g.min, max: g.max,
          best: this.store.bestOf(g.id, wallet), today: this.store.dailyOf(g.id, day, wallet), wins: this.store.winsOf(g.id, wallet),
          dailyDone: this.store.playedDaily(g.id, day, wallet),
          leader: leader ? shown(leader) : null,
        }];
      }),
    });
  }

  private sendBoards(address: string, game: HallGameId): void {
    const now = this.host.now();
    const me = compact(address);
    const yesterday = utcDay(now - DAY_MS);
    const [first] = this.rows(this.store.dailyTop(game, yesterday, 1), me, this.dayIsOver(yesterday) ? this.store.replays(game, "daily", yesterday) : []);
    this.host.send(address, {
      type: "hall", kind: "boards", game,
      boards: {
        alone: this.rows(this.store.bestTop(game), me, this.store.replays(game, "alone")),
        daily: this.rows(this.store.dailyTop(game, utcDay(now)), me),
        together: this.rows(this.store.winsTop(game), me),
        yesterday: first ?? null,
        games: this.store.replays(game, "together").map((r) => ({ name: this.host.name(r.wallet), points: r.points, me: r.wallet === me, players: r.players, replay: r.id })),
      },
    });
  }

  private note(address: string, note: HallNote): void {
    this.host.send(address, { type: "hall", kind: "note", note });
  }

  private spend(address: string): boolean {
    if (take(this.budget, address, this.host.now(), 10, 3)) return true;
    this.note(address, "slowDown");
    return false;
  }
}

/** Nothing goes on in it any more: they look at the results. */
const idle = (run: Run): boolean => run.phase === "over";
/** What a view for one player has that the one for everybody does not. How far the game has heard of them is for their screen only. */
function onlyTheirs(all: object, theirs: object): object | null {
  const known = new Map(Object.entries(all));
  const own = Object.entries(theirs).filter(([k, v]) => k !== "heard" && k !== "t" && JSON.stringify(v) !== JSON.stringify(known.get(k)));
  return own.length ? Object.fromEntries(own) : null;
}
/** Something else than a hop, for a recording. It comes from outside, so only what an act of a game is made of. */
function plainAct(msg: Record<string, unknown>): Act | null {
  if (typeof msg.a !== "string" || msg.a.length > 12) return null;
  const said = Object.entries(msg).filter(([k, v]) => /^(at|[a-z])$/.test(k) && k !== "a" && k !== "n" && (v === null || Number.isFinite(v))).slice(0, 6);
  return { a: msg.a, ...(Object.fromEntries(said) as Record<string, number | null>) };
}
const steps = (a: Tile, b: Tile): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

function take(from: Map<string, { tokens: number; at: number }>, address: string, now: number, most: number, perSecond: number): boolean {
  const b = from.get(address) ?? { tokens: most, at: now };
  b.tokens = Math.min(most, b.tokens + ((now - b.at) / 1000) * perSecond);
  b.at = now;
  from.set(address, b);
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

/** Coming back into the doorway of a game would open its window again. */
function outOfDoorway(from: HallSpot): HallSpot {
  const door = from.roomId === EXPERIENCE_HALL_ROOM_ID && HALL_DOORWAYS.find((d) => d.at.x === from.x && d.at.z === from.z);
  return door ? { roomId: from.roomId, ...door.front } : from;
}
