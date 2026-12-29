import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import { Group } from "three";
import { Game } from "./Game.js";

const ME = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const SIZE = { w: 390, h: 844 };
const MINE = { x: 3, z: 2 };
const EMPTY = { x: -3, z: 2 };
const block = {
  y: 0, passable: false, half: false, quarter: false, hex: false, pyramid: false,
  sphere: false, ramp: false, rampDir: 0, colorRgb: 0xf6ae2d, locked: false, claimable: true,
};

describe("a finger acts when it lifts", () => {
  let host: HTMLElement;
  let game: Game;
  let log: string[];

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    Object.defineProperty(host, "clientWidth", { get: () => SIZE.w });
    Object.defineProperty(host, "clientHeight", { get: () => SIZE.h });
    game = new Game(host);
    vi.spyOn(game["renderer"].domElement, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, SIZE.w, SIZE.h)
    );
    game["makeAvatar"] = () => new Group();
    game["syncAvatarNameLabelFromState"] = () => {};
    game.applyRoomFromWelcome({
      roomId: "test-room",
      roomBounds: { minX: -8, maxX: 8, minZ: -8, maxZ: 8 },
      doors: [],
    });
    game.setSelf(ME, "Me");
    game.setZoomFrustumSize(20);
    game.setObstacles([
      { ...block, ...MINE, active: true },
      { ...block, ...EMPTY, active: false },
    ]);
    game.tick(1 / 60);
    game.scene.updateMatrixWorld(true);
    log = [];
    game.setTileClickHandler((x, z) => void log.push(`walk ${x},${z}`));
    game.setClaimBlockHandler((x, z) => log.push(`mine ${x},${z}`));
    game.setPlaceExtraFloorHandler((x, z) => log.push(`floor ${x},${z}`));
    vi.spyOn(game, "showSelfPlayerActionMessage" as never).mockImplementation(((m: string) =>
      log.push(m)) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    host.remove();
    localStorage.clear();
  });

  function pointer(
    type: string,
    at: { x: number; z: number; y?: number },
    { id = 1, by = "touch", dx = 0, on = game["renderer"].domElement as EventTarget } = {}
  ): void {
    const p = game.getWorldScreenPosition(at.x, at.y ?? 0, at.z)!;
    on.dispatchEvent(
      new PointerEvent(type, {
        pointerId: id, pointerType: by, clientX: p.x + dx, clientY: p.y, button: 0, bubbles: true,
      })
    );
  }

  /** What is tapped, where, what a tap on it does, and what has to be on for it. */
  const cases = [
    ["mining", { ...MINE, y: 0.4 }, /mine 3,2/, () => {}],
    ["an empty mining block", { ...EMPTY, y: 0.4 }, /no NIM left/, () => {}],
    ["the floor tool", { x: 1, z: 1 }, /^floor 1,1$/, () => game.setFloorExpandMode(true)],
  ] as const;

  it.each(cases)("%s: a tap works, on release", (_name, at, result, setup) => {
    setup();
    pointer("pointerdown", at);
    expect(log).toEqual([]);
    pointer("pointermove", at, { dx: 10 });
    pointer("pointerup", at, { dx: 10 });
    expect(log.join()).toMatch(result);
  });

  it.each(cases)("%s: the mouse still acts on press, once", (_name, at, result, setup) => {
    setup();
    pointer("pointerdown", at, { by: "mouse" });
    expect(log.join()).toMatch(result);
    const { length } = log;
    pointer("pointerup", at, { by: "mouse" });
    expect(log).toHaveLength(length);
  });

  it.each(cases)("%s: not after a pinch, a drag or a lift that never came", (_name, at, _r, setup) => {
    setup();
    // Second finger, both orders of lifting.
    for (const [first, second] of [[1, 2], [2, 1]] as const) {
      pointer("pointerdown", at);
      pointer("pointerdown", { x: 0, z: 0 }, { id: 2 });
      pointer("pointermove", { x: -1, z: 0 }, { id: 2 });
      pointer("pointerup", at, { id: first });
      pointer("pointerup", at, { id: second });
    }
    // A drag, also one that comes back.
    pointer("pointerdown", at);
    pointer("pointermove", at, { dx: 60 });
    pointer("pointermove", at);
    pointer("pointerup", at);
    // The browser takes the finger away.
    pointer("pointerdown", at);
    pointer("pointercancel", at);
    pointer("pointerup", at);
    // A menu opens over the world.
    pointer("pointerdown", at);
    game.interruptHudOverlayGestures();
    pointer("pointerup", at);
    // It lifts over a button.
    pointer("pointerdown", at);
    pointer("pointerup", at, { on: document.body });
    pointer("pointerup", at);
    expect(log).toEqual([]);
  });

  it("does nothing when the floor tool is closed or the room changes under the finger", () => {
    game.setFloorExpandMode(true);
    pointer("pointerdown", { x: 1, z: 1 });
    game.setFloorExpandMode(false);
    pointer("pointerup", { x: 1, z: 1 });
    game.setFloorExpandMode(true);
    pointer("pointerdown", { x: 1, z: 1 });
    game.setRoomChangePending(true);
    pointer("pointerup", { x: 1, z: 1 });
    expect(log).toEqual([]);
  });

  it("uses the tile the finger landed on, also when the view moved since", () => {
    game.setFloorExpandMode(true);
    const p = game.getWorldScreenPosition(1, 0, 1)!;
    const send = (type: string): boolean =>
      game["renderer"].domElement.dispatchEvent(
        new PointerEvent(type, { pointerId: 1, pointerType: "touch", clientX: p.x, clientY: p.y, button: 0, bubbles: true })
      );
    send("pointerdown");
    game["camera"].position.x += 3;
    game["camera"].updateMatrixWorld(true);
    send("pointerup");
    expect(log).toEqual(["floor 1,1"]);
  });

  it("picks the room entry spot on release", () => {
    game.setFloorExpandMode(true);
    game.setRoomEntrySpawnPickHandler((x, z) => log.push(`entry ${x},${z}`));
    pointer("pointerdown", { x: 2, z: 0 });
    pointer("pointerdown", { x: 0, z: 0 }, { id: 2 });
    pointer("pointerup", { x: 2, z: 0 });
    pointer("pointerup", { x: 0, z: 0 }, { id: 2 });
    expect(log).toEqual([]);
    pointer("pointerdown", { x: 2, z: 0 });
    pointer("pointerup", { x: 2, z: 0 });
    expect(log).toEqual(["entry 2,0"]);
  });
});
