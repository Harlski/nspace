/** Puts a showdown over the heads of two players in the game, on the clock it is given. */
import type { Game } from "../game/Game.js";
import { overHeads } from "./overHeads.js";
import { RpsShowdown, type RpsCue } from "./showdown.js";

export function mountShowdown(
  game: Game,
  players: readonly [string, string],
  clock: () => number,
  onCue?: (cue: RpsCue) => void
): { view: RpsShowdown; off: () => void } {
  const view = new RpsShowdown({ ...overHeads(game, players), ...(onCue ? { onCue } : {}) });
  return { view, off: game.addFrameHook(() => view.update(clock()), { afterCamera: true }) };
}
