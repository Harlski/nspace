import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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
import { HUB_ROOM_ID, PIXEL_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

/** White-box view of the floor (private Game state). */
type Internals = {
  cameraLookAt: THREE.Vector3;
  walkableFloorTiles: Map<string, { isPortalGlow: boolean }>;
  walkableFloorVisualMeshes: THREE.InstancedMesh[];
  upsertWalkableFloorMeshAtKey(k: string): void;
  refreshMeshResidency(): void;
};

type Floor = Parameters<Game["applyWelcomeFloorPayload"]>[0];
type Block = Parameters<Game["setObstacles"]>[0][number];

const portal = (x: number, z: number, to: string | null): Block => ({
  x,
  z,
  passable: true,
  teleporter: to ? { targetRoomId: to, targetX: 0, targetZ: 0 } : { pending: true },
});

const HOME = { minX: -15, maxX: 14, minZ: -15, maxZ: 14 };
const HOME_FLOOR: Floor = {
  extraFloorTiles: [
    { x: 15, z: 0, colorRgb: 0x3388ff },
    { x: 16, z: 0 },
  ],
  baseFloorColorTiles: [{ x: 1, z: 1, colorRgb: 0xff0000 }],
  removedBaseFloorTiles: [
    { x: 7, z: 7 },
    { x: -15, z: -15 },
  ],
};

describe("floor of a room change", () => {
  let game: Game;
  let g: Internals;
  let built: string[];

  beforeEach(() => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    Object.defineProperty(host, "clientWidth", { configurable: true, get: () => 1280 });
    Object.defineProperty(host, "clientHeight", { configurable: true, get: () => 720 });
    game = new Game(host);
    g = game as unknown as Internals;
    built = [];
    const upsert = g.upsertWalkableFloorMeshAtKey.bind(game);
    g.upsertWalkableFloorMeshAtKey = (k) => {
      built.push(k);
      upsert(k);
    };
  });

  afterEach(() => {
    game.dispose();
    document.body.replaceChildren();
  });

  /** The calls of a welcome, in its order. */
  function enter(
    roomId: string,
    roomBounds: typeof HOME,
    floor: Floor,
    blocks: Block[],
    floorFollows = true
  ): void {
    built.length = 0;
    game.applyRoomFromWelcome({ roomId, roomBounds, doors: [], floorFollows });
    // The camera is still where the player stood in the old room, and may zoom meanwhile.
    game.setZoomFrustumSize(game.getZoomBounds().max);
    game.applyWelcomeFloorPayload(floor);
    game.setObstacles(blocks);
    game.tick(1 / 60);
  }

  /** Every floor tile that is drawn: place, kind and colour. */
  function drawn(): string[] {
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const out: string[] = [];
    for (const mesh of g.walkableFloorVisualMeshes) {
      expect(mesh.parent).not.toBeNull();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        if (mesh.instanceColor) mesh.getColorAt(i, c);
        out.push(
          `${m.elements[12]},${m.elements[14]} ${mesh.userData["floorVisualKind"]} ` +
            (mesh.instanceColor ? c.getHexString() : "")
        );
      }
    }
    return out.sort();
  }

  it("is built once, with the room's own tiles", () => {
    enter(HUB_ROOM_ID, getRoomBaseBounds(HUB_ROOM_ID), {}, []);
    g.cameraLookAt.set(10, 0, 5);
    g.refreshMeshResidency();
    enter("abc123", HOME, HOME_FLOOR, [portal(4, 4, "hub"), portal(8, 0, null)]);

    const twice = built.filter((k, i) => built.indexOf(k) !== i);
    // Only the teleporters come with the blocks, after the floor.
    expect(twice.sort()).toEqual(["4,4", "8,0"]);
    const tiles = 30 * 30 - 2 + 2;
    expect(g.walkableFloorTiles.size).toBe(tiles);
    expect(drawn()).toHaveLength(tiles);
    expect(g.walkableFloorTiles.has("7,7")).toBe(false);
    expect(drawn().filter((t) => t.includes("portal"))).toEqual(["4,4 portal "]);
  });

  it("covers all of the view in a room that is larger than the view", () => {
    const bounds = getRoomBaseBounds(PIXEL_ROOM_ID);
    enter(PIXEL_ROOM_ID, bounds, {}, [], false);
    const before = drawn();
    enter(HUB_ROOM_ID, getRoomBaseBounds(HUB_ROOM_ID), {}, []);
    enter(PIXEL_ROOM_ID, bounds, {}, []);
    expect(drawn()).toEqual(before);
    expect(new Set(built).size).toBe(built.length);

    // Floor follows the camera again afterwards.
    g.cameraLookAt.set(150, 0, 150);
    g.refreshMeshResidency();
    expect(g.walkableFloorTiles.has("150,150")).toBe(true);
    expect(g.walkableFloorTiles.has("0,0")).toBe(false);
  });

  it("is right after a second room change in the same moment", () => {
    enter("abc123", HOME, HOME_FLOOR, [portal(4, 4, "hub")]);
    const home = drawn();
    game.applyRoomFromWelcome({
      roomId: HUB_ROOM_ID,
      roomBounds: getRoomBaseBounds(HUB_ROOM_ID),
      doors: [],
      floorFollows: true,
    });
    enter("abc123", HOME, HOME_FLOOR, [portal(4, 4, "hub")]);
    expect(drawn()).toEqual(home);
  });

  it("lights up and dims only the tile of a teleporter that changes", () => {
    enter("abc123", HOME, {}, [portal(4, 4, "hub")]);
    const lit = () =>
      [...g.walkableFloorTiles].filter(([, t]) => t.isPortalGlow).map(([k]) => k).sort();
    const update = (add: Block[], remove: string[]) => {
      built.length = 0;
      game.applyObstaclesDelta(add, remove);
      game.tick(1 / 60);
      expect(drawn().filter((t) => t.includes("portal"))).toEqual(
        lit().map((k) => `${k} portal `)
      );
      expect(drawn()).toHaveLength(30 * 30);
      return [...new Set(built)].sort();
    };
    expect(lit()).toEqual(["4,4"]);
    expect(update([portal(12, 3, "hub")], [])).toEqual(["12,3"]);
    expect(lit()).toEqual(["12,3", "4,4"]);
    expect(update([portal(4, 4, null)], [])).toEqual(["4,4"]);
    expect(lit()).toEqual(["12,3"]);
    expect(update([], ["12,3,0"])).toEqual(["12,3"]);
    expect(lit()).toEqual([]);
  });
});
