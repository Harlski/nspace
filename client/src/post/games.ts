/** The games of the hall that run in a page alone, in a post (those of `postLink.ts`) or before the Arcade (`guest/firstGame.ts`): their rules, which are those of the server, and their world. Each is loaded alone. */
import type { GameMaker } from "../../../server/src/hall/game.js";
import type { HallWorldId } from "../../../server/src/hall/catalog.js";
import type { WorldMaker } from "../connected/worlds/world.js";

type SoloGame = {
  rules(): Promise<GameMaker>;
  world(): Promise<{ default: WorldMaker }>;
  /** What to press, as in `hallInfo.ts`. Null: first they only look, so the first press is no move, and the game says what to do. */
  moves: "walk" | "run" | "push" | null;
  /** Nothing happens while nobody presses anything, so it never has to be held. */
  patient?: true;
};

export const GAMES: Record<HallWorldId, SoloGame> = {
  slide: { rules: async () => (await import("../../../server/src/hall/slide.js")).slideGame, world: () => import("../connected/worlds/slide.js"), moves: "push", patient: true },
  "hidden-path": { rules: async () => (await import("../../../server/src/hall/hiddenPath.js")).hiddenPath, world: () => import("../connected/worlds/hiddenPath.js"), moves: null },
  crossfire: { rules: async () => (await import("../../../server/src/hall/crossfire.js")).crossfire, world: () => import("../connected/worlds/crossfire.js"), moves: "walk" },
  "long-run": { rules: async () => (await import("../../../server/src/hall/longRun.js")).longRun, world: () => import("../connected/worlds/longRun.js"), moves: "walk" },
  vault: { rules: async () => (await import("../../../server/src/hall/vault.js")).vault, world: () => import("../connected/worlds/vault.js"), moves: "walk" },
  "paint-rush": { rules: async () => (await import("../../../server/src/hall/paintRush.js")).paintRush, world: () => import("../connected/worlds/paintRush.js"), moves: "walk" },
  "blend-in": { rules: async () => (await import("../../../server/src/hall/blendIn.js")).blendIn, world: () => import("../connected/worlds/blendIn.js"), moves: null },
  skid: { rules: async () => (await import("../../../server/src/hall/skid.js")).skid, world: () => import("../connected/worlds/skid.js"), moves: "push" },
  overboard: { rules: async () => (await import("../../../server/src/hall/overboard.js")).overboard, world: () => import("../connected/worlds/overboard.js"), moves: "run" },
};
