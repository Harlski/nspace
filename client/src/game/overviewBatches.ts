import * as THREE from "three";

/**
 * Map-wide draw batches for far zoom-out.
 *
 * Floor and blocks are batched per 32x32 chunk so that off-screen chunks can be skipped
 * and edits stay local. Zoomed far out every chunk is on screen, and hundreds of tiny
 * batches cost far more CPU than the few triangles in them. While active, this hides the
 * per-chunk sources and draws one merged InstancedMesh per geometry + material instead.
 *
 * The sources stay in the scene graph and remain the truth for picking (raycasts ignore
 * `visible`), residency and edits. They must not change in place once built: a change is
 * noticed by a source being added or replaced.
 */
export class OverviewBatches {
  private sources: THREE.Mesh[] = [];
  private merged: THREE.InstancedMesh[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    /** Draw all sources with this material instead of their own. */
    private readonly sharedMaterial?: THREE.Material
  ) {}

  /** Call before each render with the current sources, or null when zoomed in. */
  update(sources: readonly THREE.Mesh[] | null): void {
    if (!sources || sources.length === 0) {
      if (this.sources.length > 0) this.clear();
      return;
    }
    if (
      sources.length === this.sources.length &&
      sources.every((s, i) => s === this.sources[i])
    ) {
      return;
    }
    this.clear();
    this.sources = [...sources];
    this.build();
  }

  /** True while `mesh` is hidden only because a merged batch draws it. */
  replaces(mesh: THREE.Object3D): boolean {
    return this.sources.includes(mesh as THREE.Mesh);
  }

  /** Show the sources again and drop the merged batches. */
  clear(): void {
    for (const s of this.sources) s.visible = true;
    this.sources = [];
    for (const m of this.merged) {
      this.scene.remove(m);
      m.dispose();
    }
    this.merged = [];
  }

  private build(): void {
    const groups = new Map<string, THREE.Mesh[]>();
    for (const s of this.sources) {
      const material = this.sharedMaterial ?? (s.material as THREE.Material);
      const colored = s instanceof THREE.InstancedMesh && s.instanceColor !== null;
      const key = `${s.geometry.uuid}|${material.uuid}|${s.renderOrder}|${colored}`;
      const list = groups.get(key);
      if (list) list.push(s);
      else groups.set(key, [s]);
    }
    for (const list of groups.values()) {
      const first = list[0]!;
      let count = 0;
      for (const s of list) count += instanceCount(s);
      const batch = new THREE.InstancedMesh(
        first.geometry,
        this.sharedMaterial ?? (first.material as THREE.Material),
        count
      );
      const matrices = batch.instanceMatrix.array as Float32Array;
      const colored =
        first instanceof THREE.InstancedMesh && first.instanceColor !== null;
      const colors = colored ? new Float32Array(count * 3) : null;
      let at = 0;
      for (const s of list) {
        const n = instanceCount(s);
        if (s instanceof THREE.InstancedMesh) {
          matrices.set(
            (s.instanceMatrix.array as Float32Array).subarray(0, n * 16),
            at * 16
          );
          colors?.set(
            (s.instanceColor!.array as Float32Array).subarray(0, n * 3),
            at * 3
          );
        } else {
          s.updateWorldMatrix(true, false);
          s.matrixWorld.toArray(matrices, at * 16);
        }
        at += n;
        s.visible = false;
      }
      if (colors) batch.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
      batch.renderOrder = first.renderOrder;
      batch.castShadow = false;
      batch.receiveShadow = false;
      batch.frustumCulled = false;
      batch.matrixAutoUpdate = false;
      // Picking goes through the sources.
      batch.raycast = () => {};
      this.scene.add(batch);
      this.merged.push(batch);
    }
  }
}

function instanceCount(mesh: THREE.Mesh): number {
  return mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
}
