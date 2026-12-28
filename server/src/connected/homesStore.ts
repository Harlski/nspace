/** What is remembered about homes, in the shared `connected` database (tables `homes_*`). */
import type Database from "better-sqlite3";
import { connectedDb } from "./database.js";
import type { HomeDisplaySpots, HomePaletteId, HomeScene } from "./homesLooks.js";

/**
 * Who may use the front door of a private home:
 * - `friends`: friends knock. - `friendsIn`: friends walk in.
 * - `everyone`: everybody may knock. - `closed`: nobody.
 */
export const HOME_DOORS = ["friends", "friendsIn", "everyone", "closed"] as const;
export type HomeDoor = (typeof HOME_DOORS)[number];

export type HomeRow = {
  owner: string;
  roomId: string;
  door: HomeDoor;
  bookOpen: boolean;
  palette: HomePaletteId;
  /** Chosen achievements and souvenirs; null shows the newest ones. */
  trophies: string[] | null;
  souvenirs: string[] | null;
  /** The photo on the wall. */
  photo: number | null;
};

/** A room that is or was a home. It keeps its front door after the home has moved elsewhere. */
export type HomeRoomRow = { roomId: string; owner: string; codeOpen: boolean; displays: HomeDisplaySpots };
export type HomeNote = { id: number; author: string; text: string; at: number };
export type HomePhoto = { id: number; place: string; at: number };

export const NOTES_KEPT = 200;
export const PHOTOS_MAX = 12;

const ready = new WeakSet<Database.Database>();

function db(): Database.Database {
  const d = connectedDb();
  if (ready.has(d)) return d;
  d.exec(`
    CREATE TABLE IF NOT EXISTS homes_home (
      owner TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      door TEXT NOT NULL DEFAULT 'friends',
      book_open INTEGER NOT NULL DEFAULT 1,
      palette TEXT NOT NULL,
      trophies TEXT,
      souvenirs TEXT,
      photo INTEGER,
      since_ms INTEGER NOT NULL
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS homes_rooms (
      room_id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      code_open INTEGER NOT NULL DEFAULT 0,
      displays TEXT NOT NULL DEFAULT '{}'
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS homes_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner TEXT NOT NULL,
      author TEXT NOT NULL,
      text TEXT NOT NULL,
      at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS homes_notes_owner ON homes_notes (owner, id);
    CREATE TABLE IF NOT EXISTS homes_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner TEXT NOT NULL,
      place TEXT NOT NULL,
      at_ms INTEGER NOT NULL,
      scene TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS homes_photos_owner ON homes_photos (owner, id);
    CREATE TABLE IF NOT EXISTS homes_blocked (
      owner TEXT NOT NULL,
      wallet TEXT NOT NULL,
      PRIMARY KEY (owner, wallet)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS homes_visits (
      visitor TEXT NOT NULL,
      owner TEXT NOT NULL,
      first_ms INTEGER NOT NULL,
      PRIMARY KEY (visitor, owner)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS homes_visits_owner ON homes_visits (owner);
  `);
  ready.add(d);
  return d;
}

function parsed<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

type HomeSql = {
  owner: string;
  room_id: string;
  door: string;
  book_open: number;
  palette: HomePaletteId;
  trophies: string | null;
  souvenirs: string | null;
  photo: number | null;
};

export function getHome(owner: string): HomeRow | null {
  const r = db().prepare("SELECT * FROM homes_home WHERE owner = ?").get(owner) as HomeSql | undefined;
  return r
    ? {
        owner: r.owner,
        roomId: r.room_id,
        door: HOME_DOORS.includes(r.door as HomeDoor) ? (r.door as HomeDoor) : "friends",
        bookOpen: r.book_open === 1,
        palette: r.palette,
        trophies: parsed<string[] | null>(r.trophies, null),
        souvenirs: parsed<string[] | null>(r.souvenirs, null),
        photo: r.photo,
      }
    : null;
}

export function getHomeRoom(roomId: string): HomeRoomRow | null {
  const r = db().prepare("SELECT * FROM homes_rooms WHERE room_id = ?").get(roomId) as
    | { room_id: string; owner: string; code_open: number; displays: string }
    | undefined;
  return r
    ? { roomId: r.room_id, owner: r.owner, codeOpen: r.code_open === 1, displays: parsed<HomeDisplaySpots>(r.displays, {}) }
    : null;
}

/** Makes `roomId` the home of `owner`. Everything that belongs to the player stays. */
export function setHome(owner: string, roomId: string, palette: HomePaletteId, now: number): void {
  const d = db();
  d.transaction(() => {
    d.prepare(
      `INSERT INTO homes_home (owner, room_id, palette, since_ms) VALUES (?, ?, ?, ?)
       ON CONFLICT(owner) DO UPDATE SET room_id = excluded.room_id, palette = excluded.palette`
    ).run(owner, roomId, palette, now);
    // Another owner's leftovers in a room that changed hands do not count.
    d.prepare("DELETE FROM homes_rooms WHERE room_id = ? AND owner <> ?").run(roomId, owner);
    d.prepare("INSERT OR IGNORE INTO homes_rooms (room_id, owner) VALUES (?, ?)").run(roomId, owner);
  })();
}

