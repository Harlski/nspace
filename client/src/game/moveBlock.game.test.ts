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

const block = (x: number, z: number, y: number): ObstacleTile =>
  ({ x, z, y, passable: false, half: false, quarter: false, hex: false, pyramid: false, sphere: false, ramp: false, rampDir: 0, colorRgb: 0x445566 }) as ObstacleTile;

type Inner = {
  selfMesh: THREE.Group;
  pickFloor: (x: number, y: number) => { x: number; y: number };
  pickBlockKey: () => null;
  onPointerDown: (e: PointerEvent) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
};

describe("Moving a block", () => {
  let host: HTMLElement;
  const sent = vi.fn();

  function commons(tiles: ObstacleTile[]) {
    host = document.createElement("div");
    document.body.appendChild(host);
    const game = new Game(host);
    game.applyRoomFromWelcome({ roomId: HUB_ROOM_ID, roomBounds: getRoomBaseBounds(HUB_ROOM_ID), doors: [] });
    const inner = game as unknown as Inner;
    // Avatars and name labels need a 2D canvas, which jsdom does not have.
    inner.selfMesh = new THREE.Group();
    // The screen is the floor here: a pointer at 3,4 is over tile 3,4.
    inner.pickFloor = (x, y) => ({ x, y });
    inner.pickBlockKey = () => null;
    game.setObstacles(tiles);
    game.setMoveBlockHandler((fx, fz, tx, tz) => sent([fx, fz, game.getRepositionSourceLevel()], [tx, tz]));
    game.setBuildMode(true);
    let timeStamp = 0;
    const event = (x: number, z: number, pointerType: string, pointerId: number) =>
      ({ clientX: x, clientY: z, pointerType, pointerId, timeStamp: (timeStamp += 100), button: 0, target: null, preventDefault() {}, stopPropagation() {} }) as unknown as PointerEvent;
    const down = (x: number, z: number, type = "touch", id = 1) => inner.onPointerDown(event(x, z, type, id));
    const move = (x: number, z: number) => inner.onPointerMove(event(x, z, "touch", 1));
    const up = (x: number, z: number, type = "touch", id = 1) => inner.onPointerUp(event(x, z, type, id));
    return { game, down, move, up };
  }

  afterEach(() => {
    host.remove();
    sent.mockClear();
  });

  it("moves the block that was picked, not the one under it", () => {
    const { game, down } = commons([block(2, 0, 0), block(2, 0, 1)]);
    game.beginReposition(2, 0, 1);
    down(4, 3, "mouse");
    expect(sent.mock.calls).toEqual([[[2, 0, 1], [4, 3]]]);
    expect(game.isRepositioning()).toBe(false);
  });

  it("on touch goes to the tile where the finger is let go", () => {
    const { game, down, move, up } = commons([block(2, 0, 0)]);
    game.beginReposition(2, 0, 0);
    down(3, 3);
    move(4, 3);
    expect(sent).not.toHaveBeenCalled();
    up(4, 3);
    expect(sent.mock.calls).toEqual([[[2, 0, 0], [4, 3]]]);
  });

  it("a second finger (zoom) moves nothing", () => {
    const { game, down, up } = commons([block(2, 0, 0)]);
    game.beginReposition(2, 0, 0);
    down(3, 3);
    down(5, 5, "touch", 2);
    up(3, 3);
    up(5, 5, "touch", 2);
    expect(sent).not.toHaveBeenCalled();
    expect(game.isRepositioning()).toBe(true);
  });

  it("stays open after a tile that can't take the block", () => {
    const { game, down } = commons([block(2, 0, 0), block(3, 3, 0)]);
    game.beginReposition(2, 0, 0);
    down(3, 3, "mouse"); // taken
    down(0, 0, "mouse"); // the player stands there
    down(9, 9, "mouse"); // out of reach
    expect(sent).not.toHaveBeenCalled();
    expect(game.isRepositioning()).toBe(true);
  });

  it("does not start for a block out of reach", () => {
    const { game } = commons([block(9, 9, 0)]);
    game.showSelfPlayerActionMessage = vi.fn();
    expect(game.beginReposition(9, 9, 0)).toBe(false);
    expect(game.showSelfPlayerActionMessage).toHaveBeenCalledOnce();
    expect(game.isRepositioning()).toBe(false);
  });
});
