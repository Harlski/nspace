/** The records of the open places on the disk, in `place-records.json`. */
import fs from "node:fs";
import path from "node:path";
import { DATA_FOLDER } from "../dataFolder.js";
import { bufferedRows } from "../jsonFileCache.js";
import { checkStoreFile } from "../storeGuard.js";
import type { PlaceRows, Row } from "./placeBook.js";

const FILE = path.join(DATA_FOLDER, "place-records.json");

const rows = bufferedRows<Record<string, Row>>(
  () => FILE,
  () => {
    if (!fs.existsSync(FILE)) return {};
    try {
      const { places } = JSON.parse(fs.readFileSync(FILE, "utf8")) as { places?: Record<string, Record<string, Row>> };
      if (places && typeof places === "object") return places;
    } catch {
      // Looked at below.
    }
    checkStoreFile(FILE);
    return {};
  },
  (places) => {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = `${FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ places }), "utf8");
    fs.renameSync(tmp, FILE);
  }
);

export const placeStore: PlaceRows = rows;
/** Before the process ends. */
export const flushPlaceStore = (): void => rows.flush();