export function patchHome(
  owner: string,
  p: Partial<Pick<HomeRow, "door" | "bookOpen" | "trophies" | "souvenirs" | "photo">>
): void {
  const set = (column: string, value: string | number | null): void => {
    db().prepare(`UPDATE homes_home SET ${column} = ? WHERE owner = ?`).run(value, owner);
  };
  if (p.door !== undefined) set("door", p.door);
  if (p.bookOpen !== undefined) set("book_open", p.bookOpen ? 1 : 0);
  if (p.trophies !== undefined) set("trophies", p.trophies && JSON.stringify(p.trophies));
  if (p.souvenirs !== undefined) set("souvenirs", p.souvenirs && JSON.stringify(p.souvenirs));
  if (p.photo !== undefined) set("photo", p.photo);
}

export function setCodeOpen(roomId: string, open: boolean): void {
  db().prepare("UPDATE homes_rooms SET code_open = ? WHERE room_id = ?").run(open ? 1 : 0, roomId);
}

export function setDisplays(roomId: string, displays: HomeDisplaySpots): void {
  db().prepare("UPDATE homes_rooms SET displays = ? WHERE room_id = ?").run(JSON.stringify(displays), roomId);
}

const NOTE = "SELECT id, author, text, at_ms AS at FROM homes_notes";

/** Newest first. */
export function listNotes(owner: string, limit: number): HomeNote[] {
  return db().prepare(`${NOTE} WHERE owner = ? ORDER BY id DESC LIMIT ?`).all(owner, limit) as HomeNote[];
}

export function getNote(owner: string, id: number): HomeNote | null {
  return (db().prepare(`${NOTE} WHERE owner = ? AND id = ?`).get(owner, id) as HomeNote | undefined) ?? null;
}

export function countNotes(owner: string): number {
  return (db().prepare("SELECT COUNT(*) AS n FROM homes_notes WHERE owner = ?").get(owner) as { n: number }).n;
}

export function addNote(owner: string, author: string, text: string, at: number): void {
  const d = db();
  d.transaction(() => {
    d.prepare("INSERT INTO homes_notes (owner, author, text, at_ms) VALUES (?, ?, ?, ?)").run(owner, author, text, at);
    d.prepare(
      `DELETE FROM homes_notes WHERE owner = ? AND id <= (
         SELECT id FROM homes_notes WHERE owner = ? ORDER BY id DESC LIMIT 1 OFFSET ?)`
    ).run(owner, owner, NOTES_KEPT);
  })();
}

export function deleteNote(owner: string, id: number): void {
  db().prepare("DELETE FROM homes_notes WHERE owner = ? AND id = ?").run(owner, id);
}

/** Notes `author` wrote since then: in this home, or in any. */
export function notesSince(author: string, since: number, owner?: string): number {
  const where = owner === undefined ? "" : " AND owner = ?";
  const args = owner === undefined ? [author, since] : [author, since, owner];
  return (
    db().prepare(`SELECT COUNT(*) AS n FROM homes_notes WHERE author = ? AND at_ms > ?${where}`).get(...args) as { n: number }
  ).n;
}

export function listPhotos(owner: string): HomePhoto[] {
  return db()
    .prepare("SELECT id, place, at_ms AS at FROM homes_photos WHERE owner = ? ORDER BY id DESC")
    .all(owner) as HomePhoto[];
}

export function photoScene(owner: string, id: number): (HomePhoto & { scene: HomeScene }) | null {
  const r = db()
    .prepare("SELECT id, place, at_ms AS at, scene FROM homes_photos WHERE owner = ? AND id = ?")
    .get(owner, id) as (HomePhoto & { scene: string }) | undefined;
  const scene = r ? parsed<HomeScene | null>(r.scene, null) : null;
  return r && scene ? { ...r, scene } : null;
}

export function addPhoto(owner: string, place: string, scene: HomeScene, at: number): number {
  return Number(
    db()
      .prepare("INSERT INTO homes_photos (owner, place, at_ms, scene) VALUES (?, ?, ?, ?)")
      .run(owner, place, at, JSON.stringify(scene)).lastInsertRowid
  );
}

export function deletePhoto(owner: string, id: number): void {
  db().prepare("DELETE FROM homes_photos WHERE owner = ? AND id = ?").run(owner, id);
}

export function listBlocked(owner: string): string[] {
  return (db().prepare("SELECT wallet FROM homes_blocked WHERE owner = ?").all(owner) as { wallet: string }[]).map(
    (r) => r.wallet
  );
}

export function isBlocked(owner: string, wallet: string): boolean {
  return db().prepare("SELECT 1 FROM homes_blocked WHERE owner = ? AND wallet = ?").get(owner, wallet) !== undefined;
}

export function setBlocked(owner: string, wallet: string, on: boolean): void {
  db()
    .prepare(
      on
        ? "INSERT OR IGNORE INTO homes_blocked (owner, wallet) VALUES (?, ?)"
        : "DELETE FROM homes_blocked WHERE owner = ? AND wallet = ?"
    )
    .run(owner, wallet);
}

export function noteVisit(visitor: string, owner: string, at: number): void {
  db().prepare("INSERT OR IGNORE INTO homes_visits (visitor, owner, first_ms) VALUES (?, ?, ?)").run(visitor, owner, at);
}

/** Homes this player has been in, newest first: each gives a key as a souvenir. */
export function visitedHomes(visitor: string, limit: number): { owner: string; at: number }[] {
  return db()
    .prepare("SELECT owner, first_ms AS at FROM homes_visits WHERE visitor = ? ORDER BY first_ms DESC LIMIT ?")
    .all(visitor, limit) as { owner: string; at: number }[];
}

export function countVisitors(owner: string): number {
  return (db().prepare("SELECT COUNT(*) AS n FROM homes_visits WHERE owner = ?").get(owner) as { n: number }).n;
}
