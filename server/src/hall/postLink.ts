/**
 * Links to a game that is played in a post on X (docs/games-in-posts.md). `/play/<game>` is a new layout every
 * time. `/play/<game>/<seed>-<points>` is the layout somebody else had, with their points to beat. The server makes
 * the page that X reads from it, and the page that is played in the post reads the same. Nobody checks the points:
 * such a run counts for nothing, and a link can only say a number.
 */
import type { HallGameId, HallWorldId } from "./catalog.js";

/** Those of the hall with a world of their own. Color Call is played on the floor of a room, which is not there in a post. Skid and Overboard have no picture for one yet. */
export const HALL_POST_GAMES = ["slide", "hidden-path", "crossfire", "long-run", "vault", "paint-rush", "blend-in"] as const satisfies readonly HallGameId[];
export type HallPostGameId = (typeof HALL_POST_GAMES)[number];
/** With Big Bounce, a game of `addons/`. Its points are tenths of a meter. */
export const POST_GAMES = [...HALL_POST_GAMES, "big-bounce"] as const;
export type PostGameId = (typeof POST_GAMES)[number];
export const isPostGame = (id: unknown): id is PostGameId => POST_GAMES.some((g) => g === id);
/** Not a game but the room in front of them, with everybody who is in it right now (`client/src/post/arcade.ts`). */
export const POST_ARCADE = "arcade";
export type PostPlaceId = PostGameId | typeof POST_ARCADE;

/** `infinite`: the way to play Big Bounce that has no end, and neither have its points. */
export type Dare = { seed: string; points: number; infinite?: true };
const DARE = /^([a-z0-9]{4,12})-([1-9]\d{0,6})(?:(e\d{1,3})?(-infinite))?$/;

/** Three digits of a number that can have three hundred. Rounded down, so that whoever gets as far again is never told otherwise. */
function short(points: number): string {
  const e = Math.floor(Math.log10(points)) - 2;
  return e < 5 ? String(points) : `${Math.floor(points / 10 ** e)}e${e}`;
}
export const dareCode = ({ seed, points, infinite }: Dare): string => `${seed}-${infinite ? `${short(points)}-infinite` : points}`;
export function readDare(game: PostGameId, code: unknown): Dare | null {
  const m = typeof code === "string" ? DARE.exec(code) : null;
  if (!m || (m[4] && game !== "big-bounce")) return null;
  const points = Number(m[2]! + (m[3] ?? ""));
  return Number.isFinite(points) ? { seed: m[1]!, points, ...(m[4] ? { infinite: true as const } : {}) } : null;
}
export const postPath = (game: PostPlaceId, dare?: Dare | null): string => `/play/${game}${dare ? `/${dareCode(dare)}` : ""}`;
/**
 * What is loaded into the post. X writes the part after the "?" anew and adds to it: `a/b` comes back as
 * `a%2Fb=&autoplay=1`. So there are only characters in it that stay as they are.
 */
export const playerPath = (game: PostPlaceId, dare?: Dare | null): string => `/play.html?${game}${dare ? `.${dareCode(dare)}` : ""}`;
export function readPlayer(search: string): { game: PostGameId; dare: Dare | null } | { game: typeof POST_ARCADE } | null {
  for (const key of new URLSearchParams(search).keys()) {
    // X keeps what it has read for a link, and until 0.18.4 that had a "/" in place of the dot.
    const [game, code] = key.split(/[./]|%2F/i);
    if (game === POST_ARCADE) return { game };
    if (isPostGame(game)) return { game, dare: readDare(game, code) };
  }
  return null;
}
/** Never the seed of a Daily Challenge (`hall.ts`), so nobody can practise that one here. */
export const postSeed = (game: HallWorldId | "big-bounce", seed: string): string => `post:${game}:${seed}`;
