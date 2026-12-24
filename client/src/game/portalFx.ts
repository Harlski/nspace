import * as THREE from "three";

/**
 * Portal effect around the player while the next room is being fetched: hexagons that
 * climb around them, one after the other, and a few small cubes circling upwards. Drawn over
 * the blocks (a door often stands in an arch), with the far half behind the player and the near
 * half in front, so they stand inside it. It fades out as the new room spreads.
 *
 * The hexagons are cut in half with clipping planes: needs `renderer.localClippingEnabled`.
 */
export const PORTAL_FX_IN_MS = 260;
export const PORTAL_FX_OUT_MS = 420;

const RING_COLOR = 0x38bdf8;
const CUBE_COLOR = 0xffd24a;
const RINGS = 3;
const CUBES = 10;
const RISE_MS = 1_800;
const RISE_HEIGHT = 1.35;
const RADIUS = 0.74;
/** Players draw at 2: the far half goes before them, the near half after. */
const ORDER_FAR = 1;
const ORDER_NEAR = 3;

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

/** Strength (0..1) and size of the effect; `endMs` is null while it still runs. */
export function portalFxPose(
  nowMs: number,
  startMs: number,
  endMs: number | null
): { alpha: number; scale: number; done: boolean } {
  const i = clamp01((nowMs - startMs) / PORTAL_FX_IN_MS);
  const o = endMs === null ? 0 : clamp01((nowMs - endMs) / PORTAL_FX_OUT_MS);
  return {
    alpha: i * (1 - o),
    scale: 0.7 + 0.3 * (1 - (1 - i) ** 3) + 0.6 * o,
    done: o >= 1,
  };
}

export class PortalFx {
  readonly root = new THREE.Group();
  private readonly rings: { group: THREE.Group; mats: THREE.MeshBasicMaterial[] }[] = [];
  private readonly farCubes: THREE.InstancedMesh;
  private readonly nearCubes: THREE.InstancedMesh;
  /** Upright planes through the player, facing the camera (near) and away from it (far). */
  private readonly nearPlane = new THREE.Plane();
  private readonly farPlane = new THREE.Plane();
  private readonly toCamera = new THREE.Vector3(0, 0, 1);
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private startMs: number | null = null;
  private endMs: number | null = null;

  constructor(private readonly scene: THREE.Scene) {
    this.root.name = "portal-fx";
    const hex = new THREE.RingGeometry(RADIUS - 0.07, RADIUS, 6);
    hex.rotateX(-Math.PI / 2);
    for (let i = 0; i < RINGS; i++) {
      const group = new THREE.Group();
      const mats = [this.farPlane, this.nearPlane].map((plane) => {
        const mat = material(RING_COLOR);
        mat.clippingPlanes = [plane];
        const mesh = new THREE.Mesh(hex, mat);
        mesh.renderOrder = plane === this.nearPlane ? ORDER_NEAR : ORDER_FAR;
        group.add(mesh);
        return mat;
      });
      this.rings.push({ group, mats });
      this.root.add(group);
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    const cubeMat = material(CUBE_COLOR);
    const cubes = (order: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(box, cubeMat, CUBES);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.root.add(mesh);
      return mesh;
    };
    this.farCubes = cubes(ORDER_FAR);
    this.nearCubes = cubes(ORDER_NEAR);
  }

  isActive(): boolean {
    return this.startMs !== null;
  }

  start(nowMs: number): void {
    if (this.startMs !== null && this.endMs === null) return;
    this.startMs = nowMs;
    this.endMs = null;
    this.scene.add(this.root);
  }

  /** Let go: it widens and fades. */
  end(nowMs: number): void {
    if (this.startMs !== null && this.endMs === null) this.endMs = nowMs;
  }

  /**
   * @param viewDir where the camera looks, to tell the near half from the far one.
   * @returns true while it needs frames.
   */
  update(
    nowMs: number,
    at: { x: number; y: number; z: number },
    still: boolean,
    viewDir: { x: number; z: number }
  ): boolean {
    if (this.startMs === null) return false;
    const pose = portalFxPose(nowMs, this.startMs, this.endMs);
    if (pose.done) {
      this.startMs = null;
      this.scene.remove(this.root);
      return true;
    }
    const t = still ? 0 : nowMs - this.startMs;
    this.root.position.set(at.x, at.y, at.z);
    // Straight down has no near side: keep the last one.
    if (Math.hypot(viewDir.x, viewDir.z) > 1e-6) this.toCamera.set(-viewDir.x, 0, -viewDir.z).normalize();
    this.nearPlane.setFromNormalAndCoplanarPoint(this.toCamera, this.root.position);
    this.farPlane.copy(this.nearPlane).negate();
    this.rings.forEach(({ group, mats }, i) => {
      // Standing still (reduced motion): one hexagon on the floor.
      const k = still ? 0 : (t / RISE_MS + i / RINGS) % 1;
      group.visible = !still || i === 0;
      group.position.y = 0.05 + k * RISE_HEIGHT;
      group.rotation.y = t * 0.0012 + i;
      group.scale.setScalar(pose.scale * (1 - 0.25 * k));
      const opacity = pose.alpha * (still ? 0.8 : 0.85 * Math.sin(Math.PI * (0.15 + 0.85 * k)));
      for (const mat of mats) mat.opacity = opacity;
    });
    this.farCubes.visible = this.nearCubes.visible = !still;
    this.farCubes.count = this.nearCubes.count = 0;
    for (let i = 0; i < CUBES; i++) {
      const k = (t / RISE_MS + i / CUBES) % 1;
      const a = i * 2.4 + t * 0.0016;
      const r = RADIUS * pose.scale;
      this.at.set(Math.cos(a) * r, 0.05 + k * RISE_HEIGHT, Math.sin(a) * r);
      this.size.setScalar(0.11 * Math.sin(Math.PI * k) * pose.alpha + 0.0001);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a);
      const half = this.at.dot(this.toCamera) > 0 ? this.nearCubes : this.farCubes;
      half.setMatrixAt(half.count++, this.m.compose(this.at, this.q, this.size));
    }
    this.farCubes.instanceMatrix.needsUpdate = true;
    this.nearCubes.instanceMatrix.needsUpdate = true;
    return true;
  }
}

function material(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.9,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
