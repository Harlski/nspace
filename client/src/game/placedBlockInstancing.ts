import * as THREE from "three";
import {
  type BlockStyleProps,
  applyPlainCubeMeshRotation,
  clampHexRadiusScale,
  clampSphereRadiusScale,
  cubeRotationForPlainCube,
  normalizeBlockPrismParts,
  resolveBlockColorRgb,
} from "./blockStyle.js";
import { tileChunkKey } from "./interestChunks.js";

/**
 * Instanced drawing of placed blocks.
 *
 * Every solid, non-interactive block (cube, ramp, hex, pyramid, sphere) is drawn
 * from an InstancedMesh shared by all blocks of the same chunk, stack layer, height
 * and shape. Orientation and radius scale live in the instance matrix, colour in the
 * instance colour, so neither splits a batch. Blocks with their own behaviour or
 * material state (gates, signs, mineables, see-through blocks, ...) keep a mesh each.
 */

/** Placeholder isometric block (cube) - one tile footprint, sits on floor. */
export const BLOCK_SIZE = 0.82;
/** Shared with floor tiles so hue-ring colors read the same on floor and objects. */
export const PLACED_COLOR_SURFACE_ROUGHNESS = 0.65;
export const PLACED_COLOR_SURFACE_METALNESS = 0.15;
/** Hex / pyramid / sphere radius relative to half a block. */
const PRISM_RADIUS_FACTOR = 0.94;

export type PlacedBlockShape = "cube" | "ramp" | "hex" | "pyramid" | "sphere";

export function placedBlockShape(meta: BlockStyleProps): PlacedBlockShape {
  const prism = normalizeBlockPrismParts(meta);
  if (prism.ramp) return "ramp";
  if (prism.sphere) return "sphere";
  if (prism.pyramid) return "pyramid";
  if (prism.hex) return "hex";
  return "cube";
}

/** Block height before the visual scale (full, half or quarter). */
export function placedBlockHeight(meta: BlockStyleProps): number {
  if (meta.quarter) return BLOCK_SIZE * 0.25;
  if (meta.half) return BLOCK_SIZE * 0.5;
  return BLOCK_SIZE;
}

/** Opaque blocks without overlays or per-block state - safe to batch. */
export function canInstancePlacedBlock(meta: BlockStyleProps): boolean {
  return !(
    meta.gate ||
    meta.unlockPad ||
    meta.passable ||
    meta.claimable ||
    meta.signboardId ||
    meta.saleDisplayId ||
    meta.die ||
    meta.teleporter
  );
}

/** Lower stack layers render later so they win depth ties over upper layers at overlap. */
export function placedBlockStackRenderOrder(wyLevel: number): number {
  const y = Math.max(0, Math.min(2, Math.floor(wyLevel)));
  return 2 - y;
}

/** Bias upper-layer depth back so the block below keeps its color at contact overlap. */
export function applyUpperStackLayerDepthBias(
  mat: THREE.MeshStandardMaterial,
  wyLevel: number
): void {
  if (wyLevel <= 0) return;
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = 2;
  mat.polygonOffsetUnits = 3 + wyLevel * 2;
}

/** Wedge with low edge at −X and high edge at +X, then rotated by `rampDir` (0–3). */
export function makeRampGeometry(
  hLogical: number,
  rampDir: number,
  vis: number
): THREE.BufferGeometry {
  const h = hLogical * vis;
  const b = BLOCK_SIZE * 0.5 * vis;
  const pos = new Float32Array([
    -b, 0, -b, -b, 0, b, b, 0, b, b, 0, -b, b, h, b, b, h, -b,
  ]);
  const idx = [
    0, 2, 1, 0, 3, 2, 0, 1, 4, 0, 4, 5, 0, 5, 3, 1, 2, 4, 3, 5, 2, 2, 3, 5, 2,
    5, 4,
  ];
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geom.setIndex(idx);
  geom.applyMatrix4(
    new THREE.Matrix4().makeRotationY((-(rampDir & 3) * Math.PI) / 2)
  );
  geom.computeVertexNormals();
  return geom;
}

const geometryCache = new Map<string, THREE.BufferGeometry>();
const materialCache = new Map<number, THREE.MeshStandardMaterial>();

