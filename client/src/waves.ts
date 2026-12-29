import type { GameCall } from "./ui/gameCallCards.js";

/** Under the time the server allows for it, so a tap on the card always counts. */
const SHOW_MS = 10_000;
/** The newest ones; more cards would cover the room. */
const AT_ONCE = 2;

type At = { x: number; y: number };
type Waiting = { name: string; untilMs: number };

/** The waves this player can still answer, as cards over those who wave. */
export class WaveCards {
  private readonly waiting = new Map<string, Waiting>();

  constructor(private readonly anchor: (address: string) => At | null) {}

  add(address: string, name: string, nowMs: number): void {
    this.waiting.delete(address);
    this.waiting.set(address, { name, untilMs: nowMs + SHOW_MS });
    for (const old of [...this.waiting.keys()].slice(0, -AT_ONCE)) this.waiting.delete(old);
  }

  /** Answered, or not wanted. @returns false when there was nothing to answer. */
  take(address: string): boolean {
    return this.waiting.delete(address);
  }

  clear(): void {
    this.waiting.clear();
  }

  cards(nowMs: number): GameCall[] {
    const out: GameCall[] = [];
    for (const [address, w] of this.waiting) {
      if (nowMs > w.untilMs) this.waiting.delete(address);
      // Out of view there is nobody to wave back at.
      const at = this.anchor(address);
      if (at && nowMs <= w.untilMs) out.push({ kind: "wave", address, isSelf: false, party: [], joined: false, waving: w.name, ...at });
    }
    return out;
  }
}
