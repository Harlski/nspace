import fs from "node:fs";
import path from "node:path";
import { observed } from "./addons/host.js";

/** Changes whenever the file is replaced or edited; "" while it does not exist. */
function fileKey(file: string): string {
  const s = fs.statSync(file, { throwIfNoEntry: false });
  return s ? `${s.ino}:${s.size}:${s.mtimeMs}` : "";
}

/**
 * Keeps the parsed contents of a small JSON store in memory until the file changes on disk.
 * The result is shared between callers: only use it for reads. Code that edits a store must
 * parse its own copy, so that a failed write never leaves the edit behind in memory.
 * Pass a function for a path that `.env` can move: that file is loaded after the imports.
 */
export function cachedFileRead<T>(file: string | (() => string), parse: () => T): () => T {
  let key: string | null = null;
  let value: T;
  const read = observed("store read: " + path.basename(typeof file === "string" ? file : file()), parse);
  return () => {
    const next = fileKey(typeof file === "string" ? file : file());
    if (next !== key) {
      value = read();
      key = next;
    }
    return value;
  };
}

const SAVE_DELAY_MS = 4_000;

/**
 * Rows of a JSON store that changes all day, kept in memory. Changed rows are saved together,
 * at most once per `SAVE_DELAY_MS`, through the store's own `write`. A crash loses the changes
 * since the last save, so use it only for rows that may be lost, and call `flush` on shutdown.
 * Edits made to the file from outside are picked up; a row that is not saved yet wins over them.
 */
export function bufferedRows<T>(
  file: () => string,
  read: () => Record<string, T>,
  write: (rows: Record<string, T>) => void
): {
  /** Shared with other callers: only read from it. */
  all: () => Readonly<Record<string, T>>;
  set: (id: string, row: T) => void;
  flush: () => void;
} {
  let key: string | null = null;
  let rows: Record<string, T> = {};
  const unsaved = new Map<string, T>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const load = (): Record<string, T> => {
    const next = fileKey(file());
    if (next !== key) {
      rows = read();
      for (const [id, row] of unsaved) rows[id] = row;
      key = next;
    }
    return rows;
  };
  const scheduleFlush = (): void => {
    timer ??= setTimeout(flush, SAVE_DELAY_MS).unref();
  };
  const flush = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (unsaved.size === 0) return;
    try {
      write(load());
      key = fileKey(file());
      unsaved.clear();
    } catch (err) {
      // Disk full, for example. The rows stay in memory and the next save has them too.
      console.error(`[json-store] could not save ${file()}:`, err);
      scheduleFlush();
    }
  };
  return {
    all: load,
    set: (id, row) => {
      load()[id] = row;
      unsaved.set(id, row);
      scheduleFlush();
    },
    flush,
  };
}
