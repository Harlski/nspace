/**
 * When the server says no, the player gets a message and nobody else ever knew. This reads that
 * from the message itself, at the one place where answers are sent, so every refusal is logged,
 * the ones added later too.
 */

export type Refusal = { what: string; why: string; x?: number; z?: number };

/** The player is typing or dragging a text; the panel shows it and they just go on. */
const NOT_A_REFUSAL: ReadonlySet<string> = new Set(["voxelTextResult"]);

/** The client asks these by itself while the mining bar fills. */
const MINING_GOES_ON: ReadonlySet<string> = new Set([
  "Keep standing beside the block until the bar is full.",
  "Wait a moment before completing the claim.",
]);

const WHAT: Record<string, string> = {
  blockClaimResult: "mine",
  designStampResult: "prefab",
  undoResult: "undo",
  roomActionResult: "room",
  roomThumbsUpResult: "thumbs up",
  miningChallengeResult: "mining challenge",
  joinRoomFailed: "enter room",
  shaperReturnFailed: "leave the Shaper",
  directInviteError: "Play Space",
  addonResult: "game",
  gateWalkBlocked: "gate",
};

/** Short messages on the screen. With `tone: "warn"` they say why something did not work. */
const NOTICES: Record<string, string> = { wildsNotice: "Wilds", landNotice: "land", goldNotice: "gold room" };

function tile(msg: Record<string, unknown>): { x?: number; z?: number } {
  const { x, z } = msg;
  return typeof x === "number" && typeof z === "number" && Number.isFinite(x) && Number.isFinite(z) ? { x, z } : {};
}

/** Null when `msg` is not the server refusing something. */
export function refusalOf(msg: { type: string }): Refusal | null {
  const m = msg as { type: string; ok?: unknown; reason?: unknown; code?: unknown } & Record<string, unknown>;
  const why = (v: unknown): string => String(v ?? "").slice(0, 120);
  if (NOT_A_REFUSAL.has(m.type)) return null;
  if (m.type === "error") return m.code ? { what: "action", why: why(m.code) } : null;
  if (m.type === "gateWalkBlocked") return { what: "gate", why: "No way through", ...tile(m) };
  if (m.type === "joinRoomFailed" || m.type === "shaperReturnFailed") return { what: WHAT[m.type]!, why: why(m.reason) };
  if (m.type === "directInviteError") return { what: WHAT[m.type]!, why: why(m.code) };
  if (NOTICES[m.type]) return m.tone === "warn" ? { what: NOTICES[m.type]!, why: why(m.text ?? m.key) } : null;
  if (m.ok !== false || MINING_GOES_ON.has(String(m.reason))) return null;
  return { what: WHAT[m.type] ?? m.type, why: why(m.reason ?? m.code) || "No reason given", ...tile(m) };
}

/** The same answer to somebody who keeps trying: one line per this long, with a count. */
const REPEAT_MS = 4000;

export type RefusalThrottle = { key: string; at: number; skipped: number };

export function noteRefusal(state: RefusalThrottle, r: Refusal, nowMs: number): { log: boolean; skipped: number } {
  const key = `${r.what}:${r.why}:${r.x ?? ""},${r.z ?? ""}`;
  if (key === state.key && nowMs - state.at < REPEAT_MS) {
    state.skipped += 1;
    return { log: false, skipped: 0 };
  }
  const skipped = key === state.key ? state.skipped : 0;
  Object.assign(state, { key, at: nowMs, skipped: 0 });
  return { log: true, skipped };
}