/** Shared geometry at radius scale 1, unrotated. Never dispose it with a batch. */
export function instancedBlockGeometry(
  meta: BlockStyleProps,
  vis: number
): THREE.BufferGeometry {
  const shape = placedBlockShape(meta);
  const h = placedBlockHeight(meta);
  const hVis = h * vis;
  // Sphere size does not depend on the block height.
  const key = `${shape}|${vis}|${shape === "sphere" ? "" : hVis}`;
  let geo = geometryCache.get(key);
  if (!geo) {
    const r = BLOCK_SIZE * 0.5 * PRISM_RADIUS_FACTOR * vis;
    switch (shape) {
      case "ramp":
        geo = makeRampGeometry(h, 0, vis);
        break;
      case "sphere":
        geo = new THREE.SphereGeometry(r, 20, 16);
        break;
      case "pyramid":
        geo = new THREE.ConeGeometry(r, hVis, 4, 1);
        break;
      case "hex":
        geo = new THREE.CylinderGeometry(r, r, hVis, 6);
        break;
      default:
        geo = new THREE.BoxGeometry(BLOCK_SIZE * vis, hVis, BLOCK_SIZE * vis);
    }
    geometryCache.set(key, geo);
  }
  return geo;
}

/** White: the block colour comes from the instance colour. */
export function instancedBlockMaterial(
  wyLevel: number
): THREE.MeshStandardMaterial {
  let mat = materialCache.get(wyLevel);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: PLACED_COLOR_SURFACE_ROUGHNESS,
      metalness: PLACED_COLOR_SURFACE_METALNESS,
    });
    applyUpperStackLayerDepthBias(mat, wyLevel);
    materialCache.set(wyLevel, mat);
  }
  return mat;
}

function heightKey(meta: BlockStyleProps): string {
  if (meta.quarter) return "q";
  if (meta.half) return "h";
  return "f";
}

/** Blocks with equal keys share one InstancedMesh. Starts with the chunk key. */
export function instancedBlockBatchKey(
  wx: number,
  wz: number,
  wyLevel: number,
  vis: number,
  meta: BlockStyleProps
): string {
  return `${tileChunkKey(wx, wz)}|${vis}|y${wyLevel}|${heightKey(meta)}|${placedBlockShape(meta)}`;
}

/** Everything about a block that shows in its instance. */
export function instancedBlockEntrySig(
  meta: BlockStyleProps,
  vis: number
): string {
  const rot = cubeRotationForPlainCube(normalizeBlockPrismParts(meta), meta);
  return [
    heightKey(meta),
    placedBlockShape(meta),
    resolveBlockColorRgb(meta),
    meta.rampDir & 3,
    meta.hexRadiusScale ?? 1,
    meta.pyramidBaseScale ?? 1,
    meta.sphereRadiusScale ?? 1,
    rot.cubeRotX,
    rot.cubeRotY,
    rot.cubeRotZ,
    vis,
  ].join("|");
}

/** Pose `dummy` (and its matrix) for one block of {@link instancedBlockGeometry}. */
export function setInstancedBlockMatrix(
  dummy: THREE.Object3D,
  wx: number,
  wz: number,
  wyLevel: number,
  meta: BlockStyleProps,
  vis: number
): void {
  const hVis = placedBlockHeight(meta) * vis;
  const footY = wyLevel * BLOCK_SIZE;
  dummy.position.set(wx, footY + hVis / 2, wz);
  dummy.rotation.set(0, 0, 0, "XYZ");
  dummy.scale.set(1, 1, 1);
  switch (placedBlockShape(meta)) {
    case "ramp":
      // Ramp geometry has its origin at the foot, not the centre.
      dummy.position.y = footY;
      dummy.rotation.y = (-(meta.rampDir & 3) * Math.PI) / 2;
      break;
    case "sphere":
      dummy.scale.setScalar(clampSphereRadiusScale(meta.sphereRadiusScale ?? 1));
      break;
    case "pyramid": {
      const s = meta.pyramidBaseScale ?? 1;
      dummy.rotation.y = Math.PI / 4;
      dummy.scale.set(s, 1, s);
      break;
    }
    case "hex": {
      const s = clampHexRadiusScale(meta.hexRadiusScale ?? 1);
      dummy.rotation.y = Math.PI / 6;
      dummy.scale.set(s, 1, s);
      break;
    }
    default:
      applyPlainCubeMeshRotation(
        dummy.rotation,
        cubeRotationForPlainCube(normalizeBlockPrismParts(meta), meta)
      );
  }
  dummy.updateMatrix();
}

/** World AABB of one instanced block, as `Box3.setFromObject` gives for a lone mesh. */
export function instancedBlockWorldBounds(
  dummy: THREE.Object3D,
  wx: number,
  wz: number,
  wyLevel: number,
  meta: BlockStyleProps,
  vis: number
): THREE.Box3 {
  const geo = instancedBlockGeometry(meta, vis);
  if (!geo.boundingBox) geo.computeBoundingBox();
  setInstancedBlockMatrix(dummy, wx, wz, wyLevel, meta, vis);
  return geo.boundingBox!.clone().applyMatrix4(dummy.matrix);
}
