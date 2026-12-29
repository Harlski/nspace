/**
 * The world map: every room anybody may find, where it lies, who is there and what is going on.
 *
 * Only publicly listed rooms are ever sent. A private room's id is its join code, so a room that is
 * not on the list is left out completely, also as the far end of a teleporter and as "you are here".
 *
 * Nothing runs while nobody has the map open. While somebody does, one shared pass serves everyone.
 * Players the map is closed to (`access.ts`) get no answer, and no visits are written down for them.
 */
import type Database from "better-sqlite3";
import type { RoomBackgroundNeutral } from "../roomRegistry.js";
import { compactWalletKey } from "../walletAddresses.js";
import { keepGoing } from "./database.js";

export type AtlasActivity = {
  kind: "tag" | "soccer" | "community" | "maze" | "gold" | "event";
  /** `open`: still waiting for players. `available`: nobody is at it, and anybody can start it. */
  phase: "open" | "live" | "available";
  players: number;
  icon?: string;
  /** By language, `en` always there. For `community` and `event`; the rest have a name in the client. */
  titles?: Record<string, string>;
};

/** A room as the room server knows it, before places and links. */
export type AtlasSource = {
  id: string;
  name: string;
  kind: "core" | "official" | "player";
  ownerAddress: string | null;
  ownerName: string;
  width: number;
  depth: number;
  hueDeg: number | null;
  neutral: RoomBackgroundNeutral | null;
  likes: number;
  /** False for the rooms everybody passes through while they are kept off the room list. */
  preview: boolean;
};

export type AtlasRoom = AtlasSource & {
  /** Its lasting place on the map. Null for core rooms, whose places are fixed in the client. */
  slot: number | null;
  /** When somebody last built here; null when not since the map began to keep track. */
  builtAt: number | null;
  /** Rooms on this map that a door or a teleporter leads to. */
  links: string[];
};

export type AtlasLiveRoom = { id: string; players: number; activities: AtlasActivity[] };

export type AtlasMessage =
  | {
      type: "atlas";
      rooms: AtlasRoom[];
      /** Public rooms that did not fit. */
      more: number;
      visited: string[];
      saved: string[];
      live: AtlasLiveRoom[];
      /** The room the player is in; null when it is not on the map. */
      here: string | null;
      /** Guests may look, but have no wallet to travel with or to save for. */
      guest: boolean;
      serverNow: number;
    }
  /** Rooms that are not in `live` are empty and quiet. */
  | { type: "atlasLive"; live: AtlasLiveRoom[]; here: string | null }
  | { type: "atlasSaved"; roomId: string; saved: boolean; ok: boolean; reason?: "gone" | "full" | "guest" | "busy" };

export type AtlasHost = {
  now(): number;
  /** Whether the map is open to this wallet (`access.ts`). */
  open(address: string): boolean;
  /** Every room that is publicly listed right now, most important first. */
  rooms(): AtlasSource[];
  isListed(roomId: string): boolean;
  /** False for listed rooms this wallet may not enter now (land that is not open to everyone). */
  mayFind(roomId: string, address: string): boolean;
  /** The room still exists, listed or not. */
  exists(roomId: string): boolean;
  linksFrom(roomId: string): Iterable<string>;
  /** People in the room, without bots, streams and hidden admins. */
  players(roomId: string): number;
  activities(roomId: string): AtlasActivity[];
  /** The wallet was in this room before the map existed. */
  wasIn(address: string, roomId: string): boolean;
  /** Where the player is now. `session` changes when they connect again. */
  whereIs(address: string): { roomId: string; session: unknown } | null;
  send(address: string, msg: AtlasMessage): void;
};

export const ATLAS_LIMITS = {
  rooms: 600,
  saved: 200,
  linksPerRoom: 24,
  /** How often the open maps hear who is where. */
  liveMs: 2_500,
  /** How often rooms, names and links are looked up again. */
  roomsMs: 15_000,
  /** A room full of teleporters is not searched more often than this. */
  linksMs: 30_000,
  openMs: 1_000,
  saveMs: 150,
  /** Building in one room is written down at most this often. */
  builtWriteMs: 60_000,
} as const;

/** Saves of a room that mean somebody built there, unlike mining or a gate that closes. */
const BUILDING: ReadonlySet<string> = new Set([
  "placeBlock", "removeObstacle", "moveObstacle", "blockProps", "design", "floor", "signboard", "billboard",
  "marker", "teleporter", "gate", "unlockPad",
]);

