import fs from "node:fs";

/**
 * Keeps the parsed contents of a small JSON store in memory until the file changes on disk.
 * The result is shared between callers: only use it for reads. Code that edits a store must
 * parse its own copy, so that a failed write never leaves the edit behind in memory.
 */
export function cachedFileRead<T>(file: string, parse: () => T): () => T {
  let key: string | null = null;
  let value: T;
  return () => {
    const s = fs.statSync(file, { throwIfNoEntry: false });
    const next = s ? `${s.ino}:${s.size}:${s.mtimeMs}` : "";
    if (next !== key) {
      value = parse();
      key = next;
    }
    return value;
  };
}
