/**
 * Personal homes. A home is an ordinary private room of its owner, with a front door (knock, and be
 * let in), a guestbook and four displays. The room keeps the normal build tools and saving; this
 * decides who may come in and what hangs on the walls. Players never get the room's code from here:
 * see docs/homes.md.
 */
import { isProfaneSignText } from "../profanityFilter.js";
import { keepGoing } from "./database.js";
import {
  HOME_FURNITURE,
  HOME_LAYOUTS,
  HOME_PALETTES,
  furnitureBlocks,
  furnitureScene,
  homeDisplayKind,
  homeFurnitureId,
  homeLayoutId,
  homePaletteId,
  layoutScene,
  planHome,
  type HomeBlock,
  type HomeDir,
  type HomeDisplayKind,
  type HomeDisplaySpot,
  type HomeDisplaySpots,
  type HomeFurnitureId,
  type HomeLayoutId,
  type HomePaletteId,
  type HomePlan,
  type HomeScene,
} from "./homesLooks.js";
import * as store from "./homesStore.js";
import { HOME_DOORS, type HomeDoor, type HomeRow } from "./homesStore.js";

export const NOTE_MAX_CHARS = 140;
export const KNOCK_MS = 60_000;
/** After "Let in": the time to walk in. */
export const PASS_MS = 2 * 60_000;
/** After losing the connection inside a home. */
const COME_BACK_MS = 10 * 60_000;
const KNOCK_AGAIN_MS = 20_000;
const KNOCK_AGAIN_REFUSED_MS = 3 * 60_000;
const KNOCKS_AT_ONCE = 6;
const NOTE_GAP_MS = 45_000;
const NOTES_PER_HOME_DAY = 5;
const NOTES_PER_DAY = 30;
const NOTES_SHOWN = 60;
const DAY_MS = 24 * 60 * 60_000;
export const TROPHIES_SHOWN = 5;
export const SOUVENIRS_SHOWN = 6;
const PICKS_LISTED = 200;
const BLOCKED_MAX = 200;
/** How far away furniture may end up, in tiles. */
const FURNISH_RADIUS = 6;
const BURST = 24;
const PER_SEC = 6;

export type HomeTrophy = { id: string; title: string; points: number };
/** `key`: from the home of the player called `name`. `item`: something they own, called `name`. */
export type HomeSouvenir = { id: string; kind: "key" | "item"; name: string };
export type HomePerson = { address: string; name: string };
export type HomeNoteWire = HomePerson & { id: number; text: string; at: number; canErase: boolean };
export type HomePhotoWire = { place: string; scene: HomeScene };
export type HomeDoorState =
  /** `in`: walk in. `knock`. `closed`: not for you. `away`: nobody to open. `none`: no home. `here`: you are inside. */
  "in" | "knock" | "closed" | "away" | "none" | "here";

export type MyHomeWire = {
  /** Null before the first home, and after its room was deleted. */
  home: {
    roomId: string;
    name: string;
    isPublic: boolean;
    here: boolean;
    door: HomeDoor;
    codeOpen: boolean;
    bookOpen: boolean;
    palette: HomePaletteId;
    photo: number | null;
    displays: HomeDisplaySpots;
    guests: HomePerson[];
    visitors: number;
    notes: number;
  } | null;
  /** The player's own rooms. `knockOnly`: an earlier home whose code still lets nobody in. */
  rooms: { id: string; name: string; isPublic: boolean; knockOnly: boolean }[];
  canCreate: boolean;
  roomLimit: number;
  layouts: readonly HomeLayoutId[];
  palettes: readonly HomePaletteId[];
  furniture: readonly HomeFurnitureId[];
  trophies: { all: HomeTrophy[]; chosen: string[]; auto: boolean; max: number };
  souvenirs: { all: HomeSouvenir[]; chosen: string[]; auto: boolean; max: number };
  photos: store.HomePhoto[];
  photosMax: number;
  canPhoto: boolean;
  blocked: HomePerson[];
  knocks: (HomePerson & { msLeft: number })[];
};

export type HomeHereWire = {
  roomId: string;
  owner: string;
  name: string;
  mine: boolean;
  bookOpen: boolean;
  notes: number;
  displays: HomeDisplaySpots;
  photo: HomePhotoWire | null;
  trophies: HomeTrophy[];
  souvenirs: HomeSouvenir[];
};

export type HomesNotice =
  | "tooFast"
  | "signIn"
  | "roomsFull"
  | "nameBad"
  | "failed"
  | "ready"
  | "moved"
  | "busyMatch"
  | "busyTag"
  | "busyFight"
  | "busy"
  | "notAtHome"
  | "noWall"
  | "noSpace"
  | "undone"
  | "nothingToUndo"
  | "photoTaken"
  | "photoNotHere"
  | "albumFull"
  | "noteThanks"
  | "noteEmpty"
  | "noteWords"
  | "noteLink"
  | "noteWait"
  | "noteLimit"
  | "noteMuted"
  | "bookClosed"
  | "knockWait"
  | "knockBusy"
  | "shownOut"
  | "blocked"
  | "doorLocked";

