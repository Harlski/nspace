import { normalizeRoomId } from "./roomLayouts.js";

/**
 * Admin debug (Admin > Bots): how many bots a room may have. Two kinds of bots ask here: the
 * `[NPC]` wanderers in `rooms.ts`, and a script outside the server that reports in every second
 * (`scripts/land-agents.ts`). Kept in memory only, so a server restart brings every bot back.
 */
type Script = { total: number; here: number; at: number };

/** A script that has not reported for this long has stopped. */
const SCRIPT_GONE_MS = 5000;

const limits = new Map<string, number>();
const scripts = new Map<string, Script>();

/** Pass the room's full number to go back to no limit. */
export function limitBots(roomId: string, count: number, total: number): void {
  const id = normalizeRoomId(roomId);
  if (count >= total) limits.delete(id);
  else limits.set(id, Math.max(0, Math.floor(count)));
}

/** How many of a room's `total` bots may be there. */
export function allowedBots(roomId: string, total: number): number {
  return Math.min(total, limits.get(normalizeRoomId(roomId)) ?? total);
}

/** A bot script says how many bots it has and how many are in the room; the answer is how many may stay. */
export function reportBotScript(roomId: string, total: number, here: number, now = Date.now()): number {
  scripts.set(normalizeRoomId(roomId), { total, here, at: now });
  return allowedBots(roomId, total);
}

export function runningBotScript(roomId: string, now = Date.now()): Script | null {
  const script = scripts.get(normalizeRoomId(roomId));
  return script && now - script.at < SCRIPT_GONE_MS ? script : null;
}
