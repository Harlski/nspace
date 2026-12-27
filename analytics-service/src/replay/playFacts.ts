/**
 * What Automation Review and the first-steps report count, collected while a day-file is read
 * for the replay index (one read, not two). Times and places only.
 */
import type { EventRecord } from "../eventLogAnalytics.js";
import { num } from "./motion.js";

/** Playing without a break: nothing done for this long ends it. */
export const BREAK_MS = 5 * 60_000;
/** Longest wait from getting a block to the next walk that still counts as a pause. */
const MAX_PAUSE_MS = 20_000;

export type SessionFacts = {
  address: string;
  /** When each block was mined, and which one, in order. */
  minedAt: number[];
  blocks: number[];
  /** Ms from getting a block to the next walk. */
  pauses: number[];
  /** Play without a break: `[from, to, …]`. */
  stretches: number[];
  /** When the player first did this in the session. */
  first: Partial<Record<Step, number>>;
};

/** What a new player gets to, in the usual order. Talking stands by itself. */
export const STEPS = ["walk", "mine", "nim", "talk"] as const;
export type Step = (typeof STEPS)[number];

const STEP_OF: Record<string, Step> = {
  move_to: "walk",
  begin_block_claim: "mine",
  claim_block: "nim",
  gameplay_nim_earned: "nim",
  chat: "talk",
  whisper: "talk",
};

/** Things the server does by itself, or that say nothing about somebody playing. */
const NOT_PLAYING = new Set(["session_start", "session_end", "chat_backlog_delivered", "walk_auto", "walk_stop"]);

/** The same block gives the same number on every day. */
function blockId(roomId: string, x: number, z: number): number {
  let h = 2166136261;
  for (const c of `${roomId}|${x},${z}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h | 0;
}

export class PlayFacts {
  readonly sessions = new Map<string, SessionFacts>();
  /** Sessions whose last mined block has had no walk after it yet. */
  private readonly waiting = new Set<string>();

  push(rec: EventRecord): void {
    if (NOT_PLAYING.has(rec.kind)) return;
    let s = this.sessions.get(rec.sessionId);
    if (!s) this.sessions.set(rec.sessionId, (s = { address: rec.address, minedAt: [], blocks: [], pauses: [], stretches: [], first: {} }));
    const last = s.stretches.length - 1;
    if (last < 0 || rec.ts - s.stretches[last]! > BREAK_MS) s.stretches.push(rec.ts, rec.ts);
    else s.stretches[last] = Math.max(s.stretches[last]!, rec.ts);

    const step = STEP_OF[rec.kind];
    if (step) s.first[step] ??= rec.ts;

    if (rec.kind === "claim_block") {
      const x = num(rec.payload?.x);
      const z = num(rec.payload?.z);
      if (x === null || z === null) return;
      s.minedAt.push(rec.ts);
      s.blocks.push(blockId(rec.roomId, x, z));
      this.waiting.add(rec.sessionId);
    } else if (rec.kind === "move_to" && this.waiting.delete(rec.sessionId)) {
      const pause = rec.ts - s.minedAt[s.minedAt.length - 1]!;
      if (pause >= 0 && pause < MAX_PAUSE_MS) s.pauses.push(pause);
    }
  }
}
