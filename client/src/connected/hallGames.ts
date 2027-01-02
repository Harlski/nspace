/** Every game of the hall, as the client knows it. Session replay draws runs with the same code. */
import type { Game } from "../game/Game.js";
import { ColorCallUi } from "./hallColorCall.js";
import { DEMO_SIDE, colorCallScenes } from "./hallColorCallDemo.js";
import { sheetScenes, type DemoScene } from "./hallDemo.js";
import type { HallCue, HallGameId, HallGameUi } from "./hallTypes.js";
import { Ear } from "./worlds/ear.js";
import { pictureOf } from "./worlds/pictures.js";
import { WorldShell, type ShellHost } from "./worlds/shell.js";

/** `play` is missing in a recording. */
export type UiHost = ShellHost & { game: Game; cue(what: HallCue): void };
type GameParts = {
  ui(host: UiHost): HallGameUi;
  /** How it goes, as a moving picture instead of a text. */
  scenes(together: boolean): readonly DemoScene[];
  side: number;
  /** It is played in a world of its own, and not on the floor of a room. */
  world?: true;
  /** Fetches it, so that it is there when they are. */
  load?(): Promise<unknown>;
  info: GameInfo;
};
/** What to press, for `hallInfo.ts`: go from tile to tile, go on with one pull until they turn, push off once, or point at somebody. */
/** `tile`: walks on the floor of a room, where a finger that pulls moves the view. */
type Moves = "walk" | "run" | "tile" | "push" | "point";
/** `alone`: when it is something else then. `together`: with others it has lines of its own. `day`: in the Daily Challenge the third one is another. */
type GameInfo = { moves: Moves; alone?: Moves; together?: true; day?: true };

/** A game with a world of its own (`worlds/`), which is loaded when somebody plays it. */
const world = (id: HallGameId, load: ConstructorParameters<typeof WorldShell>[1], info: GameInfo = { moves: "walk" }): GameParts => ({
  ui: (host) => new WorldShell(id, load, host),
  scenes: (together) => sheetScenes(pictureOf(id, together)),
  side: 1,
  world: true,
  load,
  info,
});

export const GAMES: Record<HallGameId, GameParts> = {
  "color-call": { ui: ({ game, play }) => new ColorCallUi(game, play ? new Ear(() => play.desk()) : null), scenes: colorCallScenes, side: DEMO_SIDE, info: { moves: "tile" } },
  crossfire: world("crossfire", () => import("./worlds/crossfire.js"), { moves: "walk", together: true }),
  "long-run": world("long-run", () => import("./worlds/longRun.js")),
  vault: world("vault", () => import("./worlds/vault.js"), { moves: "walk", together: true }),
  slide: world("slide", () => import("./worlds/slide.js"), { moves: "push", together: true, day: true }),
  "hidden-path": world("hidden-path", () => import("./worlds/hiddenPath.js"), { moves: "walk", together: true }),
  "paint-rush": world("paint-rush", () => import("./worlds/paintRush.js"), { moves: "walk", together: true }),
  "blend-in": world("blend-in", () => import("./worlds/blendIn.js"), { moves: "walk", alone: "point", together: true }),
  skid: world("skid", () => import("./worlds/skid.js"), { moves: "push", together: true, day: true }),
  overboard: world("overboard", () => import("./worlds/overboard.js"), { moves: "run", together: true }),
};
