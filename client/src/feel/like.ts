import * as THREE from "three";
import type { Game } from "../game/Game.js";

export const LIKE_MS = 2600;
const FALL_FROM = 9;
const FADE_MS = 700;
const RADIUS = 0.36;
const THICK = 0.11;
/** Pale on purpose: gold light is only for gold. */
const PALE = 0xb9c8ff;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export type LikePose = { up: number; aside: number; turn: number; tilt: number; seen: number };

/** Sinks like a leaf, `ms` after it came in, and lies flat when it is down. */
export function likePose(ms: number, still = false): LikePose {
  const seen = clamp01((LIKE_MS + FADE_MS - ms) / FADE_MS);
  if (still) return { up: 0, aside: 0, turn: 0, tilt: 0, seen: Math.min(seen, clamp01(ms / FADE_MS)) };
  const left = 1 - clamp01(ms / LIKE_MS);
  const sway = Math.sin(left * Math.PI * 3) * Math.min(1, left * 2.5);
  return { up: FALL_FROM * left ** 1.35, aside: sway * 0.55, turn: left * 5, tilt: sway * 0.5, seen };
}

/** Somebody likes the room: one hexagon comes down out of the sky and goes into its floor. */
export class RoomLike {
  private readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private like: { x: number; z: number; ground: number; fromMs: number; down: boolean } | null = null;

  constructor(
    private readonly game: Game,
    private readonly still: () => boolean,
    /** It touches down. */
    private readonly landed: (x: number, z: number) => void
  ) {
    this.mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(RADIUS, RADIUS, THICK, 6),
      new THREE.MeshStandardMaterial({ color: PALE, emissive: PALE, emissiveIntensity: 0.55, roughness: 0.6, transparent: true })
    );
    this.mesh.name = "room-like";
    this.mesh.raycast = () => {};
    this.mesh.userData["skipBlockPickAndBounds"] = true;
  }

  start(x: number, z: number): void {
    this.like = { x, z, ground: this.game.surfaceYBelow(x, 50, z), fromMs: performance.now(), down: false };
    this.game.overlayView().scene.add(this.mesh);
    this.game.requestRenderFor(250);
  }

  /** @returns true while it is there. */
  update(nowMs: number): boolean {
    const l = this.like;
    if (!l) return false;
    const ms = nowMs - l.fromMs;
    if (ms >= LIKE_MS + FADE_MS) {
      this.clear();
      return true;
    }
    if (!l.down && ms >= LIKE_MS) {
      l.down = true;
      if (!this.still()) this.landed(l.x, l.z);
    }
    const p = likePose(ms, this.still());
    // Along the screen, so that the swaying is seen.
    this.mesh.position.set(l.x + p.aside * 0.7, l.ground + p.up + (THICK / 2) * p.seen, l.z - p.aside * 0.7);
    this.mesh.rotation.set(p.tilt, p.turn, 0);
    this.mesh.material.opacity = p.seen;
    return true;
  }

  clear(): void {
    this.like = null;
    this.mesh.removeFromParent();
  }

  dispose(): void {
    this.clear();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
