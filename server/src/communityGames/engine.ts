/**
 * Quick games between two players in the same room: invitations, seats, clocks, watching and
 * rematches. Games in a world of their own have none of that, see `places.ts`. The rules of a game are
 * in `kinds/`; everything about rooms and sockets is behind {@link GamesHost}. Who asks always comes
 * from the connection, never from the message.
 */
import { behindHallBanner } from "../hall/catalog.js";
import type { Addon, Banner } from "./manifest.js";
import { PlaceBook } from "./placeBook.js";
import { OpenPlaces, type HallMsg, type PlaceBoard, type PlacesMsg } from "./places.js";
import { FINISHES, isPlaceKind, other, type PlaceKind, type RoundKind, type Finish, type FinishShow, type MoveRefusal, type Outcome, type Ref, type Round, type WorldShow } from "./kinds/types.js";

export const GAMES_LIMITS = {
  inviteMs: 60_000,
  startMs: 3_000,
  resultMs: 15_000,
  /** How long a seat waits for a player who lost the connection. The clock keeps running. */
  awayMs: 20_000,
  askAgainMs: 5 * 60_000,
  asksPerWindow: 5,
  askWindowMs: 10 * 60_000,
  callsPerSecond: 5,
  callBurst: 10,
  watchers: 50,
  /** How long somebody who arrives late still gets to see who won. */
  finishMs: 5000,
  /** Two players keep their running score until they have not played this game for so long. */
  scoreMs: 12 * 60 * 60_000,

  // Only for games in a world of their own.
  /** The screen of a player is covered for so long before they leave the room. */
  curtainMs: 700,
  /** The same for somebody who jumps into a banner. The room sees them jump. */
  leapMs: 1000,
  /** Holding and letting go of a button counts as two. */
  worldCallsPerSecond: 12,
  worldCallBurst: 24,
} as const;

export type Refusal = MoveRefusal | "off" | "busy" | "not-here" | "asked-recently" | "rate" | "undeclared" | "blocked";

export type GameSeat = { ref: Ref; address: string; name: string; here: boolean };

/** `most`: only for a game in a world of its own, for so many people at a time. `tenths`: its points are tenths. */
export type AddonListEntry = { id: string; version: string; icon: string; frontend: string; titles: Record<string, string>; most?: number; tenths?: true; banner?: Banner };

/** What everyone in the room knows about a game. A personal invitation is not in here. */
export type RoomGame = { gameId: string; addonId: string; phase: GamePhase; players: string[] };

export type GamePhase = "inviting" | "starting" | "playing" | "result";

export type GameStateMsg = {
  type: "addonState";
  roomId: string;
  gameId: string;
  addonId: string;
  version: string;
  rev: number;
  phase: GamePhase;
  /** Null for somebody who watches. */
  me: Ref | null;
  seats: GameSeat[];
  /** Personal invitation: the player who was asked. */
  asked: { address: string; name: string } | null;
  /** Until the clock of this phase, turn or round runs out. */
  msLeft: number;
  active: Ref[];
  scores: Record<Ref, number> | null;
  game: Record<string, unknown> | null;
  you: Record<string, unknown> | null;
  result: Outcome | null;
  /** Games of this kind won by each of these two against the other, lately. */
  wins: Record<Ref, number>;
  rematch: Ref[];
};

export type GameShow = { gameId: string; players: [string, string]; show: WorldShow | FinishShow | null };

export type GamesMsg =
  | GameStateMsg
  | { type: "addonGone"; gameId: string; why: "over" | "cancelled" | "declined" | "expired" | "stopped" }
  | { type: "addonResult"; seq: number; ok: boolean; reason?: Refusal }
  | { type: "addonRoom"; roomId: string; games: RoomGame[] }
  | ({ type: "addonShow"; roomId: string } & GameShow)
  | { type: "addonList"; roomId: string; addons: AddonListEntry[] }
  | LeapMsg
  | PlacesMsg;

/** Somebody jumps into the banner of a game, or with `out` comes back out of it. */
export type LeapMsg = { type: "addonLeap"; roomId: string; address: string; banner: string; out: boolean };

/** `mine`: the game this player is in. Its state follows on its own. */
export type GamesWelcome = { list: AddonListEntry[]; games: RoomGame[]; shows: GameShow[]; mine: string | null; away: Extract<PlacesMsg, { type: "addonAway" }> };

export type GameLogEntry = { address: string; roomId: string; event: "start" | "end"; addonId: string; gameId: string; mode?: string; why?: string; seconds?: number; points?: number };

