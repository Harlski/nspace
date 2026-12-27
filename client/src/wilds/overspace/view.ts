/**
 * How the picture is laid out: the island you stand on, and the place where you fell below it.
 * Upright phones have it straight underneath, wide windows to the side. All in tiles on screen
 * (`right` and `up` of the island's middle, see `inView`).
 */
import type * as THREE from "three";
import { screenRight, screenUp } from "./kit.js";
import { SPAWN } from "./layout.js";

export type Spot2 = { right: number; up: number };

/** Middle of the view when players arrive: it follows them from there. */
export const ARRIVAL: Spot2 = { right: (SPAWN.x - SPAWN.z) / Math.SQRT2, up: -(SPAWN.x + SPAWN.z) / Math.sqrt(6) };

/** How flat a circle on the ground looks. */
const FLAT = 1 / Math.sqrt(3);

/** Least space over the feet of the player on an upright phone. */
const HEADROOM = 2.2;

export type Composition = {
  /** How far the view looks past the player. */
  offset: Spot2;
  /** Middle of the place of the fall, on arrival. */
  fall: Spot2;
  /** Half of its width. */
  half: number;
};

/** `halfW`, `halfH`: half the view. `cover`: how much of its lower edge the interface takes. */
export function compose(halfW: number, halfH: number, cover: number): Composition {
  if (halfH > halfW) {
    const half = Math.min(4.4, halfW * 0.9);
    const fall = { right: 0, up: -3.9 - half * FLAT };
    // Down far enough to see all of it over the interface, as long as the player keeps some sky.
    // Where that is too little, at least so far that the enemy and the player down there are seen.
    const lookAt = (lowest: number): number => lowest + halfH - cover - ARRIVAL.up;
    const all = Math.max(lookAt(fall.up - half * FLAT - 0.9), -halfH * 0.54);
    const fight = Math.max(lookAt(fall.up - 1.3), HEADROOM - halfH);
    const up = Math.min(0, all, fight);
    return { offset: { right: 0, up }, fall, half };
  }
  const half = Math.min(4.9, Math.max(2.6, halfW * 0.34));
  const offset = { right: Math.min(2.8, halfW * 0.2), up: -Math.min(1, halfH * 0.12) };
  return {
    offset,
    fall: {
      right: ARRIVAL.right + offset.right + halfW - half - 0.5,
      up: ARRIVAL.up + offset.up - halfH + cover + half * FLAT + 0.7,
    },
    half,
  };
}

/** Half the size of what the camera shows, in tiles. */
export function viewSize(camera: THREE.OrthographicCamera): { halfW: number; halfH: number } {
  return { halfW: (camera.right - camera.left) / 2 / camera.zoom, halfH: (camera.top - camera.bottom) / 2 / camera.zoom };
}

/** Middle of what the camera shows. */
export function viewMiddle(camera: THREE.Camera): Spot2 {
  return { right: screenRight(camera.position), up: screenUp(camera.position) };
}

/** Moves the picture without touching where the game wants its camera. */
export class CameraNudge {
  private set: THREE.Vector3 | null = null;
  private by: THREE.Vector3 | null = null;

  constructor(private readonly camera: THREE.Camera) {}

  /** The game only writes the camera when it moves, so our own offset has to come off first. */
  undo(): void {
    if (this.set && this.by && this.set.equals(this.camera.position)) {
      this.camera.position.sub(this.by);
      this.camera.updateMatrixWorld();
    }
    this.set = null;
  }

  /** Call {@link undo} first. */
  apply(offset: THREE.Vector3): void {
    this.camera.position.add(offset);
    this.camera.updateMatrixWorld();
    this.by = offset.clone();
    this.set = this.camera.position.clone();
  }
}
