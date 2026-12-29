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

const block = (x: number, z: number): ObstacleTile =>
  ({ x, z, y: 0, passable: false, half: false, quarter: false, hex: false, pyramid: false, sphere: false, ramp: false, rampDir: 0, colorRgb: 0x445566 }) as ObstacleTile;
const FREE: [number, number] = [6, 4];
const NEXT: [number, number] = [7, 4];

describe("On touch a block lands where its ghost stood", () => {
  let host: HTMLElement;

  /** Standing on 4,4 in the Commons. One pointer step per call, at a time in ms. */
  function building(tiles: ObstacleTile[] = []) {
    host = document.createElement("div");
    document.body.appendChild(host);
    const game = new Game(host);
    game.applyRoomFromWelcome({ roomId: HUB_ROOM_ID, roomBounds: getRoomBaseBounds(HUB_ROOM_ID), doors: [] });
    // Avatars need a 2D canvas, which jsdom does not have.
    game["selfMesh"] = new THREE.Group();
    game["selfMesh"].position.set(4, 0, 4);
    game.setObstacles(tiles);
    // The screen is the floor here: a pointer at 3,4 is over tile 3,4, or over the block on it.
    game["pickFloor"] = (x, y) => ({ x, y });
    game["pickBlockKey"] = (x, z) => (game["placedObjects"].has(`${x},${z},0`) ? `${x},${z},0` : null);
    const said = vi.fn();
    game.showSelfRefusal = said;
    const place = vi.fn();
    game.setPlaceBlockHandler(place);
    game.setBuildMode(true);
    const on = (handler: "onPointerDown" | "onPointerMove" | "onPointerUp", more: object = {}) =>
      ([x, z]: [number, number], timeStamp: number, id = 1) =>
        game[handler]({
          clientX: x, clientY: z, timeStamp, pointerId: id, pointerType: "touch", button: 0, target: null,
          preventDefault() {}, stopPropagation() {}, ...more,
        } as unknown as PointerEvent);
    return {
      game, place, said,
      down: on("onPointerDown"),
      move: on("onPointerMove"),
      up: on("onPointerUp"),
      cancel: on("onPointerUp", { type: "pointercancel" }),
      click: on("onPointerDown", { pointerType: "mouse" }),
      ghost: () => game["placementPreviewAnchor"] && [game["placementPreviewAnchor"].x, game["placementPreviewAnchor"].z],
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    host.remove();
  });

  it("after a slide, and not before the lift", () => {
    const { down, move, up, place, ghost } = building();
    down(FREE, 0);
    expect(ghost()).toEqual(FREE);
    move(NEXT, 200);
    expect(ghost()).toEqual(NEXT);
    expect(place).not.toHaveBeenCalled();
    up(NEXT, 300);
    expect(place.mock.calls).toEqual([NEXT]);
    expect(ghost()).toBeNull();
  });

  it("even when the finger rolls to another tile as it lifts", () => {
    const { down, move, up, place } = building([block(8, 4)]);
    down(FREE, 0);
    move(NEXT, 200);
    move([8, 4], 330);
    up([8, 4], 350);
    expect(place.mock.calls).toEqual([NEXT]);
    // A tap that is shorter than the roll.
    down(FREE, 1000);
    move(NEXT, 1030);
    up(NEXT, 1040);
    expect(place.mock.calls).toEqual([NEXT, FREE]);
  });

  it("also when it rolls onto a button beside it, but not from under one", () => {
    const { game, down, move, up, place } = building();
    document.elementFromPoint = (x) => (x >= 8 ? host : game["renderer"].domElement);
    down(FREE, 0);
    move(NEXT, 200);
    move([8, 4], 330);
    up([8, 4], 350);
    expect(place.mock.calls).toEqual([NEXT]);
    down(FREE, 1000);
    move([8, 4], 1100);
    move(NEXT, 1330);
    up(NEXT, 1350);
    document.elementFromPoint = undefined as never;
    expect(place).toHaveBeenCalledOnce();
  });

  it("not when the finger lifts off the floor or over a button, or a second one lands", () => {
    const { down, move, up, cancel, place, ghost } = building();
    down(FREE, 0);
    move([60, 60], 190);
    expect(ghost()).toBeNull();
    up([60, 60], 200);
    down(FREE, 1000);
    move(NEXT, 1100);
    document.elementFromPoint = () => host;
    up(NEXT, 1300);
    document.elementFromPoint = undefined as never;
    down(FREE, 2000);
    down([9, 9], 2050, 2);
    up(FREE, 2300);
    up([9, 9], 2300, 2);
    down(FREE, 3000);
    host.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 2, pointerType: "touch", bubbles: true }));
    up(FREE, 3300);
    down(FREE, 4000);
    cancel(FREE, 4300);
    expect(place).not.toHaveBeenCalled();
  });

  it("not on a tile with a block, but on the tile after it", () => {
    const { down, move, up, place, ghost } = building([block(...NEXT)]);
    down(FREE, 0);
    move(NEXT, 100);
    expect(ghost()).toBeNull();
    up(NEXT, 300);
    expect(place).not.toHaveBeenCalled();
    down(FREE, 1000);
    move(NEXT, 1100);
    move([8, 4], 1200);
    up([8, 4], 1300);
    expect(place.mock.calls).toEqual([[8, 4]]);
  });

  it("also when the finger started where nothing can go, and says why only there", () => {
    const { down, move, up, place, said } = building();
    down([4, 4], 0);
    move(FREE, 100);
    up(FREE, 300);
    expect(place.mock.calls).toEqual([FREE]);
    expect(said).not.toHaveBeenCalled();
    down([4, 4], 1000);
    up([4, 4], 1100);
    expect(said).toHaveBeenCalledOnce();
  });

  it("not when the tile was taken, or we walked away, while the finger was still", () => {
    const { game, down, up, place } = building();
    down(FREE, 0);
    game.setObstacles([block(...FREE)]);
    up(FREE, 300);
    down(NEXT, 1000);
    game["selfMesh"]!.position.set(-20, 0, 4);
    up(NEXT, 1300);
    expect(place).not.toHaveBeenCalled();
  });

  it("but a billboard, which has no ghost on touch, only where the finger landed", () => {
    const { game, down, move, up, place } = building();
    game.setBillboardPlacementPreviewActive(true);
    down(FREE, 0);
    move([5, 7], 100);
    up([5, 7], 300);
    expect(place).not.toHaveBeenCalled();
    down(FREE, 1000);
    up(FREE, 1100);
    expect(place.mock.calls).toEqual([FREE]);
  });

  it("while a mouse builds on press, as before", () => {
    const { click, move, up, place } = building();
    click(FREE, 0);
    expect(place.mock.calls).toEqual([FREE]);
    move(NEXT, 100);
    up(NEXT, 200);
    expect(place).toHaveBeenCalledOnce();
  });
});