export type GamesHost = {
  now(): number;
  random(): number;
  /** Name of a player in this room, or null for anyone who cannot play: gone, invisible, a stream, a bot. */
  playerName(roomId: string, address: string): string | null;
  /** The player in this room that a client named, as the address the room knows them by. */
  findPlayer(roomId: string, named: string): string | null;
  /** In soccer or Mosquito Tag. */
  busyElsewhere(roomId: string, address: string): boolean;
  send(address: string, msg: GamesMsg): void;
  broadcast(roomId: string, msg: GamesMsg): void;
  /** `by` blocked `who`: nothing that `who` offers reaches them, and `who` must not be able to tell. */
  blocked(by: string, who: string): boolean;
  /** Whether this addon may run in this room: the kind of room, and the operator switch. */
  allowed(addonId: string, roomId: string): boolean;
  /** Bring this player from the room they are in to the world of their game. Opens it when needed. */
  toWorld(worldId: string, from: string, address: string): void;
  /** Bring this player back to where they stood in `from`. */
  fromWorld(worldId: string, from: string, address: string): void;
  /** Nobody is left in it. */
  closeWorld(worldId: string): void;
  /** Where somebody in a world stood in the room they came from. */
  stood(address: string): { x: number; z: number; y?: number } | null;
  /** The game behind this banner. Null unless the banner is in this room and they stand in front of it. */
  bannerGame(roomId: string, address: string, banner: string): string | null;
  /** The games with a banner in this room, by addon. */
  bannersIn(roomId: string): string[];
  /** Rooms with people in them and a banner of this game. */
  bannerRooms(addonId: string): string[];
  /** The name of anybody who has ever played, here or not. Null for somebody who is not to be shown. */
  nameOf(address: string): string | null;
  /** Rooms with people in them, without the worlds. */
  liveRooms(): Iterable<string>;
  /** The games of the Experience Hall (`hall/`), which can stand behind a banner as well. `id` is what the banner has. */
  hall: {
    /** They jump in now, and are taken to it a moment later. */
    enter(address: string, id: string, banner: string): Refusal | null;
    board(id: string): PlaceBoard;
    /** Without that its banner stays dark. */
    open(viewer: string, id: string): boolean;
  };
  /** What happens in a world, for its Room Recording. */
  record(worldId: string, msg: HallMsg): void;
  log(entry: GameLogEntry): void;
  /** Somebody with an account has so many points. `book`: the game, and how it is played when that is not the usual way. */
  marked?(address: string, book: string, points: number): void;
};

type Seat = { ref: Ref; address: string; name: string; awayUntil: number | null; gone: boolean };

type Game = {
  id: string;
  addon: Addon;
  roomId: string;
  phase: GamePhase;
  seats: Seat[];
  asked: { address: string; name: string } | null;
  /** The player who was asked had blocked the one who asks. They never hear of it, and it runs out. */
  unheard: boolean;
  /** End of the phase, except while playing, when the round has its own clock. */
  until: number;
  round: Round | null;
  first: Ref;
  watchers: Set<string>;
  result: Outcome | null;
  /** The ending over the players' heads. Kept for a rematch, which gets another one. */
  finish: Finish | null;
  endedAt: number;
  wins: Record<Ref, number>;
  rematch: Set<Ref>;
  rev: number;
  startedAt: number;
};

