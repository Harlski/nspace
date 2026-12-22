import { afterEach, describe, expect, it, vi } from "vitest";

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

import { Plane, Raycaster, Vector2, Vector3 } from "three";
import { Game } from "./Game.js";
import { tileChunkKey } from "./interestChunks.js";
import { HUB_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

const OVERVIEW_ZOOM = 222.9;
const SCREEN_CORNERS: [number, number][] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
  [0, -1],
];

describe("admin map overview zoom in the Commons", () => {
  let host: HTMLElement | null = null;
  afterEach(() => {
    host?.remove();
    localStorage.clear();
  });

  function mountCommons(): Game {
    host = document.createElement("div");
    document.body.appendChild(host);
    Object.defineProperty(host, "clientWidth", { get: () => 2000 });
    Object.defineProperty(host, "clientHeight", { get: () => 1200 });
    const game = new Game(host);
    game.applyRoomFromWelcome({
      roomId: HUB_ROOM_ID,
      roomBounds: getRoomBaseBounds(HUB_ROOM_ID),
      doors: [],
    });
    game.setMapOverviewUnlocked(true);
    game.setZoomBounds(6, OVERVIEW_ZOOM);
    return game;
  }

  /** Ground under a screen position, as the game's own picking finds it. */
  function groundAt(game: Game, ndcX: number, ndcY: number): Vector3 | null {
    game.camera.updateMatrixWorld();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(ndcX, ndcY), game.camera);
    return ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0)), new Vector3());
  }

  it("draws and loads the ground in every corner without the player moving", () => {
    const game = mountCommons();
    game.setZoomFrustumSize(20);
    game.tick(1 / 60);
    game.setZoomFrustumSize(OVERVIEW_ZOOM);
    for (const [x, y] of SCREEN_CORNERS) {
      const hit = groundAt(game, x, y);
      expect(hit, `ground at ${x},${y} is in front of the camera`).not.toBeNull();
      const depth = hit!.clone().project(game.camera).z;
      expect(depth).toBeGreaterThan(-1);
      expect(depth).toBeLessThan(1);
      expect(game["meshResidentChunks"].has(tileChunkKey(hit!.x, hit!.z))).toBe(true);
    }
  });

  it("keeps the usual camera position at normal zoom", () => {
    const game = mountCommons();
    game.setZoomFrustumSize(22.9);
    const at = game["cameraLookAt"];
    expect(game.camera.position.x - at.x).toBeCloseTo(18, 5);
    expect(game.camera.position.y - at.y).toBeCloseTo(18, 5);
    expect(game.camera.position.z - at.z).toBeCloseTo(18, 5);
  });

  it("keeps loaded chunks when zooming back in", () => {
    const game = mountCommons();
    game.setZoomFrustumSize(OVERVIEW_ZOOM);
    const wide = game["meshResidentChunks"].size;
    game.setZoomFrustumSize(20);
    expect(game["meshResidentChunks"].size).toBe(wide);
  });

  it("uses map-wide batches only far out, without flapping at the edge", () => {
    const game = mountCommons();
    const onAt = (zoom: number): boolean => {
      game.setZoomFrustumSize(zoom);
      game.requestRender();
      game.tick(1 / 60);
      return game["overviewBatchesOn"];
    };
    expect(onAt(22.9)).toBe(false);
    expect(onAt(55)).toBe(false);
    expect(onAt(OVERVIEW_ZOOM)).toBe(true);
    expect(onAt(55)).toBe(true);
    expect(onAt(45)).toBe(false);
  });
});
