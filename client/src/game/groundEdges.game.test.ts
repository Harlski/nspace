import { describe, it, expect, vi } from "vitest";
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

import { Game } from "./Game.js";
import { PIXEL_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

/** White-box view of the floor and its walls (private Game state). */
type Internals = {
  scene: THREE.Scene;
  cameraLookAt: THREE.Vector3;
  refreshMeshResidency(): void;
  walkableFloorTiles: Map<string, { wx: number; wz: number }>;
};

function mount(): { game: Game; g: Internals } {
  const host = document.createElement("div");
  document.body.appendChild(host);
  Object.defineProperty(host, "clientWidth", { configurable: true, get: () => 1280 });
  Object.defineProperty(host, "clientHeight", { configurable: true, get: () => 720 });
  const game = new Game(host);
  return { game, g: game as unknown as Internals };
}

function wallMesh(g: Internals): THREE.InstancedMesh | undefined {
  const found = g.scene.children.filter((o) => o.name === "ground-edges");
  expect(found.length).toBeLessThanOrEqual(1);
  return found[0] as THREE.InstancedMesh | undefined;
}

/** Every side of a drawn tile without floor next to it has one wall, and nothing else has. */
function expectWallsMatchFloor(g: Internals): number {
  const want: string[] = [];
  for (const [k, t] of g.walkableFloorTiles) {
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      if (!g.walkableFloorTiles.has(`${t.wx + dx},${t.wz + dz}`)) want.push(`${k}>${dx},${dz}`);
    }
  }
  const mesh = wallMesh(g);
  const m = new THREE.Matrix4();
  const got: string[] = [];
  for (let i = 0; i < (mesh?.count ?? 0); i++) {
    mesh!.getMatrixAt(i, m);
    const n = new THREE.Vector3(1, 0, 0).transformDirection(m);
    got.push(
      `${m.elements[12]},${m.elements[14]}>${Math.round(n.x) + 0},${Math.round(n.z) + 0}`
    );
  }
  expect(got.sort()).toEqual(want.sort());
  return got.length;
}

function enterRoom(game: Game, roomId: string): void {
  game.applyRoomFromWelcome({
    roomId,
    roomBounds: { minX: 0, maxX: 9, minZ: 0, maxZ: 9 },
    doors: [],
  });
}

const EMPTY_FLOOR = { extraFloorTiles: [], spawnX: 5, spawnZ: 5 };

describe("ground edges in a room", () => {
  it("follow floor that is added, removed and left behind", () => {
    const { game, g } = mount();
    enterRoom(game, "abc123");
    game.applyWelcomeFloorPayload(EMPTY_FLOOR);
    game.tick(1 / 60);
    expect(expectWallsMatchFloor(g)).toBe(40);

    game.applyExtraFloorDelta([{ x: 10, z: 4, colorRgb: 0xff0000 }], []);
    game.tick(1 / 60);
    expect(expectWallsMatchFloor(g)).toBe(42);

    game.applyExtraFloorDelta([], ["10,4"]);
    game.applyRemovedBaseFloorDelta(["5,5"], []);
    game.tick(1 / 60);
    expect(expectWallsMatchFloor(g)).toBe(44);

    enterRoom(game, "xyz789");
    game.applyWelcomeFloorPayload(EMPTY_FLOOR);
    game.tick(1 / 60);
    expect(expectWallsMatchFloor(g)).toBe(40);
    game.dispose();
  });

  it("stay hidden with the floor until the room grows in", () => {
    const now = vi.spyOn(performance, "now");
    let t = 1_000;
    now.mockImplementation(() => t);
    try {
      const { game, g } = mount();
      enterRoom(game, "abc123");
      game.beginRoomBlockPhaseIn();
      game.applyWelcomeFloorPayload(EMPTY_FLOOR);
      game.tick(1 / 60);
      expect(wallMesh(g)!.visible).toBe(false);

      game.releaseRoomBlockPhaseIn();
      t += 16;
      game.tick(1 / 60);
      expect(wallMesh(g)!.visible).toBe(true);

      // Floor edits during the animation are picked up once it is over.
      t += 16;
      game.applyExtraFloorDelta([{ x: 10, z: 4 }], []);
      game.tick(1 / 60);
      for (let i = 0; i < 4; i++) {
        t += 1_000;
        game.tick(1 / 60);
      }
      expect(expectWallsMatchFloor(g)).toBe(42);
      game.dispose();
    } finally {
      now.mockRestore();
    }
  });

  it("follow the camera across a large room", { timeout: 30_000 }, () => {
    const { game, g } = mount();
    game.applyRoomFromWelcome({
      roomId: PIXEL_ROOM_ID,
      roomBounds: getRoomBaseBounds(PIXEL_ROOM_ID),
      doors: [],
    });
    for (let x = 0; x <= 160; x += 16) {
      g.cameraLookAt.set(x, 0, x / 2);
      g.refreshMeshResidency();
      game.tick(1 / 60);
      expectWallsMatchFloor(g);
    }
    game.dispose();
  });
});