/** `room_id` of the row that says older visits were taken over. No room has an empty id. */
const TAKEN_OVER = "";

type Viewer = {
  session: unknown;
  openedAt: number;
  savedAt: number;
  visited: Set<string>;
  saved: Set<string>;
  sent: string;
  /** The list of rooms this viewer has. */
  list: string;
  closed: boolean;
  /** Waits for the next pass to get the whole map. */
  due: boolean;
};

const isGuest = (address: string): boolean => address.startsWith("guest:");
const round = (n: number): number => Math.max(0, Math.floor(n));

export class Atlas {
  private readonly viewers = new Map<string, Viewer>();
  private readonly slots = new Map<string, number>();
  private readonly built = new Map<string, { at: number; written: number }>();
  private readonly links = new Map<string, { to: string[]; at: number; stale: boolean }>();
  private list: { rooms: AtlasRoom[]; ids: Set<string>; more: number; sig: string; at: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly db: Database.Database,
    private readonly host: AtlasHost
  ) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS atlas_rooms (
        room_id TEXT PRIMARY KEY, slot INTEGER UNIQUE, built_at INTEGER
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS atlas_visits (
        wallet TEXT NOT NULL, room_id TEXT NOT NULL, first_at INTEGER NOT NULL, PRIMARY KEY (wallet, room_id)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS atlas_saved (
        wallet TEXT NOT NULL, room_id TEXT NOT NULL, saved_at INTEGER NOT NULL, PRIMARY KEY (wallet, room_id)
      ) WITHOUT ROWID;
    `);
    const rows = db.prepare("SELECT room_id AS id, slot, built_at AS builtAt FROM atlas_rooms").all() as Array<{
      id: string;
      slot: number | null;
      builtAt: number | null;
    }>;
    for (const r of rows) {
      if (r.slot !== null) this.slots.set(r.id, r.slot);
      if (r.builtAt !== null) this.built.set(r.id, { at: r.builtAt, written: r.builtAt });
    }
  }

  // ---- what the room server tells ------------------------------------------------------------

  /** Invalidate before a new viewer can read the old list after a visibility change. */
  catalogChanged(): void {
    this.list = null;
  }

  /** The map was opened or closed to some players. */
  accessChanged(): void {
    for (const address of this.viewers.keys()) if (!this.host.open(address)) this.viewers.delete(address);
    // While it is closed to everybody, nobody says which rooms changed.
    this.list = null;
    this.links.clear();
  }

  /** A room was changed. Called for every change, so it does next to nothing. */
  roomSaved(roomId: string, reason: string): void {
    const links = this.links.get(roomId);
    if (links) links.stale = true;
    if (!BUILDING.has(reason)) return;
    const at = this.host.now();
    const was = this.built.get(roomId);
    if (was && at - was.written < ATLAS_LIMITS.builtWriteMs) {
      was.at = at;
      return;
    }
    this.built.set(roomId, { at, written: at });
    keepGoing("atlas built", () => {
      this.db
        .prepare("INSERT INTO atlas_rooms (room_id, built_at) VALUES (?, ?) ON CONFLICT (room_id) DO UPDATE SET built_at = excluded.built_at")
        .run(roomId, at);
    });
  }

  /** A player came into a room. Rooms that are not on the map are not written down. */
  entered(address: string, roomId: string): void {
    if (isGuest(address) || !this.host.open(address)) return;
    keepGoing("atlas visit", () => {
      const viewer = this.viewers.get(address);
      if (viewer?.visited.has(roomId) || !this.host.isListed(roomId)) return;
      viewer?.visited.add(roomId);
      this.db
        .prepare("INSERT OR IGNORE INTO atlas_visits (wallet, room_id, first_at) VALUES (?, ?, ?)")
        .run(compactWalletKey(address), roomId, this.host.now());
    });
  }

  /** One `atlas…` message from a player. */
  handle(address: string, msg: Record<string, unknown>): void {
    if (!this.host.open(address)) return;
    if (msg.type === "atlasOpen") this.open(address);
    else if (msg.type === "atlasClose") this.leave(address);
    else if (msg.type === "atlasSave") this.save(address, msg);
  }

  // ---- viewers ---------------------------------------------------------------------------------

  private open(address: string): void {
    const at = this.host.whereIs(address);
    if (!at) return;
    const now = this.host.now();
    const was = this.viewers.get(address);
    if (was && now - was.openedAt < ATLAS_LIMITS.openMs) {
      // Opened again at once: the next pass answers.
      Object.assign(was, { due: true, closed: false, session: at.session });
      return;
    }
    const viewer: Viewer = {
      session: at.session,
      openedAt: now,
      savedAt: was?.savedAt ?? 0,
      ...this.personal(address),
      sent: "",
      list: "",
      closed: false,
      due: false,
    };
    this.viewers.set(address, viewer);
    this.sendAll(address, viewer, at.roomId);
    this.timer ??= setInterval(() => this.tick(), ATLAS_LIMITS.liveMs);
    this.timer.unref?.();
  }

  private leave(address: string): void {
    // Kept until the next pass, so that opening and closing quickly stays cheap.
    const viewer = this.viewers.get(address);
    if (viewer) viewer.closed = true;
  }

  tick(): void {
    keepGoing("atlas pass", () => {
      const where = new Map<string, string>();
      for (const [address, viewer] of this.viewers) {
        const at = viewer.closed ? null : this.host.whereIs(address);
        if (at && at.session === viewer.session) where.set(address, at.roomId);
        else this.viewers.delete(address);
      }
      if (where.size === 0) return;
      const live = this.live();
      const { sig } = this.rooms();
      for (const [address, roomId] of where) {
        const viewer = this.viewers.get(address)!;
        if (viewer.list !== sig || viewer.due) this.sendAll(address, viewer, roomId, live);
        else this.sendLive(address, viewer, roomId, live);
      }
    });
    if (this.viewers.size === 0) this.stop();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.viewers.clear();
  }

  private sendAll(address: string, viewer: Viewer, roomId: string, live = this.live()): void {
    const { rooms, ids, more, sig } = this.rooms();
    viewer.due = false;
    viewer.list = sig;
    const hidden = new Set(rooms.filter((r) => !this.host.mayFind(r.id, address)).map((r) => r.id));
    const seen = (id: string): boolean => ids.has(id) && !hidden.has(id);
    const mine = live.filter((r) => seen(r.id));
    const here = seen(roomId) ? roomId : null;
    viewer.sent = JSON.stringify([mine, here]);
    this.host.send(address, {
      type: "atlas",
      rooms:
        hidden.size === 0
          ? rooms
          : rooms.filter((r) => seen(r.id)).map((r) => ({ ...r, links: r.links.filter(seen) })),
      more,
      visited: [...viewer.visited].filter(seen),
      saved: [...viewer.saved].filter(seen),
      live: mine,
      here,
      guest: isGuest(address),
      serverNow: this.host.now(),
    });
  }

  private sendLive(address: string, viewer: Viewer, roomId: string, live: AtlasLiveRoom[]): void {
    const seen = (id: string): boolean => this.rooms().ids.has(id) && this.host.mayFind(id, address);
    const mine = live.filter((r) => seen(r.id));
    const here = seen(roomId) ? roomId : null;
    const sig = JSON.stringify([mine, here]);
    if (sig === viewer.sent) return;
    viewer.sent = sig;
    this.host.send(address, { type: "atlasLive", live: mine, here });
  }

  private save(address: string, msg: Record<string, unknown>): void {
    const roomId = typeof msg.roomId === "string" ? msg.roomId.slice(0, 64) : "";
    const saved = msg.saved === true;
    const viewer = this.viewers.get(address);
    if (!roomId || !viewer) return;
    const answer = (ok: boolean, reason?: "gone" | "full" | "guest" | "busy"): void =>
      this.host.send(address, { type: "atlasSaved", roomId, saved: viewer.saved.has(roomId), ok, ...(reason ? { reason } : {}) });
    if (isGuest(address)) return answer(false, "guest");
    const now = this.host.now();
    if (now - viewer.savedAt < ATLAS_LIMITS.saveMs) return answer(false, "busy");
    viewer.savedAt = now;
    if (saved === viewer.saved.has(roomId)) return answer(true);
    if (saved) {
      if (!this.rooms().ids.has(roomId) || !this.host.mayFind(roomId, address)) return answer(false, "gone");
      if (viewer.saved.size >= ATLAS_LIMITS.saved) return answer(false, "full");
    }
    const wallet = compactWalletKey(address);
    const done = keepGoing("atlas bookmark", () => {
      if (saved) this.db.prepare("INSERT OR IGNORE INTO atlas_saved (wallet, room_id, saved_at) VALUES (?, ?, ?)").run(wallet, roomId, now);
      else this.db.prepare("DELETE FROM atlas_saved WHERE wallet = ? AND room_id = ?").run(wallet, roomId);
    });
    if (done) viewer.saved[saved ? "add" : "delete"](roomId);
    answer(done, done ? undefined : "busy");
  }

  private personal(address: string): Pick<Viewer, "visited" | "saved"> {
    const none = { visited: new Set<string>(), saved: new Set<string>() };
    if (isGuest(address)) return none;
    const wallet = compactWalletKey(address);
    keepGoing("atlas wallet", () => {
      const ids = (sql: string): string[] => (this.db.prepare(sql).all(wallet) as Array<{ id: string }>).map((r) => r.id);
      none.saved = new Set(ids("SELECT room_id AS id FROM atlas_saved WHERE wallet = ?"));
      none.visited = new Set(ids("SELECT room_id AS id FROM atlas_visits WHERE wallet = ?"));
      if (none.visited.has(TAKEN_OVER)) return;
      const now = this.host.now();
      const add = this.db.prepare("INSERT OR IGNORE INTO atlas_visits (wallet, room_id, first_at) VALUES (?, ?, ?)");
      this.db.transaction(() => {
        for (const id of [TAKEN_OVER, ...this.rooms().ids]) {
          if (none.visited.has(id) || (id !== TAKEN_OVER && !this.host.wasIn(address, id))) continue;
          add.run(wallet, id, now);
          none.visited.add(id);
        }
      })();
    });
    return none;
  }

  // ---- the shared picture ----------------------------------------------------------------------

  private live(): AtlasLiveRoom[] {
    const out: AtlasLiveRoom[] = [];
    for (const { id } of this.rooms().rooms) {
      const players = round(this.host.players(id));
      const activities = this.host.activities(id);
      if (players > 0 || activities.length > 0) out.push({ id, players, activities });
    }
    return out;
  }

  private rooms(): NonNullable<Atlas["list"]> {
    const now = this.host.now();
    if (this.list && now - this.list.at < ATLAS_LIMITS.roomsMs) return this.list;
    const all = this.host.rooms();
    const listed = all.slice(0, ATLAS_LIMITS.rooms);
    const ids = new Set(listed.map((r) => r.id));
    this.place(listed);
    const rooms = listed.map((r) => ({
      ...r,
      slot: r.kind === "core" ? null : (this.slots.get(r.id) ?? 0),
      builtAt: this.built.get(r.id)?.at ?? null,
      links: this.linksOf(r.id, now)
        .filter((id) => id !== r.id && ids.has(id))
        .slice(0, ATLAS_LIMITS.linksPerRoom),
    }));
    const sig = JSON.stringify(rooms);
    this.list = { rooms, ids, more: all.length - listed.length, sig, at: now };
    return this.list;
  }

  private linksOf(roomId: string, now: number): string[] {
    const known = this.links.get(roomId);
    if (known && (!known.stale || now - known.at < ATLAS_LIMITS.linksMs)) return known.to;
    const to = [...new Set(this.host.linksFrom(roomId))];
    this.links.set(roomId, { to, at: now, stale: false });
    return to;
  }

  /** A new room gets the free place nearest the middle and keeps it, also after a restart. */
  private place(rooms: AtlasSource[]): void {
    const homeless = rooms.filter((r) => r.kind !== "core" && !this.slots.has(r.id));
    if (homeless.length === 0) return;
    const taken = new Set(this.slots.values());
    // Places of rooms that are gone for good are free again.
    const free: Array<{ id: string; slot: number }> = [];
    for (const [id, slot] of this.slots) if (!this.host.exists(id)) free.push({ id, slot });
    keepGoing("atlas places", () => {
      const clear = this.db.prepare("DELETE FROM atlas_rooms WHERE room_id = ?");
      const set = this.db.prepare(
        "INSERT INTO atlas_rooms (room_id, slot) VALUES (?, ?) ON CONFLICT (room_id) DO UPDATE SET slot = excluded.slot"
      );
      this.db.transaction(() => {
        for (const { id, slot } of free) {
          clear.run(id);
          this.slots.delete(id);
          this.built.delete(id);
          this.links.delete(id);
          taken.delete(slot);
        }
        let next = 0;
        for (const r of homeless) {
          while (taken.has(next)) next++;
          taken.add(next);
          this.slots.set(r.id, next);
          set.run(r.id, next);
        }
      })();
    });
  }
}
