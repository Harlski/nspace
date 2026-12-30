import { mix } from "./things.js";
import type { Tile } from "./shared/hops.js";

const HERE: Tile = { x: 0, z: 0 };
/** The first one beside the middle goes to the right of it, the next one to the left, then behind and in front. */
const SPOTS: readonly Tile[] = [{ x: 0.3, z: -0.12 }, { x: -0.3, z: 0.12 }, { x: 0.12, z: -0.34 }, { x: -0.12, z: 0.34 }];

/** Whoever shares a tile with others stands a little beside its middle, so that all of them are seen. */
export class Beside {
  private readonly at = new Map<string, Tile>();

  /** `on`: who is on which tile. The first one of a tile stays in its middle. */
  frame(on: ReadonlyArray<readonly [string, Tile]>, dt: number): void {
    const taken = new Map<string, number>();
    for (const [a, { x, z }] of on) {
      const key = `${x},${z}`;
      const n = taken.get(key) ?? 0;
      taken.set(key, n + 1);
      const goal = n ? SPOTS[(n - 1) % SPOTS.length]! : HERE;
      const was = this.at.get(a) ?? HERE;
      const soft = 1 - 0.5 ** (dt / 55);
      this.at.set(a, { x: mix(was.x, goal.x, soft), z: mix(was.z, goal.z, soft) });
    }
  }
  of(a: string): Tile {
    return this.at.get(a) ?? HERE;
  }
  clear(): void {
    this.at.clear();
  }
}
