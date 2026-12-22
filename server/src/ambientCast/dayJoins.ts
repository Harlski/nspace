/**
 * Today's public joins for the Ambient Cast, read from the Event Log a piece at a time.
 *
 * The day file grows to tens of MB and every open Main Menu asks for the cast, so parsing it
 * per request blocked the game thread for longer as the day went on. Event files are
 * append-only: each call reads only what was added since the last one.
 */
import fs from "node:fs";
import { ANALYTICS_EVENT_KINDS, eventLogFileForUtcDay } from "../eventLog.js";
import { eligibleWalletsForAmbientCast, type AmbientCastJoinRecord } from "./snapshot.js";

/** Small enough that parsing one piece is not noticeable; the loop runs between pieces. */
const READ_BYTES = 256 * 1024;

type DayJoins = {
  day: string;
  /** Bytes consumed so far (always ends at a line break). */
  offset: number;
  /** First eligible join per wallet. */
  byWallet: Map<string, AmbientCastJoinRecord>;
};

let current: DayJoins | null = null;
let refreshing: Promise<DayJoins> | null = null;

function ingest(joins: DayJoins, chunk: string): void {
  for (const line of chunk.split("\n")) {
    // Joins are a small share of the file. JSON.stringify writes `"kind":"…"` without spaces.
    if (!line.includes(`"kind":"${ANALYTICS_EVENT_KINDS.sessionStart}"`)) continue;
    let record: AmbientCastJoinRecord;
    try {
      record = JSON.parse(line) as AmbientCastJoinRecord;
    } catch {
      continue;
    }
    const key = String(record.address ?? "").replace(/\s+/g, "").toUpperCase();
    if (joins.byWallet.has(key)) continue;
    if (eligibleWalletsForAmbientCast([record], joins.day).length === 0) continue;
    const { kind, address, roomId, ts } = record;
    joins.byWallet.set(key, { kind, address, roomId, ts });
  }
}

async function refresh(day: string): Promise<DayJoins> {
  if (current?.day !== day) current = { day, offset: 0, byWallet: new Map() };
  let joins = current;
  let file: fs.promises.FileHandle;
  try {
    file = await fs.promises.open(eventLogFileForUtcDay(day), "r");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return joins;
    throw err;
  }
  try {
    if ((await file.stat()).size < joins.offset) {
      // Truncated or replaced: start over.
      joins = current = { day, offset: 0, byWallet: new Map() };
    }
    let buf = Buffer.allocUnsafe(READ_BYTES);
    for (;;) {
      const { bytesRead } = await file.read(buf, 0, buf.length, joins.offset);
      // Only consume complete lines; a half-written tail is picked up next time.
      const end = buf.subarray(0, bytesRead).lastIndexOf(10) + 1;
      if (end > 0) {
        ingest(joins, buf.toString("utf8", 0, end));
        joins.offset += end;
      }
      if (end > 0) continue;
      if (bytesRead < buf.length) return joins;
      // One line longer than the buffer.
      buf = Buffer.allocUnsafe(buf.length * 2);
    }
  } finally {
    await file.close();
  }
}

/** One join record per wallet that entered a public room on `day` (UTC). */
export async function ambientCastJoinsForDay(day: string): Promise<AmbientCastJoinRecord[]> {
  refreshing ??= refresh(day).finally(() => {
    refreshing = null;
  });
  return [...(await refreshing).byWallet.values()];
}
