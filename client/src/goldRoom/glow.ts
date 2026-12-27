/** Golden floor and border of the Space while it is a gold room. */
import * as THREE from "three";
import { outline } from "../land/borderGlow.js";
import { partsTiles, type LandRect } from "../land/rules.js";

const GOLD = 0xf5b91b;

function flat(rects: ReadonlyArray<readonly [number, number, number, number]>, opacity: number, y: number): THREE.Mesh {
  const pos: number[] = [];
  for (const [ax, az, bx, bz] of rects) pos.push(ax, 0, az, ax, 0, bz, bx, 0, bz, ax, 0, az, bx, 0, bz, bx, 0, az);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false })
  );
  m.position.y = y;
  m.frustumCulled = false;
  return m;
}

export function goldGlow(parts: readonly LandRect[]): THREE.Group {
  const g = new THREE.Group();
  const floor = parts.map((p) => [p.minX - 0.5, p.minZ - 0.5, p.maxX + 0.5, p.maxZ + 0.5] as const);
  const edge = outline(partsTiles(parts)).map((e) => [e.x0, e.z0, e.x1 + e.inX * 0.3, e.z1 + e.inZ * 0.3] as const);
  g.add(flat(floor, 0.26, 0.055), flat(edge, 0.95, 0.075));
  return g;
}

export function dropGlow(g: THREE.Group): void {
  g.removeFromParent();
  for (const m of g.children as THREE.Mesh[]) {
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  }
}
