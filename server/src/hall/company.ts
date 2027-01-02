/**
 * Whom a player could play a game with: everybody who is in it now, friends who are somewhere else, and whoever is in
 * the hall or in the room they came from. Whoever does not want to be seen is not in it, and neither is anybody who is
 * kept apart from them.
 */
import { isGuest } from "../guests/ids.js";
import type { HallPerson } from "./wire.js";

/** `ask`: they may be asked. `see`: they may be seen, and want to be left alone. Null: as if they were not there. */
export type Between = "ask" | "see" | null;
export type Does = HallPerson["does"];

/** More of them on one screen would help nobody. */
const MOST = 30;
/** What is between two people is asked again after this. A list is made for everybody in a game, once a second. */
const KNOWN_MS = 5_000;
const KNOWN_MOST = 20_000;

export type CompanyHost = {
  now(): number;
  name(address: string): string;
  /** What `viewer` may know of somebody. */
  between(viewer: string, other: string): Between;
  /** Friends who are online, and whoever is in their party. */
  friends(address: string): readonly string[];
};
export type Around = {
  viewer: string;
  /** Everybody in the game. */
  who: ReadonlyMap<string, Does>;
  /** People in the hall, and in the room they came from. */
  near: Iterable<string>;
  /** People in games that this player can come to: those they see anyway. */
  shown: ReadonlySet<string>;
  /** In the same game as they are. */
  mine: ReadonlySet<string>;
  /** They can let people without an account into their games. */
  letsGuests: boolean;
  /** Somebody can play this game at all. */
  open(address: string): boolean;
  ask(address: string): NonNullable<HallPerson["ask"]>;
  /** In the middle of another game. */
  busy(address: string): boolean;
};

export class Company {
  private readonly known = new Map<string, { is: Between; until: number }>();
  private readonly friends = new Map<string, { are: readonly string[]; until: number }>();

  constructor(private readonly host: CompanyHost) {}

  private between(viewer: string, other: string): Between {
    const now = this.host.now();
    const key = `${viewer}>${other}`;
    const k = this.known.get(key);
    if (k && k.until > now) return k.is;
    if (this.known.size > KNOWN_MOST) this.known.clear();
    const is = this.host.between(viewer, other);
    this.known.set(key, { is, until: now + KNOWN_MS });
    return is;
  }

  private friendsOf(viewer: string): readonly string[] {
    const now = this.host.now();
    const k = this.friends.get(viewer);
    if (k && k.until > now) return k.are;
    for (const [a, { until }] of this.friends) if (until <= now) this.friends.delete(a);
    const are = this.host.friends(viewer);
    this.friends.set(viewer, { are, until: now + KNOWN_MS });
    return are;
  }

  of({ viewer, who, near, shown, mine, letsGuests, open, ask, busy }: Around): { here: number; people: HallPerson[] } {
    const guest = isGuest(viewer);
    const friends = new Set(guest ? [] : this.friendsOf(viewer));
    const all: HallPerson[] = [];
    const add = (address: string, does: Does): void => {
      const is = this.between(viewer, address);
      const visible = shown.has(address) || (is !== null && (isGuest(address) ? guest || letsGuests : !guest));
      if (!visible) return;
      // Only somebody with an account can ask, and nobody has to be asked who is in the same game.
      const can = !guest && is === "ask" && !mine.has(address) && open(address);
      // Whoever looks for a friend sees that they are there, and want to be left alone.
      const quiet = is === "see" && friends.has(address) && !guest;
      if ((does === "away" || does === "near") && !can && !quiet) return;
      all.push({ address, name: this.host.name(address), does, ...(friends.has(address) ? { friend: true as const } : {}), ...(can ? { ask: ask(address) } : {}), ...(quiet ? { quiet: true as const } : {}), ...(can && !who.has(address) && busy(address) ? { busy: true as const } : {}) });
    };
    for (const [address, does] of who) if (address !== viewer) add(address, does);
    const here = all.length + 1;
    for (const address of friends) if (address !== viewer && !who.has(address)) add(address, "away");
    for (const address of near) if (address !== viewer && !who.has(address) && !friends.has(address)) add(address, "near");
    const worth = (p: HallPerson): number => (p.friend ? 4 : 0) + (p.does === "away" || p.does === "near" ? 0 : 2) + (p.does === "waits" ? 1 : 0);
    return { here, people: all.sort((a, b) => worth(b) - worth(a) || (a.name < b.name ? -1 : 1)).slice(0, MOST) };
  }
}
