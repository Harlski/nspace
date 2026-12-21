import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  BlockPhaseIn,
  PHASE_IN_DURATION_MS,
  PHASE_IN_HOLD_TIMEOUT_MS,
  PHASE_IN_RELEASE_TIMEOUT_MS,
  PHASE_IN_SPREAD_MS,
  phaseInDelayMs,
  phaseInPose,
  shouldStartPhaseIn,
} from "./blockPhaseIn.js";

const origin = { x: 0, z: 0 };
const stepOpts = (nowMs: number, buildQueueEmpty = true) => ({
  nowMs,
  buildQueueEmpty,
  origin,
  reducedMotion: false,
  keepHidden: () => false,
});

describe("phaseInPose", () => {
  it("is hidden before its delay and at rest after its duration", () => {
    expect(phaseInPose(50, 100).started).toBe(false);
    const end = phaseInPose(100 + PHASE_IN_DURATION_MS, 100);
    expect(end).toMatchObject({ started: true, done: true, scale: 1, yOffset: 0 });
  });
  it("rises from below while growing", () => {
    const mid = phaseInPose(PHASE_IN_DURATION_MS / 4, 0);
    expect(mid.started && !mid.done).toBe(true);
    expect(mid.yOffset).toBeLessThan(0);
    expect(mid.scale).toBeGreaterThan(0);
  });
});

describe("phaseInDelayMs", () => {
  it("spreads from the player outwards", () => {
    expect(phaseInDelayMs(0, 10)).toBe(0);
    expect(phaseInDelayMs(10, 10)).toBe(PHASE_IN_SPREAD_MS);
    expect(phaseInDelayMs(5, 0)).toBe(0);
  });
});

describe("shouldStartPhaseIn", () => {
  const base = { nowMs: 1000, holdingSinceMs: 0, releasedAtMs: null, buildQueueEmpty: true };
  it("waits for the release", () => {
    expect(shouldStartPhaseIn(base)).toBe(false);
    expect(shouldStartPhaseIn({ ...base, releasedAtMs: 900 })).toBe(true);
  });
  it("waits for the build queue after release, up to a timeout", () => {
    const busy = { ...base, releasedAtMs: 900, buildQueueEmpty: false };
    expect(shouldStartPhaseIn(busy)).toBe(false);
    expect(
      shouldStartPhaseIn({ ...busy, nowMs: 900 + PHASE_IN_RELEASE_TIMEOUT_MS })
    ).toBe(true);
  });
  it("never holds blocks forever", () => {
    expect(
      shouldStartPhaseIn({ ...base, nowMs: PHASE_IN_HOLD_TIMEOUT_MS })
    ).toBe(true);
  });
});

describe("BlockPhaseIn", () => {
  it("holds tracked objects hidden and restores them exactly", () => {
    const scene = new THREE.Scene();
    const g = new THREE.Group();
    g.position.set(4, 0.41, 3);
    scene.add(g);
    const mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshBasicMaterial(),
      2
    );
    const m = new THREE.Matrix4();
    mesh.setMatrixAt(0, m.makeTranslation(1, 0.4, 1));
    mesh.setMatrixAt(1, m.makeTranslation(9, 1.2, 9));
    scene.add(mesh);
    const before = Array.from(mesh.instanceMatrix.array);

    const p = new BlockPhaseIn();
    p.begin(0);
    p.track(g);
    p.track(mesh);
    expect(g.visible).toBe(false);
    expect(mesh.visible).toBe(false);
    expect(p.step(stepOpts(10))).toBe("holding");

    p.release(20);
    expect(p.step(stepOpts(30))).toBe("animating");
    expect(mesh.visible).toBe(true);
    // Far instance has not started yet: collapsed.
    expect(mesh.instanceMatrix.array[16]).toBe(0);

    p.step(stepOpts(30 + PHASE_IN_SPREAD_MS / 2));
    expect(
      p.step(stepOpts(30 + PHASE_IN_SPREAD_MS + PHASE_IN_DURATION_MS))
    ).toBe("finished");
    expect(Array.from(mesh.instanceMatrix.array)).toEqual(before);
    expect(g.visible).toBe(true);
    expect(g.position.y).toBeCloseTo(0.41, 6);
    expect(g.scale.x).toBe(1);
  });

  it("ignores objects added when not holding", () => {
    const p = new BlockPhaseIn();
    const g = new THREE.Group();
    p.track(g);
    expect(g.visible).toBe(true);
    expect(p.step(stepOpts(0))).toBe("idle");
  });
});
