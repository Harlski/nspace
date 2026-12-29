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

import { t } from "@nspace/i18n";
import * as THREE from "three";
import { Game } from "./Game.js";
import { REFUSAL_WORDS } from "./refusalWords.js";
import { HUB_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

type Inner = {
  selfMesh: THREE.Group;
  floatingTexts: Map<string, unknown>;
  spawnPlainFloatingTextAt: (key: string, x: number, z: number, text: string) => void;
  removeFloatingTextEntry: (key: string) => void;
  pickFloor: (x: number, y: number) => { x: number; y: number };
  pickBlockKey: () => null;
  onPointerDown: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
};

describe("Refused build actions", () => {
  let host: HTMLElement;

  /** Standing on 4,4 in the Commons, where the tiles round the middle are closed. */
  function building() {
    host = document.createElement("div");
    document.body.appendChild(host);
    const game = new Game(host);
    game.applyRoomFromWelcome({ roomId: HUB_ROOM_ID, roomBounds: getRoomBaseBounds(HUB_ROOM_ID), doors: [] });
    const inner = game as unknown as Inner;
    // Avatars and words in the world need a 2D canvas, which jsdom does not have.
    inner.selfMesh = new THREE.Group();
    inner.selfMesh.position.set(4, 0, 4);
    const said: string[] = [];
    inner.spawnPlainFloatingTextAt = (key, _x, _z, text) => {
      said.push(text);
      inner.floatingTexts.set(key, {});
    };
    inner.removeFloatingTextEntry = (key) => inner.floatingTexts.delete(key);
    // The screen is the floor here: a pointer at 3,4 is over tile 3,4.
    inner.pickFloor = (x, y) => ({ x, y });
    inner.pickBlockKey = () => null;
    const place = vi.fn();
    game.setPlaceBlockHandler(place);
    game.setBuildMode(true);
    const event = (x: number, z: number, pointerType: string, pointerId: number) =>
      ({ clientX: x, clientY: z, pointerType, pointerId, button: 0, target: null, preventDefault() {}, stopPropagation() {} }) as unknown as PointerEvent;
    const down = (x: number, z: number, type: string, id = 1) => inner.onPointerDown(event(x, z, type, id));
    const up = (x: number, z: number, type: string, id = 1) => inner.onPointerUp(event(x, z, type, id));
    return { game, said, place, down, up, faded: () => inner.floatingTexts.clear() };
  }

  afterEach(() => host?.remove());

  it("says why a tile takes no block, once while the words float", () => {
    const { said, place, down, faded } = building();
    down(4, 4, "mouse");
    down(4, 4, "mouse");
    expect(said).toEqual(["I'm standing there"]);
    down(1, 1, "mouse");
    expect(said).toEqual(["I'm standing there", "I can't build here"]);
    faded();
    down(1, 1, "mouse");
    expect(said).toHaveLength(3);
    expect(place).not.toHaveBeenCalled();
  });

  it("on touch waits for the finger to lift, and stays quiet for a zoom or a slide", () => {
    const { said, place, down, up } = building();
    down(4, 4, "touch");
    down(9, 9, "touch", 2);
    up(4, 4, "touch");
    up(9, 9, "touch", 2);
    down(4, 4, "touch");
    up(5, 4, "touch");
    expect(said).toEqual([]);
    down(4, 4, "touch");
    up(4, 4, "touch");
    expect(said).toEqual(["I'm standing there"]);
    expect(place).not.toHaveBeenCalled();
    down(5, 4, "touch");
    up(5, 4, "touch");
    expect(place.mock.calls).toEqual([[5, 4]]);
  });

  it("has words for every refusal", () => {
    for (const key of REFUSAL_WORDS.values()) expect(t(key)).not.toBe(key);
  });
});
