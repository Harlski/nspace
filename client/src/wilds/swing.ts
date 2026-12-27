import * as THREE from "three";
import type { Game } from "../game/Game.js";
import { LUNGE_IMPACT_MS, PULSE_CHARGE_MS, type AvatarFx } from "./avatarFx.js";
import type { NumberTone } from "./damageNumbers.js";
import type { WildsScene } from "./scene.js";
import type { HitProc } from "./types.js";

/** Colour of the number for your own hits, by proc; others' are dimmer. */
export const PROC_TONE: Record<HitProc, NumberTone> = {
  crit: "crit",
  storm: "storm",
  burn: "burn",
  cleave: "cleave",
  echo: "deal",
  thorns: "thorns",
};

/** Hex Pulse flight time from the identicon to the enemy. */
const PULSE_TRAVEL_MS = 150;

/** When the blow of a swing lands, and where it came from. */
export type Swing = { at: number; x: number; z: number; heavy: boolean };

/**
 * Attack animation for any player's swing: a lean lunge next to the enemy, or a Hex Pulse
 * (swell, then a gold hexagon flies over) when the swing comes from further away.
 */
export function playSwing(game: Game, scene: WildsScene, fx: AvatarFx, address: string, enemyId: string, now: number): Swing | null {
  const a = game.getAvatarWorldPosition(address);
  const e = scene.enemyWorldPos(enemyId);
  if (!a || !e) return null;
  const from = new THREE.Vector3(a.x, a.y, a.z);
  const gap = Math.max(Math.abs(Math.round(e.x) - Math.round(a.x)), Math.abs(Math.round(e.z) - Math.round(a.z)));
  let impact = LUNGE_IMPACT_MS;
  if (gap > 1) {
    const d = game.avatarIdenticonDiameter();
    fx.play(address, "pulse", now, from, e);
    scene.hexPulse(
      new THREE.Vector3(a.x, a.y + d * 0.55, a.z),
      new THREE.Vector3(e.x, scene.enemyTopY(enemyId) * 0.55, e.z),
      now,
      PULSE_CHARGE_MS,
      PULSE_TRAVEL_MS
    );
    impact = PULSE_CHARGE_MS + PULSE_TRAVEL_MS;
  } else {
    fx.play(address, "lunge", now, from, e);
  }
  return { at: now + impact, x: a.x, z: a.z, heavy: gap > 1 };
}
