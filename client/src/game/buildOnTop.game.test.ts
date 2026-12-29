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
import { Game } from "./Game.js";
import { HUB_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

const block = (x: number, z: number, y: number, more: Partial<ObstacleTile> = {}): ObstacleTile =>
  ({ x, z, y, passable: false, half: false, quarter: false, hex: false, pyramid: false, sphere: false, ramp: false, rampDir: 0, colorRgb: 0x445566, ...more }) as ObstacleTile;

describe("Build on top of the selected block", () => {
  let host: HTMLElement;
  const place = vi.fn();

  function commons(tiles: ObstacleTile[]): Game {
    host = document.createElement("div");
    document.body.appendChild(host);
    const game = new Game(host);
    game.applyRoomFromWelcome({ roomId: HUB_ROOM_ID, roomBounds: getRoomBaseBounds(HUB_ROOM_ID), doors: [] });
    // Avatars and name labels need a 2D canvas, which jsdom does not have.
    (game as unknown as { selfMesh: THREE.Group }).selfMesh = new THREE.Group();
    game.setObstacles(tiles);
    game.setPlaceBlockHandler(place);
    game.setBuildMode(true);
    return game;
  }

  afterEach(() => {
    host.remove();
    place.mockClear();
  });

  it("asks for the next free level, up to three blocks high", () => {
    const game = commons([block(2, 0, 0), block(3, 0, 0), block(3, 0, 1), block(4, 0, 0), block(4, 0, 1), block(4, 0, 2)]);
    expect(game.buildOnTopOf(2, 0)).toBe(1);
    expect(game.buildOnTopOf(3, 0)).toBe(2);
    expect(place.mock.calls).toEqual([[2, 0], [3, 0]]);
    expect(game.buildOnTopOf(4, 0)).toBeNull();
    expect(place).toHaveBeenCalledTimes(2);
  });

  it("asks for nothing on a ramp, out of reach, on the floor, or outside Build", () => {
    const far = 10;
    const game = commons([block(2, 0, 0, { ramp: true }), block(far, 0, 0), block(3, 0, 0)]);
    expect(game.buildOnTopOf(2, 0)).toBeNull();
    expect(game.buildOnTopOf(far, 0)).toBeNull();
    expect(game.buildOnTopOf(5, 5)).toBeNull();
    game.setBuildMode(false);
    expect(game.buildOnTopOf(3, 0)).toBeNull();
    expect(place).not.toHaveBeenCalled();
  });
});
