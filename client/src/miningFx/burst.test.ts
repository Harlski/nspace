import { beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { MINE_LOOKS, MINE_TIERS, isMineTier } from "./tiers.js";

beforeAll(() => {
  const ctx = new Proxy({}, { get: (_t, k) => (String(k).startsWith("create") ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
});

const camera = (() => {
  const c = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
  c.position.set(20, 20, 20);
  c.lookAt(0, 0, 0);
  c.updateMatrixWorld();
  return c;
})();

const face = new THREE.Vector3(1, 0.5, 0);
const origin = new THREE.Vector3(0, 0.5, 0);

async function burst(tier: (typeof MINE_TIERS)[number], reducedMotion = false, collector = () => face as THREE.Vector3 | null) {
  const { MineBurst } = await import("./burst.js");
  return new MineBurst({ tier, origin, collector, camera, reducedMotion });
}

const iconsOf = (b: { group: THREE.Group }): THREE.InstancedMesh => {
  let icons: THREE.Object3D | undefined;
  b.group.traverse((o) => {
    if (o.renderOrder === 80) icons = o;
  });
  return icons as THREE.InstancedMesh;
};

function places(mesh: THREE.InstancedMesh): { at: THREE.Vector3; size: number }[] {
  const m = new THREE.Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, m);
    const at = new THREE.Vector3();
    const s = new THREE.Vector3();
    m.decompose(at, new THREE.Quaternion(), s);
    return { at, size: s.y };
  });
}

describe("mining burst", () => {
  it("grows with every tier", () => {
    const counts = MINE_TIERS.map((t) => MINE_LOOKS[t].icons);
    expect([...counts].sort((a, b) => a - b)).toEqual(counts);
    expect(isMineTier("jackpot")).toBe(true);
    expect(isMineTier("huge")).toBe(false);
  });

  it("keeps the miner's face free while the hexagons hang", async () => {
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const b = await burst("jackpot");
    b.update(0.52);
    for (const { at } of places(iconsOf(b))) {
      const rel = at.clone().sub(face);
      expect(Math.hypot(rel.dot(right), rel.dot(up))).toBeGreaterThan(0.6);
    }
  });

  it("ends with every hexagon collected, then stops", async () => {
    for (const tier of MINE_TIERS) {
      const b = await burst(tier);
      let steps = 0;
      while (b.update(1 / 60)) expect(++steps).toBeLessThan(300);
      expect(places(iconsOf(b)).every((p) => p.size === 0)).toBe(true);
      b.dispose();
      expect(b.group.children).toHaveLength(0);
    }
  });

  it("still finishes when the miner leaves", async () => {
    let here = true;
    const b = await burst("great", false, () => (here ? face : null));
    b.update(0.5);
    here = false;
    let steps = 0;
    while (b.update(1 / 60)) expect(++steps).toBeLessThan(300);
  });

  it("only shows light with reduced motion", async () => {
    const b = await burst("jackpot", true);
    expect(iconsOf(b)).toBeUndefined();
    b.update(0);
    expect(b.group.children).toHaveLength(1);
  });
});
