import * as THREE from "three";
import type { Game } from "../game/Game.js";
import { MineBurst, warmMineTextures } from "./burst.js";

/** More at once (a crowd mining side by side) only costs frames. */
const MAX_BURSTS = 6;

/** Which one makes room for a new one: the oldest of somebody else, never your own while there is another. */
export function burstToDrop(own: readonly boolean[]): number {
  return Math.max(0, own.indexOf(false));
}

/**
 * Bursts over mined gold blocks. Only drawn: the server has already paid, and an error here
 * drops the burst and leaves the game running.
 */
export function mountMiningFx(game: Game): {
  play: (tile: { x: number; z: number; y?: number }, minerAddress: string, own?: boolean) => void;
  /** After a room change: whatever was flying belongs to the old room. */
  clear: () => void;
  destroy: () => void;
} {
  const bursts: { fx: MineBurst; own: boolean }[] = [];
  let unhook: (() => void) | null = null;

  function clear(): void {
    for (const b of bursts.splice(0)) b.fx.dispose();
    unhook?.();
    unhook = null;
  }

  function step(dtSec: number): boolean {
    for (let i = bursts.length - 1; i >= 0; i--) {
      let alive = false;
      try {
        alive = bursts[i]!.fx.update(dtSec);
      } catch (e) {
        console.warn("[miningFx] burst dropped after an error", e);
      }
      if (!alive) bursts.splice(i, 1)[0]!.fx.dispose();
    }
    if (bursts.length === 0) {
      unhook?.();
      unhook = null;
    }
    return true;
  }

  warmMineTextures();

  return {
    play(tile, minerAddress, own = false) {
      try {
        while (bursts.length >= MAX_BURSTS) bursts.splice(burstToDrop(bursts.map((b) => b.own)), 1)[0]!.fx.dispose();
        const view = game.overlayView();
        const collector = (): THREE.Vector3 | null => {
          const p = game.getAvatarWorldPosition(minerAddress);
          return p && new THREE.Vector3(p.x, p.y + game.avatarIdenticonDiameter() / 2, p.z);
        };
        const fx = new MineBurst({
          origin: game.placedBlockCenter(tile.x, tile.z, tile.y ?? 0),
          collector,
          camera: view.camera,
          reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true,
        });
        // First pose now: the hook may only run after the next draw.
        fx.update(0);
        view.scene.add(fx.group);
        bursts.push({ fx, own });
        unhook ??= game.addFrameHook(step, { afterCamera: true });
        view.requestFrame();
      } catch (e) {
        console.warn("[miningFx] no burst after an error", e);
      }
    },
    clear,
    destroy: clear,
  };
}
