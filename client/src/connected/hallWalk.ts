/**
 * The keys in a game that is played on the floor of a room. A press is one tile, two quick ones are two, and a
 * key that is held goes on until it is let go. The server hears of it like of a click on that tile.
 */
import type { Game } from "../game/Game.js";
import { WAYS, isDir, type Dir, type Tile } from "./worlds/shared/hops.js";
import { KEYS } from "./worlds/steer.js";

/** A key that stays down so long is held. */
const HELD_MS = 180;
/** So close to the next tile, the one behind it is asked for, so that nobody stops in between. */
const NEAR = 0.7;
/** So many tiles ahead somebody can press. */
const AHEAD = 2;

type Walker = Pick<Game, "getSelfPosition" | "getWalkGoal" | "walkToTile">;

export class RoomWalk {
  private readonly down: Array<{ dir: Dir; at: number }> = [];
  /** Where the last press leads. */
  private goal: Tile | null = null;

  /** `may`: they are on the floor, and nothing holds them there. */
  constructor(private readonly game: Walker, private readonly may: () => boolean) {
    window.addEventListener("keydown", this.key, true);
    window.addEventListener("keyup", this.up, true);
    window.addEventListener("blur", this.forget);
  }

  private readonly key = (e: KeyboardEvent): void => {
    const dir = KEYS[e.code];
    if (!isDir(dir) || e.ctrlKey || e.metaKey || e.altKey || !this.may()) return;
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]")) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    this.let(dir);
    this.down.push({ dir, at: performance.now() });
    this.step(dir);
  };
  private readonly up = (e: KeyboardEvent): void => {
    const dir = KEYS[e.code];
    if (isDir(dir)) this.let(dir);
  };
  private let(dir: Dir): void {
    const i = this.down.findIndex((d) => d.dir === dir);
    if (i >= 0) this.down.splice(i, 1);
  }
  readonly forget = (): void => {
    this.down.length = 0;
    this.goal = null;
  };

  /** Whoever is on a long way after a click turns off from where they are. */
  private step(dir: Dir): boolean {
    const me = this.game.getSelfPosition();
    if (!me) return false;
    const goal = this.goal && this.game.getWalkGoal() ? this.goal : null;
    const from = goal && Math.abs(goal.x - me.x) + Math.abs(goal.z - me.z) <= AHEAD - 0.5 ? goal : { x: Math.round(me.x), z: Math.round(me.z) };
    const to = { x: from.x + WAYS[dir]!.x, z: from.z + WAYS[dir]!.z };
    if (!this.game.walkToTile(to.x, to.z)) return false;
    this.goal = to;
    return true;
  }

  frame(now: number): void {
    if (!this.down.length) return;
    if (!this.may()) return this.forget();
    const me = this.game.getSelfPosition();
    const held = this.down.at(-1)!;
    if (!me || now - held.at < HELD_MS) return;
    const on = this.game.getWalkGoal();
    if (on && Math.abs(on.x - me.x) + Math.abs(on.z - me.z) > NEAR) return;
    // At the edge the other key that is held leads on.
    if (!this.step(held.dir)) for (const d of this.down.slice(0, -1).reverse()) if (this.step(d.dir)) return;
  }

  dispose(): void {
    window.removeEventListener("keydown", this.key, true);
    window.removeEventListener("keyup", this.up, true);
    window.removeEventListener("blur", this.forget);
  }
}
