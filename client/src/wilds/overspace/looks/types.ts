import type * as THREE from "three";
import type { SkyColors } from "../kit.js";
import type { PortalColors } from "../portal.js";

export type LookContext = {
  /** Kind of the enemy that knocked the player out; null when that is not known. */
  enemy: string | null;
  /** Zone they fell in (1..6); 0 when that is not known. */
  zoneIndex: number;
  /** The player's identicon. Shared with the rest of the game: do not dispose of it. */
  face: Promise<THREE.Texture | null>;
  /** Reduced motion: things may move slowly, nothing shakes or rushes. */
  calm: boolean;
};

export type LookFrame = {
  nowMs: number;
  dtSec: number;
  camera: THREE.OrthographicCamera;
  /** Where the player stands; null until they are there. */
  self: { x: number; z: number } | null;
  /** How far the player has gone up (0 while on the island). */
  climb: number;
};

export type LookScene = {
  root: THREE.Object3D;
  update(f: LookFrame): void;
};

export type OverspaceLook = {
  sky: SkyColors;
  /** What the view fades to when the player is far up. */
  ceiling: string;
  portal: PortalColors;
  /** Clouds and streaks the player flies past. */
  flight: { cloud: number; cloudShade: number; streak: number };
  floor(x: number, z: number): number;
  /** The place of the fall in this light: what its colours are multiplied by, and the glow behind it. */
  fall: { light: number; halo: number };
  build(ctx: LookContext): LookScene;
};
