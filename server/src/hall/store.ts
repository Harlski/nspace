/** Results of the games in the Experience Hall: random runs, the layout of each day, and wins against others. */
import type Database from "better-sqlite3";
import { connectedDb } from "../connected/database.js";
import type { HallGameId } from "./catalog.js";

const ready = new WeakSet<Database.Database>();

function db(): Database.Database {
  const d = connectedDb();
  if (ready.has(d)) return d;
  d.exec(`
    CREATE TABLE IF NOT EXISTS hall_best (
      game TEXT NOT NULL,
      wallet TEXT NOT NULL,
      points INTEGER NOT NULL,
      at_ms INTEGER NOT NULL,
      PRIMARY KEY (game, wallet)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS hall_daily (
      game TEXT NOT NULL,
      day TEXT NOT NULL,
      wallet TEXT NOT NULL,
      points INTEGER NOT NULL,
      at_ms INTEGER NOT NULL,
      PRIMARY KEY (game, day, wallet)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS hall_days (
      day TEXT PRIMARY KEY,
      seed TEXT NOT NULL
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS hall_wins (
      game TEXT NOT NULL,
      wallet TEXT NOT NULL,
      wins INTEGER NOT NULL,
      games INTEGER NOT NULL,
      at_ms INTEGER NOT NULL,
      PRIMARY KEY (game, wallet)
    ) WITHOUT ROWID;
  `);
  ready.add(d);
  return d;
}

export type BoardRow = { wallet: string; points: number };
/** Where a player stands among `of` people. Null without a result. */
export type Standing = { points: number; place: number; of: number } | null;

/** One board is a table with some of its rows. The earlier of two equal results is ahead. */
type Board = { table: string; points: string; where: string; args: unknown[] };
const best = (game: HallGameId): Board => ({ table: "hall_best", points: "points", where: "game = ?", args: [game] });
const daily = (game: HallGameId, day: string): Board => ({ table: "hall_daily", points: "points", where: "game = ? AND day = ? AND points > 0", args: [game, day] });
const wins = (game: HallGameId): Board => ({ table: "hall_wins", points: "wins", where: "game = ? AND wins > 0", args: [game] });

function top(b: Board, limit: number): BoardRow[] {
  return db()
    .prepare(`SELECT wallet, ${b.points} AS points FROM ${b.table} WHERE ${b.where} ORDER BY ${b.points} DESC, at_ms, wallet LIMIT ?`)
    .all(...b.args, limit) as BoardRow[];
}

function standing(b: Board, wallet: string): Standing {
  const row = db()
    .prepare(
      `WITH board AS (
         SELECT wallet, ${b.points} AS points, ROW_NUMBER() OVER (ORDER BY ${b.points} DESC, at_ms, wallet) AS place, COUNT(*) OVER () AS n
         FROM ${b.table} WHERE ${b.where}
       ) SELECT points, place, n FROM board WHERE wallet = ?`
    )
    .get(...b.args, wallet) as { points: number; place: number; n: number } | undefined;
  return row ? { points: row.points, place: row.place, of: row.n } : null;
}

export class HallStore {
  bestTop = (game: HallGameId, limit = 10): BoardRow[] => top(best(game), limit);
  bestOf = (game: HallGameId, wallet: string): Standing => standing(best(game), wallet);
  dailyTop = (game: HallGameId, day: string, limit = 10): BoardRow[] => top(daily(game, day), limit);
  dailyOf = (game: HallGameId, day: string, wallet: string): Standing => standing(daily(game, day), wallet);
  winsTop = (game: HallGameId, limit = 10): BoardRow[] => top(wins(game), limit);
  winsOf = (game: HallGameId, wallet: string): Standing => standing(wins(game), wallet);

  /** What the layouts of a day are drawn from: the same for everybody, and nobody can know it before. */
  daySeed(day: string, fresh: string): string {
    db().prepare("INSERT INTO hall_days (day, seed) VALUES (?, ?) ON CONFLICT DO NOTHING").run(day, fresh);
    return (db().prepare("SELECT seed FROM hall_days WHERE day = ?").get(day) as { seed: string }).seed;
  }

  /** Whether they had their run on the layout of that day, also one without points. */
  playedDaily(game: HallGameId, day: string, wallet: string): boolean {
    return db().prepare("SELECT 1 FROM hall_daily WHERE game = ? AND day = ? AND wallet = ?").get(game, day, wallet) !== undefined;
  }

  /** Keeps it when it beats their own. @returns whether it did. */
  addBest(game: HallGameId, wallet: string, points: number, now: number): boolean {
    if (points <= 0) return false;
    return db()
      .prepare(
        `INSERT INTO hall_best (game, wallet, points, at_ms) VALUES (?, ?, ?, ?)
         ON CONFLICT (game, wallet) DO UPDATE SET points = excluded.points, at_ms = excluded.at_ms WHERE excluded.points > points`
      )
      .run(game, wallet, points, now).changes > 0;
  }

  /** The first run of the day counts. */
  addDaily(game: HallGameId, day: string, wallet: string, points: number, now: number): void {
    db()
      .prepare("INSERT INTO hall_daily (game, day, wallet, points, at_ms) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
      .run(game, day, wallet, points, now);
  }

  addGame(game: HallGameId, wallet: string, won: boolean, now: number): void {
    db()
      .prepare(
        `INSERT INTO hall_wins (game, wallet, wins, games, at_ms) VALUES (?, ?, ?, 1, ?)
         ON CONFLICT (game, wallet) DO UPDATE SET wins = wins + excluded.wins, games = games + 1,
           at_ms = CASE WHEN excluded.wins > 0 THEN excluded.at_ms ELSE at_ms END`
      )
      .run(game, wallet, won ? 1 : 0, now);
  }
}
