/**
 * Rooms that exist only while a community game with a world of its own is played. Nobody walks around in
 * them: the game covers the whole screen. Which game and who may come in: `communityGames/engine.ts`.
 */
const PREFIX = "game-world-";

export const gameWorldRoomId = (gameId: string): string => PREFIX + gameId.toLowerCase();
export const isGameWorldRoomId = (roomId: string): boolean => roomId.startsWith(PREFIX);

/** Just enough floor to stand on. */
export const GAME_WORLD_BOUNDS = { minX: -2, maxX: 2, minZ: -2, maxZ: 2 } as const;
