/** What is around the island in more than one look: clouds that drift by, and the other zones far below. */
import type * as THREE from "three";
import { boxMesh, cloudBoxes, dice, inView, mix, shade, type Box } from "../kit.js";
import { ZONE_LOOKS } from "../zones.js";

/** A zone seen from far above: five tiles across, with its own trees, crystals or flames. */
function tinyZone(index: number, air: number, haze: number): THREE.Mesh {
  const z = ZONE_LOOKS[index - 1]!;
  const rnd = dice(index * 97);
  const far = (color: number, light: number): number => mix(shade(color, light), air, haze);
  const boxes: Box[] = [];
  for (let x = -3; x <= 3; x++) {
    for (let y = -3; y <= 3; y++) {
      if (x * x + y * y > 10) continue;
      const deep = 0.5 + 0.7 * (1 - Math.hypot(x, y) / 4) + rnd() * 0.3;
      boxes.push({ at: [x * 0.5, 0, y * 0.5], size: [0.5, 0.14, 0.5], color: far(z.ground, 0.92 + rnd() * 0.16) });
      boxes.push({ at: [x * 0.5, -deep, y * 0.5], size: [0.5, deep, 0.5], color: far(z.soil, 0.85 + rnd() * 0.25) });
      if (rnd() < 0.34 && x + y !== 0) {
        const h = z.tall * (0.6 + rnd() * 0.8);
        boxes.push({ at: [x * 0.5, 0.14, y * 0.5], size: [0.22, h, 0.22], color: far(z.props, 0.85 + rnd() * 0.3) });
      }
    }
  }
  return boxMesh(boxes);
}

/**
 * The zones other than `home`: that one is closer by (see ../fallIsland.ts). `haze` 0..1 is how much
 * of the colour of the `air` lies over them. The result moves them: `t` in milliseconds.
 */
export function farZones(root: THREE.Group, home: number, air = 0xffffff, haze = 0): (t: number) => void {
  const spots = [[-9.4, -4.4], [12.5, 5.6], [-13, 1.2], [6.5, 7.6], [-5.5, -8.6]] as const;
  const islands = ZONE_LOOKS.map((_, i) => i + 1)
    .filter((i) => i !== home)
    .map((zone, i) => ({ mesh: tinyZone(zone, air, haze), at: inView(spots[i]![0], spots[i]![1], 20 + i), sway: i + 1 }));
  for (const it of islands) {
    it.mesh.scale.setScalar(0.72);
    root.add(it.mesh);
  }
  return (t) => {
    for (const it of islands) {
      it.mesh.position.copy(it.at);
      it.mesh.position.y += 0.16 * Math.sin(t * 0.0006 + it.sway * 1.7);
    }
  };
}

/** Clouds from left to right behind the island. The result moves them: `dt` in seconds. */
export function clouds(root: THREE.Group, rnd: () => number, top: number, bottom: number): (dt: number) => void {
  const all = Array.from({ length: 15 }, (_, i) => {
    const mesh = boxMesh(cloudBoxes(rnd, 2 + rnd() * 3.4, top, bottom));
    root.add(mesh);
    return { mesh, right: -22 + (44 * (i + rnd() * 0.6)) / 15, up: -9.5 + rnd() * 17, depth: 24 + rnd() * 26, speed: 0.12 + rnd() * 0.22 };
  });
  return (dt) => {
    for (const c of all) {
      c.right += c.speed * dt;
      if (c.right > 23) c.right = -23;
      c.mesh.position.copy(inView(c.right, c.up, c.depth));
    }
  };
}
