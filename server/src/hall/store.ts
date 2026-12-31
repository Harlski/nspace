/** Results of the games in the Experience Hall: random runs, the layout of each day, and wins against others. */
import type Database from "better-sqlite3";
import { connectedDb } from "../connected/database.js";
import type { HallGameId } from "./catalog.js";
import type { HallMode } from "./wire.js";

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
      moves INTEGER,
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
    CREATE TABLE IF NOT EXISTS hall_replays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game TEXT NOT NULL,
      kind TEXT NOT NULL,
      day TEXT NOT NULL,
      wallet TEXT NOT NULL,
      points INTEGER NOT NULL,
      moves INTEGER,
      who TEXT NOT NULL,
      at_ms INTEGER NOT NULL,
      code TEXT NOT NULL UNIQUE,
      tape BLOB NOT NULL,
      UNIQUE (game, kind, day, wallet)
    );
    CREATE TABLE IF NOT EXISTS hall_shared (
      code TEXT PRIMARY KEY,
      game TEXT NOT NULL,
      kind TEXT NOT NULL,
      day TEXT NOT NULL,
      wallet TEXT NOT NULL,
      points INTEGER NOT NULL,
      moves INTEGER,
      who TEXT NOT NULL,
      at_ms INTEGER NOT NULL,
      shared_ms INTEGER NOT NULL,
      tape BLOB NOT NULL
    );
  `);
  if (!(d.pragma("table_info(hall_daily)") as Array<{ name: string }>).some((c) => c.name === "moves")) d.exec("ALTER TABLE hall_daily ADD COLUMN moves INTEGER");
  ready.add(d);
  return d;
}

/** `moves`: only where they decide between equal points. */
export type BoardRow = { wallet: string; points: number; moves?: number };
/** Where a player stands among `of` people. Null without a result. */
export type Standing = { points: number; moves?: number; place: number; of: number } | null;

/** The rules of a day's run are other ones than those it once had: its results do not stand on the same board. */
const DAILY_AS: Partial<Record<HallGameId, string>> = { slide: "slide-90" };
const dailyKey = (game: HallGameId): string => DAILY_AS[game] ?? game;

/** One board is a table with some of its rows. Of two equal results the one with fewer moves is ahead, and then the earlier one. */
type Board = { table: string; points: string; moves?: string; where: string; args: unknown[] };
const best = (game: HallGameId): Board => ({ table: "hall_best", points: "points", where: "game = ?", args: [game] });
const daily = (game: HallGameId, day: string): Board => ({ table: "hall_daily", points: "points", moves: "moves", where: "game = ? AND day = ? AND points > 0", args: [dailyKey(game), day] });
const wins = (game: HallGameId): Board => ({ table: "hall_wins", points: "wins", where: "game = ? AND wins > 0", args: [game] });

const orderOf = (b: Board): string => [`${b.points} DESC`, b.moves, "at_ms", "wallet"].filter(Boolean).join(", ");
/** Without moves where there are none. */
const plain = <T extends { moves?: number | null }>({ moves, ...row }: T): Omit<T, "moves"> & { moves?: number } => (moves == null ? row : { ...row, moves });

function top(b: Board, limit: number): BoardRow[] {
  const rows = db()
    .prepare(`SELECT wallet, ${b.points} AS points, ${b.moves ?? "NULL"} AS moves FROM ${b.table} WHERE ${b.where} ORDER BY ${orderOf(b)} LIMIT ?`)
    .all(...b.args, limit) as Array<{ wallet: string; points: number; moves: number | null }>;
  return rows.map(plain);
}

function standing(b: Board, wallet: string): Standing {
  const row = db()
    .prepare(
      `WITH board AS (
         SELECT wallet, ${b.points} AS points, ${b.moves ?? "NULL"} AS moves, ROW_NUMBER() OVER (ORDER BY ${orderOf(b)}) AS place, COUNT(*) OVER () AS n
         FROM ${b.table} WHERE ${b.where}
       ) SELECT points, moves, place, n FROM board WHERE wallet = ?`
    )
    .get(...b.args, wallet) as { points: number; moves: number | null; place: number; n: number } | undefined;
  return row ? plain({ points: row.points, moves: row.moves, place: row.place, of: row.n }) : null;
}

/** Where somebody stands now, with whoever is next to them on the board. */
export type Around = Array<BoardRow & { place: number }>;
/** So many rows of a board are shown around a player. */
const AROUND = 3;
/** Only for these places. Further down it says nothing to be between two others. */
export const NAMED_PLACES = 10;
function around(b: Board, place: number): Around {
  const first = Math.max(1, place - 1);
  return top(b, first + AROUND - 1).map((r, i) => ({ ...r, place: i + 1 })).slice(first - 1);
}

/** `day`: only of a run of the day. `wallet`: with others, whoever won. */
export type ReplayOf = { game: HallGameId; kind: HallMode; day: string; wallet: string; points: number; moves?: number; /** Everybody who was in it. */ who: readonly string[]; at: number; /** What a link to it says. */ code: string };
export type ReplayRow = { id: number; wallet: string; points: number; players: number };
/** So many replays of the best runs are kept: of those alone and those with others for each game, of the others for each day. */
const REPLAYS: Record<HallMode, number> = { alone: 20, daily: 5, together: 10 };
export const REPLAY_DAYS = 30;
/** Of those that somebody has shared the last ones are kept, also when better runs have taken their place on the board. */
export const SHARED_MOST = 500;
const REPLAY_COLUMNS = "game, kind, day, wallet, points, moves, who, at_ms";
type KeptReplay = ReplayOf & { tape: Buffer };
type ReplayRecord = Omit<ReplayOf, "who" | "moves"> & { who: string; moves: number | null; tape: Buffer };
const DAY_MS = 86_400_000;
const REPLAY_ORDER = "points DESC, moves, at_ms, id";

export class HallStore {
  bestTop = (game: HallGameId, limit = 10): BoardRow[] => top(best(game), limit);
  bestOf = (game: HallGameId, wallet: string): Standing => standing(best(game), wallet);
  dailyTop = (game: HallGameId, day: string, limit = 10): BoardRow[] => top(daily(game, day), limit);
  dailyOf = (game: HallGameId, day: string, wallet: string): Standing => standing(daily(game, day), wallet);
  winsTop = (game: HallGameId, limit = 10): BoardRow[] => top(wins(game), limit);
  winsOf = (game: HallGameId, wallet: string): Standing => standing(wins(game), wallet);

  bestAround = (game: HallGameId, place: number): Around => around(best(game), place);
  dailyAround = (game: HallGameId, day: string, place: number): Around => around(daily(game, day), place);

  /** What the layouts of a day are drawn from: the same for everybody, and nobody can know it before. */
  daySeed(day: string, fresh: string): string {
    db().prepare("INSERT INTO hall_days (day, seed) VALUES (?, ?) ON CONFLICT DO NOTHING").run(day, fresh);
    return (db().prepare("SELECT seed FROM hall_days WHERE day = ?").get(day) as { seed: string }).seed;
  }

  /** Whether they had their run on the layout of that day, also one without points. */
  playedDaily(game: HallGameId, day: string, wallet: string): boolean {
    return db().prepare("SELECT 1 FROM hall_daily WHERE game = ? AND day = ? AND wallet = ?").get(dailyKey(game), day, wallet) !== undefined;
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
  addDaily(game: HallGameId, day: string, wallet: string, points: number, now: number, moves?: number): void {
    db()
      .prepare("INSERT INTO hall_daily (game, day, wallet, points, at_ms, moves) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
      .run(dailyKey(game), day, wallet, points, now, moves ?? null);
  }

  /** So many days before this one on which somebody played, the last one first. */
  pastDays(game: HallGameId, before: string, limit: number): string[] {
    const rows = db().prepare("SELECT DISTINCT day FROM hall_daily WHERE game = ? AND day < ? AND points > 0 ORDER BY day DESC LIMIT ?").all(dailyKey(game), before, limit) as Array<{ day: string }>;
    return rows.map((r) => r.day);
  }

  /** So many got points on that day. */
  playedOn(game: HallGameId, day: string): number {
    return (db().prepare("SELECT COUNT(*) AS n FROM hall_daily WHERE game = ? AND day = ? AND points > 0").get(dailyKey(game), day) as { n: number }).n;
  }

  /** Whether this run is one of those to be kept, as the board stands now. */
  wantsReplay({ game, kind, day, wallet, points, moves }: Omit<ReplayOf, "code">): boolean {
    if (points <= 0) return false;
    const own = db().prepare("SELECT points FROM hall_replays WHERE game = ? AND kind = ? AND day = ? AND wallet = ?").get(game, kind, day, wallet) as { points: number } | undefined;
    if (own && (kind === "daily" || own.points >= points)) return false;
    const ahead = db()
      .prepare("SELECT COUNT(*) AS n FROM hall_replays WHERE game = ? AND kind = ? AND day = ? AND wallet <> ? AND (points > ? OR (points = ? AND (moves IS NULL OR moves <= ?)))")
      .get(game, kind, day, wallet, points, points, moves ?? 0) as { n: number };
    return ahead.n < REPLAYS[kind];
  }

  keepReplay(r: ReplayOf, tape: Buffer): void {
    // Another run may have come first while this one was packed.
    if (!this.wantsReplay(r)) return;
    const d = db();
    d.transaction(() => {
      d.prepare("DELETE FROM hall_replays WHERE game = ? AND kind = ? AND day = ? AND wallet = ?").run(r.game, r.kind, r.day, r.wallet);
      d.prepare(`INSERT INTO hall_replays (${REPLAY_COLUMNS}, code, tape) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(r.game, r.kind, r.day, r.wallet, r.points, r.moves ?? null, JSON.stringify(r.who), r.at, r.code, tape);
      d.prepare(`DELETE FROM hall_replays WHERE game = ? AND kind = ? AND day = ? AND id NOT IN (SELECT id FROM hall_replays WHERE game = ? AND kind = ? AND day = ? ORDER BY ${REPLAY_ORDER} LIMIT ?)`)
        .run(r.game, r.kind, r.day, r.game, r.kind, r.day, REPLAYS[r.kind]);
      d.prepare("DELETE FROM hall_replays WHERE kind = 'daily' AND day < ?").run(new Date(r.at - REPLAY_DAYS * DAY_MS).toISOString().slice(0, 10));
    })();
  }

  /** Without the tapes themselves. The best first. */
  replays(game: HallGameId, kind: HallMode, day = ""): ReplayRow[] {
    return db().prepare(`SELECT id, wallet, points, json_array_length(who) AS players FROM hall_replays WHERE game = ? AND kind = ? AND day = ? ORDER BY ${REPLAY_ORDER}`).all(game, kind, day) as ReplayRow[];
  }

  replay(id: number): KeptReplay | null {
    return this.oneReplay("hall_replays", "id", id);
  }
  /** Whoever has the link sees it for longer than it is on a board. */
  replayByCode(code: string): KeptReplay | null {
    return this.oneReplay("hall_shared", "code", code) ?? this.oneReplay("hall_replays", "code", code);
  }
  private oneReplay(table: string, key: string, is: number | string): KeptReplay | null {
    const row = db().prepare(`SELECT game, kind, day, wallet, points, moves, who, at_ms AS at, code, tape FROM ${table} WHERE ${key} = ?`).get(is) as ReplayRecord | undefined;
    return row ? { ...plain(row), who: JSON.parse(row.who) as string[] } : null;
  }

  shareReplay(id: number, now: number): void {
    const d = db();
    d.transaction(() => {
      d.prepare(`INSERT OR IGNORE INTO hall_shared (${REPLAY_COLUMNS}, code, shared_ms, tape) SELECT ${REPLAY_COLUMNS}, code, ?, tape FROM hall_replays WHERE id = ?`).run(now, id);
      d.prepare("DELETE FROM hall_shared WHERE code NOT IN (SELECT code FROM hall_shared ORDER BY shared_ms DESC, rowid DESC LIMIT ?)").run(SHARED_MOST);
    })();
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
