/**
 * Achievements of the Experience Hall: four for each game, and two for Big Bounce and for Hush, which have marks
 * of their own. What it takes is here, and nowhere else. A game that whoever invited has changed counts for none.
 */
import type { AchievementDefinition } from "../achievementDefinitions.js";
import { hallGameSwitch, type HallGameId } from "./catalog.js";

/** `good`, `great`: points of one run alone. `full`: a game with every seat taken. `close`: such a game, won. */
export type HallFeat = "good" | "great" | "full" | "close";
export type HallAchievementEvent = `hall_${HallGameId}_${HallFeat}`;
export const hallEvent = (game: HallGameId, feat: HallFeat): HallAchievementEvent => `hall_${game}_${feat}`;

/** Points for `good` and `great`. The first comes after an evening or two, the second takes somebody who is really good at it. */
export const HALL_SCORES: Record<HallGameId, readonly [good: number, great: number]> = {
  "color-call": [1500, 3000],
  crossfire: [1000, 3500],
  "long-run": [150, 400],
  vault: [200, 450],
  slide: [1500, 5000],
  "hidden-path": [250, 800],
  "paint-rush": [400, 1500],
  "blend-in": [700, 2000],
  skid: [1500, 4000],
  overboard: [500, 1000],
};

/** Points of a run alone, or of the day. Slide counts rooms in its Daily Challenge, and no points. */
export function scoreFeats(game: HallGameId, mode: "alone" | "daily", points: number): HallFeat[] {
  if (mode === "daily" && game === "slide") return [];
  const [good, great] = HALL_SCORES[game];
  return [points >= good && "good", points >= great && "great"].filter((f): f is HallFeat => f !== false);
}

/** `from`: the internet address they play from, null when nobody knows. */
export type Seat = { address: string; guest: boolean; place: number; points: number; left: boolean; from: string | null };

/** Whoever plays along gets at least this much of what the winner has. */
const PLAYS_ALONG = 0.25;
/** The second one is close behind the first. */
const CLOSE = 0.8;
/** And at least half of the others are not far from it. */
const NEAR = 0.5;

/**
 * Who has done what in a game with others. Nobody gets anything out of a lobby that they have filled by themselves:
 * every seat is somebody with an account who stayed to the end and played along, and they come from at least half as
 * many internet addresses as there are seats. One household or a table at a meetup still counts that way, one
 * person with eight windows does not. To win such a game only counts when it was close.
 */
export function partyFeats(max: number, seats: readonly Seat[]): Map<string, HallFeat[]> {
  const none = new Map<string, HallFeat[]>();
  if (seats.length < max || seats.some((s) => s.guest || s.left)) return none;
  const places = new Set(seats.map((s) => s.from ?? s.address));
  if (places.size < Math.ceil(max / 2)) return none;
  const best = Math.max(...seats.map((s) => s.points));
  if (best <= 0) return none;
  const along = seats.filter((s) => s.points >= best * PLAYS_ALONG).length;
  // One of them may have had a very bad day.
  if (along < Math.max(2, max - Math.floor(max / 4))) return none;
  const winners = seats.filter((s) => s.place === 1);
  const others = seats.filter((s) => s.place !== 1);
  const won = Math.max(...winners.map((s) => s.points));
  const close = winners.length === 1 && Math.max(...others.map((s) => s.points)) >= won * CLOSE && others.filter((s) => s.points >= won * NEAR).length * 2 >= others.length;
  return new Map(seats.map((s) => [s.address, close && s.place === 1 ? ["full", "close"] : ["full"]]));
}

/** Tenths of a metre in the usual way to play Big Bounce, and points in one game of Hush. */
export const PLACE_SCORES = { "big-bounce": [200, 1000], hush: [60, 400] } as const;
export type PlaceAchievementEvent = `game_${keyof typeof PLACE_SCORES}_${"good" | "great"}`;
export function placeEvents(book: string, points: number): PlaceAchievementEvent[] {
  if (book !== "big-bounce" && book !== "hush") return [];
  const [good, great] = PLACE_SCORES[book];
  return [points >= good && (`game_${book}_good` as const), points >= great && (`game_${book}_great` as const)].filter((e): e is PlaceAchievementEvent => e !== false);
}

