/**
 * The games, each on a tile: on the front page, beside a game, and once a run is over, with the next one large. One
 * press and they are in it. On the small ones is a poster with themselves in it, on the large one the game as it moves.
 */
import { getSharedTranslator, t } from "@nspace/i18n";
import manifest from "../../../addons/big-bounce/addon.json";
import { localized } from "../communityGames/types.js";
import { button, el } from "../connected/coursesDom.js";
import { pictureOf } from "../connected/worlds/pictures.js";
import { posterOf } from "./posters.js";
import type { FirstGameId } from "./table.js";

const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.200v13.600a1 1 0 0 0 1.520.850l11-6.800a1 1 0 0 0 0-1.700l-11-6.800A1 1 0 0 0 8 5.200z"/></svg>';
/** Beside the large one. Behind "More games" are all of them. */
const SMALL = 4;
const ON_FRONT = 8;
/** Beside the game, in a wide window. */
const BESIDE = 5;

/** Each has sixteen pictures of itself. */
const sheetOf = (id: FirstGameId): string => (id === "big-bounce" ? `/addons/${id}/${manifest.version}/banner.webp` : pictureOf(id));
const nameOf = (id: FirstGameId): string => (id === "big-bounce" ? localized<{ title: string }>(manifest.strings, getSharedTranslator().getLocale())!.title : t(`hall.game.${id}`));

/** `start`: this one, out of its picture. */
export type StartGame = (id: FirstGameId, from: HTMLElement) => void;

function movingPicture(id: FirstGameId): HTMLElement {
  const moving = el("i");
  moving.style.backgroundImage = `url("${sheetOf(id)}")`;
  return moving;
}
function tile(id: FirstGameId, name: string, me: string, start: StartGame, large = false): HTMLElement {
  const picture = el("span", "game-tile__picture", (!large && posterOf(id, me)) || movingPicture(id));
  const label = el("span", "game-tile__name", nameOf(id));
  if (large) label.insertAdjacentHTML("afterbegin", PLAY);
  const one = button(name, large ? "game-tile is-large" : "game-tile", picture, () => start(id, picture));
  one.append(label);
  return one;
}

export const nextGames = (ids: readonly FirstGameId[], me: string, start: StartGame): HTMLElement =>
  el("div", "next-games", ...ids.slice(0, 1 + SMALL).map((id, i) => tile(id, i ? `next-${id}` : "next", me, start, !i)));

export const frontGames = (ids: readonly FirstGameId[], me: string, start: StartGame): HTMLElement =>
  el("div", "front-games", ...ids.slice(0, ON_FRONT).map((id) => tile(id, `front-${id}`, me, start)));

/** So that there is always something else in sight. */
export const besideGames = (ids: readonly FirstGameId[], me: string, start: StartGame): HTMLElement[] => ids.slice(0, BESIDE).map((id) => tile(id, `beside-${id}`, me, start));

/** In the corner of a game that has no end. */
export const cornerGame = (id: FirstGameId, me: string, start: StartGame): HTMLElement => tile(id, "next", me, start);

/** So that the large one moves at once when a run is over. */
export function fetchNextGame(id: FirstGameId): void {
  new Image().src = sheetOf(id);
}
