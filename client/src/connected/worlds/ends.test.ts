import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { towerOf } from "./longRun.js";
import { Many } from "./things.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string) => k }));

describe("the end of a run that went very far", () => {
  it("is a tower and not a thread, and its turns do not lie in each other", () => {
    for (const rows of [30, 158, 400, 2200, 9000]) {
      const { wide, rise } = towerOf(rows);
      const [radius, height] = [5.4 * wide, rows * rise];
      // The camera sees 600 far, and has to be about twice as far away as the tower is high.
      expect(height, `${rows} rows`).toBeLessThan(120);
      expect(height / radius).toBeLessThan(4.5);
      expect(2 * Math.PI * radius * rise, "from one turn to the next").toBeGreaterThan(1);
    }
    expect(towerOf(100), "short ones stay as they were").toEqual({ wide: 1, rise: 0.15 });
  });

  it("shows more things than anybody planned", () => {
    const scene = new THREE.Scene();
    const geometry = new THREE.BoxGeometry();
    const many = new Many(scene, geometry, new THREE.MeshBasicMaterial(), 4, { order: 3, casts: true });
    for (let i = 0; i < 11; i++) many.put({ x: i, z: 0, color: i });
    many.done();
    expect([many.mesh.count, scene.children.length, many.mesh.renderOrder, many.mesh.castShadow]).toEqual([11, 1, 3, true]);
    const [m, c] = [new THREE.Matrix4(), new THREE.Color()];
    for (const i of [0, 3, 4, 10]) {
      many.mesh.getMatrixAt(i, m);
      many.mesh.getColorAt(i, c);
      expect([m.elements[12], c.getHex()]).toEqual([i, i]);
    }
  });
});