const n = (points: number): string => points.toLocaleString("en-US");
/** Name, seats, and the titles in the order of `HallFeat`. */
const TITLES: ReadonlyArray<readonly [HallGameId, string, number, readonly [string, string, string, string]]> = [
  ["color-call", "Color Call", 8, ["Right on Color", "True Colors", "Full Spectrum", "Last Tile Standing"]],
  ["crossfire", "Crossfire", 8, ["Between the Lines", "Nothing Touches You", "Crowded Grid", "By a Hair"]],
  ["long-run", "The Long Run", 8, ["Island Hopper", "Outrunning the Sky", "Heavy Traffic", "One Step Ahead"]],
  ["vault", "The Vault", 4, ["Sticky Fingers", "Clean Getaway", "The Whole Crew", "The Bigger Bag"]],
  ["slide", "Slide", 8, ["Smooth Mover", "Cool Head", "Packed Rink", "Photo Finish"]],
  ["hidden-path", "Hidden Path", 5, ["Good Memory", "Knows the Way", "Five on the Water", "Sure Foot"]],
  ["paint-rush", "Paint Rush", 6, ["Fresh Coat", "Masterpiece", "Paint Party", "The Last Corner"]],
  ["blend-in", "Blend In", 8, ["Sharp Eye", "Nothing Gets Past You", "Quite a Crowd", "Hidden in Plain Sight"]],
  ["skid", "Skid", 8, ["Starstruck", "The Shortest Way", "No Room to Skid", "By One Star"]],
  ["overboard", "Overboard", 8, ["Dry Feet", "King of the Beach", "All Hands on Deck", "The Last Plank"]],
];
const FEATS = ["good", "great", "full", "close"] as const;
const WORTH: Record<HallFeat, number> = { good: 10, great: 35, full: 15, close: 40 };

/** `packages/i18n` has the same texts, and every other language its own. */
export const HALL_ACHIEVEMENTS: readonly AchievementDefinition[] = [
  ...TITLES.flatMap(([game, name, seats, titles], g) =>
    FEATS.map((feat, i): AchievementDefinition => ({
      id: `hall-${game}-${feat}`,
      title: titles[i]!,
      description: {
        good: `Score ${n(HALL_SCORES[game][0])} points in ${name} in a run of your own.`,
        great: `Score ${n(HALL_SCORES[game][1])} points in ${name} in a run of your own.`,
        full: `Play ${name} to the end in a full lobby of ${seats}, with everybody playing along.`,
        close: `Win a close game of ${name} in a full lobby of ${seats}.`,
      }[feat],
      category: "games",
      categoryGroup: "minigames",
      points: WORTH[feat],
      sortOrder: 7000 + g * 40 + i * 10,
      criteria: { type: "event", event: hallEvent(game, feat) },
      featureDependency: hallGameSwitch(game),
    }))
  ),
  ...([
    ["big-bounce", ["Above the Trees", "Touching the Sky"], (points: number) => `Get ${points / 10} metres high in Big Bounce, in the standard way to play.`],
    ["hush", ["First Light", "Voice in the Dark"], (points: number) => `Bring in ${points} points in one game of Hush.`],
  ] as const).flatMap(([game, titles, says], g) =>
    (["good", "great"] as const).map((feat, i): AchievementDefinition => ({
      id: `game-${game}-${feat}`,
      title: titles[i]!,
      description: says(PLACE_SCORES[game][i]!),
      category: "games",
      categoryGroup: "minigames",
      points: WORTH[feat],
      sortOrder: 7400 + g * 40 + i * 10,
      criteria: { type: "event", event: `game_${game}_${feat}` },
      featureDependency: `game:${game}`,
    }))
  ),
];
