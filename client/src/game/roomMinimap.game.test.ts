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
import { createRoomMinimap, minimapTileBounds, type MinimapTile } from "../ui/roomMinimap.js";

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

  it("keeps the last map until the new room is shown", () => {
    const parent = document.createElement("div");
    const collect = vi.fn(() => ({
      tiles: [],
      partial: false,
      roomBounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 },
    }));
    const map = createRoomMinimap(parent, () => ({ footprint: null, self: null }), {
      revision: () => 0,
      collect,
    });
    const root = parent.querySelector<HTMLElement>(".room-minimap")!;
    map.setRoom("abc123");
    map.setRoom("dev-wilds", { hold: true });
    expect(root.hidden).toBe(false);
    map.show();
    expect(root.hidden).toBe(true);
    map.setRoom("abc123", { hold: true });
    expect(root.hidden).toBe(true);
    map.show();
    expect(root.hidden).toBe(false);
    map.dispose();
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

  it("walks to the clicked tile and zooms only from its button", () => {
    const parent = document.createElement("div");
    const picks: Array<[number, number]> = [];
    const ctx = new Proxy({}, { get: () => () => undefined, set: () => true });
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(ctx as never);
    const tiles: MinimapTile[] = [];
    for (let x = -50; x < 50; x++) {
      for (let z = -25; z < 25; z++) tiles.push({ x, z, rgb: 0x123456, raised: false });
    }
    const map = createRoomMinimap(
      parent,
      () => ({ footprint: null, self: { x: 0, z: 0 } }),
      {
        revision: () => 0,
        collect: () => ({
          tiles,
          partial: false,
          roomBounds: { minX: -50, maxX: 49, minZ: -25, maxZ: 24 },
        }),
      },
      (x, z) => picks.push([x, z])
    );
    const canvas = parent.querySelector("canvas")!;
    Object.defineProperty(canvas, "clientWidth", { value: 200 });
    Object.defineProperty(canvas, "clientHeight", { value: 200 });
    canvas.getBoundingClientRect = () => new DOMRect(10, 10, 200, 200);
    const click = (x: number, y: number) =>
      canvas.dispatchEvent(new MouseEvent("click", { clientX: 10 + x, clientY: 10 + y }));
    map.setRoom("abc123");
    const zoom = parent.querySelector<HTMLButtonElement>(".room-minimap__zoom")!;
    expect(zoom.hidden).toBe(false);
    expect(zoom.title).toBe("Zoom in");

    click(1, 51); // whole room: 2 px per tile, 50 px bars above and below
    click(100, 20); // bar: not part of the room
    expect(picks).toEqual([[-50, -25]]);
    expect(zoom.title).toBe("Zoom in");

    zoom.click();
    expect(zoom.title).toBe("Show the whole map");
    click(100, 100); // zoomed: centered on the player
    expect(picks[1]).toEqual([0, 0]);
    zoom.click();
    expect(picks).toHaveLength(2);
    map.dispose();
    getContext.mockRestore();
  });
});
