/** Experiences, one per room (a draft, and what visitors play), and the best results on each. */
import type Database from "better-sqlite3";
import { connectedDb } from "./database.js";
import { emptyCourse, normalizeCourse, type Course } from "./coursesRules.js";

const ready = new WeakSet<Database.Database>();

function db(): Database.Database {
  const d = connectedDb();
  if (ready.has(d)) return d;
  d.exec(`
    CREATE TABLE IF NOT EXISTS courses_rooms (
      room_id TEXT PRIMARY KEY,
      draft TEXT NOT NULL,
      rev INTEGER NOT NULL,
      live TEXT,
      version INTEGER NOT NULL DEFAULT 0,
      plays INTEGER NOT NULL DEFAULT 0,
      updated_ms INTEGER NOT NULL
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS courses_best (
      room_id TEXT NOT NULL,
      wallet TEXT NOT NULL,
      ms INTEGER NOT NULL,
      score INTEGER NOT NULL,
      at_ms INTEGER NOT NULL,
      PRIMARY KEY (room_id, wallet)
    ) WITHOUT ROWID;
  `);
  ready.add(d);
  return d;
}

export type StoredCourse = { draft: Course; rev: number; live: Course | null; version: number; plays: number };
export type BestRow = { wallet: string; ms: number; score: number };

/** What makes a result comparable: another name or explanation does not. */
const rulesOf = (c: Course): string => JSON.stringify({ ...c, name: "", hint: "", minPlayers: 0, maxPlayers: 0 });

export class CourseStore {
  /** Rooms people have been in since the start. Read on every arrival, so it stays in memory. */
  private readonly cache = new Map<string, StoredCourse>();

  get(roomId: string): StoredCourse {
    let hit = this.cache.get(roomId);
    if (hit) return hit;
    const row = db().prepare("SELECT draft, rev, live, version, plays FROM courses_rooms WHERE room_id = ?").get(roomId) as
      | { draft: string; rev: number; live: string | null; version: number; plays: number }
      | undefined;
    hit = row
      ? { ...row, draft: normalizeCourse(JSON.parse(row.draft)), live: row.live ? normalizeCourse(JSON.parse(row.live)) : null }
      : { draft: emptyCourse(), rev: 0, live: null, version: 0, plays: 0 };
    if (this.cache.size > 500) this.cache.clear();
    this.cache.set(roomId, hit);
    return hit;
  }

  /** Everything that can be played, what was played most first. */
  live(): Array<{ roomId: string; name: string }> {
    return db()
      .prepare("SELECT room_id AS roomId, json_extract(live, '$.name') AS name FROM courses_rooms WHERE live IS NOT NULL ORDER BY plays DESC, room_id")
      .all() as Array<{ roomId: string; name: string }>;
  }

  saveDraft(roomId: string, draft: Course, now: number): StoredCourse {
    const rev = this.get(roomId).rev + 1;
    db()
      .prepare(
        `INSERT INTO courses_rooms (room_id, draft, rev, updated_ms) VALUES (?, ?, ?, ?)
         ON CONFLICT (room_id) DO UPDATE SET draft = excluded.draft, rev = excluded.rev, updated_ms = excluded.updated_ms`
      )
      .run(roomId, JSON.stringify(draft), rev, now);
    return this.put(roomId, { draft, rev });
  }

  /** Make the draft what visitors play, or take it away. Results start over when the rules changed. */
  setLive(roomId: string, on: boolean, now: number): StoredCourse {
    const had = this.get(roomId);
    const live = on ? had.draft : null;
    const version = on ? had.version + 1 : had.version;
    const d = db();
    d.transaction(() => {
      const lastRules = d.prepare("SELECT live FROM courses_rooms WHERE room_id = ?").get(roomId) as { live: string | null } | undefined;
      const before = lastRules?.live ? rulesOf(normalizeCourse(JSON.parse(lastRules.live))) : null;
      d.prepare("UPDATE courses_rooms SET live = ?, version = ?, updated_ms = ? WHERE room_id = ?")
        .run(live && JSON.stringify(live), version, now, roomId);
      if (live && before !== rulesOf(live)) d.prepare("DELETE FROM courses_best WHERE room_id = ?").run(roomId);
    })();
    return this.put(roomId, { live, version });
  }

  addPlay(roomId: string): void {
    db().prepare("UPDATE courses_rooms SET plays = plays + 1 WHERE room_id = ?").run(roomId);
    this.put(roomId, { plays: this.get(roomId).plays + 1 });
  }

  best(roomId: string, win: Course["win"], limit = 10): BestRow[] {
    const order = win === "score" ? "score DESC, ms ASC" : "ms ASC, score DESC";
    return db().prepare(`SELECT wallet, ms, score FROM courses_best WHERE room_id = ? ORDER BY ${order}, at_ms ASC LIMIT ?`).all(roomId, limit) as BestRow[];
  }

  /** Keep a result if it beats the player's own. */
  addResult(roomId: string, win: Course["win"], r: BestRow, now: number): boolean {
    const better = win === "score"
      ? "excluded.score > score OR (excluded.score = score AND excluded.ms < ms)"
      : "excluded.ms < ms OR (excluded.ms = ms AND excluded.score > score)";
    return db()
      .prepare(
        `INSERT INTO courses_best (room_id, wallet, ms, score, at_ms) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (room_id, wallet) DO UPDATE SET ms = excluded.ms, score = excluded.score, at_ms = excluded.at_ms
         WHERE ${better}`
      )
      .run(roomId, r.wallet, Math.round(r.ms), r.score, now).changes > 0;
  }

  private put(roomId: string, change: Partial<StoredCourse>): StoredCourse {
    const next = { ...this.get(roomId), ...change };
    this.cache.set(roomId, next);
    return next;
  }
}
