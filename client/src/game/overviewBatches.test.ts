import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { OverviewBatches } from "./overviewBatches.js";
import { buildSignpostModel } from "./signpostModel.js";

const geometry = new THREE.BoxGeometry(1, 1, 1);
const material = new THREE.MeshStandardMaterial();

function chunk(xs: number[], color: number, mat = material): THREE.InstancedMesh {
  // Spare capacity, as a chunk whose count was lowered would have.
  const mesh = new THREE.InstancedMesh(geometry, mat, xs.length + 2);
  xs.forEach((x, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, 0));
    mesh.setColorAt(i, new THREE.Color(color));
  });
  mesh.count = xs.length;
  return mesh;
}

function drawn(scene: THREE.Scene): THREE.InstancedMesh[] {
  return scene.children.filter((c) => c.visible) as THREE.InstancedMesh[];
}

describe("OverviewBatches", () => {
  it("draws all chunks as one batch and keeps every position and colour", () => {
    const scene = new THREE.Scene();
    const chunks = [chunk([1, 2], 0xff0000), chunk([3], 0x0000ff)];
    scene.add(...chunks);
    new OverviewBatches(scene).update(chunks);

    const [batch, ...rest] = drawn(scene);
    expect(rest).toHaveLength(0);
    expect(batch!.count).toBe(3);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const seen = [0, 1, 2].map((i) => {
      batch!.getMatrixAt(i, m);
      batch!.getColorAt(i, c);
      return [m.elements[12], c.getHex()];
    });
    expect(seen).toEqual([
      [1, 0xff0000],
      [2, 0xff0000],
      [3, 0x0000ff],
    ]);
  });

  it("keeps different materials apart", () => {
    const scene = new THREE.Scene();
    const chunks = [chunk([1], 0), chunk([2], 0, new THREE.MeshStandardMaterial())];
    scene.add(...chunks);
    new OverviewBatches(scene).update(chunks);
    expect(drawn(scene)).toHaveLength(2);
  });

  it("follows a replaced chunk and does no work when nothing changed", () => {
    const scene = new THREE.Scene();
    const a = chunk([1], 0);
    const b = chunk([2], 0);
    scene.add(a, b);
    const overview = new OverviewBatches(scene);
    overview.update([a, b]);
    const before = drawn(scene)[0];
    overview.update([a, b]);
    expect(drawn(scene)).toEqual([before]);

    const b2 = chunk([5, 6], 0);
    scene.remove(b);
    scene.add(b2);
    overview.update([a, b2]);
    expect(drawn(scene)).toHaveLength(1);
    expect(drawn(scene)[0]!.count).toBe(3);
  });

  it("gives the chunks back when zooming in", () => {
    const scene = new THREE.Scene();
    const chunks = [chunk([1], 0), chunk([2], 0)];
    scene.add(...chunks);
    const overview = new OverviewBatches(scene);
    overview.update(chunks);
    overview.update(null);
    expect(scene.children).toEqual(chunks);
    expect(chunks.every((c) => c.visible)).toBe(true);
  });

  it("leaves picking to the chunks", () => {
    const scene = new THREE.Scene();
    const source = chunk([0], 0);
    scene.add(source);
    new OverviewBatches(scene).update([source]);
    scene.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(
      new THREE.Vector3(0, 5, 0),
      new THREE.Vector3(0, -1, 0)
    );
    const hits = ray.intersectObjects(scene.children);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.object === source)).toBe(true);
  });

  it("merges signposts of the same shape at their own places", () => {
    const scene = new THREE.Scene();
    const signs = [4, 9].map((x) => {
      const group = new THREE.Group();
      group.position.x = x;
      const { mesh } = buildSignpostModel(1, "pair");
      group.add(mesh);
      scene.add(group);
      return mesh;
    });
    expect(signs[0]!.geometry).toBe(signs[1]!.geometry);
    new OverviewBatches(scene, new THREE.MeshStandardMaterial()).update(signs);
    const batches = scene.children.filter(
      (c): c is THREE.InstancedMesh => c instanceof THREE.InstancedMesh
    );
    expect(batches).toHaveLength(1);
    const m = new THREE.Matrix4();
    const xs = [0, 1].map((i) => {
      batches[0]!.getMatrixAt(i, m);
      return m.elements[12];
    });
    expect(xs).toEqual([4, 9]);
  });
});
