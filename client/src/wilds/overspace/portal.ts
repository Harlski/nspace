/** The way out: a shaft of light hanging from the sky. It bends, bulges and shakes. */
import * as THREE from "three";
import { smooth } from "./kit.js";
import { PORTAL_REST, type LaunchPose } from "./launch.js";

export const RADIUS = 0.46;
/** Reaches past the top of the screen; a launched player leaves through the open end. */
const LENGTH = 15;
const AROUND = 22;
const ALONG = 60;
/** Distance between two rings of light on the wall. */
const RING_GAP = 1.25;

/** Avatars draw at renderOrder 2: the far side of the portal goes before them, the near side after. */
export const BEHIND = 1;
export const IN_FRONT = 3;

export type PortalColors = { wall: string; light: string };

/** Rings of light that climb the wall: each bright on top, with a fading tail. */
function rings(c: PortalColors): THREE.CanvasTexture {
  const n = 64;
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = n;
  const g = canvas.getContext("2d")!;
  g.globalAlpha = 0.34;
  g.fillStyle = c.wall;
  g.fillRect(0, 0, 4, n);
  g.fillStyle = c.light;
  for (let y = 0; y < n; y++) {
    const tail = 1 - y / n;
    g.globalAlpha = y < 3 ? 0.95 : 0.8 * tail * tail;
    g.fillRect(0, y, 4, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, LENGTH / RING_GAP);
  return tex;
}

/** What the portal does when nobody is in it. */
export const IDLE_POSE: LaunchPose = { mouthY: PORTAL_REST, riderY: 0, stretch: 1, shake: 0, pull: 0, grip: 0, climb: 0 };

export class Portal {
  readonly group = new THREE.Group();
  private readonly geometry = new THREE.CylinderGeometry(RADIUS, RADIUS, LENGTH, AROUND, ALONG, true);
  private readonly rest: Float32Array;
  /** White everywhere; the alpha clears the wall where the rider sits, so the face stays visible. */
  private readonly clear: THREE.BufferAttribute;
  private readonly map: THREE.CanvasTexture;
  private readonly rims: THREE.Mesh[];
  private readonly tmp = { x: 0, z: 0 };

  constructor(colors: PortalColors) {
    this.geometry.translate(0, LENGTH / 2, 0);
    this.rest = new Float32Array(this.geometry.getAttribute("position").array);
    this.clear = new THREE.BufferAttribute(new Float32Array((this.rest.length / 3) * 4).fill(1), 4);
    this.geometry.setAttribute("color", this.clear);
    const map = (this.map = rings(colors));
    for (const [side, order] of [[THREE.BackSide, BEHIND], [THREE.FrontSide, IN_FRONT]] as const) {
      const wall = new THREE.Mesh(
        this.geometry,
        new THREE.MeshLambertMaterial({ map, vertexColors: true, transparent: true, side, depthWrite: false, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 })
      );
      wall.renderOrder = order;
      wall.frustumCulled = false;
      this.group.add(wall);
    }
    this.rims = [0, LENGTH].map((y) => {
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(RADIUS, 0.05, 8, 28),
        new THREE.MeshLambertMaterial({ color: colors.light, emissive: colors.light, emissiveIntensity: 0.35 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.userData.y = y;
      rim.renderOrder = IN_FRONT;
      this.group.add(rim);
      return rim;
    });
  }

  /** Sideways bend at height `y`: a slow sway, and on top of it the shaking, wildest at the top. */
  private bend(y: number, t: number, shake: number): { x: number; z: number } {
    const high = smooth(y / LENGTH);
    const sway = 0.12 * Math.sin(t * 0.0011) * high;
    // The hardest pull shakes more than its share.
    const force = shake * (0.75 + 0.85 * shake);
    const whip = force * (0.05 + 0.5 * high) * Math.sin(t * 0.052 + y * 0.75) + force * 0.55 * high * Math.sin(t * 0.019);
    const cross = force * (0.03 + 0.22 * high) * Math.sin(t * 0.041 + y * 1.1 + 2);
    // `whip` runs left and right on screen, `cross` toward the camera.
    this.tmp.x = sway + whip * 0.7 + cross * 0.7;
    this.tmp.z = -sway - whip * 0.7 + cross * 0.7;
    return this.tmp;
  }

  /** Where something in the portal at `pose.riderY` has to be to stay inside it. */
  offsetAt(pose: LaunchPose, nowMs: number): { x: number; z: number } {
    const y = pose.riderY - pose.mouthY;
    const b = y < 0 || y > LENGTH ? { x: 0, z: 0 } : this.bend(y, nowMs, pose.shake);
    return { x: b.x, z: b.z };
  }

  update(nowMs: number, dt: number, pose: LaunchPose, calm: boolean): void {
    const idle = pose === IDLE_POSE;
    this.group.position.y = pose.mouthY + (idle && !calm ? 0.09 * Math.sin(nowMs * 0.0016) : 0) + 0.06;
    // The rings climb, and rush when it pulls.
    this.map.offset.y = (this.map.offset.y - (dt * (calm ? 0.25 : 0.7 + 7 * pose.pull)) / RING_GAP) % 1;
    const pos = this.geometry.getAttribute("position") as THREE.BufferAttribute;
    const out = pos.array as Float32Array;
    const rider = pose.riderY - pose.mouthY;
    const t = calm ? 0 : nowMs;
    for (let i = 0; i < pos.count; i += AROUND + 1) {
      const y = this.rest[i * 3 + 1]!;
      const b = this.bend(y, t, pose.shake);
      const gap = (y - rider) / 0.34;
      // Round the rider where they sit, pinched just above them while the portal pulls.
      const wide =
        1 +
        pose.grip * 0.24 * Math.exp(-gap * gap) -
        pose.pull * pose.grip * 0.2 * Math.exp(-((gap - 2.6) ** 2)) +
        (y < 0.4 ? 0.1 * (1 - y / 0.4) : 0);
      const alpha = 1 - pose.grip * 0.6 * Math.exp(-gap * gap * 0.7);
      for (let k = 0; k <= AROUND; k++) {
        this.clear.setW(i + k, alpha);
        const o = (i + k) * 3;
        out[o] = this.rest[o]! * wide + b.x;
        out[o + 2] = this.rest[o + 2]! * wide + b.z;
      }
    }
    pos.needsUpdate = this.clear.needsUpdate = true;
    for (const rim of this.rims) {
      const y = rim.userData.y as number;
      const b = this.bend(y, t, pose.shake);
      rim.position.set(b.x, y, b.z);
      rim.scale.setScalar(y === 0 ? 1.1 : 1);
    }
  }
}
