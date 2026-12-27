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

import { withLatestPoses } from "../net/latestPlayerPoses.js";
import type { PlayerState } from "../types.js";
import { Game } from "./Game.js";

const WALKER = "NQ97 WALKER";
const at = (address: string, x: number): PlayerState =>
  ({ address, displayName: address, x, y: 0, z: 0, vx: 0, vz: 0 }) as PlayerState;

describe("a walk that is cut short", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("leaves the player where the server stopped them when the next snapshot arrives", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    // Name labels are drawn on a 2D canvas, which happy-dom does not have.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        new Proxy({} as Record<string, unknown>, {
          get: (o, k: string) => (k in o ? o[k] : () => ({ width: 10, addColorStop() {} })),
          set: (o, k: string, v) => ((o[k] = v), true),
        }) as never
    );
    const host = document.createElement("div");
    Object.defineProperty(host, "clientWidth", { get: () => 1280 });
    Object.defineProperty(host, "clientHeight", { get: () => 720 });
    const game = new Game(host);
    game.applyRoomFromWelcome({
      roomId: "abc123",
      roomBounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
      doors: [],
    });
    const drawnX = (): number =>
      (game as unknown as { targetPos: Map<string, { x: number }> }).targetPos.get(WALKER)!.x;

    let snapshot = [at("NQ98 OTHER", 3), at(WALKER, 0)];
    game.syncState(snapshot);
    game.applyMoveOrder({
      address: WALKER,
      path: Array.from({ length: 8 }, (_, i) => ({ x: i + 1, z: 0, layer: 0 as const })),
      startX: 0,
      startZ: 0,
      startAtMs: 1_000_000,
      serverNowMs: 1_000_000,
      speed: 5,
      walkId: 1,
    });
    const abort = { address: WALKER, x: 4, y: 0, z: 0, vx: 0, vz: 0, walkId: 1 };
    snapshot = withLatestPoses(snapshot, [abort]);
    game.applyMoveAbort(abort);
    expect(drawnX()).toBe(4);

    // Somebody else starts typing: a snapshot for the whole room, without new positions.
    game.syncState(snapshot);
    expect(drawnX()).toBe(4);
    expect(snapshot[0]!.x).toBe(3);
  });
});
