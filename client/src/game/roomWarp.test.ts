import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import {
  RoomWarp,
  WARP_IN_LEAD_MS,
  WARP_OUT_DURATION_MS,
  WARP_SPREAD_MS,
  WARP_TOTAL_MS,
  warpOutPose,
} from "./roomWarp.js";

const view = () => ({
  self: { x: 10, y: 0, z: 10 },
  lookOffset: { x: 0.5, y: 0, z: 0 },
  reach: 20,
  edges: { left: -1, right: 1, top: 1, bottom: -1 },
});
const timing = { maxDist: 10, spreadMs: WARP_SPREAD_MS, leadMs: WARP_IN_LEAD_MS };

function batch(...at: [number, number][]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    at.length
  );
  at.forEach(([x, z], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.4, z)));
  return mesh;
}

describe("warpOutPose", () => {
  it("stands still until the ring arrives, then shrinks and sinks to nothing", () => {
    expect(warpOutPose(99, 100)).toMatchObject({ started: false, scale: 1, yOffset: 0 });
    const mid = warpOutPose(100 + WARP_OUT_DURATION_MS / 2, 100);
    expect(mid.scale).toBeLessThan(1);
    expect(mid.yOffset).toBeLessThan(0);
    expect(warpOutPose(100 + WARP_OUT_DURATION_MS, 100)).toMatchObject({ done: true, scale: 0 });
  });
});

describe("RoomWarp", () => {
  it("leaves disposal to the caller when no teleport is running", () => {
    const warp = new RoomWarp(new THREE.Scene());
    const dispose = vi.fn();
    expect(warp.adopt(new THREE.Group(), dispose)).toBe(false);
    expect(warp.place({ x: 0, y: 0, z: 0 })).toBeNull();
    expect(dispose).not.toHaveBeenCalled();
  });

  it("shifts the old room under the player and keeps the camera framing", () => {
    const scene = new THREE.Scene();
    const warp = new RoomWarp(scene);
    const block = new THREE.Group();
    block.position.set(12, 0, 10);
    scene.add(block);
    warp.capture(view());
    expect(warp.adopt(block, () => {})).toBe(true);
    const look = warp.place({ x: -3, y: 1, z: 4 })!;
    expect(look.toArray()).toEqual([-2.5, 1, 4]);
    scene.updateMatrixWorld();
    // Still two tiles beside the player.
    expect(block.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([-1, 1, 4]);
    expect(warp.place({ x: 0, y: 0, z: 0 })).toBeNull();
  });

  it("removes near blocks before far ones and disposes everything once", () => {
    const scene = new THREE.Scene();
    const warp = new RoomWarp(scene);
    const mesh = batch([10, 10], [20, 10]);
    scene.add(mesh);
    const dispose = vi.fn();
    warp.capture(view());
    warp.adopt(mesh, dispose);
    warp.step(5_000); // not started: nothing moves
    expect(mesh.instanceMatrix.array[0]).toBe(1);
    warp.start(0, timing);
    warp.step(WARP_OUT_DURATION_MS);
    expect(mesh.instanceMatrix.array[0]).toBe(0);
    expect(mesh.instanceMatrix.array[16]).toBe(1);
    warp.step(WARP_SPREAD_MS + WARP_OUT_DURATION_MS);
    expect(mesh.instanceMatrix.array[16]).toBe(0);
    expect(warp.viewMix(WARP_TOTAL_MS)).toBe(1);
    warp.finish();
    warp.finish();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(scene.children).toHaveLength(0);
    expect(warp.current()).toBeNull();
  });

  it("hides newcomers until the ring reaches them, for the render call only", () => {
    const scene = new THREE.Scene();
    const light = new THREE.Group();
    scene.add(light);
    const warp = new RoomWarp(scene);
    warp.capture(view());
    const near = new THREE.Group();
    const far = new THREE.Group();
    const phasing = new THREE.Group();
    far.position.set(10, 0, 0);
    scene.add(near, far, phasing);
    const origin = { x: 0, z: 0 };
    const shown = (ms: number): boolean[] => {
      warp.mask(ms, origin, (o) => o === phasing);
      const v = [light, near, far, phasing].map((o) => o.visible);
      warp.unmask();
      expect([light, near, far, phasing].every((o) => o.visible)).toBe(true);
      return v;
    };
    expect(shown(0)).toEqual([true, false, false, true]);
    warp.start(0, timing);
    expect(shown(WARP_IN_LEAD_MS)).toEqual([true, true, false, true]);
    expect(shown(WARP_IN_LEAD_MS + WARP_SPREAD_MS)).toEqual([true, true, true, true]);
  });
});
