/** A result in words. In nearly all games it is a number of points. On the layout of the day of Slide it is rooms, and then moves. */
import { t } from "@nspace/i18n";
import { el } from "./coursesDom.js";
import type { HallGameId, HallMode } from "./hallTypes.js";

type Result = { points: number; moves?: number };

export const countsRooms = (game: HallGameId, mode: HallMode): boolean => game === "slide" && mode === "daily";

/** "310", or "7 rooms · 41 moves". */
export const worthText = ({ points, moves }: Result): string => (moves === undefined ? points.toLocaleString() : `${t("hall.rooms", { n: points })} · ${t("hall.moves", { n: moves })}`);

/** For a row of a board. `short`: there the number says enough. */
export function worthOf({ points, moves }: Result, short = false): HTMLElement {
  if (moves === undefined) return el("b", "", points.toLocaleString());
  return el("b", "", short ? points.toLocaleString() : t("hall.rooms", { n: points }), el("small", "", t("hall.moves", { n: moves })));
}
