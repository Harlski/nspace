import { describe, it, expect, afterEach, vi } from "vitest";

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

import { Group, Vector3 } from "three";
import { Game } from "./Game.js";
import {
  CHAMBER_ROOM_ID,
  HUB_MAX_ZOOM_FRUSTUM,
  HUB_ROOM_ID,
  PIXEL_ROOM_ID,
  getRoomBaseBounds,
} from "./roomLayouts.js";
import { isoGroundHalfExtent } from "./isoCameraReach.js";
import { INTEREST_CHUNK_TILES } from "./interestChunks.js";

function mountGame(): { game: Game; host: HTMLElement } {
  const host = document.createElement("div");
  host.style.width = "1280px";
  host.style.height = "720px";
  document.body.appendChild(host);
  return { game: new Game(host), host };
}

describe("mesh residency in commons", () => {
  let host: HTMLElement | null = null;

  afterEach(() => {
    host?.remove();
    host = null;
  });

  it("plays movement without rescanning floor keys and follows floor and room edits", () => {
    const mounted = mountGame();
    host = mounted.host;
    const { game } = mounted;
    const base = getRoomBaseBounds(HUB_ROOM_ID);
    game.applyRoomFromWelcome({ roomId: HUB_ROOM_ID, roomBounds: base, doors: [] });
    game.applyWelcomeFloorPayload({ extraFloorTiles: [{ x: 40, z: 0 }] });
    game["selfAddress"] = "walker";
    game["selfMesh"] = new Group();
    game["selfTargetPos"] = new Vector3();
    const scans = vi.spyOn(game["extraFloorKeys"], Symbol.iterator);
    game.applyMoveOrder({
      address: "walker",
      startX: 0,
      startZ: 0,
      startAtMs: Date.now(),
      speed: 4,
      // Long enough to be still under way on a busy computer.
      path: [{ x: 40, z: 0, layer: 0 }],
    });
    game.tick(1 / 60);
    game.tick(1 / 60);
    expect(game["selfMoveOrder"]).toBeTruthy();
    expect(scans).not.toHaveBeenCalled();
    scans.mockRestore();

    const bounds = () => game["pathMoveBoundsForPlayback"]();
    expect(bounds()).toEqual({ ...base, maxX: 40 });
    game.applyExtraFloorDelta([{ x: -30, z: 0 }], ["40,0"]);
    expect(bounds()).toEqual({ ...base, minX: -30 });
    game.setExtraFloorTiles([{ x: 0, z: 50 }]);
    expect(bounds()).toEqual({ ...base, maxZ: 50 });
    game.applyLiveRoomBounds({ ...base, minZ: -20 });
    expect(bounds()).toEqual({ ...base, minZ: -20, maxZ: 50 });
    game.applyRoomFromWelcome({ roomId: HUB_ROOM_ID, roomBounds: base, doors: [] });
    expect(bounds()).toEqual(base);
  });

  it("keeps the view of a 100×100 player room inside the meshed area", () => {
    const mounted = mountGame();
    host = mounted.host;
    Object.defineProperty(host, "clientWidth", { configurable: true, get: () => 1280 });
    Object.defineProperty(host, "clientHeight", { configurable: true, get: () => 720 });
    const { game } = mounted;
    game.applyRoomFromWelcome({
      roomId: "abc123",
      roomBounds: { minX: -50, maxX: 49, minZ: -50, maxZ: 49 },
      doors: [],
    });
    game.setZoomFrustumSize(1000);
    game.resize();
    const cam = game["camera"];
    const reach = isoGroundHalfExtent(
      Math.max(-cam.left, cam.right),
      Math.max(-cam.bottom, cam.top)
    );
    expect(reach).toBeLessThanOrEqual(game.getClientResidencyRect().halfW);
  });

  it("meshes obstacles in the residency window but not far off-screen chunks", () => {
    const mounted = mountGame();
    host = mounted.host;
    Object.defineProperty(host, "clientWidth", { configurable: true, get: () => 1280 });
    Object.defineProperty(host, "clientHeight", { configurable: true, get: () => 720 });
    const { game } = mounted;

    game.applyRoomFromWelcome({
      roomId: HUB_ROOM_ID,
      roomBounds: getRoomBaseBounds(HUB_ROOM_ID),
      doors: [],
    });
    game.setZoomFrustumSize(HUB_MAX_ZOOM_FRUSTUM);

    const far = INTEREST_CHUNK_TILES * 8;
    game.setObstacles([
      { x: 0, z: 0, passable: false, colorRgb: 0x112233 },
      { x: 1, z: 0, passable: false, colorRgb: 0x112233 },
      { x: far, z: far, passable: false, colorRgb: 0x445566 },
    ]);

    // Drain budgeted builds for the resident window.
    for (let i = 0; i < 40; i++) game.tick(1 / 60);

    const stats = game.getDebugStats();
    expect(stats.obstacleCount).toBe(3);
    expect(stats.meshResidentChunkCount).toBeGreaterThan(0);
    expect(stats.meshResidentChunkCount).toBeLessThan(20);

    // Far obstacle remains in data (obstacleCount) but should not keep the
    // resident set huge; pending queue should finish for on-screen tiles.
    expect(stats.meshBuildPendingCount).toBe(0);
    // Near tiles meshed; far chunk left as data only.
    expect(stats.liveBlockMeshCount).toBe(2);
    expect(stats.liveBlockMeshCount).toBeLessThan(stats.obstacleCount);
  });

  it("drops Commons floor meshes when entering Hub (chamber)", () => {
    const mounted = mountGame();
    host = mounted.host;
    Object.defineProperty(host, "clientWidth", { configurable: true, get: () => 1280 });
    Object.defineProperty(host, "clientHeight", { configurable: true, get: () => 720 });
    const { game } = mounted;

    game.applyRoomFromWelcome({
      roomId: HUB_ROOM_ID,
      roomBounds: getRoomBaseBounds(HUB_ROOM_ID),
      doors: [],
    });
    game.setZoomFrustumSize(HUB_MAX_ZOOM_FRUSTUM);
    for (let i = 0; i < 10; i++) game.tick(1 / 60);

    const commonsFloors = game.getDebugStats().walkableFloorMeshCount;
    // Commons is 25×25 in one residency chunk; all base tiles should be live.
    expect(commonsFloors).toBe(25 * 25);

    game.applyRoomFromWelcome({
      roomId: CHAMBER_ROOM_ID,
      roomBounds: getRoomBaseBounds(CHAMBER_ROOM_ID),
      doors: [],
    });
    for (let i = 0; i < 10; i++) game.tick(1 / 60);

    const hubFloors = game.getDebugStats().walkableFloorMeshCount;
    expect(hubFloors).toBe(13 * 13);
    expect(hubFloors).toBeLessThan(commonsFloors);
  });

  it("meshes a large chunk-load delta per chunk, leaving far chunks as data", () => {
    const mounted = mountGame();
    host = mounted.host;
    Object.defineProperty(host, "clientWidth", { configurable: true, get: () => 1280 });
    Object.defineProperty(host, "clientHeight", { configurable: true, get: () => 720 });
    const { game } = mounted;

    game.applyRoomFromWelcome({
      roomId: PIXEL_ROOM_ID,
      roomBounds: getRoomBaseBounds(PIXEL_ROOM_ID),
      doors: [],
    });
    game.setZoomFrustumSize(HUB_MAX_ZOOM_FRUSTUM);
    game.setObstacles([]);

    // One delta far above the old 512-key / 16-chunk fast-path limits:
    // a dense 8×8 patch on screen plus a 64×64 field of chunks far away.
    const near: { x: number; z: number; passable: boolean; colorRgb: number }[] = [];
    for (let x = -4; x < 4; x++) {
      for (let z = -4; z < 4; z++) near.push({ x, z, passable: false, colorRgb: 0x223344 });
    }
    const far: typeof near = [];
    for (let x = 0; x < 64; x++) {
      for (let z = 0; z < 64; z++) {
        far.push({ x: 120 + x * 2, z: 120 + z * 2, passable: false, colorRgb: 0x556677 });
      }
    }
    game.applyObstaclesDelta([...near, ...far], []);
    for (let i = 0; i < 40; i++) game.tick(1 / 60);

    const stats = game.getDebugStats();
    expect(stats.obstacleCount).toBe(near.length + far.length);
    expect(stats.meshBuildPendingCount).toBe(0);
    expect(stats.liveBlockMeshCount).toBe(near.length);

    // Removing on-screen blocks rebuilds only their chunk.
    game.applyObstaclesDelta([], ["0,0,0", "1,1,0"]);
    for (let i = 0; i < 5; i++) game.tick(1 / 60);
    expect(game.getDebugStats().liveBlockMeshCount).toBe(near.length - 2);
  });

  it("answers stack-level questions per tile", () => {
    const mounted = mountGame();
    host = mounted.host;
    const { game } = mounted;
    game.applyRoomFromWelcome({
      roomId: HUB_ROOM_ID,
      roomBounds: getRoomBaseBounds(HUB_ROOM_ID),
      doors: [],
    });
    game.setObstacles([
      { x: 3, z: 3, y: 0, passable: false, colorRgb: 0x112233 },
      { x: 3, z: 3, y: 1, passable: false, colorRgb: 0x112233 },
      { x: 4, z: 3, y: 0, passable: false, colorRgb: 0x112233 },
      { x: 4, z: 3, y: 1, passable: false, colorRgb: 0x112233 },
      { x: 4, z: 3, y: 2, passable: false, colorRgb: 0x112233 },
    ]);
    expect(game.getNextOpenStackLevelAt(2, 3)).toBe(0);
    expect(game.getNextOpenStackLevelAt(3, 3)).toBe(2);
    expect(game.getNextOpenStackLevelAt(4, 3)).toBeNull();
    // A tile key that only shares a prefix ("3,3" vs "3,30") is not a match.
    expect(game.getNextOpenStackLevelAt(3, 30)).toBe(0);
  });
});