/** Server to client. */
export type HomesMessage = { type: "homes" } & (
  | { op: "state"; me: MyHomeWire }
  | { op: "scene"; key: string; scene: HomeScene }
  | { op: "here"; home: HomeHereWire | null }
  | { op: "book"; owner: string; notes: HomeNoteWire[]; open: boolean; canSign: boolean }
  /** `show`: open the window for it, also when the player did not ask. */
  | { op: "card"; address: string; name: string; state: HomeDoorState; waitingMs: number; show: boolean }
  /** To the owner. */
  | { op: "knock"; address: string; name: string; msLeft: number }
  | { op: "knockOver"; address: string }
  /** To the visitor. `open`: go in within `msLeft`. */
  | { op: "waiting"; address: string; name: string; msLeft: number }
  | { op: "answer"; address: string; name: string; open: boolean; msLeft: number }
  | { op: "notice"; key: HomesNotice; tone: "ok" | "warn" }
);
type Out = HomesMessage extends infer M ? (M extends HomesMessage ? Omit<M, "type"> : never) : never;

export type HomesSpot = { roomId: string; x: number; z: number };

/** The rest of the game, as homes see it. Addresses are compact (no spaces, upper case). */
export type HomesHost = {
  now(): number;
  /** Homes are open to this player (`access.ts`). */
  open(address: string): boolean;
  /** Friends are, too. Without them a door for friends would let nobody knock. */
  friendsOpen(address: string): boolean;
  isAdmin(address: string): boolean;
  isMuted(address: string): boolean;
  areFriends(a: string, b: string): boolean;
  /** `by` blocked `who` everywhere in the game, not only at their door. */
  blocked(by: string, who: string): boolean;
  name(address: string): string;
  /** In the game and visible to others. */
  isOnline(address: string): boolean;
  /** Online and available to this visitor under the owner's presence settings. */
  takesVisitors(address: string, visitor: string): boolean;
  where(address: string): HomesSpot | null;
  peopleIn(roomId: string): string[];
  ownRooms(address: string): { id: string; name: string; isPublic: boolean }[];
  /** Null for a room that is deleted or not a player's. */
  room(roomId: string): { owner: string; name: string; isPublic: boolean } | null;
  isBuilder(roomId: string, address: string): boolean;
  roomLimit(address: string): number;
  createHome(address: string, name: string, plan: HomePlan): { roomId: string; toRoom(x: number, z: number): { x: number; z: number } } | "full" | null;
  canBuild(address: string): boolean;
  /** Floor without blocks, people or anything else on it. */
  isFree(roomId: string, x: number, z: number): boolean;
  hasWall(roomId: string, x: number, z: number): boolean;
  putBlocks(address: string, roomId: string, blocks: readonly HomeBlock[]): void;
  /** Takes the blocks out that are still as they were put. Returns how many. */
  takeBlocks(address: string, roomId: string, blocks: readonly HomeBlock[]): number;
  /** The room around a spot as a picture; null where pictures are not allowed. */
  picture(address: string, at: HomesSpot): HomePhotoWire | null;
  canPicture(address: string, roomId: string): boolean;
  trophies(address: string, limit: number): HomeTrophy[];
  items(address: string): HomeSouvenir[];
  /** Brings them in, or says what keeps them. */
  bring(address: string, roomId: string): HomesNotice | null;
  toHub(address: string): void;
  send(address: string, msg: HomesMessage): void;
  log(address: string, kind: string, payload: Record<string, unknown>): void;
};

type Knock = { visitor: string; owner: string; until: number };
/** `inside`: used; it ends when they go to another room. */
type Pass = { roomId: string; until: number; inside: boolean };

const compact = (raw: unknown): string => String(raw ?? "").replace(/\s+/g, "").toUpperCase();
const isGuest = (address: string): boolean => address.startsWith("GUEST:");

export function cleanNote(raw: unknown): string {
  return [...String(raw ?? "").normalize("NFC").replace(/[\p{C}\s]+/gu, " ").trim()].slice(0, NOTE_MAX_CHARS).join("");
}

const LINK = /https?:|www\.|\b[a-z0-9-]{2,}\.(?:com|net|org|io|app|gg|xyz|me|ru|info|link|site|shop|tv|co)\b/i;

