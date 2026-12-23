import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GROUND_DEPTH, GroundEdges } from "./groundEdges.js";

type Tile = { color: number };

function setup(): {
  scene: THREE.Scene;
  tiles: Map<string, Tile>;
  edges: GroundEdges<Tile>;
  meshes: THREE.InstancedMesh[];
  put: (x: number, z: number, color?: number) => void;
  remove: (x: number, z: number) => void;
} {
  const scene = new THREE.Scene();
  const tiles = new Map<string, Tile>();
  const meshes: THREE.InstancedMesh[] = [];
  const edges = new GroundEdges(scene, tiles, {
    colorOf: (t) => t.color,
    topY: 0.01,
    onMesh: (m) => meshes.push(m),
  });
  return {
    scene,
    tiles,
    edges,
    meshes,
    put: (x, z, color = 0x336633) => {
      tiles.set(`${x},${z}`, { color });
      edges.touch(`${x},${z}`);
    },
    remove: (x, z) => {
      tiles.delete(`${x},${z}`);
      edges.touch(`${x},${z}`);
    },
  };
}

/** What is drawn, as "x,z>dx,dz color", read back from the instance buffers. */
function drawn(scene: THREE.Scene): string[] {
  const mesh = scene.children[0] as THREE.InstancedMesh | undefined;
  if (!mesh) return [];
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  const out: string[] = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    mesh.getColorAt(i, c);
    const n = new THREE.Vector3(1, 0, 0).transformDirection(m);
    const x = m.elements[12]!;
    const z = m.elements[14]!;
    out.push(`${x},${z}>${Math.round(n.x) + 0},${Math.round(n.z) + 0} ${c.getHexString()}`);
  }
  return out.sort();
}

function expected(tiles: ReadonlyMap<string, Tile>): string[] {
  const out: string[] = [];
  for (const [k, t] of tiles) {
    const [x, z] = k.split(",").map(Number) as [number, number];
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      if (tiles.has(`${x + dx},${z + dz}`)) continue;
      out.push(`${x},${z}>${dx},${dz} ${t.color.toString(16).padStart(6, "0")}`);
    }
  }
  return out.sort();
}

describe("GroundEdges", () => {
  it("gives a lone tile four sides, and touching tiles none between them", () => {
    const { scene, tiles, edges, put } = setup();
    put(0, 0);
    expect(edges.update(1)).toBe(true);
    expect(drawn(scene)).toHaveLength(4);
    put(1, 0);
    edges.update(1);
    expect(drawn(scene)).toHaveLength(6);
    expect(drawn(scene)).toEqual(expected(tiles));
    expect(edges.update(1)).toBe(false);
  });

  it("hangs each side down from the edge of its tile, facing away from it", () => {
    const { scene, edges, put } = setup();
    put(-3, 5);
    edges.update(1);
    const mesh = scene.children[0] as THREE.InstancedMesh;
    const pos = mesh.geometry.getAttribute("position");
    const index = mesh.geometry.getIndex()!;
    const m = new THREE.Matrix4();
    for (let i = 0; i < 4; i++) {
      mesh.getMatrixAt(i, m);
      const v = [0, 1, 2].map((j) =>
        new THREE.Vector3().fromBufferAttribute(pos, index.getX(j)).applyMatrix4(m)
      );
      const face = new THREE.Triangle(v[0]!, v[1]!, v[2]!).getNormal(new THREE.Vector3());
      const out = v[0]!.clone().add(v[2]!).multiplyScalar(0.5).sub(new THREE.Vector3(-3, 0, 5));
      out.y = 0;
      expect(out.length()).toBeCloseTo(0.5);
      expect(face.dot(out.normalize())).toBeCloseTo(1);
      expect(Math.max(...v.map((p) => p.y))).toBeCloseTo(0.01);
      expect(Math.min(...v.map((p) => p.y))).toBeCloseTo(0.01 - GROUND_DEPTH);
    }
  });

  it("follows recoloured tiles", () => {
    const { scene, tiles, edges, put } = setup();
    put(0, 0, 0x112233);
    edges.update(1);
    put(0, 0, 0xff8800);
    edges.update(1);
    expect(drawn(scene)).toEqual(expected(tiles));
  });

  it("matches the floor after any mix of edits, past its first size", () => {
    const { scene, tiles, edges, meshes, put, remove } = setup();
    let seed = 7;
    const rnd = (n: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
    for (let round = 0; round < 25; round++) {
      for (let i = 0; i < 150; i++) {
        const x = rnd(50) - 25;
        const z = rnd(50) - 25;
        if (rnd(3) === 0) remove(x, z);
        else put(x, z, rnd(0xffffff));
      }
      edges.update(1);
      expect(drawn(scene)).toEqual(expected(tiles));
    }
    expect(meshes.length).toBeGreaterThan(1);
    expect(scene.children).toHaveLength(1);
  });

  it("clears with the room and starts over", () => {
    const { scene, tiles, edges, put } = setup();
    put(0, 0);
    edges.update(1);
    tiles.clear();
    edges.reset();
    expect(scene.children).toHaveLength(0);
    put(9, 9);
    edges.update(1);
    expect(drawn(scene)).toEqual(expected(tiles));
  });
});
