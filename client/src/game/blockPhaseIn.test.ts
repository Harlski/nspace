import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  BlockPhaseIn,
  PHASE_IN_DURATION_MS,
  PHASE_IN_HOLD_TIMEOUT_MS,
  PHASE_IN_RELEASE_TIMEOUT_MS,
  PHASE_IN_SKY_FADE_MS,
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

  it("snaps a running phase-in to its end so floor patches are not undone", () => {
    const scene = new THREE.Scene();
    // Floor batches keep spare capacity beyond `count`.
    const floor = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(),
      new THREE.MeshBasicMaterial(),
      8
    );
    floor.count = 2;
    const m = new THREE.Matrix4();
    floor.setMatrixAt(0, m.makeTranslation(0, 0, 0));
    floor.setMatrixAt(1, m.makeTranslation(20, 0, 20));
    scene.add(floor);
    const p = new BlockPhaseIn();
    p.begin(0);
    p.track(floor);
    p.release(0);
    expect(p.step(stepOpts(10))).toBe("animating");
    p.finishIfAnimating();
    expect(p.step(stepOpts(20))).toBe("idle");
    // An in-place patch after the snap survives.
    floor.setMatrixAt(1, m.makeTranslation(5, 0, 5));
    p.finishIfAnimating();
    const out = new THREE.Matrix4();
    floor.getMatrixAt(1, out);
    expect(out.elements[12]).toBe(5);
    floor.getMatrixAt(0, out);
    expect(out.elements[0]).toBe(1);
  });

  it("ignores objects added when not holding", () => {
    const p = new BlockPhaseIn();
    const g = new THREE.Group();
    p.track(g);
    expect(g.visible).toBe(true);
    expect(p.step(stepOpts(0))).toBe("idle");
  });

  it("fades the sky from veil black to the room colour as the phase-in starts", () => {
    const p = new BlockPhaseIn();
    expect(p.skyMix(0)).toBeNull();
    p.begin(0);
    expect(p.skyMix(5)).toBe(0);
    p.release(10);
    p.step(stepOpts(20));
    expect(p.skyMix(20)).toBe(0);
    const mid = p.skyMix(20 + PHASE_IN_SKY_FADE_MS / 2)!;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(p.skyMix(20 + PHASE_IN_SKY_FADE_MS)).toBe(1);
    expect(PHASE_IN_SKY_FADE_MS).toBeLessThanOrEqual(
      PHASE_IN_SPREAD_MS + PHASE_IN_DURATION_MS
    );
    p.step(stepOpts(20 + PHASE_IN_SPREAD_MS + PHASE_IN_DURATION_MS));
    expect(p.skyMix(5000)).toBeNull();
  });
});

describe("BlockPhaseIn revealedArea", () => {
  it("never runs ahead of the blocks", () => {
    const phase = new BlockPhaseIn();
    expect(phase.revealedArea(0).radius).toBe(Infinity);
    phase.begin(0);
    expect(phase.revealedArea(500).radius).toBe(0);
    const timing = { maxDist: 20, spreadMs: 900, leadMs: 170 };
    phase.release(1000);
    phase.step({ ...stepOpts(1000), origin: { x: 3, z: 4 }, timing });
    for (let ms = 0; ms < 170 + 900 + PHASE_IN_DURATION_MS; ms += 50) {
      const area = phase.revealedArea(1000 + ms);
      expect(area).toMatchObject({ x: 3, z: 4 });
      for (let dist = 0; dist < area.radius && dist <= 40; dist++) {
        expect(phaseInPose(ms + 1e-6, 170 + phaseInDelayMs(dist, 20, 900)).scale).toBeGreaterThanOrEqual(1);
      }
    }
    phase.step({ ...stepOpts(3000), timing });
    expect(phase.revealedArea(3000).radius).toBe(Infinity);
  });
});
