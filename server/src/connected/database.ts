import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const defaultFile = join(dirname(fileURLToPath(import.meta.url)), "../../data/connected.sqlite");
let db: Database.Database | undefined;

/** One connection for what players keep outside their rooms. Each feature owns its tables and migrations. */
export function connectedDb(): Database.Database {
  if (db?.open) return db;
  const override = process.env.CONNECTED_SQLITE_PATH?.trim();
  const file = override || (process.env.NODE_TEST_CONTEXT ? ":memory:" : defaultFile);
  let opened: Database.Database | undefined;
  try {
    if (file !== ":memory:") mkdirSync(dirname(resolve(file)), { recursive: true });
    opened = new Database(file);
    opened.pragma("journal_mode = WAL");
    opened.pragma("foreign_keys = ON");
    db = opened;
    return db;
  } catch (error) {
    opened?.close();
    // Going on without it would look like everything in it was lost, and would save over that.
    throw new Error(
      `[data] Refusing to start: ${file} cannot be used (${(error as Error).message}). It is left as it is. ` +
        `Restore it, or move the file away to start without what is in it. ` +
        `Steps: "Damaged data files" in docs/live-service-implementation.md`,
      { cause: error }
    );
  }
}

/**
 * For writes that something else waits for, such as entering a room or the room tick. An error there
 * would end the process, and a full disk must only cost what could not be written down.
 */
export function keepGoing(what: string, write: () => void): boolean {
  try {
    write();
    return true;
  } catch (error) {
    console.error(`[connected] ${what} failed`, error);
    return false;
  }
}

export function closeConnectedDb(): void {
  db?.close();
  db = undefined;
}
