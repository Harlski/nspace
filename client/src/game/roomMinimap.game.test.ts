import { describe, expect, it, vi } from "vitest";

vi.mock("three", async (importOriginal) => {
  const THREE = await importOriginal<typeof import("three")>();
  class MockWebGLRenderer {
    domElement = document.createElement("canvas");
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setRenderTarget = vi.fn();
    render = vi.fn();
  }
  return { ...THREE, WebGLRenderer: MockWebGLRenderer };
});

import { Game } from "./Game.js";
import { createRoomMinimap, minimapTileBounds } from "../ui/roomMinimap.js";

function mountPrivateRoom(): Game {
  const host = document.createElement("div");
  document.body.appendChild(host);
  Object.defineProperty(host, "clientWidth", { configurable: true, get: () => 1280 });
  Object.defineProperty(host, "clientHeight", { configurable: true, get: () => 720 });
  const game = new Game(host);
  game.applyRoomFromWelcome({
    roomId: "abc123",
    roomBounds: { minX: -3, maxX: 3, minZ: -2, maxZ: 2 },
    doors: [{ x: -3, z: 0, targetRoomId: "hub", spawnX: 0, spawnZ: 0 }],
  });
  return game;
}

describe("room minimap data", () => {
  it("draws a private room's floor, paint, extra floor, removed floor and top block", () => {
    const game = mountPrivateRoom();
    const before = game.getMinimapRevision();
    game.applyBaseFloorColorDelta([{ x: 0, z: 0, colorRgb: 0x112233 }], []);
    game.applyExtraFloorDelta([{ x: 6, z: 0, colorRgb: 0x445566 }], []);
    game.applyRemovedBaseFloorDelta(["3,2"], []);
    game.applyObstaclesDelta(
      [
        { x: 1, z: 1, y: 1, passable: false, colorRgb: 0x00ff00 },
        { x: 1, z: 1, y: 0, passable: false, colorRgb: 0xff0000 },
      ],
      []
    );
    expect(game.getMinimapRevision()).toBeGreaterThan(before);

    const { tiles, partial } = game.collectMinimapTiles();
    const at = (x: number, z: number) => tiles.find((t) => t.x === x && t.z === z);
    expect(partial).toBe(false);
    expect(tiles).toHaveLength(7 * 5); // one removed, one added
    expect(at(0, 0)?.rgb).toBe(0x112233);
    expect(at(6, 0)?.rgb).toBe(0x445566);
    expect(at(3, 2)).toBeUndefined();
    expect(at(1, 1)).toMatchObject({ rgb: 0x00ff00, raised: true });
    expect(at(-3, 0)?.rgb).not.toBe(at(-2, 0)?.rgb);
    expect(minimapTileBounds(tiles)).toEqual({ minX: -3, maxX: 6, minZ: -2, maxZ: 2 });
  });

  it("shows in private rooms but not in the Maze, the Wilds or on the soccer pitch", () => {
    const parent = document.createElement("div");
    const map = createRoomMinimap(parent, () => ({ footprint: null, self: null }), {
      revision: () => 0,
      collect: () => ({
        tiles: [],
        partial: false,
        roomBounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 },
      }),
    });
    const root = parent.querySelector<HTMLElement>(".room-minimap")!;
    map.setRoom("abc123");
    expect(root.hidden).toBe(false);
    for (const id of ["canvas", "dev-wilds", "field"]) {
      map.setRoom(id);
      expect(root.hidden, id).toBe(true);
      map.setRoom("abc123");
      expect(root.hidden).toBe(false);
    }
    map.dispose();
  });
});
