import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  captureDesignSnapshot,
  normalizeDesignBbox,
  validateBboxForKind,
  sanitizeObstaclePropsForExport,
  rotateDesignOffset,
  rotateObstacleProps,
} from "../src/designSnapshot.js";
import type { TerrainProps } from "../src/grid.js";
import { blockKey } from "../src/grid.js";

describe("designSnapshot", () => {
  it("rejects teleporters and gates from export", () => {
    assert.equal(sanitizeObstaclePropsForExport({ teleporter: { pending: true } } as TerrainProps), null);
    assert.equal(
      sanitizeObstaclePropsForExport({ gate: { exitX: 0, exitZ: 1 } } as TerrainProps),
      null
    );
  });

  it("captures obstacles in bbox", () => {
    const placed = new Map<string, TerrainProps>();
    placed.set(blockKey(2, 3, 0), {
      passable: false,
      half: false,
      quarter: false,
      hex: false,
      pyramid: false,
      sphere: false,
      ramp: false,
      rampDir: 0,
      colorRgb: 0xff0000,
    });
    const bbox = normalizeDesignBbox(2, 3, 3, 4);
    const r = captureDesignSnapshot(placed, undefined, undefined, bbox);
    assert.ok(!("error" in r));
    if ("error" in r) return;
    assert.equal(r.obstacleCount, 1);
    assert.equal(r.snapshot.obstacles[0]?.dx, 0);
    assert.equal(r.snapshot.obstacles[0]?.dz, 0);
  });

  it("validates object footprint cap", () => {
    const bbox = { minX: 0, maxX: 7, minZ: 0, maxZ: 0 };
    assert.equal(validateBboxForKind(bbox, "object"), "footprint_too_large");
  });

  it("rotates offsets for yaw", () => {
    const r = rotateDesignOffset(1, 0, 2, 1, 1);
    assert.equal(r.dx, 0);
    assert.equal(r.dz, 0);
  });

  it("turns ramps and standing slabs with their tiles", () => {
    const plain = { passable: false, half: false, quarter: false, hex: false, pyramid: false, sphere: false, ramp: false, rampDir: 0, colorRgb: 1 } as TerrainProps;
    const steps = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
    for (let yaw = 0; yaw < 4; yaw++) {
      const o = rotateDesignOffset(0, 0, 3, 3, yaw);
      for (let dir = 0; dir < 4; dir++) {
        // The tile a ramp leads up to must still be the one it leads up to.
        const to = rotateDesignOffset(steps[dir]![0], steps[dir]![1], 3, 3, yaw);
        const turned = steps[rotateObstacleProps({ ...plain, ramp: true, rampDir: dir }, yaw).rampDir]!;
        assert.deepEqual([o.dx + turned[0], o.dz + turned[1]], [to.dx, to.dz], `ramp ${dir} yaw ${yaw}`);
      }
    }
    // Lying flat, whatever way it is spun: nothing to do.
    const flat = { ...plain, half: true, cubeRotX: 2, cubeRotY: 1, cubeRotZ: 0 };
    assert.equal(rotateObstacleProps(flat, 1), flat);
    const rot = (p: TerrainProps) => [p.cubeRotX, p.cubeRotY, p.cubeRotZ];
    const alongZ = { ...plain, half: true, cubeRotX: 1, cubeRotY: 0, cubeRotZ: 0 };
    assert.deepEqual(rot(rotateObstacleProps(alongZ, 1)), [0, 0, 1]);
    assert.deepEqual(rot(rotateObstacleProps(rotateObstacleProps(alongZ, 1), 3)), [1, 0, 0]);
    assert.equal(rotateObstacleProps(alongZ, 2), alongZ);
  });
});
