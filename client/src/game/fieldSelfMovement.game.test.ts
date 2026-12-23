import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";

vi.mock("three", async (importOriginal) => {
  const THREE = await importOriginal<typeof import("three")>();
  class MockWebGLRenderer {
    domElement = document.createElement("canvas");
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setRenderTarget = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
  }
  return { ...THREE, WebGLRenderer: MockWebGLRenderer };
});

import type { PlayerState } from "../types.js";
import { FIELD_BOUNDS, FIELD_ROOM_ID } from "../worldcup/config.js";
import { Game } from "./Game.js";

const ME = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const SPEED = 5;
const FRAME_MS = 1000 / 60;

/** White-box view of the private Game state these tests drive. */
type Internals = {
  selfMesh: THREE.Group;
  pickFloorRaw(x: number, y: number): { x: number; z: number } | null;
  tryFieldFreeWalkAt(x: number, y: number): boolean;
  makeAvatar(): THREE.Group;
  syncAvatarNameLabelFromState(): void;
};

describe("own avatar on the Free Play Field", () => {
  let now = 0;
  let game: Game;
  let g: Internals;

  const snapshot = (x: number, z: number, vx: number, vz: number): void => {
    game.syncState([
      { address: ME, displayName: "Me", x, y: 0, z, vx, vz } as PlayerState,
    ]);
  };
  const tapAt = (x: number, z: number): void => {
    g.pickFloorRaw = () => ({ x, z });
    expect(g.tryFieldFreeWalkAt(0, 0)).toBe(true);
  };
  /** Advance one frame; returns how far the avatar moved. */
  const frame = (): { dx: number; dz: number } => {
    const { x, z } = g.selfMesh.position;
    now += FRAME_MS;
    game.tick(FRAME_MS / 1000);
    return { dx: g.selfMesh.position.x - x, dz: g.selfMesh.position.z - z };
  };

  beforeEach(() => {
    now = 10_000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const host = document.createElement("div");
    document.body.appendChild(host);
    Object.defineProperty(host, "clientWidth", { configurable: true, get: () => 1280 });
    Object.defineProperty(host, "clientHeight", { configurable: true, get: () => 720 });
    game = new Game(host);
    g = game as unknown as Internals;
    game.setTileClickHandler(() => {});
    // Stadium art and name labels need a 2D canvas, which jsdom does not have.
    vi.spyOn(game, "syncWorldcupGoals").mockImplementation(() => {});
    g.makeAvatar = () => new THREE.Group();
    g.syncAvatarNameLabelFromState = () => {};
    game.applyRoomFromWelcome({ roomId: FIELD_ROOM_ID, roomBounds: { ...FIELD_BOUNDS }, doors: [] });
    game.setSelf(ME, "Me");
    snapshot(-8, 0, 0, 0);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("keeps a steady speed while input is re-sent between server snapshots", () => {
    const start = now;
    let nextInput = now;
    let nextSnapshot = now + 150;
    const speeds: number[] = [];
    while (now - start < 2000) {
      // Same cadence as play: input every 50 ms, a server snapshot every 150 ms.
      if (now >= nextInput) {
        tapAt(8, 0);
        nextInput += 50;
      }
      if (now >= nextSnapshot) {
        snapshot(-8 + (SPEED * (now - start)) / 1000, 0, SPEED, 0);
        nextSnapshot += 150;
      }
      const { dx } = frame();
      if (now - start > 400) speeds.push((dx / FRAME_MS) * 1000);
    }
    expect(Math.min(...speeds)).toBeGreaterThan(SPEED * 0.8);
    expect(Math.max(...speeds)).toBeLessThan(SPEED * 1.2);
  });

  it("turns around on the spot when tapping back before the server reports arrival", () => {
    tapAt(-6, 0);
    const start = now;
    let last = now;
    // Snapshots stop just before arrival, as they do for up to 150 ms in play.
    while (now - start < 560) {
      if (now - last >= 150 && now - start < 340) {
        snapshot(-8 + (SPEED * (now - start)) / 1000, 0, SPEED, 0);
        last = now;
      }
      frame();
    }
    const atTap = g.selfMesh.position.x;
    tapAt(-8, 0);
    let farthest = -Infinity;
    for (let i = 0; i < 12; i++) {
      frame();
      farthest = Math.max(farthest, g.selfMesh.position.x);
    }
    expect(farthest).toBeLessThan(atTap + 0.05);
    expect(g.selfMesh.position.x).toBeLessThan(atTap - 0.3);
  });
});
