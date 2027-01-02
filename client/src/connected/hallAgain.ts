/** On the results of a game with others: who wants to play again, and who has gone. The same marks everywhere. */

/** Round again, in a square of 24. */
export const AGAIN_PATH = "M19 12a7 7 0 1 1-2.2-5.1M19.5 3.5v4.5h-4.5";
export const AGAIN_MARK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${AGAIN_PATH}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** Out through a door. */
export const GONE_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5v16h5M10 12h10M16 8l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Whoever goes fades out of the picture, and is not simply missing from one moment to the next. */
const FADES_MS = 700;

export class GoneSince {
  private readonly at = new Map<string, number>();
  /** Those who are there again after all. */
  readonly back: string[] = [];

  get all(): Iterable<string> {
    return this.at.keys();
  }
  set(gone: readonly string[], now: number): void {
    for (const a of [...this.at.keys()]) {
      if (gone.includes(a)) continue;
      this.at.delete(a);
      this.back.push(a);
    }
    for (const a of gone) if (!this.at.has(a)) this.at.set(a, now);
  }
  /** 0: they are there. 1: nothing of them is. */
  part(address: string, now: number): number {
    const at = this.at.get(address);
    return at === undefined ? 0 : Math.max(0, Math.min(1, (now - at) / FADES_MS));
  }
}
