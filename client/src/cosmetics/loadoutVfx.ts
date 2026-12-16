import * as THREE from "three";
import {
  attachCosmeticPrefabSafe,
  avatarTrailMoving,
  buildStaticPreviewTrail,
  cosmeticTrailPresetForGroup,
  disposeCosmeticPrefab,
  disposeCosmeticTrailPuffs,
  orientStaticPreviewTrail,
  syncCosmeticLoadoutVfx,
  tickCosmeticPreviewMotion,
  tickCosmeticTrailForAvatar,
  tickCosmeticTrailSpawn,
  updateCosmeticAuraForGroup,
  updateCosmeticTrailPuffs,
  updateCosmeticTrailPuffsForGroup,
  type CosmeticTrailPuff,
} from "./cosmeticPrefabFactory.js";
import { cosmeticPrefabTint } from "./cosmeticPrefabRegistry.js";
import { bubbleLookFor, nameplateLookFor } from "./cosmeticLooks.js";
import { startDeployableEffect, tickDeployableEffects } from "./deployableFx.js";

export {
  attachCosmeticPrefabSafe,
  avatarTrailMoving,
  buildStaticPreviewTrail,
  cosmeticTrailPresetForGroup,
  disposeCosmeticPrefab,
  disposeCosmeticTrailPuffs,
  orientStaticPreviewTrail,
  syncCosmeticLoadoutVfx,
  tickCosmeticPreviewMotion,
  tickCosmeticTrailForAvatar,
  tickCosmeticTrailSpawn,
  updateCosmeticAuraForGroup,
  updateCosmeticTrailPuffs,
  updateCosmeticTrailPuffsForGroup,
  type CosmeticTrailPuff,
};

export type PersistentDeployableFx = {
  root: THREE.Group;
  dispose: () => void;
};

/** Border colour for the plain (legacy) pill path - Looks with fills use {@link nameplateLookFor}. */
export function nameplateColorForPreset(presetId: string | null | undefined): string | null {
  if (!presetId) return null;
  const look = nameplateLookFor(presetId);
  if (look) return look.border[1];
  const tint = cosmeticPrefabTint(presetId);
  if (tint === null) return null;
  return `#${tint.toString(16).padStart(6, "0")}`;
}

/** HUD chat-log class for a chat bubble Look. */
export function chatBubbleClassForPreset(
  presetId: string | null | undefined
): string | null {
  const look = bubbleLookFor(presetId);
  return look ? `chat-bubble--cosmetic-${look.key}` : null;
}

/** One-shot deploy at a tile; ends at its natural length or the server expiry. */
export function spawnDeployableVfx(
  scene: THREE.Scene,
  presetId: string,
  x: number,
  z: number,
  expiresAt: number
): void {
  startDeployableEffect(scene, presetId, x, z, { expiresAtMs: expiresAt });
}

/** Looping preview (Sale Displays, Shaper try-on, wardrobe) until disposed. */
export function attachPersistentDeployableVfx(
  scene: THREE.Scene,
  presetId: string,
  x: number,
  z: number
): PersistentDeployableFx {
  return startDeployableEffect(scene, presetId, x, z, { loop: true });
}

export function spawnDeployablePreviewBurst(
  scene: THREE.Scene,
  presetId: string,
  x: number,
  z: number
): PersistentDeployableFx {
  return attachPersistentDeployableVfx(scene, presetId, x, z);
}

export { tickDeployableEffects };
