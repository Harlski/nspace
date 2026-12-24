import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";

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

type Internals = {
  camera: THREE.OrthographicCamera;
  frustumSize: number;
  applyOrthographicFrustum(): void;
  roomWarpMaxDist(origin: { x: number; z: number }): number;
};

/** A small room with a wide field of added floor around it, like the plaza of the Land. */
function mount(width: number, height: number, around: number): Internals {
  const host = document.createElement("div");
  document.body.appendChild(host);
  Object.defineProperty(host, "clientWidth", { configurable: true, get: () => width });
  Object.defineProperty(host, "clientHeight", { configurable: true, get: () => height });
  const game = new Game(host);
  game.applyRoomFromWelcome({
    roomId: "abc123",
    roomBounds: { minX: -7, maxX: 7, minZ: -7, maxZ: 7 },
    doors: [],
  });
  const extraFloorTiles = [];
  for (const x of [-around, around]) for (const z of [-around, around]) extraFloorTiles.push({ x, z });
  game.applyWelcomeFloorPayload({ extraFloorTiles, spawnX: 0, spawnZ: 0 });
  game.tick(1 / 60);
  const g = game as unknown as Internals;
  g.frustumSize = 30;
  g.applyOrthographicFrustum();
  return g;
}

describe("reach of the room change ring", () => {
  it.each([[1280, 720], [390, 844]])("covers all ground on a %i x %i screen", (w, h) => {
    const g = mount(w, h, 60);
    const { left, top } = g.camera;
    // The ground under a corner of the screen: up the screen is foreshortened by 1/sqrt(3).
    const corner = Math.hypot(left, top * Math.sqrt(3));
    expect(corner).toBeGreaterThan(20); // well past the room's own bounds
    expect(corner).toBeLessThan(80);
    expect(g.roomWarpMaxDist({ x: 0, z: 0 })).toBeGreaterThanOrEqual(corner - 1e-6);
  });

  it("ends where the floor ends, added floor included", () => {
    expect(mount(1280, 720, 10).roomWarpMaxDist({ x: 0, z: 0 })).toBeCloseTo(Math.hypot(10, 10));
  });
});
