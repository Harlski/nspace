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

import { Group } from "three";
import { Game } from "./Game.js";
import { HUB_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

describe("a click on the tile under your own avatar", () => {
  let host: HTMLElement | null = null;
  afterEach(() => host?.remove());

  /** Shown 1.7 tiles into a walk of 5. */
  function walking() {
    host = document.createElement("div");
    document.body.appendChild(host);
    const game = new Game(host);
    game.applyRoomFromWelcome({ roomId: HUB_ROOM_ID, roomBounds: getRoomBaseBounds(HUB_ROOM_ID), doors: [] });
    game["selfAddress"] = "walker";
    game["selfMesh"] = new Group();
    const sent = vi.fn();
    game.setTileClickHandler(sent);
    game.applyMoveOrder({
      address: "walker",
      startX: 0,
      startZ: 0,
      startAtMs: Date.now(),
      speed: 5,
      path: [1, 2, 3, 4, 5].map((x) => ({ x, z: 0, layer: 0 })),
    });
    game["selfMesh"].position.set(1.7, 0, 0);
    const click = (x: number) => game["commitResolvedWalkGoal"]({ ft: { x, y: 0 }, layer: 0 });
    return { game, sent, click };
  }

  it("asks the server to stop there while the walk goes on elsewhere", () => {
    const { sent, click } = walking();
    expect(click(2)).toBe("sent");
    expect(sent).toHaveBeenCalledWith(2, 0, 0, undefined);
  });

  it("sends nothing at the end of the walk, or when standing still", () => {
    const { game, sent, click } = walking();
    game["selfMesh"]!.position.set(4.8, 0, 0);
    expect(click(5)).toBe("at_goal");
    game["selfMoveOrder"] = null;
    expect(click(5)).toBe("at_goal");
    expect(sent).not.toHaveBeenCalled();
  });
});
