import { expect, it } from "vitest";
import { DEMO_SIDE, colorCallScenes } from "./hallColorCallDemo.js";
import type { DemoPen } from "./hallDemo.js";

type Put = { who: number; x: number; z: number; down: number };
/** Who and what a scene shows at a moment. */
function look(scene: ReturnType<typeof colorCallScenes>[number], ms: number) {
  const tiles = new Map<string, number>();
  const people: Put[] = [];
  scene.draw({
    g: { globalAlpha: 1 },
    tile: (x: number, z: number, _c: string, _s: number, _p: unknown, down = 0) => void tiles.set(`${x},${z}`, down),
    face: (who: number, x: number, z: number, o: { down?: number }) => void people.push({ who, x, z, down: o.down ?? 0 }),
    tap: () => {}, task: () => {},
  } as unknown as DemoPen, ms);
  return { tiles, people };
}

it("the pictures of Color Call follow its rules", () => {
  expect([colorCallScenes(false).length, colorCallScenes(true).length]).toEqual([3, 4]);
  for (const [n, scene] of colorCallScenes(true).entries()) {
    const { tiles, people } = look(scene, scene.ms - 300);
    expect(tiles.size).toBe(DEMO_SIDE ** 2);
    for (const p of people) {
      // On a tile in the end, not on its way, and falling exactly when the tile below does.
      expect(Number.isInteger(p.x) && Number.isInteger(p.z), `scene ${n}`).toBe(true);
      expect(p.down > 0, `scene ${n}, ${p.who}`).toBe(tiles.get(`${p.x},${p.z}`)! > 0);
    }
    // The viewer always does it right, and somebody does not.
    expect(people.map((p) => p.down > 0)[0]).toBe(false);
    expect(people.some((p) => p.down > 0), `scene ${n}`).toBe(true);
    expect(new Set(people.map((p) => `${p.x},${p.z}`)).size, "nobody on top of each other").toBe(people.length);
    expect(scene.still).toBeLessThan(scene.ms);
  }
});
