import { describe, expect, it } from "vitest";
import { DIE_POP_MS, dieAtRest, faceUp, landedScale, makeDieMesh, rollPose } from "./die.js";

describe("a die", () => {
  it("shows the face the server says, wherever it lies", () => {
    for (let face = 1; face <= 6; face++) {
      for (const [x, z] of [[0, 0], [-7, 12], [105, -3]]) expect(faceUp(dieAtRest(face, x!, z!))).toBe(face);
    }
  });

  it("is one shape for all dice, a cube with its pips on the faces", () => {
    const a = makeDieMesh(false);
    const b = makeDieMesh(true);
    expect(a.geometry).toBe(b.geometry);
    expect(a.geometry.userData.shared).toBe(true);
    a.geometry.computeBoundingBox();
    const { min, max } = a.geometry.boundingBox!;
    for (const v of [min.x, min.y, min.z]) expect(v).toBeCloseTo(-0.506, 2);
    for (const v of [max.x, max.y, max.z]) expect(v).toBeCloseTo(0.506, 2);
  });

  it("pops once as it lands, and is its own size before and after", () => {
    for (const ms of [-400, 0, DIE_POP_MS, 9000]) expect(landedScale(ms)).toBe(1);
    expect(landedScale(DIE_POP_MS / 2)).toBeGreaterThan(1.2);
  });

  it("starts where and how it lay, ends on the new face, and is never in the floor", () => {
    for (let from = 1; from <= 6; from++) {
      for (let to = 1; to <= 6; to++) {
        for (const [dx, dz] of [[3, 0], [-2, 2], [0, -4], [0, 0]] as const) {
          const o = { dx, dz, from: dieAtRest(from, 0, 0), to: dieAtRest(to, dx, dz) };
          const start = rollPose(0, o);
          expect(start.x).toBeCloseTo(-dx);
          expect(start.z).toBeCloseTo(-dz);
          expect(faceUp(start.turn)).toBe(from);
          expect(start.turn.angleTo(o.from)).toBeLessThan(1e-3);
          const end = rollPose(1, o);
          expect(Math.abs(end.x) + Math.abs(end.z)).toBeLessThan(1e-6);
          expect(end.turn.angleTo(o.to)).toBeLessThan(1e-3);
          expect(end.lift).toBeCloseTo(0.5);
          for (let t = 0; t <= 1; t += 0.02) expect(rollPose(t, o).lift).toBeGreaterThan(0.499);
        }
      }
    }
  });
});
