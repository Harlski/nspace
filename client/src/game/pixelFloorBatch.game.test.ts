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
  }
  return { ...THREE, WebGLRenderer: MockWebGLRenderer };
});

import { Game } from "./Game.js";
import { HUB_MAX_ZOOM_FRUSTUM, PIXEL_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";
import { tileChunkKey } from "./interestChunks.js";

/** White-box view of the Pixel floor batch (private Game state). */
type FloorInternals = {
  cameraLookAt: THREE.Vector3;
  refreshMeshResidency(): void;
  meshResidentChunks: Set<string>;
  walkableFloorTiles: Map<string, { wx: number; wz: number; isPortalGlow: boolean }>;
  walkableFloorVisualMeshes: THREE.InstancedMesh[];
  walkableFloorSolidVisualIndex: Map<string, number>;
  walkableFloorSolidVisualKeys: string[];
};

function mountPixel(): { game: Game; g: FloorInternals } {
  const host = document.createElement("div");
  document.body.appendChild(host);
  Object.defineProperty(host, "clientWidth", { configurable: true, get: () => 1280 });
  Object.defineProperty(host, "clientHeight", { configurable: true, get: () => 720 });
  const game = new Game(host);
  game.applyRoomFromWelcome({
    roomId: PIXEL_ROOM_ID,
    roomBounds: getRoomBaseBounds(PIXEL_ROOM_ID),
    doors: [],
  });
  game.setZoomFrustumSize(HUB_MAX_ZOOM_FRUSTUM);
  return { game, g: game as unknown as FloorInternals };
}

function solidBatch(g: FloorInternals): THREE.InstancedMesh {
  const b = g.walkableFloorVisualMeshes.find(
    (m) => m.userData["walkableFloorChunkKey"] === "__all__"
  );
  if (!b) throw new Error("no unified floor batch");
  return b;
}

/** Every live floor tile is drawn exactly once, at its own tile, and nothing else is. */
function expectBatchMatchesTiles(g: FloorInternals): void {
  const batch = solidBatch(g);
  const solidKeys = [...g.walkableFloorTiles].filter(([, t]) => !t.isPortalGlow);
  expect(batch.count).toBe(solidKeys.length);
  expect(g.walkableFloorSolidVisualKeys.length).toBe(batch.count);
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const bad: string[] = [];
  for (const [k, t] of solidKeys) {
    const i = g.walkableFloorSolidVisualIndex.get(k);
    if (i === undefined || g.walkableFloorSolidVisualKeys[i] !== k) {
      bad.push(`${k}: index`);
      continue;
    }
    batch.getMatrixAt(i, m);
    p.setFromMatrixPosition(m);
    if (p.x !== t.wx || p.z !== t.wz) bad.push(`${k}: drawn at ${p.x},${p.z}`);
  }
  expect(bad.slice(0, 5)).toEqual([]);
}

/** Floor tiles exist only for mesh-resident chunks. */
function expectOnlyResidentTiles(g: FloorInternals): void {
  let outside = 0;
  for (const [, t] of g.walkableFloorTiles) {
    if (!g.meshResidentChunks.has(tileChunkKey(t.wx, t.wz))) outside++;
  }
  expect(outside).toBe(0);
}

describe("Pixel floor batch", () => {
  it("patches the unified floor batch in place while walking across chunks", { timeout: 30_000 }, () => {
    const { game, g } = mountPixel();
    const color = new THREE.Color();
    game.applyBaseFloorColorDelta([{ x: 40, z: 20, colorRgb: 0xff0000 }], []);

    let steps = 0;
    for (let x = 0; x <= 160; x += 4) {
      g.cameraLookAt.set(x, 0, x / 2);
      g.refreshMeshResidency();
      game.tick(1 / 60);
      steps++;
      expectBatchMatchesTiles(g);
      expectOnlyResidentTiles(g);
    }
    expect(steps).toBeGreaterThan(10);

    // Walk back: the painted tile is drawn red again after its chunk reloads.
    g.cameraLookAt.set(40, 0, 20);
    g.refreshMeshResidency();
    expectBatchMatchesTiles(g);
    const batch = solidBatch(g);
    const i = g.walkableFloorSolidVisualIndex.get("40,20");
    expect(i).toBeDefined();
    batch.getColorAt(i!, color);
    expect(color.getHex()).toBe(0xff0000);
  });

  it("keeps off-screen paints as data without building or rebuilding floor", () => {
    const { game, g } = mountPixel();
    g.cameraLookAt.set(0, 0, 0);
    g.refreshMeshResidency();
    const batch = solidBatch(g);
    const tilesBefore = g.walkableFloorTiles.size;

    game.applyBaseFloorColorDelta([{ x: 200, z: 200, colorRgb: 0x00ff00 }], []);
    expect(g.walkableFloorTiles.has("200,200")).toBe(false);
    expect(g.walkableFloorTiles.size).toBe(tilesBefore);
    expect(solidBatch(g)).toBe(batch);

    // An on-screen paint recolors its instance in the same batch.
    game.applyBaseFloorColorDelta([{ x: 1, z: 1, colorRgb: 0x0000ff }], []);
    expect(solidBatch(g)).toBe(batch);
    const c = new THREE.Color();
    batch.getColorAt(g.walkableFloorSolidVisualIndex.get("1,1")!, c);
    expect(c.getHex()).toBe(0x0000ff);
    expectBatchMatchesTiles(g);
  });
});
