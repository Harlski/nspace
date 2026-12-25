/** What players think of the music and effects (SQLite, `server/data/sound-feedback.sqlite`). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { SOUND_REASONS, soundInfo, type SoundRating, type SoundReason } from "./catalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** `used`: shaped a sound, so this player is owed credit. `skipped`: left out of counts and the brief. */
export type SoundReview = "new" | "used" | "skipped";

export type SoundOpinion = {
  /** Null only for general ideas. */
  rating: SoundRating | null;
  reasons: SoundReason[];
  comment: string;
  /** The player's volume for this channel at the time, 0..100, or null when it was off or unknown. */
  volume: number | null;
};

export type SoundFeedback = SoundOpinion & {
  id: number;
  /** Compact wallet key. */
  wallet: string;
  sound: string;
  version: string;
  review: SoundReview;
  createdAt: number;
  updatedAt: number;
};

export type SoundContributor = {
  /** P1 is the first player who ever gave feedback. Rows are never deleted, so numbers stay. */
  number: number;
  wallet: string;
  sounds: number;
  used: number;
  firstAt: number;
  lastAt: number;
};

type Row = {
  id: number;
  wallet: string;
  sound: string;
  version: string;
  rating: SoundRating | null;
  reasons: string;
  comment: string;
  volume: number | null;
  review: SoundReview;
  created_at: number;
  updated_at: number;
};

const fromRow = (r: Row): SoundFeedback => ({
  id: r.id,
  wallet: r.wallet,
  sound: r.sound,
  version: r.version,
  rating: r.rating,
  reasons: r.reasons.split(",").filter((x): x is SoundReason => x in SOUND_REASONS),
  comment: r.comment,
  volume: r.volume,
  review: r.review,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export class SoundFeedbackStore {
  private readonly db: Database.Database;

  static defaultPath(): string {
    const raw = process.env.SOUND_FEEDBACK_SQLITE_PATH?.trim();
    if (raw === ":memory:") return raw;
    return raw ? path.resolve(raw) : path.join(__dirname, "..", "..", "data", "sound-feedback.sqlite");
  }

  constructor(file = SoundFeedbackStore.defaultPath()) {
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new Database(file);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sound_feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        wallet TEXT NOT NULL,
        sound TEXT NOT NULL,
        version TEXT NOT NULL,
        rating TEXT,
        reasons TEXT NOT NULL,
        comment TEXT NOT NULL,
        volume INTEGER,
        review TEXT NOT NULL DEFAULT 'new',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE (wallet, sound, version)
      );
      CREATE INDEX IF NOT EXISTS sound_feedback_sound ON sound_feedback (sound, updated_at);
    `);
  }

  /** One opinion per player and version of a sound: sending again replaces it. */
  save(wallet: string, sound: string, o: SoundOpinion, now = Date.now()): void {
    const info = soundInfo(sound);
    if (!info) throw new Error(`unknown sound ${sound}`);
    // A changed opinion deserves a new look, but credit once given stays.
    this.db
      .prepare(
        `INSERT INTO sound_feedback (wallet, sound, version, rating, reasons, comment, volume, created_at, updated_at)
         VALUES (@wallet, @sound, @version, @rating, @reasons, @comment, @volume, @now, @now)
         ON CONFLICT (wallet, sound, version) DO UPDATE SET
           rating = excluded.rating, reasons = excluded.reasons, comment = excluded.comment,
           volume = excluded.volume, updated_at = excluded.updated_at,
           review = CASE review WHEN 'used' THEN 'used' ELSE 'new' END`
      )
      .run({ wallet, sound, version: info.version, rating: o.rating, reasons: o.reasons.join(","), comment: o.comment, volume: o.volume, now });
  }

  /** What this player said about the sounds as they are now. */
  mine(wallet: string): SoundFeedback[] {
    const rows = this.db.prepare("SELECT * FROM sound_feedback WHERE wallet = ?").all(wallet) as Row[];
    return rows.map(fromRow).filter((f) => soundInfo(f.sound)?.version === f.version);
  }

  /** Newest first, all versions. */
  list(sound?: string): SoundFeedback[] {
    const rows = (
      sound === undefined
        ? this.db.prepare("SELECT * FROM sound_feedback ORDER BY updated_at DESC, id DESC").all()
        : this.db.prepare("SELECT * FROM sound_feedback WHERE sound = ? ORDER BY updated_at DESC, id DESC").all(sound)
    ) as Row[];
    return rows.map(fromRow);
  }

  setReview(id: number, review: SoundReview): boolean {
    return this.db.prepare("UPDATE sound_feedback SET review = ? WHERE id = ?").run(review, id).changes > 0;
  }

  contributors(): SoundContributor[] {
    const rows = this.db
      .prepare(
        `SELECT wallet, COUNT(DISTINCT sound) AS sounds, SUM(review = 'used') AS used,
                MIN(created_at) AS firstAt, MAX(updated_at) AS lastAt
         FROM sound_feedback GROUP BY wallet ORDER BY MIN(id)`
      )
      .all() as Omit<SoundContributor, "number">[];
    return rows.map((r, i) => ({ ...r, number: i + 1 }));
  }

  close(): void {
    this.db.close();
  }
}
