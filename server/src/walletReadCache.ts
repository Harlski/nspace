import type Database from "better-sqlite3";

const MAX_WALLETS = 1_000;
const MAX_AGE_MS = 10_000;

/**
 * Per-wallet values that room snapshots read from SQLite for every player, kept in memory.
 *
 * Any write to the watched tables empties the cache. TEMP triggers do that, so it holds for every
 * statement on this connection and writers have nothing to remember. A change made through another
 * connection to the file shows after at most `maxAgeMs`.
 */
export class WalletReadCache<V> {
  private readonly entries = new Map<string, { value: V; readAtMs: number }>();
  private db: Database.Database | null = null;

  constructor(
    private readonly name: string,
    private readonly maxAgeMs = MAX_AGE_MS
  ) {}

  /** Call once the tables exist. Nothing is cached before this. */
  watch(db: Database.Database, tables: readonly string[]): void {
    this.reset();
    const clearFn = `clear_${this.name}`;
    db.function(clearFn, () => {
      this.entries.clear();
      return null;
    });
    for (const table of tables) {
      for (const op of ["INSERT", "UPDATE", "DELETE"]) {
        db.exec(
          `CREATE TEMP TRIGGER IF NOT EXISTS ${clearFn}_${table}_${op}
           AFTER ${op} ON main.${table} BEGIN SELECT ${clearFn}(); END`
        );
      }
    }
    this.db = db;
  }

  /** The cached value is shared between callers: treat it as read-only. */
  get(wallet: string, read: () => V): V {
    const now = performance.now();
    const hit = this.entries.get(wallet);
    if (hit && now - hit.readAtMs < this.maxAgeMs) return hit.value;
    const value = read();
    // A value read inside a transaction may still be rolled back.
    if (this.db && !this.db.inTransaction) {
      if (this.entries.size >= MAX_WALLETS) this.entries.clear();
      this.entries.set(wallet, { value, readAtMs: now });
    }
    return value;
  }

  /** Forget everything and stop caching until the next {@link watch}. */
  reset(): void {
    this.entries.clear();
    this.db = null;
  }
}
