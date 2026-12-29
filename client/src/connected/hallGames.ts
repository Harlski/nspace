/** Every game of the hall, as the client knows it. Session replay draws runs with the same code. */
import type { Game } from "../game/Game.js";
import { ColorCallUi } from "./hallColorCall.js";
import { DEMO_SIDE, colorCallScenes } from "./hallColorCallDemo.js";
import type { DemoScene } from "./hallDemo.js";
import type { HallCue, HallGameId, HallGameUi } from "./hallTypes.js";

type GameParts = {
  ui: new (game: Game, cue: (what: HallCue) => void) => HallGameUi;
  /** How it goes, as a moving picture instead of a text. */
  scenes(together: boolean): readonly DemoScene[];
  side: number;
};

export const GAMES: Record<HallGameId, GameParts> = {
  "color-call": { ui: ColorCallUi, scenes: colorCallScenes, side: DEMO_SIDE },
};
