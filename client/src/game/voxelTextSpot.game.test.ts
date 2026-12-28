import { expect, it, vi } from "vitest";

vi.mock("three", async (importOriginal) => {
  const THREE = await importOriginal<typeof import("three")>();
  class MockWebGLRenderer {
    domElement = document.createElement("canvas");
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setRenderTarget = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
  }
  return { ...THREE, WebGLRenderer: MockWebGLRenderer };
});

import { Game } from "./Game.js";

it("a player's 3D text may stand on the floor and one tile beyond its edge", () => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const game = new Game(host);
  game.applyRoomFromWelcome({
    roomId: "abc123",
    roomBounds: { minX: -7, maxX: 7, minZ: -7, maxZ: 7 },
    doors: [],
  });
  expect(game.voxelTextSpotAllowed(3, 3)).toBe(true);
  expect(game.voxelTextSpotAllowed(8, 0)).toBe(true);
  expect(game.voxelTextSpotAllowed(9, 0)).toBe(false);
});

it("not where nobody may build", () => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const game = new Game(host);
  game.applyRoomFromWelcome({
    roomId: "hub",
    roomBounds: { minX: -20, maxX: 20, minZ: -20, maxZ: 20 },
    doors: [],
  });
  expect(game.voxelTextSpotAllowed(0, 0)).toBe(false);
  expect(game.voxelTextSpotAllowed(10, 10)).toBe(true);
});
