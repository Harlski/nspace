import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrateWildsSnapshot, type WildsSnapshot } from "./world.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function storeFilePath(): string {
  return process.env.WILDS_STORE_FILE
    ? path.resolve(process.env.WILDS_STORE_FILE)
    : path.join(__dirname, "..", "..", "data", "wilds-state.json");
}

export function loadWildsSnapshot(): WildsSnapshot | null {
  const file = storeFilePath();
  try {
    if (!fs.existsSync(file)) return null;
    return migrateWildsSnapshot(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch (e) {
    console.error("[wilds] failed to read store", e);
    return null;
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
let pending: (() => WildsSnapshot) | null = null;

function flush(): void {
  timer = null;
  const get = pending;
  pending = null;
  if (!get) return;
  const file = storeFilePath();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(get()));
    fs.renameSync(tmp, file);
  } catch (e) {
    console.error("[wilds] failed to write store", e);
  }
}

/** Debounced write (1 s): inventories change every few seconds while gathering. */
export function scheduleWildsPersist(get: () => WildsSnapshot): void {
  pending = get;
  if (!timer) timer = setTimeout(flush, 1000);
}

export function flushWildsPersistNow(): void {
  if (timer) clearTimeout(timer);
  flush();
}
