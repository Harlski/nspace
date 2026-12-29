/** The games of the Experience Hall, in the order they stand in there. How to add one: docs/experience-hall.md. */
export type HallGameId = "color-call";

export type HallGameInfo = {
  id: HallGameId;
  /** For the settings. Players read it in their language (`hall.game.…`). */
  name: string;
  /** Color of its doorway. */
  rgb: number;
  /** People it takes to play with others, and how many fit. */
  min: number;
  max: number;
};

export const HALL_GAMES: readonly HallGameInfo[] = [{ id: "color-call", name: "Color Call", rgb: 0xe5484d, min: 2, max: 8 }];

/** Every game has a switch of its own in `/admin/settings`, next to the one of the hall. */
export type HallGameSwitch = `hall:${HallGameId}`;
export const hallGameSwitch = (id: HallGameId): HallGameSwitch => `hall:${id}`;

/** What is behind a billboard with a game of the hall. No addon can have such a name. */
export const hallBannerId = (id: HallGameId): string => `hall:${id}`;
export const behindHallBanner = (gameId: string): HallGameInfo | null => HALL_GAMES.find((g) => hallBannerId(g.id) === gameId) ?? null;

export const hallGame = (id: unknown): HallGameInfo | null => HALL_GAMES.find((g) => g.id === id) ?? null;
