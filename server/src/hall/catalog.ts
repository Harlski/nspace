/** The games of the Experience Hall, in the order they stand in there. How to add one: docs/experience-hall.md. */
export type HallGameId = "color-call" | "crossfire" | "long-run" | "vault" | "slide" | "hidden-path" | "paint-rush" | "blend-in" | "skid" | "overboard";

/** Those with a world of their own. All of them can run in a browser alone (`client/src/post/solo.ts`). */
export type HallWorldId = Exclude<HallGameId, "color-call">;

export type HallGameInfo = {
  id: HallGameId;
  /** For the settings. Players read it in their language (`hall.game.…`). */
  name: string;
  /** Color of its doorway. */
  rgb: number;
  /** People it takes to play with others, and how many fit. */
  min: number;
  max: number;
  /** It is played in a world of its own instead of on the floor of a room (`world.ts`). */
  world?: boolean;
};

export const HALL_GAMES: readonly HallGameInfo[] = [
  { id: "color-call", name: "Color Call", rgb: 0xe5484d, min: 2, max: 8 },
  { id: "crossfire", name: "Crossfire", rgb: 0x22d3ee, min: 2, max: 8, world: true },
  { id: "long-run", name: "The Long Run", rgb: 0xfb923c, min: 2, max: 8, world: true },
  { id: "vault", name: "The Vault", rgb: 0xd4a017, min: 2, max: 4, world: true },
  { id: "slide", name: "Slide", rgb: 0x93c5fd, min: 2, max: 8, world: true },
  { id: "hidden-path", name: "Hidden Path", rgb: 0x2dd4bf, min: 2, max: 5, world: true },
  { id: "paint-rush", name: "Paint Rush", rgb: 0xf472b6, min: 2, max: 6, world: true },
  { id: "blend-in", name: "Blend In", rgb: 0xe9c46a, min: 3, max: 8, world: true },
  { id: "skid", name: "Skid", rgb: 0x7c8cff, min: 2, max: 8, world: true },
  { id: "overboard", name: "Overboard", rgb: 0x2f8df0, min: 2, max: 8, world: true },
];

/** Every game has a switch of its own in `/admin/settings`, next to the one of the hall. */
export type HallGameSwitch = `hall:${HallGameId}`;
export const hallGameSwitch = (id: HallGameId): HallGameSwitch => `hall:${id}`;

/** What is behind a billboard with a game of the hall. No addon can have such a name. */
export const hallBannerId = (id: HallGameId): string => `hall:${id}`;
export const behindHallBanner = (gameId: string): HallGameInfo | null => HALL_GAMES.find((g) => hallBannerId(g.id) === gameId) ?? null;

export const hallGame = (id: unknown): HallGameInfo | null => HALL_GAMES.find((g) => g.id === id) ?? null;
