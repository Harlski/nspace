import { BEAT_MS } from "../sound/rules.js";

/** One bar of music. */
export const TOGETHER_MS = 4 * BEAT_MS;
const PEOPLE = 3;
/** One answer for one shared moment. */
const REST_MS = 12_000;

/** When do several people react together? */
export class Reactions {
  private readonly last = new Map<string, number>();
  private answeredMs = -Infinity;

  /** @returns everyone who takes part, when this one makes it a shared moment. */
  add(address: string, nowMs: number): string[] | null {
    this.last.set(address, nowMs);
    for (const [who, atMs] of this.last) if (nowMs - atMs > TOGETHER_MS) this.last.delete(who);
    if (this.last.size < PEOPLE || nowMs - this.answeredMs < REST_MS) return null;
    this.answeredMs = nowMs;
    return [...this.last.keys()];
  }
}
