/** Where somebody goes: the mark on the floor after a tap, the same in every game of the hall. */
import * as THREE from "three";

const part = (t: number, a: number, b: number): number => Math.min(1, Math.max(0, (t - a) / Math.max(0.001, b - a)));
const mix = (a: number, b: number, p: number): number => a + (b - a) * p;
const easeOut = (p: number): number => 1 - (1 - p) ** 3;

const GOAL_IN_MS = 160;
const GOAL_OUT_MS = 260;
/** Where a tap leads: a ring on that tile until they are there. Without a way it shakes its head and is gone. */
export class Goal {
  private readonly root = new THREE.Group();
  private readonly rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[];
  private at = -1e9;
  private gone = -1e9;
  private can = true;
  private on = { x: 0, z: 0 };

  constructor(parent: THREE.Object3D) {
    // Light on dark, so that it is seen on every floor.
    this.rings = ([[0.27, 0.47, 0x0b1020, 0.55], [0.31, 0.43, 0xffffff, 1]] as const).map(([inner, outer, color, opacity], i) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2) as THREE.RingGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, toneMapped: false, fog: false }));
      m.userData.opacity = opacity;
      m.renderOrder = 4 + i;
      this.root.add(m);
      return m;
    });
    this.root.visible = false;
    parent.add(this.root);
  }
  put(on: { x: number; z: number }, y: number, can: boolean, now: number): void {
    this.on = { x: on.x, z: on.z };
    this.can = can;
    this.at = now;
    this.gone = can ? Infinity : now + 180;
    this.root.position.set(on.x, y + 0.03, on.z);
    this.rings[1]!.material.color.setHex(can ? 0xffffff : 0xff6b5e);
  }
  clear(): void {
    this.gone = -1e9;
    this.root.visible = false;
  }
  /** `there`: nobody is on the way to it any more. */
  frame(now: number, there: boolean, at: { x: number; z: number }): void {
    if (this.gone === Infinity && (there || (at.x === this.on.x && at.z === this.on.z))) this.gone = Math.max(now, this.at + GOAL_IN_MS);
    const out = this.gone === Infinity ? 0 : part(now, this.gone, this.gone + GOAL_OUT_MS);
    this.root.visible = now >= this.at && out < 1;
    if (!this.root.visible) return;
    const p = part(now, this.at, this.at + GOAL_IN_MS);
    this.root.scale.setScalar(this.can ? mix(1.7, 1, easeOut(p)) + out * 0.35 : 0.8);
    this.root.position.x = this.on.x + (this.can ? 0 : Math.sin((now - this.at) / 24) * 0.07 * (1 - out));
    for (const m of this.rings) m.material.opacity = (m.userData.opacity as number) * (1 - out) * mix(0.4, 1, p);
  }
}
