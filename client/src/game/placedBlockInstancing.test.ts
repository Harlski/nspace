import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { BlockStyleProps } from "./blockStyle.js";
import {
  BLOCK_SIZE,
  canInstancePlacedBlock,
  instancedBlockBatchKey,
  instancedBlockGeometry,
  instancedBlockWorldBounds,
  makeRampGeometry,
  placedBlockHeight,
  setInstancedBlockMatrix,
} from "./placedBlockInstancing.js";

const block = (over: Partial<BlockStyleProps> = {}): BlockStyleProps => ({
  passable: false,
  half: false,
  quarter: false,
  hex: false,
  pyramid: false,
  sphere: false,
  ramp: false,
  rampDir: 0,
  colorRgb: 0x336699,
  ...over,
});

const VIS = 1.2;

/** The mesh a lone block of this kind gets (mirrors Game.makeBlockMesh). */
function loneMesh(meta: BlockStyleProps): THREE.Mesh {
  const h = placedBlockHeight(meta);
  const hVis = h * VIS;
  const r = BLOCK_SIZE * 0.5 * 0.94 * VIS;
  let mesh: THREE.Mesh;
  if (meta.ramp) {
    mesh = new THREE.Mesh(makeRampGeometry(h, meta.rampDir, VIS));
    mesh.position.y = -hVis / 2;
  } else if (meta.sphere) {
    mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r * (meta.sphereRadiusScale ?? 1), 20, 16)
    );
  } else if (meta.pyramid) {
    mesh = new THREE.Mesh(
      new THREE.ConeGeometry(r * (meta.pyramidBaseScale ?? 1), hVis, 4, 1)
    );
    mesh.rotation.y = Math.PI / 4;
  } else if (meta.hex) {
    const hr = r * (meta.hexRadiusScale ?? 1);
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, hVis, 6));
    mesh.rotation.y = Math.PI / 6;
  } else {
    mesh = new THREE.Mesh(
      new THREE.BoxGeometry(BLOCK_SIZE * VIS, hVis, BLOCK_SIZE * VIS)
    );
    mesh.rotation.set(
      ((meta.cubeRotX ?? 0) * Math.PI) / 2,
      ((meta.cubeRotY ?? 0) * Math.PI) / 2,
      ((meta.cubeRotZ ?? 0) * Math.PI) / 2
    );
  }
  return mesh;
}

const cases: [string, BlockStyleProps][] = [
  ["cube", block()],
  ["rotated half cube", block({ half: true, cubeRotX: 1, cubeRotZ: 3 })],
  ["quarter cube", block({ quarter: true })],
  ...[0, 1, 2, 3].map(
    (d): [string, BlockStyleProps] => [
      `ramp dir ${d}`,
      block({ ramp: true, rampDir: d, half: d % 2 === 1 }),
    ]
  ),
  ["scaled sphere", block({ sphere: true, sphereRadiusScale: 0.7 })],
  ["wide pyramid", block({ pyramid: true, pyramidBaseScale: 1.4 })],
  ["scaled hex", block({ hex: true, half: true, hexRadiusScale: 0.8 })],
];

describe("instanced blocks match a lone block mesh", () => {
  it.each(cases)("%s", (_name, meta) => {
    const [x, z, level] = [7, -3, 1];
    const group = new THREE.Group();
    group.position.set(
      x,
      level * BLOCK_SIZE + (placedBlockHeight(meta) * VIS) / 2,
      z
    );
    const mesh = loneMesh(meta);
    group.add(mesh);
    group.updateMatrixWorld(true);

    const dummy = new THREE.Object3D();
    setInstancedBlockMatrix(dummy, x, z, level, meta, VIS);
    const geo = instancedBlockGeometry(meta, VIS);
    const a = mesh.geometry.getAttribute("position");
    const b = geo.getAttribute("position");
    const na = mesh.geometry.getAttribute("normal");
    const nb = geo.getAttribute("normal");
    expect(b.count).toBe(a.count);
    const nmA = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const nmB = new THREE.Matrix3().getNormalMatrix(dummy.matrix);
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) {
      va.fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld);
      vb.fromBufferAttribute(b, i).applyMatrix4(dummy.matrix);
      expect(va.distanceTo(vb)).toBeLessThan(1e-5);
      va.fromBufferAttribute(na, i).applyMatrix3(nmA).normalize();
      vb.fromBufferAttribute(nb, i).applyMatrix3(nmB).normalize();
      expect(va.distanceTo(vb)).toBeLessThan(1e-5);
    }

    const want = new THREE.Box3().setFromObject(mesh);
    const got = instancedBlockWorldBounds(dummy, x, z, level, meta, VIS);
    if (!meta.ramp) {
      expect(got.min.distanceTo(want.min)).toBeLessThan(1e-5);
      expect(got.max.distanceTo(want.max)).toBeLessThan(1e-5);
    }
    expect(got.isEmpty()).toBe(false);
  });
});

describe("batching", () => {
  const key = (m: BlockStyleProps, x = 1) =>
    instancedBlockBatchKey(x, 1, 0, 1, m);

  it("shares a batch across colours, orientations and radius scales", () => {
    expect(key(block({ colorRgb: 1 }))).toBe(key(block({ colorRgb: 2 })));
    expect(key(block({ cubeRotX: 1 }))).toBe(key(block()));
    expect(key(block({ ramp: true, rampDir: 3 }))).toBe(
      key(block({ ramp: true }))
    );
    expect(key(block({ hex: true, hexRadiusScale: 0.5 }))).toBe(
      key(block({ hex: true }))
    );
  });

  it("splits by shape, height and chunk", () => {
    expect(key(block({ hex: true }))).not.toBe(key(block()));
    expect(key(block({ half: true }))).not.toBe(key(block()));
    expect(key(block(), 40)).not.toBe(key(block()));
  });

  it("leaves blocks with their own state unbatched", () => {
    expect(canInstancePlacedBlock(block({ ramp: true }))).toBe(true);
    expect(canInstancePlacedBlock(block({ passable: true }))).toBe(false);
    expect(canInstancePlacedBlock(block({ claimable: true }))).toBe(false);
    expect(canInstancePlacedBlock(block({ signboardId: "a" }))).toBe(false);
    expect(
      canInstancePlacedBlock(block({ gate: { exitX: 0, exitZ: 0 } }))
    ).toBe(false);
  });
});
