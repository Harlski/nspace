/** Where Space draws something over the heads of two players, and which way it turns. */
import * as THREE from "three";
import type { Game } from "../game/Game.js";

/** Middle of the models above an avatar, in world units. */
const SHOW_ABOVE = 0.7;

export function overHeads(game: Game, players: readonly [string, string]) {
  const world = game.overlayView();
  const look = new THREE.Vector3();
  return {
    parent: world.scene,
    anchor: (side: 0 | 1, out: THREE.Vector3): boolean => {
      const p = game.getAvatarWorldPosition(players[side]);
      if (!p) return false;
      out.set(p.x, p.y + game.avatarIdenticonDiameter() + SHOW_ABOVE, p.z);
      return true;
    },
    cameraYaw: (): number => {
      world.camera.getWorldDirection(look);
      return Math.atan2(-look.x, -look.z);
    },
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
}
