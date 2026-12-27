/** A small JSON file under `server/data` that is read often and written now and then. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cachedFileRead } from "../jsonFileCache.js";
import { checkStoreFile } from "../storeGuard.js";

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "data");

export type JsonStore<T> = {
  /** Shared with other callers: only read from it. */
  read: () => T;
  /** Edits a copy of its own and saves it. Throws when that fails, with nothing changed. */
  change: (edit: (data: T) => void) => void;
};

/** `env` can move the file. `parse` gets whatever was in it, or `{}`. */
export function jsonStore<T extends object>(name: string, env: string, parse: (raw: Record<string, unknown>) => T): JsonStore<T> {
  const file = (): string => (process.env[env] ? path.resolve(process.env[env]!) : path.join(DATA_DIR, name));
  const load = (): T => {
    if (!fs.existsSync(file())) return parse({});
    try {
      const raw = JSON.parse(fs.readFileSync(file(), "utf8")) as unknown;
      return parse(raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {});
    } catch {
      checkStoreFile(file());
      return parse({});
    }
  };
  return {
    read: cachedFileRead(file, load),
    change: (edit) => {
      const data = load();
      edit(data);
      fs.mkdirSync(path.dirname(file()), { recursive: true });
      const tmp = `${file()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data), "utf8");
      fs.renameSync(tmp, file());
    },
  };
}

export function asMap<T>(v: unknown): Record<string, T> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, T>) : {};
}

export function asList<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]).filter((x) => x !== null) : [];
}
