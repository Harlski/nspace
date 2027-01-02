/**
 * Somebody in a game asks a friend, or somebody who is in the same game, to play with them. It is a question to one
 * person: nobody is moved by it, and whoever says "not now" is not asked again for a while. Whoever asked sees that they
 * cannot come now, so that they do not wait for them.
 */
import type { HallPerson } from "./wire.js";

/** The same person is asked again after this at the earliest. */
export const ASK_AGAIN_MS = 60_000;
/** So long it is there to be answered. */
export const ASKED_MS = 90_000;
/** Whoever is in the middle of something hears of it afterwards, but not much later. */
const KEPT_MS = 3 * 60_000;
/** After a no. Long enough not to be a nuisance, and not so long that it is another evening. */
const NO_MS = 2 * 60_000;
/** One player cannot ask everybody. */
const MOST = 12;

export type Ask = { readonly by: string; readonly to: string; /** The invite it is about. */ invite: number; readonly at: number; toldAt: number | null };

export class Asks {
  /** By who asks whom, as everything here. */
  private readonly open = new Map<string, Ask>();
  /** When somebody last asked somebody else. */
  private readonly last = new Map<string, number>();
  private readonly no = new Map<string, number>();

  /** What stands beside somebody in the list of another player. */
  state(by: string, to: string, now: number): NonNullable<HallPerson["ask"]> {
    if ((this.no.get(`${by}>${to}`) ?? 0) > now) return "no";
    // Also when they will only see it after the game they are in the middle of.
    return this.open.has(`${by}>${to}`) || now - (this.last.get(`${by}>${to}`) ?? -Infinity) < ASK_AGAIN_MS ? "asked" : "can";
  }

  /** False when they have to wait before they ask again. What is still to be answered is about the game they are in now. */
  ask(by: string, to: string, invite: number, now: number): boolean {
    const is = this.open.get(`${by}>${to}`);
    if (is && is.invite !== invite) {
      is.invite = invite;
      return true;
    }
    if (this.state(by, to, now) !== "can" || [...this.open.values()].filter((a) => a.by === by).length >= MOST) return false;
    this.last.set(`${by}>${to}`, now);
    this.open.set(`${by}>${to}`, { by, to, invite, at: now, toldAt: null });
    return true;
  }

  /** They do not want to. */
  decline(to: string, invite: number, now: number): void {
    for (const [key, a] of this.open) {
      if (a.to !== to || a.invite !== invite) continue;
      this.open.delete(key);
      this.no.set(key, now + NO_MS);
    }
  }
  /** They are in one game now: whatever was asked or answered before is over, and whoever goes again can be asked at once. */
  met(a: string, b: string): void {
    for (const key of [`${a}>${b}`, `${b}>${a}`]) for (const all of [this.open, this.last, this.no]) all.delete(key);
  }

  /** Everything that is still to be answered, the oldest first. */
  all(now: number): Ask[] {
    for (const [key, a] of this.open) if (now >= (a.toldAt === null ? a.at + KEPT_MS : a.toldAt + ASKED_MS)) this.open.delete(key);
    for (const [key, at] of this.last) if (now - at >= ASK_AGAIN_MS) this.last.delete(key);
    for (const [key, until] of this.no) if (now >= until) this.no.delete(key);
    return [...this.open.values()];
  }
}
