/** 2. Lanterns: a wooden deck at dusk. Paper lanterns rise past it, and those on the deck wake up beside you. */
import * as THREE from "three";
import { boxMesh, dice, glowDisc, inView, lerp, nearness, shade, softSprite, Swarm, tileDice, type Box } from "../kit.js";
import { RIM, SCENERY } from "../layout.js";
import type { OverspaceLook } from "./types.js";

const WOOD = [0xc98a55, 0xbd7f4b, 0xd2955f] as const;

/** One tile wide and high, standing on the ground. `lit` 0..1. */
function lantern(lit: number): Box[] {
  const paper = (c: number): number => shade(c, 0.45 + 0.55 * lit);
  return [
    { at: [0, 0, 0], size: [0.46, 0.09, 0.46], color: 0x5a3324 },
    { at: [0, 0.09, 0], size: [0.66, 0.24, 0.66], color: paper(0xffe08a) },
    { at: [0, 0.33, 0], size: [0.74, 0.26, 0.74], color: paper(0xffc25c) },
    { at: [0, 0.59, 0], size: [0.64, 0.2, 0.64], color: paper(0xf7934a) },
    { at: [0, 0.79, 0], size: [0.4, 0.09, 0.4], color: 0x5a3324 },
  ];
}

export const lanterns: OverspaceLook = {
  sky: { top: 0x2b2153, bottom: 0xf79a68, stars: 0.12 },
  ceiling: "#ffe3c2",
  portal: { wall: "#e6f8ff", light: "#23b5ff" },
  flight: { cloud: 0xd9828a, cloudShade: 0x7d4a7c, streak: 0xffe9c4 },
  fall: { light: 0xffecd8, halo: 0xffc98a },
  // Planks: a row each, no two next to each other alike.
  floor: (x, z) => shade(WOOD[(z + 30) % WOOD.length]!, 0.94 + tileDice(x, z) * 0.12),
  build(ctx) {
    const root = new THREE.Group();
    const rnd = dice(23);

    // Beams under the edge, with small lanterns on strings below them.
    const beams: Box[] = [];
    const hung: { x: number; y: number; z: number }[] = [];
    for (const { x, z } of RIM) {
      beams.push({ at: [x, -0.72, z], size: [1.03, 0.24, 1.03], color: shade(0x7a4630, 0.9 + rnd() * 0.2) });
      if (rnd() < 0.45) {
        const long = 0.8 + rnd() * 1.6;
        beams.push({ at: [x * 0.94, -0.7 - long, z * 0.94], size: [0.26, long, 0.26], color: shade(0x5f3526, 0.85 + rnd() * 0.3) });
      } else if (rnd() < 0.7) {
        const long = 0.7 + rnd() * 1.5;
        beams.push({ at: [x, -0.72 - long, z], size: [0.04, long, 0.04], color: 0x3b2320 });
        hung.push({ x, y: -0.72 - long, z });
      }
    }
    root.add(boxMesh(beams));

    const proto = boxMesh(lantern(1));
    const N = 46;
    const rising = Array.from({ length: N }, () => ({
      right: -17 + rnd() * 34,
      up: -12 + rnd() * 24,
      depth: 14 + rnd() * 24,
      size: 0.45 + rnd() ** 2 * 1.15,
      speed: 0.25 + rnd() * 0.45,
      phase: rnd() * 7,
    }));
    const drifting = new Swarm(proto.geometry, proto.material, N + hung.length);
    root.add(drifting.mesh);
    // Only the big ones light up the air around them.
    const halos = rising
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.size > 0.8)
      .map(({ p, i }) => {
        const mesh = softSprite(0xffb45e, p.size * 3.4, p.size * 3.4, 0.4);
        root.add(mesh);
        return { mesh, i };
      });

    const own = SCENERY.map((tile, i) => {
      const g = new THREE.Group();
      g.position.set(tile.x, 0, tile.z);
      g.rotation.y = i * 0.5;
      const bright = boxMesh(lantern(1));
      const glow = glowDisc(0xff9a3c, 1.7, 0.9);
      g.add(bright, glow);
      root.add(g);
      return { tile, bright, glow, lit: 0 };
    });

    const at = new THREE.Vector3();
    return {
      root,
      update({ nowMs, dtSec, self }) {
        const pace = ctx.calm ? 0.3 : 1;
        rising.forEach((p, i) => {
          p.up += p.speed * dtSec * pace;
          if (p.up > 13) p.up = -13;
          at.copy(inView(p.right + 0.35 * Math.sin(nowMs * 0.0007 * pace + p.phase), p.up, p.depth));
          drifting.put(i, (o) => {
            o.position.copy(at);
            o.rotation.set(0.05 * Math.sin(nowMs * 0.0011 * pace + p.phase), p.phase, 0.07 * Math.sin(nowMs * 0.0009 * pace + p.phase));
            o.scale.setScalar(p.size);
          });
          const halo = halos.find((h) => h.i === i);
          halo?.mesh.position.copy(at).add(inView(0, p.size * 0.4, 0.6));
        });
        hung.forEach((h, i) =>
          drifting.put(N + i, (o) => {
            o.position.set(h.x, h.y - 0.4, h.z);
            o.rotation.y = i;
            o.scale.setScalar(0.42 + 0.02 * Math.sin(nowMs * 0.002 * pace + i));
          })
        );
        drifting.done();
        // Those on the deck lift off a little when somebody comes by.
        for (const l of own) {
          l.lit += (nearness(self, l.tile, 2.2) - l.lit) * Math.min(1, dtSec * 5);
          l.bright.material.color.setScalar(lerp(0.62, 1.08, l.lit));
          l.bright.position.y = l.lit * (0.22 + 0.07 * Math.sin(nowMs * 0.004 * pace + l.tile.x));
          l.glow.material.color.setScalar(lerp(0.25, 1, l.lit));
        }
      },
    };
  },
};
