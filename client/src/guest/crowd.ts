/**
 * A hundred names on top of each other hide the games and say nothing. In a full Arcade only the guests next to you
 * have theirs; everybody is still in the menu that opens on a press.
 */
import type { Game } from "../game/Game.js";
import { isArcadeGuest, isArcadeRoom } from "./session.js";

type Spot = { address: string; x: number; z: number };

/** So many others have their names. */
const FEW = 8;
/** With more than that, so many of the nearest. */
const NEAR = 4;
const EVERY_MS = 400;

export function withoutNames(me: { x: number; z: number }, others: readonly Spot[]): Set<string> {
  if (others.length <= FEW) return new Set();
  const far = (s: Spot): number => Math.hypot(s.x - me.x, s.z - me.z);
  const guests = others.filter((o) => isArcadeGuest(o.address)).sort((a, b) => far(a) - far(b));
  return new Set(guests.slice(NEAR).map((g) => g.address));
}

export function mountCrowdNames(game: Game): { dispose(): void } {
  let at = 0;
  let hidden = new Set<string>();
  const stop = game.addFrameHook((_dt, now) => {
    if (now - at < EVERY_MS) return false;
    at = now;
    const me = game.getSelfPosition();
    const next = me && isArcadeRoom(game.getRoomId()) ? withoutNames(me, game.otherPlayerSpots()) : new Set<string>();
    if (next.size !== hidden.size || [...next].some((a) => !hidden.has(a))) game.setPlayersWithoutNameTag((hidden = next));
    return false;
  });
  return { dispose: stop };
}