export class Homes {
  private readonly knocks = new Map<string, Knock>();
  /** Visitor and owner, until when the visitor may not knock again. */
  private readonly rests = new Map<string, number>();
  private readonly passes = new Map<string, Pass>();
  private readonly inHome = new Map<string, string>();
  private readonly budgets = new Map<string, { tokens: number; at: number }>();
  private readonly lastNote = new Map<string, number>();
  private readonly lastPut = new Map<string, { roomId: string; blocks: HomeBlock[] }>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly host: HomesHost) {}

  private send(address: string, msg: Out): void {
    // Without homes there is only the word at a shut door.
    if (msg.op !== "notice" && !this.host.open(address)) return;
    this.host.send(address, { type: "homes", ...msg } as HomesMessage);
  }

  private notice(address: string, key: HomesNotice, tone: "ok" | "warn" = "warn"): void {
    this.send(address, { op: "notice", key, tone });
  }

  private person(address: string): HomePerson {
    return { address, name: this.host.name(address) };
  }

  /** The home of a player, as long as its room exists and is theirs. */
  private home(owner: string): (HomeRow & { room: { name: string; isPublic: boolean } }) | null {
    const row = store.getHome(owner);
    const room = row && this.host.room(row.roomId);
    return row && room && room.owner === owner ? { ...row, room } : null;
  }

  private homeInRoom(roomId: string): ReturnType<Homes["home"]> {
    const owner = this.host.room(roomId)?.owner;
    const home = owner ? this.home(owner) : null;
    return home?.roomId === roomId ? home : null;
  }

  /** One room more than the limit once a home is chosen, so that everybody can have one. */
  extraRooms(addressRaw: string): number {
    return this.home(compact(addressRaw)) ? 1 : 0;
  }

  // --- The front door -----------------------------------------------------------------------------

  /** Whether they get into this room by its code, a link, a reconnect or going back. */
  mayEnter(roomId: string, addressRaw: string): boolean {
    const row = store.getHomeRoom(roomId);
    const room = row && this.host.room(roomId);
    // Not a home, or the room has another owner by now.
    if (!row || !room || room.owner !== row.owner || room.isPublic) return true;
    const address = compact(addressRaw);
    if (address === row.owner || this.host.isAdmin(address) || this.host.isBuilder(roomId, address)) return true;
    if (this.shutOut(row.owner, address)) return false;
    if (row.codeOpen || this.hasPass(address, roomId)) return true;
    return this.friendWalksIn(row.owner, address, roomId);
  }

  /** A private home whose code lets nobody in. */
  doorOnly(roomId: string): boolean {
    const row = store.getHomeRoom(roomId);
    const room = row && this.host.room(roomId);
    return !!row && !!room && room.owner === row.owner && !room.isPublic && !row.codeOpen;
  }

  /** They had the code of a home that is closed to them: show its door instead. */
  refused(roomId: string, addressRaw: string): void {
    const address = compact(addressRaw);
    const home = isGuest(address) ? null : this.homeInRoom(roomId);
    if (home && this.host.open(address) && this.host.open(home.owner)) this.sendCard(address, home.owner, true);
    else this.notice(address, "doorLocked");
  }

  /** Shut out at this door, or everywhere. */
  private shutOut(owner: string, address: string): boolean {
    return store.isBlocked(owner, address) || this.host.blocked(owner, address);
  }

  private friendWalksIn(owner: string, address: string, roomId: string): boolean {
    const home = this.home(owner);
    return home?.roomId === roomId && home.door === "friendsIn" && this.host.areFriends(owner, address);
  }

  private hasPass(address: string, roomId: string): boolean {
    const pass = this.passes.get(address);
    return pass !== undefined && pass.roomId === roomId && pass.until > this.host.now();
  }

  private doorFor(address: string, owner: string): HomeDoorState {
    const home = this.home(owner);
    if (!home || !this.host.open(owner)) return "none";
    if (this.host.where(address)?.roomId === home.roomId) return "here";
    if (home.room.isPublic || this.mayEnter(home.roomId, address)) return "in";
    if (this.shutOut(owner, address)) return "closed";
    if (home.door === "closed" || (home.door !== "everyone" && !this.host.areFriends(owner, address))) return "closed";
    return this.host.takesVisitors(owner, address) ? "knock" : "away";
  }

  private sendCard(address: string, owner: string, show = false): void {
    const knock = this.knocks.get(`${address}|${owner}`);
    this.send(address, {
      op: "card",
      ...this.person(owner),
      state: this.doorFor(address, owner),
      waitingMs: knock ? Math.max(0, knock.until - this.host.now()) : 0,
      show,
    });
  }

  private knock(address: string, owner: string): void {
    const state = this.doorFor(address, owner);
    if (state === "in") return this.enter(address, owner);
    if (state !== "knock") return this.sendCard(address, owner);
    const key = `${address}|${owner}`;
    const now = this.host.now();
    if (this.knocks.has(key)) return this.sendCard(address, owner);
    if ((this.rests.get(key) ?? 0) > now) return this.notice(address, "knockWait");
    if ([...this.knocks.values()].filter((k) => k.owner === owner).length >= KNOCKS_AT_ONCE) {
      return this.notice(address, "knockBusy");
    }
    // One door at a time.
    for (const k of [...this.knocks.values()]) if (k.visitor === address) this.dropKnock(k);
    this.knocks.set(key, { visitor: address, owner, until: now + KNOCK_MS });
    this.send(owner, { op: "knock", ...this.person(address), msLeft: KNOCK_MS });
    this.send(address, { op: "waiting", ...this.person(owner), msLeft: KNOCK_MS });
    this.schedule();
  }

  private dropKnock(k: Knock, restMs = KNOCK_AGAIN_MS): void {
    this.knocks.delete(`${k.visitor}|${k.owner}`);
    this.rests.set(`${k.visitor}|${k.owner}`, this.host.now() + restMs);
    this.send(k.owner, { op: "knockOver", address: k.visitor });
  }

  private answer(owner: string, visitor: string, letIn: boolean): void {
    const k = this.knocks.get(`${visitor}|${owner}`);
    if (!k) return this.send(owner, { op: "knockOver", address: visitor });
    this.dropKnock(k, letIn ? KNOCK_AGAIN_MS : KNOCK_AGAIN_REFUSED_MS);
    const home = this.home(owner);
    const open = letIn && home !== null && this.doorFor(visitor, owner) === "knock";
    if (open) this.passes.set(visitor, { roomId: home.roomId, until: this.host.now() + PASS_MS, inside: false });
    this.send(visitor, { op: "answer", ...this.person(owner), open, msLeft: open ? PASS_MS : 0 });
  }

  private enter(address: string, owner: string): void {
    const home = this.home(owner);
    if (!home || !(home.room.isPublic || this.mayEnter(home.roomId, address))) return this.sendCard(address, owner);
    const problem = this.host.bring(address, home.roomId);
    if (problem) this.notice(address, problem);
  }

  /** Homes were opened or closed for some players (`access.ts`). */
  accessChanged(): void {
    for (const k of [...this.knocks.values()]) {
      if (this.host.open(k.owner) && this.host.open(k.visitor)) continue;
      this.dropKnock(k, 0);
      this.send(k.visitor, { op: "answer", ...this.person(k.owner), open: false, msLeft: 0 });
    }
  }

  /** Ends knocks nobody answered, and forgets what is over. */
  expire(): void {
    const now = this.host.now();
    for (const k of [...this.knocks.values()]) {
      if (k.until > now) continue;
      this.dropKnock(k);
      // The same answer as a no, so nobody is found out.
      this.send(k.visitor, { op: "answer", ...this.person(k.owner), open: false, msLeft: 0 });
    }
    for (const [k, until] of this.rests) if (until <= now) this.rests.delete(k);
    for (const [k, p] of this.passes) if (p.until <= now) this.passes.delete(k);
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.expire();
      if (this.knocks.size > 0) this.schedule();
    }, 1000);
    this.timer.unref();
  }

  // --- Coming and going ---------------------------------------------------------------------------

  /**
   * After every arrival in a room, also the first one and after a reconnect. `playing`: they are only
   * away for a game that brings them back, so a guest is still a guest.
   */
  entered(addressRaw: string, roomId: string, playing = false): void {
    const address = compact(addressRaw);
    const pass = this.passes.get(address);
    if (pass?.inside && playing) pass.until = Infinity;
    else if (pass?.inside && pass.roomId !== roomId) this.passes.delete(address);
    const home = this.homeInRoom(roomId);
    const before = this.inHome.get(address);
    if (!home) {
      if (this.inHome.delete(address)) this.send(address, { op: "here", home: null });
    } else {
      this.inHome.set(address, roomId);
      if (address !== home.owner && !isGuest(address)) {
        // However they were let in, a lost connection does not put them out again.
        if (!home.room.isPublic) this.passes.set(address, { roomId, until: Infinity, inside: true });
        if (this.host.isOnline(address) && this.host.open(address)) {
          keepGoing("home visit", () => store.noteVisit(address, home.owner, this.host.now()));
        }
      }
      this.send(address, { op: "here", home: this.hereWire(home, address) });
      if (before !== roomId) this.tellGuests(home.owner, roomId);
    }
    if (before && before !== roomId) this.tellGuests(this.host.room(before)?.owner ?? "", before);
    // A page that was just loaded does not know about them yet.
    for (const k of this.knocks.values()) {
      if (k.owner === address) this.send(address, { op: "knock", ...this.person(k.visitor), msLeft: k.until - this.host.now() });
    }
  }

  /** In the world of a game, from which they come back to where they were. A guest is still a guest. */
  playing(address: string): void {
    const pass = this.passes.get(compact(address));
    if (pass?.inside) pass.until = Infinity;
  }

  /** The connection is gone. */
  left(addressRaw: string): void {
    const address = compact(addressRaw);
    const roomId = this.inHome.get(address);
    this.inHome.delete(address);
    this.budgets.delete(address);
    this.lastPut.delete(address);
    const pass = this.passes.get(address);
    if (pass?.inside) pass.until = this.host.now() + COME_BACK_MS;
    for (const k of [...this.knocks.values()]) if (k.visitor === address) this.dropKnock(k);
    if (roomId) this.tellGuests(this.host.room(roomId)?.owner ?? "", roomId);
  }

  /** The owner's window shows who is there. */
  private tellGuests(owner: string, roomId: string): void {
    if (owner && this.home(owner)?.roomId === roomId && this.host.where(owner)) this.sendState(owner);
  }

  private hereWire(home: NonNullable<ReturnType<Homes["home"]>>, address: string): HomeHereWire {
    const photo = home.photo === null ? null : store.photoScene(home.owner, home.photo);
    const trophies = this.host.trophies(home.owner, PICKS_LISTED);
    return {
      roomId: home.roomId,
      owner: home.owner,
      name: this.host.name(home.owner),
      mine: home.owner === address,
      bookOpen: home.bookOpen,
      notes: store.countNotes(home.owner),
      displays: store.getHomeRoom(home.roomId)?.displays ?? {},
      photo: photo && { place: photo.place, scene: photo.scene },
      trophies: pick(trophies, home.trophies, TROPHIES_SHOWN),
      souvenirs: pick(this.allSouvenirs(home.owner), home.souvenirs, SOUVENIRS_SHOWN),
    };
  }

  private allSouvenirs(owner: string): HomeSouvenir[] {
    const keys = store
      .visitedHomes(owner, PICKS_LISTED)
      .map((v): HomeSouvenir => ({ id: `key:${v.owner}`, kind: "key", name: this.host.name(v.owner) }));
    return [...keys, ...this.host.items(owner)].slice(0, PICKS_LISTED);
  }

  /** Something in the home changed: everybody there sees it. */
  private refresh(owner: string): void {
    const home = this.home(owner);
    if (home) {
      for (const [address, roomId] of this.inHome) {
        if (roomId === home.roomId) this.send(address, { op: "here", home: this.hereWire(home, address) });
      }
    }
    this.sendState(owner);
  }

  // --- The owner's window -------------------------------------------------------------------------

  private sendState(owner: string): void {
    this.send(owner, { op: "state", me: this.state(owner) });
  }

  private state(owner: string): MyHomeWire {
    const { host } = this;
    const home = this.home(owner);
    const row = store.getHome(owner);
    const rooms = host.ownRooms(owner);
    const at = host.where(owner);
    const trophies = host.trophies(owner, PICKS_LISTED);
    const souvenirs = this.allSouvenirs(owner);
    const homeRoom = home && store.getHomeRoom(home.roomId);
    const picks = <T extends { id: string }>(all: T[], chosen: string[] | null | undefined, max: number) => ({
      all,
      chosen: pick(all, chosen ?? null, max).map((x) => x.id),
      auto: !chosen,
      max,
    });
    return {
      home: home && {
        roomId: home.roomId,
        name: home.room.name,
        isPublic: home.room.isPublic,
        here: at?.roomId === home.roomId,
        door: home.door,
        codeOpen: homeRoom?.codeOpen ?? false,
        bookOpen: home.bookOpen,
        palette: home.palette,
        photo: home.photo,
        displays: homeRoom?.displays ?? {},
        guests: host.peopleIn(home.roomId).filter((a) => a !== owner).map((a) => this.person(a)),
        visitors: store.countVisitors(owner),
        notes: store.countNotes(owner),
      },
      rooms: rooms.map((r) => {
        const old = r.id === home?.roomId ? null : store.getHomeRoom(r.id);
        return { ...r, knockOnly: old?.owner === owner && !old.codeOpen && !r.isPublic };
      }),
      canCreate: rooms.length < host.roomLimit(owner) + 1,
      roomLimit: host.roomLimit(owner),
      layouts: HOME_LAYOUTS,
      palettes: HOME_PALETTES,
      furniture: HOME_FURNITURE,
      trophies: picks(trophies, row?.trophies, TROPHIES_SHOWN),
      souvenirs: picks(souvenirs, row?.souvenirs, SOUVENIRS_SHOWN),
      photos: store.listPhotos(owner),
      photosMax: store.PHOTOS_MAX,
      canPhoto: at !== null && host.canPicture(owner, at.roomId),
      blocked: store.listBlocked(owner).map((a) => this.person(a)),
      knocks: [...this.knocks.values()]
        .filter((k) => k.owner === owner)
        .map((k) => ({ ...this.person(k.visitor), msLeft: Math.max(0, k.until - host.now()) })),
    };
  }

  /** A knock or a pass for the old door never transfers to a new home. */
  private changedHome(owner: string, previous: string | undefined, roomId: string): void {
    for (const k of this.knocks.values()) {
      if (k.owner === owner) this.answer(owner, k.visitor, false);
    }
    if (previous && store.getHomeRoom(previous)?.owner === owner) {
      for (const [visitor, pass] of this.passes) {
        if (pass.roomId === previous) this.passes.delete(visitor);
      }
    }
    // Clear the old displays and show the new ones only to players in the affected rooms.
    const affected = new Set(this.host.peopleIn(roomId));
    for (const [address, at] of this.inHome) if (at === previous) affected.add(address);
    for (const address of affected) {
      const at = this.host.where(address)?.roomId;
      if (at) this.entered(address, at);
    }
  }

  private create(owner: string, msg: Record<string, unknown>): void {
    const layout = homeLayoutId(msg.layout);
    const palette = homePaletteId(msg.palette);
    const name = String(msg.name ?? "").replace(/[\p{C}\s]+/gu, " ").trim();
    if (!layout || !palette) return;
    if (!name || name.length > 48 || isProfaneSignText(name)) return this.notice(owner, "nameBad");
    const plan = planHome(layout, palette);
    const made = this.host.createHome(owner, name, plan);
    if (made === "full") return this.notice(owner, "roomsFull");
    if (!made) return this.notice(owner, "failed");
    const previous = store.getHome(owner)?.roomId;
    store.setHome(owner, made.roomId, palette, this.host.now());
    if (!previous && !this.host.friendsOpen(owner)) store.patchHome(owner, { door: "everyone" });
    const spots: HomeDisplaySpots = {};
    for (const [kind, s] of Object.entries(plan.displays) as [HomeDisplayKind, HomeDisplaySpot][]) {
      spots[kind] = { ...made.toRoom(s.x, s.z), dir: s.dir };
    }
    store.setDisplays(made.roomId, spots);
    // The first picture on the wall is the home itself.
    if (!store.getHome(owner)?.photo && store.listPhotos(owner).length < store.PHOTOS_MAX) {
      store.patchHome(owner, { photo: store.addPhoto(owner, name, layoutScene(layout, palette), this.host.now()) });
    }
    this.changedHome(owner, previous, made.roomId);
    this.host.log(owner, "home_created", { layout, palette });
    const problem = this.host.bring(owner, made.roomId);
    this.notice(owner, problem ?? "ready", problem ? "warn" : "ok");
    this.sendState(owner);
  }

  private use(owner: string, roomId: string): void {
    const room = this.host.room(roomId);
    if (!room || room.owner !== owner || this.home(owner)?.roomId === roomId) return;
    const before = store.getHome(owner);
    store.setHome(owner, roomId, before?.palette ?? "sunny", this.host.now());
    if (!before && !this.host.friendsOpen(owner)) store.patchHome(owner, { door: "everyone" });
    this.host.log(owner, "home_chosen", {});
    this.changedHome(owner, before?.roomId, roomId);
    this.notice(owner, "moved", "ok");
    this.sendState(owner);
  }

  private putDisplay(owner: string, kind: HomeDisplayKind, action: unknown): void {
    const home = this.home(owner);
    const at = this.host.where(owner);
    if (!home || at?.roomId !== home.roomId) return this.notice(owner, "notAtHome");
    const spots = { ...store.getHomeRoom(home.roomId)?.displays };
    const spot = spots[kind];
    if (action === "off") {
      delete spots[kind];
    } else if (action === "turn") {
      if (!spot) return;
      const turned = ([1, 2, 3, 4] as const)
        .map((n) => ((spot.dir + n) % 4) as HomeDir)
        .find((dir) => kind === "book" || this.wallBehind(home.roomId, spot.x, spot.z, dir));
      if (turned === undefined) return this.notice(owner, "noWall");
      spots[kind] = { ...spot, dir: turned };
    } else {
      // Facing the camera first.
      const dir = ([1, 0, 2, 3] as const).find((d) => this.wallBehind(home.roomId, at.x, at.z, d));
      if (dir === undefined && kind !== "book") return this.notice(owner, "noWall");
      spots[kind] = { x: at.x, z: at.z, dir: dir ?? 1 };
    }
    store.setDisplays(home.roomId, spots);
    this.refresh(owner);
  }

  private wallBehind(roomId: string, x: number, z: number, dir: HomeDir): boolean {
    const [dx, dz] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[dir];
    return this.host.hasWall(roomId, x - dx, z - dz);
  }

  private furnish(owner: string, id: HomeFurnitureId, turn: number, palette: HomePaletteId): void {
    const home = this.home(owner);
    const at = this.host.where(owner);
    if (!home || at?.roomId !== home.roomId) return this.notice(owner, "notAtHome");
    if (!this.host.canBuild(owner)) return this.notice(owner, "busy");
    const { w, d, blocks } = furnitureBlocks(id, turn, palette);
    const spots = Object.values(store.getHomeRoom(home.roomId)?.displays ?? {});
    const free = (x: number, z: number): boolean =>
      this.host.isFree(home.roomId, x, z) && !spots.some((s) => s.x === x && s.z === z);
    let best: { x: number; z: number; far: number } | null = null;
    for (let x = at.x - FURNISH_RADIUS; x <= at.x + FURNISH_RADIUS - w + 1; x++) {
      for (let z = at.z - FURNISH_RADIUS; z <= at.z + FURNISH_RADIUS - d + 1; z++) {
        const far = Math.hypot(x + (w - 1) / 2 - at.x, z + (d - 1) / 2 - at.z);
        if (best && best.far <= far) continue;
        let fits = true;
        for (let i = 0; fits && i < w * d; i++) fits = free(x + (i % w), z + Math.floor(i / w));
        if (fits) best = { x, z, far };
      }
    }
    if (!best) return this.notice(owner, "noSpace");
    const { x, z } = best;
    const put = blocks.map((b) => ({ ...b, x: b.x + x, z: b.z + z }));
    this.host.putBlocks(owner, home.roomId, put);
    this.lastPut.set(owner, { roomId: home.roomId, blocks: put });
    this.host.log(owner, "home_furnished", { piece: id });
  }

  private undoFurnish(owner: string): void {
    const last = this.lastPut.get(owner);
    if (!last || this.host.where(owner)?.roomId !== last.roomId || !this.host.canBuild(owner)) {
      return this.notice(owner, "nothingToUndo");
    }
    this.lastPut.delete(owner);
    const taken = this.host.takeBlocks(owner, last.roomId, last.blocks);
    this.notice(owner, taken ? "undone" : "nothingToUndo", taken ? "ok" : "warn");
  }

  private takePhoto(owner: string): void {
    if (!store.getHome(owner)) return;
    const at = this.host.where(owner);
    if (store.listPhotos(owner).length >= store.PHOTOS_MAX) return this.notice(owner, "albumFull");
    const photo = at && this.host.picture(owner, at);
    if (!photo) return this.notice(owner, "photoNotHere");
    const id = store.addPhoto(owner, photo.place, photo.scene, this.host.now());
    if (store.getHome(owner)?.photo === null) store.patchHome(owner, { photo: id });
    this.notice(owner, "photoTaken", "ok");
    this.refresh(owner);
  }

  // --- The guestbook ------------------------------------------------------------------------------

  /** The home whose guestbook they may read: their own, or the one they are in. */
  private bookFor(address: string, owner: string): ReturnType<Homes["home"]> {
    const home = this.home(owner);
    return home && (owner === address || this.host.where(address)?.roomId === home.roomId) ? home : null;
  }

  private sendBook(address: string, owner: string): void {
    const home = this.bookFor(address, owner);
    if (!home) return;
    const all = owner === address || this.host.isAdmin(address);
    this.send(address, {
      op: "book",
      owner,
      open: home.bookOpen,
      canSign: home.bookOpen && !isGuest(address) && !this.shutOut(owner, address),
      notes: store.listNotes(owner, all ? store.NOTES_KEPT : NOTES_SHOWN).map(({ author, ...n }) => ({
        ...n,
        ...this.person(author),
        canErase: all || author === address,
      })),
    });
  }

  private sign(address: string, owner: string, raw: unknown): void {
    const home = this.bookFor(address, owner);
    if (!home) return;
    const text = cleanNote(raw);
    const now = this.host.now();
    if (!home.bookOpen || this.shutOut(owner, address)) return this.notice(address, "bookClosed");
    if (this.host.isMuted(address)) return this.notice(address, "noteMuted");
    if (!text) return this.notice(address, "noteEmpty");
    if (LINK.test(text)) return this.notice(address, "noteLink");
    if (isProfaneSignText(text)) return this.notice(address, "noteWords");
    if (now - (this.lastNote.get(address) ?? -Infinity) < NOTE_GAP_MS) return this.notice(address, "noteWait");
    if (
      store.notesSince(address, now - DAY_MS, owner) >= NOTES_PER_HOME_DAY ||
      store.notesSince(address, now - DAY_MS) >= NOTES_PER_DAY
    ) {
      return this.notice(address, "noteLimit");
    }
    this.lastNote.set(address, now);
    store.addNote(owner, address, text, now);
    this.host.log(address, "home_guestbook", {});
    this.notice(address, "noteThanks", "ok");
    this.sendBook(address, owner);
    this.refresh(owner);
  }

  private erase(address: string, owner: string, id: number): void {
    const home = this.bookFor(address, owner);
    const note = home && store.getNote(owner, id);
    if (!note || (address !== owner && address !== note.author && !this.host.isAdmin(address))) return;
    store.deleteNote(owner, id);
    this.sendBook(address, owner);
    this.refresh(owner);
  }

  private block(owner: string, who: string, on: boolean): void {
    if (!who || who === owner || !this.home(owner)) return;
    if (on && store.listBlocked(owner).length >= BLOCKED_MAX) return;
    store.setBlocked(owner, who, on);
    if (on) {
      const k = this.knocks.get(`${who}|${owner}`);
      if (k) this.answer(owner, who, false);
      this.showOut(owner, who);
      this.notice(owner, "blocked", "ok");
    }
    this.sendState(owner);
  }

  private showOut(owner: string, who: string): void {
    const home = this.home(owner);
    if (!home || who === owner || isGuest(who) || this.host.isAdmin(who)) return;
    if (this.passes.get(who)?.roomId === home.roomId) this.passes.delete(who);
    if (this.host.where(who)?.roomId !== home.roomId) return;
    this.host.toHub(who);
    this.notice(who, "shownOut");
  }

  // --- Messages from the client -------------------------------------------------------------------

  private spend(address: string, cost: number): boolean {
    const now = this.host.now();
    const last = this.budgets.get(address) ?? { tokens: BURST, at: now };
    const tokens = Math.min(BURST, last.tokens + ((now - last.at) / 1000) * PER_SEC);
    this.budgets.set(address, { tokens: tokens >= cost ? tokens - cost : tokens, at: now });
    return tokens >= cost;
  }

  handle(addressRaw: string, msg: Record<string, unknown>): void {
    const me = compact(addressRaw);
    if (!this.host.open(me)) return;
    if (isGuest(me)) return this.notice(me, "signIn");
    // Pictures are small and asked for by the dozen.
    if (!this.spend(me, msg.a === "scene" ? 0.2 : 1)) return this.notice(me, "tooFast");
    this.expire();
    const other = compact(msg.address).slice(0, 64);
    const home = (): boolean => this.home(me) !== null;
    switch (msg.a) {
      case "state":
        return this.sendState(me);
      case "scene":
        return this.sendScene(me, String(msg.key ?? ""));
      case "create":
        return this.create(me, msg);
      case "use":
        return this.use(me, String(msg.roomId ?? "").toLowerCase());
      case "go":
        return this.enter(me, me);
      case "card":
        return this.sendCard(me, other);
      case "knock":
        return this.knock(me, other);
      case "cancel": {
        const k = this.knocks.get(`${me}|${other}`);
        return k && this.dropKnock(k);
      }
      case "enter":
        return this.enter(me, other);
      case "answer":
        return this.answer(me, other, msg.open === true);
      case "door":
        if (!home() || !HOME_DOORS.includes(msg.door as HomeDoor)) return;
        store.patchHome(me, { door: msg.door as HomeDoor });
        return this.sendState(me);
      case "code": {
        const row = store.getHomeRoom(String(msg.roomId ?? "").toLowerCase());
        if (!row || row.owner !== me || this.host.room(row.roomId)?.owner !== me) return;
        store.setCodeOpen(row.roomId, msg.open === true);
        return this.sendState(me);
      }
      case "bookOpen":
        if (!home()) return;
        store.patchHome(me, { bookOpen: msg.open === true });
        this.sendBook(me, me);
        return this.refresh(me);
      case "display": {
        const kind = homeDisplayKind(msg.kind);
        return kind ? this.putDisplay(me, kind, msg.do) : undefined;
      }
      case "pins": {
        if (!home() || (msg.kind !== "trophies" && msg.kind !== "souvenirs")) return;
        const all: { id: string }[] =
          msg.kind === "trophies" ? this.host.trophies(me, PICKS_LISTED) : this.allSouvenirs(me);
        const ids = Array.isArray(msg.ids) ? msg.ids.slice(0, 50).map(String) : null;
        const max = msg.kind === "trophies" ? TROPHIES_SHOWN : SOUVENIRS_SHOWN;
        const chosen = ids && [...new Set(ids)].filter((id) => all.some((x) => x.id === id)).slice(0, max);
        store.patchHome(me, { [msg.kind]: chosen });
        return this.refresh(me);
      }
      case "furnish": {
        const piece = homeFurnitureId(msg.piece);
        const palette = homePaletteId(msg.palette);
        return piece && palette ? this.furnish(me, piece, Number(msg.turn) || 0, palette) : undefined;
      }
      case "undo":
        return this.undoFurnish(me);
      case "photo":
        return this.takePhoto(me);
      case "hang": {
        const id = msg.id === null ? null : Number(msg.id);
        if (!home() || (id !== null && !store.listPhotos(me).some((p) => p.id === id))) return;
        store.patchHome(me, { photo: id });
        return this.refresh(me);
      }
      case "dropPhoto": {
        const id = Number(msg.id);
        if (store.getHome(me)?.photo === id) store.patchHome(me, { photo: null });
        if (Number.isSafeInteger(id)) store.deletePhoto(me, id);
        return this.refresh(me);
      }
      case "book":
        return this.sendBook(me, other);
      case "sign":
        return this.sign(me, other, msg.text);
      case "erase":
        return Number.isSafeInteger(msg.id) ? this.erase(me, other, msg.id as number) : undefined;
      case "block":
        return this.block(me, other, msg.on === true);
      case "showOut":
        return this.showOut(me, other);
    }
  }

  /** `look:<layout>:<palette>`, `piece:<furniture>:<palette>` or `photo:<id>`. */
  private sendScene(address: string, key: string): void {
    const [kind, a, b] = key.split(":");
    const palette = homePaletteId(b);
    const layout = homeLayoutId(a);
    const piece = homeFurnitureId(a);
    const scene =
      kind === "look" && layout && palette
        ? layoutScene(layout, palette)
        : kind === "piece" && piece && palette
          ? furnitureScene(piece, palette)
          : kind === "photo" && Number.isSafeInteger(Number(a))
            ? store.photoScene(address, Number(a))?.scene
            : undefined;
    if (scene) this.send(address, { op: "scene", key, scene });
  }
}

/** The chosen ones that still exist, or the first ones. */
function pick<T extends { id: string }>(all: readonly T[], chosen: readonly string[] | null, max: number): T[] {
  if (!chosen) return all.slice(0, max);
  return chosen.flatMap((id) => all.find((x) => x.id === id) ?? []).slice(0, max);
}
