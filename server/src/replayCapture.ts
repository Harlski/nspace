/**
 * What the Event Log needs so a visit can be played back later (see
 * `docs/adr/0031-session-replay.md`). Pure helpers; `rooms.ts` does the logging.
 */
import { DEFAULT_PATH_MOVE_SPEED } from "./pathPosition.js";
import type { ConnPathMoveState } from "./playerPathPose.js";

/**
 * Event kinds only replay reads. None may start with `move_`, `place_`, `set_` and the like:
 * Analytics 2.0 counts those as building.
 */
export const REPLAY_EVENT_KINDS = {
  /** The player was put somewhere without walking: a teleporter, a room change, a warp. */
  arrive: "player_arrive",
  /** The player let go before getting there (joystick release, stop). */
  stop: "walk_stop",
  /** A click on a tile with no way to it. Usually the client already sees that and says so. */
  blocked: "walk_blocked",
  /** A click on a block whose NIM is gone for now. */
  empty: "mine_empty",
  /** A walk the player did not click for: through a gate, to a Wilds target, a speed change. */
  auto: "walk_auto",
  /** The server said no: what the player asked for and why not (`replay/refusals.ts`). */
  refused: "refused",
} as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * The walk as `[x, z, layer, …]`: where it starts, each corner, and where it ends. Tiles on a
 * straight line between two corners are left out, so most walks are 2 to 4 points.
 */
export function routeForLog(
  start: { x: number; z: number },
  queue: readonly { x: number; z: number; layer: 0 | 1 }[]
): number[] {
  const first = queue[0];
  if (!first) return [];
  const out = [round2(start.x), round2(start.z), first.layer];
  let prev: { x: number; z: number; layer: 0 | 1 } = { x: start.x, z: start.z, layer: first.layer };
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!;
    const next = queue[i + 1];
    const straight =
      next !== undefined &&
      next.layer === at.layer &&
      prev.layer === at.layer &&
      Math.sign(at.x - prev.x) === Math.sign(next.x - at.x) &&
      Math.sign(at.z - prev.z) === Math.sign(next.z - at.z) &&
      // Same heading, not only the same quadrant (free movement on the pitch).
      Math.abs((at.x - prev.x) * (next.z - at.z) - (at.z - prev.z) * (next.x - at.x)) < 1e-6;
    if (!straight) out.push(round2(at.x), round2(at.z), at.layer);
    prev = at;
  }
  return out;
}

/** Extra `move_to` fields: the route taken, and the speed when it is not the usual one. */
export function walkPayloadForLog(
  move: ConnPathMoveState | null
): { route?: number[]; speed?: number } {
  if (!move || move.pathQueue.length === 0) return {};
  const speed = move.speed ?? DEFAULT_PATH_MOVE_SPEED;
  return {
    route: routeForLog(move.startPose, move.pathQueue),
    ...(speed !== DEFAULT_PATH_MOVE_SPEED ? { speed: round2(speed) } : {}),
  };
}

/** Same dead end clicked over and over: one line per this long, with a count. */
export const BLOCKED_CLICK_REPEAT_MS = 500;
/** Different ones in quick succession: at most one line per this long, whatever a client sends. */
export const BLOCKED_CLICK_MIN_GAP_MS = 120;
/** Tiles further out than any room reaches are not clicks. */
const MAX_CLICK_COORD = 4096;

export type BlockedClickState = { key: string; at: number; skipped: number };

/**
 * Whether to log this click that led nowhere. Repeats left out are counted on the next line, so
 * frantic clicking stays visible without a line for each one.
 */
export function noteBlockedClick(
  state: BlockedClickState,
  key: string,
  nowMs: number
): { log: boolean; skipped: number } {
  if (key === state.key && nowMs - state.at < BLOCKED_CLICK_REPEAT_MS) {
    state.skipped += 1;
    return { log: false, skipped: 0 };
  }
  if (nowMs - state.at < BLOCKED_CLICK_MIN_GAP_MS) return { log: false, skipped: 0 };
  const skipped = key === state.key ? state.skipped : 0;
  state.key = key;
  state.at = nowMs;
  state.skipped = 0;
  return { log: true, skipped };
}

export function isPlausibleClick(x: number, z: number): boolean {
  return Math.abs(x) <= MAX_CLICK_COORD && Math.abs(z) <= MAX_CLICK_COORD;
}

export type SessionDevice = "phone" | "tablet" | "desktop";

/** Coarse device type from a browser's User-Agent. The string itself is not kept. */
export function deviceFromUserAgent(ua: string | undefined): SessionDevice | undefined {
  if (!ua) return undefined;
  if (/iPad|Tablet|PlayBook|Silk(?!.*Mobile)|Android(?!.*Mobile)/i.test(ua)) return "tablet";
  if (/iPhone|iPod|Mobile|Android/i.test(ua)) return "phone";
  return "desktop";
}
