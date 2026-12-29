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

const FRAME_MS = 1000 / 60;

describe("your own avatar on a walk", () => {
  let host: HTMLElement | null = null;
  afterEach(() => {
    vi.useRealTimers();
    host?.remove();
  });

  /** Steps per frame of a walk of `tiles`, whose order was `lateMs` on its way. */
  function walk(tiles: number, lateMs: number, frames: number) {
    vi.useFakeTimers({ now: 1_800_000_000_000 });
    host = document.createElement("div");
    document.body.appendChild(host);
    const game = new Game(host);
    game.applyRoomFromWelcome({ roomId: HUB_ROOM_ID, roomBounds: getRoomBaseBounds(HUB_ROOM_ID), doors: [] });
    game["selfAddress"] = "walker";
    const mesh = new Group();
    game["selfMesh"] = mesh;
    game.applyMoveOrder({
      address: "walker",
      startX: 0,
      startZ: 0,
      startAtMs: Date.now() - lateMs,
      serverNowMs: Date.now(),
      speed: 5,
      walkId: 1,
      path: Array.from({ length: tiles }, (_, i) => ({ x: i + 1, z: 0, layer: 0 as const })),
    });
    const steps: number[] = [];
    for (let i = 0; i < frames; i++) {
      vi.advanceTimersByTime(FRAME_MS);
      const before = mesh.position.x;
      game.tick(FRAME_MS / 1000);
      steps.push(mesh.position.x - before);
    }
    return { steps, x: mesh.position.x };
  }

  it("walks up to the goal instead of jumping the last bit", () => {
    const { steps, x } = walk(4, 0, 90);
    // 5 tiles a second is 0.083 a frame; the jump was more than 0.2.
    expect(Math.max(...steps)).toBeLessThan(0.12);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(x).toBe(4);
  });

  it("runs after a walk that is well under way when it hears of it", () => {
    const { steps, x } = walk(10, 1000, 25);
    // 5 tiles behind: the first frame made up 1.4 of them.
    expect(Math.max(...steps)).toBeLessThan(0.35);
    expect(x).toBeGreaterThan(6.5);
  });
});
