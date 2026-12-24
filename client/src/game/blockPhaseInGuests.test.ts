import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BlockPhaseIn, PHASE_IN_DURATION_MS } from "./blockPhaseIn.js";

describe("room guests", () => {
  it("stay hidden while the room is held, grow in with the ring and keep their own pose", () => {
    const phase = new BlockPhaseIn();
    const near = new THREE.Group();
    const far = new THREE.Group();
    near.scale.setScalar(2);
    far.position.set(10, 1, 0);
    const look = (ms: number): { visible: boolean[]; nearScale: number } => {
      phase.poseGuests(ms, [near, far]);
      const seen = { visible: [near.visible, far.visible], nearScale: near.scale.x };
      phase.restoreGuests();
      expect([near.visible, far.visible, near.scale.x, far.position.y]).toEqual([true, true, 2, 1]);
      return seen;
    };
    expect(look(0).visible).toEqual([true, true]); // no room change: nothing to do
    phase.begin(0);
    expect(look(0).visible).toEqual([false, false]);
    phase.release(0);
    const step = (nowMs: number) =>
      phase.step({
        nowMs,
        buildQueueEmpty: true,
        origin: { x: 0, z: 0 },
        reducedMotion: false,
        keepHidden: () => false,
        timing: { maxDist: 10, spreadMs: 1000, leadMs: 100 },
      });
    step(0);
    const mid = look(100 + PHASE_IN_DURATION_MS / 4);
    expect(mid.visible).toEqual([true, false]);
    expect(mid.nearScale).toBeLessThan(2);
    expect(look(100 + PHASE_IN_DURATION_MS)).toEqual({ visible: [true, false], nearScale: 2 });
    expect(look(1101).visible).toEqual([true, true]);
    step(5000);
    expect(look(5000).visible).toEqual([true, true]);
  });
});
