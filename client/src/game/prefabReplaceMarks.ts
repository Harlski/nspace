import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { blockKey } from "./grid.js";

const BAR = 0.07;
/** A little outside the block, so that its own faces hide only the far edges. */
const GROW = 1.05;

/** A block in the way: middle and size of the box that marks it. */
export type ReplaceMark = { x: number; y: number; z: number; w: number; h: number };

/** Keys of the placed blocks on these tiles, all levels: the server clears exactly these. */
export function blocksOnTiles(
  placed: ReadonlyMap<string, unknown>,
  tiles: readonly { x: number; z: number }[]
): string[] {
  const keys: string[] = [];
  for (const { x, z } of tiles) {
    for (let y = 0; y <= 2; y++) {
      const key = blockKey(x, z, y);
      if (placed.has(key)) keys.push(key);
    }
  }
  return keys;
}

/** The twelve edges of a box of size 1 and a cross on top: told apart by shape, not only by color. */
function cageGeometry(): THREE.BufferGeometry {
  const at = (1 - BAR) / 2;
  const parts: THREE.BufferGeometry[] = [];
  for (const a of [-at, at]) {
    for (const b of [-at, at]) {
      parts.push(new THREE.BoxGeometry(1, BAR, BAR).translate(0, a, b));
      parts.push(new THREE.BoxGeometry(BAR, 1, BAR).translate(a, 0, b));
      parts.push(new THREE.BoxGeometry(BAR, BAR, 1).translate(a, b, 0));
    }
  }
  for (const turn of [Math.PI / 4, -Math.PI / 4]) {
    parts.push(new THREE.BoxGeometry(1.3, BAR, BAR * 2).rotateY(turn).translate(0, at, 0));
  }
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** Marks the blocks that a prefab would take away while its ghost hides them. */
export class PrefabReplaceMarks {
  private mesh: THREE.InstancedMesh | null = null;

  constructor(private readonly scene: THREE.Scene) {}

  show(marks: readonly ReplaceMark[]): void {
    if (this.mesh && this.mesh.instanceMatrix.count < marks.length) this.dispose();
    if (!this.mesh && marks.length > 0) {
      this.mesh = new THREE.InstancedMesh(
        cageGeometry(),
        new THREE.MeshBasicMaterial({ color: 0xff5d5d, transparent: true, opacity: 0.95 }),
        Math.max(marks.length, 36)
      );
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 7;
      this.mesh.raycast = () => {};
      this.scene.add(this.mesh);
    }
    if (!this.mesh) return;
    const m = new THREE.Matrix4();
    marks.forEach((k, i) => this.mesh!.setMatrixAt(i, m.makeScale(k.w * GROW, k.h * GROW, k.w * GROW).setPosition(k.x, k.y, k.z)));
    this.mesh.count = marks.length;
    this.mesh.visible = marks.length > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    if (!this.mesh) return;
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.mesh = null;
  }
}