/** Checked with the manifest. */
export const mostOf = (a: Addon): number => (a.rules.lobby as { most: number }).most;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export class CommunityGames {
  private readonly games = new Map<string, Game>();
  /** The one game each player is in or was asked to. */
  private readonly seatOf = new Map<string, string>();
  private readonly watching = new Map<string, string>();
  private readonly calls = new Map<string, { tokens: number; at: number }>();
  /** `from>to`: not before. */
  private readonly askAgain = new Map<string, number>();
  private readonly asks = new Map<string, number[]>();
  /** `addon|address|address` in order: games won by each. In memory only. */
  private readonly between = new Map<string, { wins: [number, number]; at: number }>();
  private nextSweep = 0;
  private serial = 0;
  readonly counts = new Map<string, { started: number; finished: number; refused: number }>();
  private readonly places: OpenPlaces;

  constructor(
    private readonly host: GamesHost,
    private readonly addons: ReadonlyMap<string, Addon>,
    book: PlaceBook = new PlaceBook()
  ) {
    const kindOf = (id: string): PlaceKind | null => {
      const kind = addons.get(id)?.game;
      return kind && isPlaceKind(kind) ? kind : null;
    };
    this.places = new OpenPlaces(host, book, (id) => this.count(id), kindOf);
  }

  // ---- what the room server asks -------------------------------------------------------------

  /** Playing, or about to. Soccer and Mosquito Tag refuse such a player. */
  isPlaying(address: string): boolean {
    if (this.places.has(address)) return true;
    const g = this.gameOf(address);
    return !!g && (g.phase === "starting" || g.phase === "playing");
  }

  /** The world of the game this player is in, when it has one. */
  worldOf(address: string): string | null {
    return this.places.worldOf(address);
  }

  list(roomId: string): AddonListEntry[] {
    return [...this.addons.values()]
      .filter((a) => this.host.allowed(a.id, roomId) || this.places.addonIn(roomId) === a.id)
      .map((a) => ({
        id: a.id,
        version: a.version,
        icon: a.icon,
        frontend: a.frontend,
        titles: Object.fromEntries(Object.entries(a.strings).flatMap(([lang, s]) => (s.title ? [[lang, s.title]] : []))),
        ...(isPlaceKind(a.game) ? { most: mostOf(a), ...(a.game.place.tenths ? { tenths: true as const } : {}) } : {}),
        ...(a.banner ? { banner: a.banner } : {}),
      }));
  }

  /** Games with a world of their own that can be played from this room. */
  placesIn(roomId: string): string[] {
    return [...this.addons.values()].filter((a) => isPlaceKind(a.game) && this.host.allowed(a.id, roomId)).map((a) => a.id);
  }

  /** A player came into a room, also after a lost connection. Call {@link resume} once the welcome is sent. */
  arrive(address: string, roomId: string): GamesWelcome {
    const g = this.gameOf(address);
    if (g && g.roomId !== roomId) this.depart(address, roomId);
    this.places.depart(address, roomId);
    this.unwatch(address);
    const here = this.inRoom(roomId);
    return {
      list: this.list(roomId),
      games: this.offersFor(address, here.flatMap((x) => this.roomGame(x) ?? [])),
      shows: here.flatMap((x) => {
        const show = this.showOf(x);
        return show?.show ? [show] : [];
      }),
      mine: this.gameOf(address)?.id ?? this.places.gameOf(address),
      away: this.places.forRoom(address, this.places.roomMsg(roomId)),
    };
  }

  /** Without the open invitations between two people of whom one blocked the other. Games that run stay. */
  offersFor(viewer: string, games: RoomGame[]): RoomGame[] {
    return games.filter((g) => g.phase !== "inviting" || !this.apart(viewer, g.players[0]!));
  }

  /**
   * `by` has just blocked or unblocked `who`, in the same room. A game they are playing goes on to its
   * end. What was only offered ends the way it does when `by` does not react, cancels or closes the result.
   */
  blockChanged(by: string, who: string, roomId: string): void {
    const g = this.gameOf(by);
    if (g && this.host.blocked(by, who)) {
      if (g.phase === "inviting" && g.asked?.address === by && this.seat(g, who)) {
        g.unheard = true;
        this.seatOf.delete(by);
        this.host.send(by, { type: "addonGone", gameId: g.id, why: "cancelled" });
      } else if (g.phase === "inviting" && g.asked?.address === who) this.remove(g, "cancelled");
      else if (g.phase === "result" && this.seat(g, by) && this.seat(g, who)) this.leave(g, by);
    }
    for (const [viewer, other] of [[by, who], [who, by]] as const) {
      const open = this.gameOf(other);
      // Only then: a list that did not change would tell them that something happened.
      if (open?.phase === "inviting" && !open.asked && open.roomId === roomId) this.host.send(viewer, this.roomMsg(roomId, viewer));
    }
  }

  /** For a Room Recording: the games going on in a room, as the messages that say so. */
  recording(roomId: string): (Extract<GamesMsg, { type: "addonRoom" | "addonShow" }> | HallMsg)[] {
    const here = this.inRoom(roomId);
    return [
      ...this.places.recording(roomId),
      ...(here.length > 0 ? [{ type: "addonRoom" as const, roomId, games: here.flatMap((g) => this.roomGame(g) ?? []) }] : []),
      ...here.flatMap((g) => {
        const show = this.showOf(g);
        return show?.show ? [{ type: "addonShow" as const, roomId, ...show }] : [];
      }),
    ];
  }

  /** The people in other worlds, as one viewer in the room may see them. */
  awayFor(viewer: string, msg: Extract<GamesMsg, { type: "addonAway" }>): Extract<GamesMsg, { type: "addonAway" }> {
    return this.places.forRoom(viewer, msg);
  }

  /** What can be behind a banner. */
  behindBanner(id: string): boolean {
    const addon = this.addons.get(id);
    return behindHallBanner(id) !== null || (!!addon && isPlaceKind(addon.game));
  }

  /** The banners in this room have changed. */
  bannersChanged(roomId: string): void {
    this.places.tellRoom(roomId);
  }

  /** What the banners of a game show has changed, wherever they are. */
  boardChanged(id: string): void {
    this.places.boardChanged(id);
  }

  /** On the banners of a game somebody jumps up, who is in it. */
  hopOnBanners(id: string, address: string, hop: { height: number; ms: number; turns: number }): void {
    for (const roomId of this.host.bannerRooms(id)) this.host.broadcast(roomId, { type: "addonHop", roomId, address, ...hop });
  }

  /** Give a player who came back their seat and the state of their game. */
  resume(address: string): void {
    this.places.resume(address);
    const g = this.gameOf(address);
    if (!g) return;
    const seat = this.seat(g, address);
    if (seat) seat.awayUntil = null;
    this.publish(g);
  }

  /** Left the room for `to`. Not given: is still there, but cannot play any more. */
  depart(address: string, to?: string): void {
    this.unwatch(address);
    this.endUnheard(address, "cancelled");
    this.places.depart(address, to);
    const g = this.gameOf(address);
    if (g) this.leave(g, address);
  }

  /** Lost the connection: the seat waits a little. */
  disconnect(address: string): void {
    this.unwatch(address);
    this.calls.delete(address);
    this.endUnheard(address, "cancelled");
    this.places.disconnect(address);
    const g = this.gameOf(address);
    if (!g) return;
    const seat = this.seat(g, address);
    if (!seat || (g.phase !== "starting" && g.phase !== "playing")) return this.leave(g, address);
    seat.awayUntil = this.host.now() + GAMES_LIMITS.awayMs;
    this.publish(g);
  }

  /** The switch of an addon changed: end what is no longer allowed, and tell the rooms. */
  switched(roomIds: Iterable<string>): void {
    for (const g of [...this.games.values()]) if (!this.host.allowed(g.addon.id, g.roomId)) this.remove(g, "stopped");
    this.places.stop((id, from) => this.host.allowed(id, from));
    for (const roomId of roomIds) this.host.broadcast(roomId, { type: "addonList", roomId, addons: this.list(roomId) });
  }

  running(): { addonId: string; phase: GamePhase }[] {
    return [...[...this.games.values()].map((g) => ({ addonId: g.addon.id, phase: g.phase })), ...this.places.running().map((p) => ({ ...p, phase: "playing" as const }))];
  }

  tick(): void {
    const now = this.host.now();
    this.places.tick(now);
    for (const g of [...this.games.values()]) {
      // One broken game must not take the others, or the room, with it.
      try {
        this.step(g, now);
      } catch (e) {
        console.error(`[games] ${g.addon.id} stopped`, e);
        this.remove(g, "stopped");
      }
    }
    if (now >= this.nextSweep) {
      this.nextSweep = now + 60_000;
      for (const [k, until] of this.askAgain) if (until <= now) this.askAgain.delete(k);
      for (const [k, times] of this.asks) if (times.every((t) => t <= now - GAMES_LIMITS.askWindowMs)) this.asks.delete(k);
      for (const [k, s] of this.between) if (now - s.at > GAMES_LIMITS.scoreMs) this.between.delete(k);
      for (const [k, c] of this.calls) if (now - c.at > 60_000) this.calls.delete(k);
    }
  }

  // ---- calls ----------------------------------------------------------------------------------

  /** One `addonCall` message. Always answers, so that the front end never waits. */
  call(address: string, roomId: string, msg: Record<string, unknown>): void {
    const seq = Number.isSafeInteger(msg.seq) ? (msg.seq as number) : 0;
    let reason: Refusal | null;
    const addonId = this.gameOf(address)?.addon.id ?? this.places.playedBy(address);
    try {
      reason = this.allowCall(address) ? this.run(address, roomId, msg) : "rate";
    } catch (e) {
      console.error(`[games] call failed in ${addonId ?? "no game"}`, e);
      const g = this.gameOf(address);
      if (g) this.remove(g, "stopped");
      this.places.leave(address, true, "stopped");
      reason = "not-now";
    }
    if (reason && addonId) this.count(addonId).refused++;
    this.host.send(address, { type: "addonResult", seq, ok: reason === null, ...(reason ? { reason } : {}) });
  }

  private allowCall(address: string): boolean {
    const now = this.host.now();
    const [burst, perSecond] = this.places.has(address)
      ? [GAMES_LIMITS.worldCallBurst, GAMES_LIMITS.worldCallsPerSecond]
      : [GAMES_LIMITS.callBurst, GAMES_LIMITS.callsPerSecond];
    const c = this.calls.get(address) ?? { tokens: burst, at: now };
    c.tokens = Math.min(burst, c.tokens + ((now - c.at) / 1000) * perSecond);
    c.at = now;
    this.calls.set(address, c);
    if (c.tokens < 1) return false;
    c.tokens--;
    return true;
  }

  private run(address: string, roomId: string, msg: Record<string, unknown>): Refusal | null {
    const name = this.host.playerName(roomId, address);
    if (name === null) return "not-here";
    const args = isRecord(msg.args) ? msg.args : {};
    switch (msg.fn) {
      case "invite.open":
        return this.invite(address, name, roomId, args.addonId, null);
      case "invite.ask":
        return this.invite(address, name, roomId, args.addonId, args.player);
      case "place.enter":
        return this.enterPlace(address, name, roomId, args.addonId);
      case "banner.enter":
        return this.enterBanner(address, name, roomId, args.banner);
      case "game.unwatch":
        this.unwatch(address);
        return null;
    }
    if (typeof msg.gameId === "string" && this.places.gameOf(address) === msg.gameId) {
      if (msg.fn === "place.room") return this.places.change(address, args.startsAt);
      if (msg.fn === "place.mode") return this.places.choose(address, args.mode);
      if (msg.fn !== "game.leave") return typeof msg.fn === "string" ? this.places.move(address, msg.fn, msg.args) : "undeclared";
      this.places.leave(address);
      return null;
    }
    const g = typeof msg.gameId === "string" ? this.games.get(msg.gameId) : undefined;
    if (!g || g.roomId !== roomId) return "not-now";
    const seat = this.seat(g, address);
    switch (msg.fn) {
      case "invite.accept":
        return this.accept(g, address, name);
      case "invite.decline":
        if (g.phase !== "inviting" || g.asked?.address !== address || g.unheard) return "not-now";
        this.decline(g, address);
        return null;
      case "invite.cancel":
        if (g.phase !== "inviting" || !seat) return "not-now";
        this.remove(g, "cancelled");
        return null;
      case "game.leave":
        if (!seat) return "not-now";
        this.leave(g, address);
        return null;
      case "game.rematch":
        if (g.phase !== "result" || !seat || g.seats.some((s) => s.gone)) return "not-now";
        // The first voter may have started a room experience or joined Tag since voting.
        if (g.seats.some((s) => !this.free(s.address, roomId))) return "busy";
        if (g.seats.some((s) => this.host.blocked(address, s.address))) return "blocked";
        g.rematch.add(seat.ref);
        if (g.rematch.size === 2) this.start(g);
        this.publish(g);
        return null;
      case "game.watch":
        return this.watch(g, address);
    }
    if (typeof msg.fn !== "string" || !g.addon.calls.includes(msg.fn)) return "undeclared";
    if (g.phase !== "playing" || !g.round || !seat) return "not-now";
    const now = this.host.now();
    // A move that comes after the clock ran out does not beat the tick.
    if (now >= g.round.deadline()) return "not-now";
    const refused = g.round.move(seat.ref, msg.fn, msg.args, msg.turn, now);
    if (refused) return refused;
    this.afterChange(g);
    return null;
  }

  /** Without an invitation. */
  private enterPlace(address: string, name: string, roomId: string, addonId: unknown, via?: string): Refusal | null {
    const addon = typeof addonId === "string" ? this.addons.get(addonId) : undefined;
    if (!addon || !isPlaceKind(addon.game) || !this.host.allowed(addon.id, roomId)) return "off";
    const own = this.gameOf(address);
    const inviting = own?.phase === "inviting" && !!this.seat(own, address);
    if (this.places.has(address) || this.host.busyElsewhere(roomId, address) || (own && own.phase !== "result" && !inviting)) return "busy";
    this.endUnheard(address, "declined");
    if (own) this.remove(own, "over");
    this.unwatch(address);
    return this.places.enter(addon, address, name, roomId, via);
  }

  /** The room sees them jump into the banner. */
  private enterBanner(address: string, name: string, roomId: string, banner: unknown): Refusal | null {
    const id = typeof banner === "string" ? this.host.bannerGame(roomId, address, banner) : null;
    if (id === null) return "not-here";
    const inHall = behindHallBanner(id) !== null;
    const why = inHall ? this.host.hall.enter(address, id, banner as string) : this.enterPlace(address, name, roomId, id, banner as string);
    // What they were asked, offered or looked at here is over.
    if (!why && inHall) this.depart(address);
    if (!why) this.host.broadcast(roomId, { type: "addonLeap", roomId, address, banner: banner as string, out: false });
    return why;
  }

  private invite(address: string, name: string, roomId: string, addonId: unknown, player: unknown): Refusal | null {
    const addon = typeof addonId === "string" ? this.addons.get(addonId) : undefined;
    if (!addon || isPlaceKind(addon.game) || !this.host.allowed(addon.id, roomId)) return "off";
    const own = this.gameOf(address);
    // A new invitation replaces an open one.
    const inviting = own?.phase === "inviting" && !!this.seat(own, address);
    if (this.host.busyElsewhere(roomId, address) || (own && own.phase !== "result" && !inviting)) return "busy";
    const now = this.host.now();
    let asked: Game["asked"] = null;
    let unheard = false;
    if (player !== null) {
      player = typeof player === "string" ? this.host.findPlayer(roomId, player) : null;
      if (typeof player !== "string" || player === address) return "not-here";
      const theirName = this.host.playerName(roomId, player);
      if (theirName === null) return "not-here";
      if (this.host.blocked(address, player)) return "blocked";
      unheard = this.host.blocked(player, address);
      // Somebody who was asked is not free, also when they do not know it.
      if (!this.free(player, roomId) || (unheard && this.unheardBy(player).length > 0)) return "busy";
      const recent = (this.asks.get(address) ?? []).filter((t) => t > now - GAMES_LIMITS.askWindowMs);
      if ((this.askAgain.get(`${address}>${player}`) ?? 0) > now || recent.length >= GAMES_LIMITS.asksPerWindow) return "asked-recently";
      this.asks.set(address, [...recent, now]);
      asked = { address: player, name: theirName };
    }
    this.endUnheard(address, "declined");
    // Neither does an old result.
    for (const a of [address, unheard ? undefined : asked?.address]) {
      const old = a && this.gameOf(a);
      if (old) this.remove(old, "over");
    }
    this.unwatch(address);
    const g: Game = {
      id: `g${++this.serial}${Math.floor(this.host.random() * 36 ** 6).toString(36)}`,
      addon,
      roomId,
      phase: "inviting",
      seats: [{ ref: "p1", address, name, awayUntil: null, gone: false }],
      asked,
      unheard,
      until: now + GAMES_LIMITS.inviteMs,
      round: null,
      first: "p1",
      watchers: new Set(),
      result: null,
      finish: null,
      endedAt: 0,
      wins: { p1: 0, p2: 0 },
      rematch: new Set(),
      rev: 0,
      startedAt: 0,
    };
    this.games.set(g.id, g);
    this.seatOf.set(address, g.id);
    if (asked && !unheard) this.seatOf.set(asked.address, g.id);
    this.publish(g);
    this.publishRoom(roomId);
    return null;
  }

  private accept(g: Game, address: string, name: string): Refusal | null {
    if (g.phase !== "inviting" || this.seat(g, address)) return "not-now";
    if (g.asked && g.asked.address !== address) return "not-now";
    // They were not shown it, so it is not there for them.
    if (g.unheard || this.apart(address, g.seats[0]!.address)) return "not-now";
    const old = this.gameOf(address);
    // Their own open invitation gives way: both wanted a game.
    if (old && old !== g && old.phase !== "result" && !(old.phase === "inviting" && this.seat(old, address))) return "busy";
    if (this.host.busyElsewhere(g.roomId, address)) return "busy";
    // The one who invited may have started something else in the meantime.
    if (this.host.busyElsewhere(g.roomId, g.seats[0]!.address)) {
      this.remove(g, "cancelled");
      return "not-now";
    }
    if (old && old !== g) this.remove(old, "over");
    this.endUnheard(address, "declined");
    this.unwatch(address);
    g.seats.push({ ref: "p2", address, name, awayUntil: null, gone: false });
    g.asked = null;
    this.seatOf.set(address, g.id);
    this.takeUpScore(g);
    const turns = g.addon.rules.turns as { first?: string } | undefined;
    g.first = turns?.first === "inviter" || this.host.random() < 0.5 ? "p1" : "p2";
    g.phase = "starting";
    g.until = this.host.now() + GAMES_LIMITS.startMs;
    this.publish(g);
    this.publishRoom(g.roomId);
    return null;
  }

  private watch(g: Game, address: string): Refusal | null {
    if (g.phase === "inviting" || this.seat(g, address)) return "not-now";
    if (this.isPlaying(address) || g.watchers.size >= GAMES_LIMITS.watchers) return "busy";
    this.unwatch(address);
    g.watchers.add(address);
    this.watching.set(address, g.id);
    this.host.send(address, this.state(g, address));
    return null;
  }

  // ---- the game itself ------------------------------------------------------------------------

  private start(g: Game): void {
    const now = this.host.now();
    const rematch = g.phase === "result";
    if (rematch) g.first = other(g.first);
    g.round = (g.addon.game as RoundKind).start(g.addon.rules, { first: g.first, now });
    g.phase = "playing";
    g.result = null;
    g.rematch.clear();
    g.startedAt = now;
    this.count(g.addon.id).started++;
    for (const s of g.seats) this.host.log({ address: s.address, roomId: g.roomId, event: "start", addonId: g.addon.id, gameId: g.id });
    this.publishShow(g);
    if (rematch) this.publishRoom(g.roomId);
  }

  private step(g: Game, now: number): void {
    for (const s of g.seats) if (s.awayUntil !== null && now >= s.awayUntil) return this.leave(g, s.address);
    if (g.phase === "playing" && g.round) {
      if (now < g.round.deadline()) return;
      g.round.expire(now);
      return this.afterChange(g);
    }
    if (now < g.until) return;
    if (g.phase === "starting") {
      this.start(g);
      this.publish(g);
    } else this.remove(g, g.phase === "inviting" ? "expired" : "over");
  }

  private afterChange(g: Game): void {
    const outcome = g.round?.outcome ?? null;
    if (outcome) {
      const now = this.host.now();
      g.phase = "result";
      g.result = outcome;
      g.endedAt = now;
      const others = FINISHES.filter((f) => f !== g.finish);
      g.finish = others[Math.floor(this.host.random() * others.length)]!;
      g.until = now + GAMES_LIMITS.resultMs;
      for (const w of outcome.winners) g.wins[w]++;
      this.keepScore(g);
      this.count(g.addon.id).finished++;
      for (const s of g.seats) {
        this.host.log({ address: s.address, roomId: g.roomId, event: "end", addonId: g.addon.id, gameId: g.id, why: outcome.why, seconds: Math.round((now - g.startedAt) / 1000) });
      }
      this.publishRoom(g.roomId);
    }
    this.publishShow(g);
    this.publish(g);
  }

  private leave(g: Game, address: string): void {
    const seat = this.seat(g, address);
    // Somebody who was only asked.
    if (!seat) return this.remove(g, "cancelled");
    if (g.phase === "playing" && g.round) {
      g.round.leave(seat.ref);
      this.standUp(g, seat);
      // The one who stays sees how it ended.
      this.afterChange(g);
      return;
    }
    if (g.phase === "result" && g.seats.some((s) => s !== seat && !s.gone)) {
      this.standUp(g, seat);
      g.rematch.clear();
      this.publish(g);
      return;
    }
    this.remove(g, g.phase === "result" ? "over" : "cancelled");
  }

  private standUp(g: Game, seat: Seat): void {
    seat.gone = true;
    seat.awayUntil = null;
    this.seatOf.delete(seat.address);
    this.host.send(seat.address, { type: "addonGone", gameId: g.id, why: "over" });
  }

  private remove(g: Game, why: "over" | "cancelled" | "declined" | "expired" | "stopped"): void {
    if (!this.games.delete(g.id)) return;
    const people = new Set([...g.seats.filter((s) => !s.gone).map((s) => s.address), ...(g.asked && !g.unheard ? [g.asked.address] : []), ...g.watchers]);
    for (const a of people) {
      if (this.seatOf.get(a) === g.id) this.seatOf.delete(a);
      if (this.watching.get(a) === g.id) this.watching.delete(a);
      this.host.send(a, { type: "addonGone", gameId: g.id, why });
    }
    // An ending plays on.
    if (g.phase === "playing" && g.round?.show(this.host.now())) this.host.broadcast(g.roomId, { type: "addonShow", roomId: g.roomId, gameId: g.id, players: this.pair(g), show: null });
    this.publishRoom(g.roomId);
  }

  private decline(g: Game, asked: string): void {
    this.askAgain.set(`${g.seats[0]!.address}>${asked}`, this.host.now() + GAMES_LIMITS.askAgainMs);
    this.remove(g, "declined");
  }

  // ---- blocked people ---------------------------------------------------------------------------

  private apart(a: string, b: string): boolean {
    return this.host.blocked(a, b) || this.host.blocked(b, a);
  }

  /** Invitations to `asked` that they do not know of. */
  private unheardBy(asked: string): Game[] {
    return [...this.games.values()].filter((g) => g.unheard && g.asked?.address === asked);
  }

  /** They left, or turned to another game: for that they would have had to answer first. */
  private endUnheard(asked: string, why: "cancelled" | "declined"): void {
    for (const g of this.unheardBy(asked)) {
      if (why === "declined") this.decline(g, asked);
      else this.remove(g, why);
    }
  }

  // ---- the running score of two players -------------------------------------------------------

  /** The two in one order, whoever invited. */
  private twoOf(g: Game): { key: string; refs: [Ref, Ref] } {
    const [a, b] = this.pair(g);
    return a < b ? { key: `${g.addon.id}|${a}|${b}`, refs: ["p1", "p2"] } : { key: `${g.addon.id}|${b}|${a}`, refs: ["p2", "p1"] };
  }

  private takeUpScore(g: Game): void {
    const { key, refs } = this.twoOf(g);
    const old = this.between.get(key);
    if (!old || this.host.now() - old.at > GAMES_LIMITS.scoreMs) return;
    refs.forEach((ref, i) => (g.wins[ref] = old.wins[i]!));
  }

  private keepScore(g: Game): void {
    const { key, refs } = this.twoOf(g);
    this.between.set(key, { wins: [g.wins[refs[0]], g.wins[refs[1]]], at: this.host.now() });
  }

  // ---- helpers --------------------------------------------------------------------------------

  private gameOf(address: string): Game | undefined {
    const id = this.seatOf.get(address);
    return id === undefined ? undefined : this.games.get(id);
  }

  private seat(g: Game, address: string): Seat | undefined {
    return g.seats.find((s) => s.address === address && !s.gone);
  }

  /** Can start or accept something. Looking at an old result does not count. */
  private free(address: string, roomId: string): boolean {
    const g = this.gameOf(address);
    return !this.places.has(address) && (!g || g.phase === "result") && !this.host.busyElsewhere(roomId, address);
  }

  private inRoom(roomId: string): Game[] {
    return [...this.games.values()].filter((g) => g.roomId === roomId);
  }

  private unwatch(address: string): void {
    const id = this.watching.get(address);
    if (id === undefined) return;
    this.watching.delete(address);
    this.games.get(id)?.watchers.delete(address);
  }

  private count(addonId: string): { started: number; finished: number; refused: number } {
    let c = this.counts.get(addonId);
    if (!c) this.counts.set(addonId, (c = { started: 0, finished: 0, refused: 0 }));
    return c;
  }

  private pair(g: Game): [string, string] {
    return [g.seats[0]?.address ?? "", g.seats[1]?.address ?? ""];
  }

  private roomGame(g: Game): RoomGame | null {
    if (g.asked || g.phase === "result") return null;
    return { gameId: g.id, addonId: g.addon.id, phase: g.phase, players: g.seats.map((s) => s.address) };
  }

  private showOf(g: Game): GameShow | null {
    if (!g.round || g.seats.length < 2) return null;
    return { gameId: g.id, players: this.pair(g), show: g.phase === "playing" ? g.round.show(this.host.now()) : this.finishOf(g) };
  }

  /** Nobody won a draw, and a game may have shown it in its own way. */
  private finishOf(g: Game): FinishShow | null {
    const winner = g.result?.winners[0];
    const msAgo = this.host.now() - g.endedAt;
    if (!winner || !g.finish || g.round?.ownFinish() || msAgo >= GAMES_LIMITS.finishMs) return null;
    return { stage: "finish", finish: g.finish, winner: winner === "p1" ? 0 : 1, msAgo };
  }

  private roomMsg(roomId: string, viewer?: string): Extract<GamesMsg, { type: "addonRoom" }> {
    const games = this.inRoom(roomId).flatMap((g) => this.roomGame(g) ?? []);
    return { type: "addonRoom", roomId, games: viewer === undefined ? games : this.offersFor(viewer, games) };
  }

  /** Tell the room which games there are. The host gives each player what {@link offersFor} leaves. */
  publishRoom(roomId: string): void {
    this.host.broadcast(roomId, this.roomMsg(roomId));
  }

  private readonly lastShow = new WeakMap<Game, string>();

  private publishShow(g: Game): void {
    const show = this.showOf(g);
    if (!show) return;
    const sig = JSON.stringify(show.show && { ...show.show, msAgo: 0 });
    if ((this.lastShow.get(g) ?? "null") === sig) return;
    this.lastShow.set(g, sig);
    this.host.broadcast(g.roomId, { type: "addonShow", roomId: g.roomId, ...show });
  }

  private publish(g: Game): void {
    if (!this.games.has(g.id)) return;
    g.rev++;
    for (const s of g.seats) if (!s.gone && s.awayUntil === null) this.host.send(s.address, this.state(g, s.address));
    if (g.asked && !g.unheard) this.host.send(g.asked.address, this.state(g, g.asked.address));
    for (const w of g.watchers) this.host.send(w, this.state(g, w));
  }

  private state(g: Game, viewer: string): GameStateMsg {
    const me = this.seat(g, viewer)?.ref ?? null;
    const now = this.host.now();
    const until = g.phase === "playing" && g.round ? g.round.deadline() : g.until;
    return {
      type: "addonState",
      roomId: g.roomId,
      gameId: g.id,
      addonId: g.addon.id,
      version: g.addon.version,
      rev: g.rev,
      phase: g.phase,
      me,
      seats: g.seats.map((s) => ({ ref: s.ref, address: s.address, name: s.name, here: !s.gone && s.awayUntil === null })),
      asked: g.asked,
      msLeft: Math.max(0, until - now),
      active: g.phase === "playing" && g.round ? g.round.active() : [],
      scores: g.round?.scores() ?? null,
      game: g.round?.view() ?? null,
      you: me && g.round ? g.round.you(me) : null,
      result: g.result,
      wins: { ...g.wins },
      // Somebody who blocked the other one while they played is not asked for another round.
      rematch: g.seats.filter((s) => g.rematch.has(s.ref) && !this.host.blocked(viewer, s.address)).map((s) => s.ref),
    };
  }
}

