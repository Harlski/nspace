/** Puts the ending of a game over the heads of its players, on the clock it is given. */
import type { Game } from "../game/Game.js";
import { overHeads } from "../rps/overHeads.js";
import { GameFinish } from "./finish.js";
import { FRAME_THEME } from "./frame.js";
import type { FinishShow } from "./types.js";

export function mountFinish(
  game: Game,
  players: readonly [string, string],
  show: FinishShow,
  startMs: number,
  clock: () => number,
  onEnd?: () => void
): { view: GameFinish; off: () => void } {
  const colors = [FRAME_THEME.p1, FRAME_THEME.p2].map((c) => parseInt(c!.slice(1), 16)) as [number, number];
  const view = new GameFinish({ ...overHeads(game, players), colors }, show.finish, show.winner, startMs);
  const draw = (): boolean => {
    const more = view.update(clock());
    if (!more) onEnd?.();
    return more;
  };
  return { view, off: game.addFrameHook(draw, { afterCamera: true }) };
}
