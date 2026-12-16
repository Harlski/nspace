import * as THREE from "three";
import {
  attachCosmeticPrefabSafe,
  auraEffectsActive,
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
import { AVATAR_DEPTH_OCCLUDER_RENDER_ORDER } from "./avatarLayers.js";
import {
  deployableEffectsActive,
  startDeployableEffect,
  tickDeployableEffects,
} from "./deployableFx.js";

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

/**
 * Invisible copy of an avatar's identicon that only writes depth, and only while a usable is
 * playing or an aura is worn, so effect particles behind the player are hidden by the
 * identicon and the ones in front draw over it (see `avatarLayers.ts`). Add as a child of the identicon sprite (inherits its size and
 * position); it follows the identicon's texture and fades with it.
 */
export function attachAvatarDepthOccluder(identicon: THREE.Sprite): THREE.Sprite {
  const src = identicon.material;
  const mat = new THREE.SpriteMaterial({
    transparent: true,
    colorWrite: false,
    depthWrite: false,
    depthTest: true,
    // Only the hexagon's opaque pixels occlude, not its transparent corners.
    alphaTest: 0.5,
  });
  const occluder = new THREE.Sprite(mat);
  occluder.name = "avatarDepthOccluder";
  occluder.renderOrder = AVATAR_DEPTH_OCCLUDER_RENDER_ORDER;
  occluder.userData["skipBlockPickAndBounds"] = true;
  occluder.raycast = () => {};
  occluder.onBeforeRender = () => {
    if (mat.map !== src.map) {
      mat.map = src.map;
      mat.needsUpdate = true;
    }
    mat.rotation = src.rotation;
    // Off unless an effect needs it; a faded (ghost / leaving) avatar never occludes.
    mat.depthWrite =
      (deployableEffectsActive() || auraEffectsActive()) && src.opacity > 0.6 && src.map != null;
  };
  identicon.add(occluder);
  return occluder;
}
