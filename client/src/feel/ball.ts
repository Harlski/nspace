import * as THREE from "three";
import type { Game } from "../game/Game.js";

const GIVE_MS = 130;
const STREAK_MS = 320;
/** Only a real kick leaves a streak, not a nudge while running with the ball. */
const STREAK_FROM = 0.5;

export type Kick = { id: string; x: number; z: number; vx: number; vz: number; hard: number };

/** How flat the ball is, 0..0.14, `ms` after a kick: at once, and round again with a small swing. */
export function giveAt(ms: number, hard: number): number {
  if (ms < 0 || ms >= GIVE_MS) return 0;
  const k = ms / GIVE_MS;
  return (0.06 + 0.08 * hard) * Math.cos(k * Math.PI * 1.5) * (1 - k);
}

/** The ball gives a little when it is kicked. A hard kick leaves a short streak on the floor under it. */
export class BallAnswers {
  private readonly kicks = new Map<string, Kick & { fromMs: number }>();
  private readonly streak: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private streakOf: string | null = null;

  constructor(private readonly game: Game) {
    // Points along +x from 0 to 1, clear at the start and widest under the ball.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, -0.3, 1, 0, 0.3], 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1], 4));
    this.streak = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide })
    );
    this.streak.frustumCulled = false;
    this.streak.raycast = () => {};
    this.streak.userData["skipBlockPickAndBounds"] = true;
  }

  kicked(k: Kick): void {
    const at = this.game.ballPosition(k.id);
    if (!at) return;
    this.kicks.set(k.id, { ...k, x: at.x, z: at.z, fromMs: performance.now() });
    if (k.hard >= STREAK_FROM) {
      this.streakOf = k.id;
      this.game.overlayView().scene.add(this.streak);
    }
    this.game.requestRenderFor(300);
  }

  /** @returns true while anything moves. */
  update(nowMs: number): boolean {
    for (const [id, k] of this.kicks) {
      const ms = nowMs - k.fromMs;
      const at = this.game.ballPosition(id);
      if (!at || ms >= STREAK_MS) {
        this.end(id);
        continue;
      }
      const speed = Math.hypot(k.vx, k.vz) || 1;
      this.game.poseBall(id, { dirX: k.vx / speed, dirZ: k.vz / speed, flat: giveAt(ms, k.hard) });
      if (this.streakOf !== id) continue;
      const dx = at.x - k.x;
      const dz = at.z - k.z;
      this.streak.position.set(k.x, 0.02, k.z);
      this.streak.rotation.y = -Math.atan2(dz, dx);
      this.streak.scale.set(Math.max(0.001, Math.hypot(dx, dz)), 1, 1);
      this.streak.material.opacity = 0.5 * (1 - ms / STREAK_MS);
    }
    return this.kicks.size > 0;
  }

  private end(id: string): void {
    this.kicks.delete(id);
    this.game.poseBall(id, null);
    if (this.streakOf !== id) return;
    this.streakOf = null;
    this.streak.removeFromParent();
  }

  clear(): void {
    for (const id of [...this.kicks.keys()]) this.end(id);
  }

  dispose(): void {
    this.clear();
    this.streak.geometry.dispose();
    this.streak.material.dispose();
  }
}
