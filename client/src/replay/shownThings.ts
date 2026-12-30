import type { Game } from "../game/Game.js";
import type { StageView } from "../game/stageView.js";
import { Basics } from "./rooms/basics.js";
import { HallPart } from "./rooms/hall.js";
import { LandPart } from "./rooms/land.js";
import { MatchPart } from "./rooms/match.js";
import { MazePart } from "./rooms/maze.js";
import { OverspacePart } from "./rooms/overspace.js";
import type { Eye, RoomPart } from "./rooms/part.js";
import { ShowdownsPart } from "./rooms/showdowns.js";
import { WildsPart } from "./rooms/wilds.js";
import type { Scene } from "./scenes.js";
import { lastAt } from "./timeline.js";

/** Bursts further back than this are over. */
const FRESH_MS = 1500;

/** Everything a Room Recording has to show besides blocks and players, for every kind of room. */
export class ShownThings {
  private readonly parts: readonly RoomPart[];
  private readonly hall: HallPart;
  private scene: Scene | null = null;
  private at = -1;

  /** `host`: where the picture is, for what lies over it. */
  constructor(game: Game, host: HTMLElement) {
    this.hall = new HallPart(game, host);
    this.parts = [new Basics(game), new MatchPart(game), new MazePart(game), new ShowdownsPart(game), new LandPart(game), new WildsPart(game), new OverspacePart(game), this.hall];
  }

  show(scene: Scene, t: number, eye: Eye): void {
    const i = lastAt(scene.shown, t, (c) => c[0]);
    if (scene !== this.scene || i < this.at) {
      for (const p of this.parts) p.clear(scene);
      this.at = -1;
    }
    for (let k = this.at + 1; k <= i; k++) {
      const [at, line] = scene.shown[k]!;
      for (const p of this.parts) p.take(line, at, t - at < FRESH_MS, eye);
    }
    this.scene = scene;
    this.at = i;
    for (const p of this.parts) p.draw(t, eye);
  }

  /** All of it is in the picture. */
  get ready(): boolean {
    return this.parts.every((p) => p.ready !== false);
  }
  /** What has to be in view, or null while the camera is free to follow. */
  field(): StageView | null {
    for (const p of this.parts) {
      const field = p.field?.();
      if (field) return field;
    }
    return null;
  }
  /** A game with a world of its own is in the picture, and not the room. */
  get covered(): boolean {
    return this.hall.covers;
  }
  /** A game of the Experience Hall is played, with what it counts along the upper edge. */
  get inHall(): boolean {
    return this.hall.plays;
  }

  /** Into a Clip, over the picture of the room. */
  drawOver(g: CanvasRenderingContext2D, w: number, h: number): void {
    for (const p of this.parts) p.drawOver?.(g, w, h);
  }

  /** What players read on top of the picture: a score, a clock. */
  board(t: number, eye: Eye): string {
    return this.parts.map((p) => p.board?.(t, eye) ?? "").filter(Boolean).join(" · ");
  }
}
