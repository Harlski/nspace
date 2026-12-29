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

import * as THREE from "three";
import type { ObstacleTile } from "../net/ws.js";
import type { DesignSnapshotV1 } from "./designFootprint.js";
import { Game } from "./Game.js";
import { HUB_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

const props = (more: Partial<ObstacleTile> = {}) =>
  ({ passable: false, half: false, quarter: false, hex: false, pyramid: false, sphere: false, ramp: false, rampDir: 0, colorRgb: 0x445566, ...more });
const block = (x: number, z: number, y: number, more: Partial<ObstacleTile> = {}): ObstacleTile => ({ x, z, y, ...props(more) }) as ObstacleTile;

describe("Blocks a prefab would replace", () => {
  let host: HTMLElement;

  /** A 2x1 prefab with one block on its left tile, held over 2,0. */
  function holding(tiles: ObstacleTile[]) {
    host = document.createElement("div");
    document.body.appendChild(host);
    const game = new Game(host);
    game.applyRoomFromWelcome({ roomId: HUB_ROOM_ID, roomBounds: getRoomBaseBounds(HUB_ROOM_ID), doors: [] });
    // Avatars and name labels need a 2D canvas, which jsdom does not have.
    (game as unknown as { selfMesh: THREE.Group }).selfMesh = new THREE.Group();
    game.setObstacles(tiles);
    game.setBuildMode(true);
    game.setObjectPrefabPlaceActive(true);
    game.setObjectPrefabPlaceDesign({ id: "d", footprintW: 2, footprintD: 1 });
    game.setObjectPrefabPlaceSnapshot({ obstacles: [{ dx: 0, dz: 0, y: 0, props: props() }] } as unknown as DesignSnapshotV1, "d");
    (game as unknown as { armPrefabPlacePreview: (x: number, z: number) => void }).armPrefabPlacePreview(2, 0);
    const count = () => (game as unknown as { prefabReplace: { count: number } | null }).prefabReplace?.count ?? 0;
    return { game, count };
  }

  afterEach(() => host.remove());

  it("counts every level under the whole area, also where the prefab is empty", () => {
    const { count } = holding([block(2, 0, 0, { colorRgb: 1 }), block(2, 0, 1), block(3, 0, 0), block(4, 0, 0), block(2, 1, 0)]);
    expect(count()).toBe(3);
  });

  it("leaves out a plain block that comes back the same, but not a locked or walk-through one", () => {
    expect(holding([block(2, 0, 0)]).count()).toBe(0);
    host.remove();
    expect(holding([block(2, 0, 0, { locked: true })]).count()).toBe(1);
    host.remove();
    expect(holding([block(2, 0, 0, { passable: true })]).count()).toBe(1);
  });

  it("follows other players' changes and goes with the ghost", () => {
    const { game, count } = holding([]);
    expect(count()).toBe(0);
    game.applyObstaclesDelta([block(3, 0, 0)], []);
    expect(count()).toBe(1);
    game.applyObstaclesDelta([], ["3,0,0"]);
    expect(count()).toBe(0);
    game.applyObstaclesDelta([block(3, 0, 0)], []);
    game.cancelPrefabPlacePreview();
    expect(count()).toBe(0);
    expect(game.getPrefabReplaceNote()).toBeNull();
  });
});
