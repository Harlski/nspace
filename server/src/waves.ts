/** Who may wave at whom, and when. Kept in memory: a restart forgets it. */

/** One tap waves back for this long; the card on the other side is gone a little earlier. */
export const WAVE_BACK_MS = 12_000;
/** After an answered wave. */
const AGAIN_MS = 30_000;
/** Nobody has to answer, and nobody is asked again soon. */
const UNANSWERED_MS = 10 * 60_000;
const QUIET_MS = 24 * 60 * 60_000;
const PER_MINUTE = 6;
const MANY = 5_000;

type Last = { at: number; answered: boolean };

export class Waves {
  private readonly last = new Map<string, Last>();
  private readonly quiet = new Map<string, number>();
  private readonly recent = new Map<string, number[]>();

  /**
   * @returns `soon`: not yet. `wave`: shown to the room, and `to` can wave back. `back`: that answer.
   * `aside`: shown to the room only, because `to` wants no waves from them; the sender is not told.
   */
  wave(from: string, to: string, now: number): "wave" | "back" | "aside" | "soon" {
    const theirs = this.last.get(`${to}>${from}`);
    if (theirs && !theirs.answered && now - theirs.at <= WAVE_BACK_MS) {
      theirs.answered = true;
      this.last.set(`${from}>${to}`, { at: now, answered: true });
      return "back";
    }
    const mine = this.last.get(`${from}>${to}`);
    if (mine && now - mine.at < (mine.answered ? AGAIN_MS : UNANSWERED_MS)) return "soon";
    const sent = (this.recent.get(from) ?? []).filter((at) => now - at < 60_000);
    if (sent.length >= PER_MINUTE) return "soon";
    this.recent.set(from, [...sent, now]);
    this.last.set(`${from}>${to}`, { at: now, answered: false });
    this.tidy(now);
    return now - (this.quiet.get(`${from}>${to}`) ?? -Infinity) < QUIET_MS ? "aside" : "wave";
  }

  /** `who` wants no more waves from `from` for a day. */
  noMore(who: string, from: string, now: number): void {
    // Only an answer to a real wave, so the list cannot be filled with made-up names.
    if (this.last.has(`${from}>${who}`)) this.quiet.set(`${from}>${who}`, now);
  }

  private tidy(now: number): void {
    if (this.last.size + this.quiet.size + this.recent.size < MANY) return;
    for (const [k, v] of this.last) if (now - v.at > UNANSWERED_MS) this.last.delete(k);
    for (const [k, at] of this.quiet) if (now - at > QUIET_MS) this.quiet.delete(k);
    for (const [k, v] of this.recent) if (now - (v.at(-1) ?? 0) > 60_000) this.recent.delete(k);
  }
}
