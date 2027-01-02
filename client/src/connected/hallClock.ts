/** The time of a run on screen: news that take longer than others do not move it, and it never jumps. */

/** So many of the last news are looked at. */
const KEPT = 40;

/** When something was said, on the clock of this screen, going by the news that came the fastest. */
export class NewsClock {
  private readonly seen: number[] = [];

  /** `at`: the clock of the server when it was sent. */
  came(at: number | undefined, now: number): number {
    if (at === undefined) return now;
    this.seen.push(at - now);
    if (this.seen.length > KEPT) this.seen.shift();
    return at - Math.max(...this.seen);
  }
  /** Another connection, perhaps to a server that has just started. */
  forget(): void {
    this.seen.length = 0;
  }
}

/** How long it takes to fill up again for the next time. */
const FILLS_MS = 160;

/**
 * What is left of a time, from 1 to 0. When it is made shorter it runs faster, and gets to its end just in time.
 * When it is made longer it stands still until that is true, and does not go back up.
 */
export class TimeLine {
  private shown = 0;
  private of = "";
  private fills = false;
  private last = 0;

  /** `of`: which time it is. Only another one fills it up. */
  at(of: string, leftMs: number, totalMs: number, now: number): number {
    const dt = Math.max(0, Math.min(100, now - this.last));
    this.last = now;
    const left = Math.max(0, leftMs);
    const goal = Math.min(1, left / Math.max(1, totalMs));
    if (of !== this.of) [this.of, this.fills] = [of, true];
    if (this.fills) {
      this.shown = Math.min(goal, this.shown + dt / FILLS_MS);
      this.fills = this.shown < goal;
    } else if (this.shown > goal) this.shown = left > dt ? Math.max(goal, this.shown - (this.shown / (left + dt)) * dt) : goal;
    return this.shown;
  }
  clear(): void {
    this.of = "";
    this.shown = 0;
  }
}
