/**
 * 1. Cloudbank: a white island in the morning sky, with the zones of the Wilds far below. Also what
 * players see when nobody knows any more where they fell.
 */
import * as THREE from "three";
import { boxMesh, cloudBoxes, dice, mix, nearness, tileDice, type Box } from "../kit.js";
import { RIM, SCENERY } from "../layout.js";
import { clouds, farZones } from "./backdrop.js";
import type { OverspaceLook } from "./types.js";

const WHITE = 0xffffff;
const SHADOW = 0xb9d2ee;

export const cloudbank: OverspaceLook = {
  sky: { top: 0x4a97e3, bottom: 0xffe6cb },
  ceiling: "#eaf5ff",
  portal: { wall: "#ffffff", light: "#ff5c7a" },
  flight: { cloud: 0xffffff, cloudShade: 0xcfe2f7, streak: 0xffffff },
  fall: { light: 0xffffff, halo: 0xffffff },
  floor: (x, z) => mix(0xf7fbff, 0xdce9f8, ((x + z) & 1) * 0.55 + tileDice(x, z) * 0.35),
  build(ctx) {
    const root = new THREE.Group();
    const rnd = dice(11);

    // The island is the top of one big cloud.
    const under: Box[] = [];
    for (const { x, z } of RIM) {
      const out = 1.08;
      const w = 1.3 + rnd() * 0.9;
      under.push({ at: [x * out, -0.95 - rnd() * 0.5, z * out], size: [w, 0.9, w], color: mix(SHADOW, WHITE, 0.55 + rnd() * 0.3) });
      if (rnd() < 0.7) {
        const v = 1 + rnd() * 1.1;
        under.push({ at: [x * 0.86, -1.9 - rnd() * 0.8, z * 0.86], size: [v, 1.1, v], color: mix(SHADOW, WHITE, rnd() * 0.4) });
      }
    }
    root.add(boxMesh(under));

    const drift = clouds(root, rnd, WHITE, SHADOW);
    const bob = farZones(root, ctx.zoneIndex || 1);

    const tufts = SCENERY.map((tile) => {
      const mesh = boxMesh(cloudBoxes(rnd, 1.15, WHITE, 0xd3e3f5));
      mesh.position.set(tile.x, 0, tile.z);
      root.add(mesh);
      return { mesh, tile, puff: 0 };
    });

    return {
      root,
      update({ nowMs, dtSec, self }) {
        const pace = ctx.calm ? 0.3 : 1;
        drift(dtSec * pace);
        bob(nowMs * pace);
        // Clouds breathe in when somebody comes close.
        for (const t of tufts) {
          t.puff += (nearness(self, t.tile, 1.6) - t.puff) * Math.min(1, dtSec * 7);
          t.mesh.scale.set(1 + 0.22 * t.puff, 1 + 0.5 * t.puff + 0.03 * Math.sin(nowMs * 0.002 + t.tile.x), 1 + 0.22 * t.puff);
        }
      },
    };
  },
};
