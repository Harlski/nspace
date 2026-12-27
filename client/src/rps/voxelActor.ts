/** What the shows above players' heads are drawn with: models made of small cubes, and their timing. */
import * as THREE from "three";
import { type Voxel } from "./voxelModels.js";

/** World size of one voxel. Models are about a tile wide. */
export const UNIT = 0.075;
/** From the middle of a model down to the floor, in voxels. */
export const DROP = 1.55 / UNIT;
/** Players further apart than this (world units): what moves between them jumps most of the way. */
export const FAR = 6;
const GRAVITY = 130;
export const DEBRIS_MS = 1000;

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const span = (t: number, from: number, to: number): number => clamp01((t - from) / (to - from));
export const smooth = (k: number): number => k * k * (3 - 2 * k);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Grows past full size, then settles. */
export const pop = (k: number): number => (k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);

export type Material = { material: THREE.MeshStandardMaterial; geometry: THREE.BoxGeometry };

export function createLook(): Material {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
  // Lit like the room, but never so dark that a choice is hard to read.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "totalEmissiveRadiance = diffuseColor.rgb * 0.5;"
    );
  };
  material.customProgramCacheKey = () => "rps-voxel";
  return { material, geometry: new THREE.BoxGeometry(1, 1, 1) };
}

export const tint = new THREE.Color();
/** Scratch object that `place` in {@link Actor.each} sets. */
export const dummy = new THREE.Object3D();

/** One voxel model drawn as instances of a cube. */
export class Actor {
  readonly mesh: THREE.InstancedMesh;
  private atRest = false;

  constructor(
    readonly voxels: readonly Voxel[],
    look: Material
  ) {
    this.mesh = new THREE.InstancedMesh(look.geometry, look.material, voxels.length);
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
    voxels.forEach((v, i) => this.mesh.setColorAt(i, tint.setHex(v.color)));
    this.rest();
  }

  /** Every voxel in its place. Costs nothing while nothing moved. */
  rest(): void {
    if (this.atRest) return;
    this.each((v) => dummy.position.set(v.x, v.y, v.z));
    this.atRest = true;
  }

  /** Place every voxel: `place` sets `dummy`, which starts at the origin, unturned, full size. */
  each(place: (v: Voxel, i: number) => void): void {
    this.voxels.forEach((v, i) => {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      place(v, i);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.atRest = false;
  }

  /** Fly apart: `sec` since it broke, `push` gives each voxel its speed. */
  shatter(
    sec: number,
    floor: number,
    push: (v: Voxel, i: number) => readonly [number, number, number],
    goneMs = DEBRIS_MS
  ): void {
    const size = 1 - span(sec * 1000, goneMs * 0.4, goneMs);
    this.each((v, i) => {
      const [vx, vy, vz] = push(v, i);
      dummy.position.set(v.x + vx * sec, Math.max(floor, v.y + vy * sec - 0.5 * GRAVITY * sec * sec), v.z + vz * sec);
      dummy.rotation.set(vz * sec * 0.3, vx * sec * 0.2, -vx * sec * 0.3);
      dummy.scale.setScalar(Math.max(1e-4, size));
    });
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}
