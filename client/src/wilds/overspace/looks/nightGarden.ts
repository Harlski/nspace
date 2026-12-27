/** 5. Night garden: a quiet graveyard under the moon. The stone with your face on it is new. */
import * as THREE from "three";
import { boxMesh, dice, glowDisc, inView, lerp, nearness, shade, softSprite, Swarm, tileDice, type Box } from "../kit.js";
import { ISLAND, RIM, SCENERY } from "../layout.js";
import type { OverspaceLook } from "./types.js";

/** Your own stone stands on this one of the scenery tiles: the first you walk past. */
const MINE = 4;

/** Flat stones from where players arrive to the portal. */
const PATH = new Set(["-2,-2", "-1,-2", "-1,-1", "0,-1", "0,0", "1,0", "2,0", "2,1", "3,1", "4,1"]);

/** Trodden earth in front of a stone faces +z; they stand turned toward the camera. */
function headstone(rnd: () => number, w: number, h: number, color: number): Box[] {
  return [
    { at: [0, 0, -0.1], size: [w + 0.2, 0.12, 0.4], color: shade(color, 0.72) },
    { at: [0, 0.12, -0.1], size: [w, h, 0.2], color },
    { at: [0, 0.12 + h, -0.1], size: [w * 0.72, 0.12, 0.2], color: shade(color, 1.08) },
    { at: [w * 0.2, 0.12, 0.02], size: [w * 0.3, 0.1 + rnd() * 0.12, 0.06], color: 0x3f7a52 },
  ];
}

export const nightGarden: OverspaceLook = {
  sky: { top: 0x070f22, bottom: 0x2d6070, stars: 0.6 },
  ceiling: "#cfe8ee",
  portal: { wall: "#f3ecff", light: "#c07bff" },
  flight: { cloud: 0x3f6b7d, cloudShade: 0x24465a, streak: 0xe8f6ff },
  fall: { light: 0xb7c8ea, halo: 0x8fd6ff },
  floor(x, z) {
    if (PATH.has(`${x},${z}`)) return shade(0x74828c, 0.9 + tileDice(x, z) * 0.2);
    return shade([0x2f6a4c, 0x2a5f48, 0x38785a][Math.floor(tileDice(x, z) * 3)]!, 0.92 + tileDice(z, x) * 0.16);
  },
  build(ctx) {
    const root = new THREE.Group();
    const rnd = dice(47);

    // Earth that narrows toward the bottom.
    const earth: Box[] = [];
    for (const { x, z } of ISLAND) {
      const r = Math.hypot(x, z) / 5.2;
      const long = 0.7 + (1 - r) * 4.2 + rnd() * 0.9;
      if (r < 0.35) continue;
      earth.push({ at: [x, -0.5 - long, z], size: [1, long, 1], color: shade(0x4b3a35, 0.7 + rnd() * 0.45) });
    }
    root.add(boxMesh(earth));

    // Blades of grass along the edge and between the stones.
    const grass: Box[] = [];
    for (const { x, z } of [...RIM, ...ISLAND.filter((t) => tileDice(t.z, t.x + 9) < 0.2)]) {
      if (PATH.has(`${x},${z}`)) continue;
      for (let i = 0; i < 3; i++) {
        const h = 0.12 + rnd() * 0.2;
        grass.push({ at: [x + (rnd() - 0.5) * 0.8, 0, z + (rnd() - 0.5) * 0.8], size: [0.07, h, 0.07], color: shade(0x58a06f, 0.8 + rnd() * 0.4) });
      }
    }
    root.add(boxMesh(grass));

    const lamps = SCENERY.map((tile, i) => {
      const g = new THREE.Group();
      g.position.set(tile.x, 0, tile.z);
      g.rotation.y = Math.PI / 4;
      const mine = i === MINE;
      const w = mine ? 0.82 : 0.5 + rnd() * 0.2;
      const h = mine ? 0.86 : 0.45 + rnd() * 0.3;
      const boxes = headstone(rnd, w, h, mine ? 0xa9b6c2 : 0x74818e);
      // Fresh earth, only on yours.
      if (mine) boxes.push({ at: [0, 0, 0.36], size: [0.66, 0.12, 0.6], color: 0x6b4a34 }, { at: [0.05, 0.12, 0.36], size: [0.44, 0.08, 0.4], color: 0x7d583e });
      boxes.push({ at: [w / 2 + 0.17, 0, 0.12], size: [0.14, 0.24, 0.14], color: 0x2b2f36 });
      const stone = boxMesh(boxes);
      if (!mine) stone.rotation.z = (rnd() - 0.5) * 0.16;
      const flame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.1), new THREE.MeshBasicMaterial({ color: 0xffb84d }));
      flame.position.set(w / 2 + 0.17, 0.3, 0.12);
      const glow = glowDisc(0xff9a2e, 1.5, 0.8);
      glow.position.set(w / 2 + 0.17, 0.035, 0.12);
      g.add(stone, flame, glow);
      if (mine) {
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ transparent: true, visible: false, depthWrite: false }));
        face.position.set(0, 0.56, 0.012);
        void ctx.face.then((map) => {
          if (!map) return;
          face.material.map = map;
          face.material.visible = true;
          face.material.needsUpdate = true;
        });
        g.add(face);
      }
      root.add(g);
      return { tile, flame, glow, lit: mine ? 1 : 0.25, mine };
    });

    const moon = new THREE.Group();
    moon.add(new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), new THREE.MeshBasicMaterial({ color: 0xf4f1dc })));
    const halo = softSprite(0x9cc4e8, 11, 11, 0.5);
    halo.position.z = -0.1;
    const crater = (x: number, y: number, r: number): THREE.Mesh => {
      const c = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ color: 0xdcd8be }));
      c.position.set(x, y, 0.05);
      return c;
    };
    moon.add(halo, crater(-0.5, 0.4, 0.32), crater(0.45, -0.2, 0.42), crater(-0.2, -0.75, 0.2));
    root.add(moon);

    const N = 34;
    const flies = Array.from({ length: N }, () => ({ x: (rnd() - 0.5) * 13, y: 0.4 + rnd() * 1.9, z: (rnd() - 0.5) * 13, phase: rnd() * 6.3, pace: 0.5 + rnd() }));
    const fly = new Swarm(new THREE.OctahedronGeometry(0.055), new THREE.MeshBasicMaterial({ color: 0xf1ff9a }), N);
    root.add(fly.mesh);

    return {
      root,
      update({ nowMs, dtSec, camera, self }) {
        const pace = ctx.calm ? 0.3 : 1;
        moon.position.copy(inView(6.4, 4.9, 60));
        moon.quaternion.copy(camera.quaternion);
        // Lamps wake up beside you.
        for (const l of lamps) {
          const want = Math.max(l.mine ? 0.8 : 0.22, nearness(self, l.tile, 2.6));
          l.lit += (want - l.lit) * Math.min(1, dtSec * 4);
          const flicker = 0.92 + 0.08 * Math.sin(nowMs * 0.011 * pace + l.tile.x * 3);
          l.glow.material.color.setScalar(l.lit * flicker);
          l.flame.material.color.setHex(0xffb84d).multiplyScalar(lerp(0.45, 1, l.lit));
          l.flame.scale.y = 0.8 + 0.5 * l.lit * flicker;
        }
        flies.forEach((f, i) => {
          const t = nowMs * 0.0004 * f.pace * pace + f.phase;
          fly.put(i, (o) => {
            o.position.set(f.x + Math.sin(t) * 1.4, f.y + Math.sin(t * 2.3) * 0.35, f.z + Math.cos(t * 1.3) * 1.4);
            o.scale.setScalar(Math.max(0, Math.sin(t * 5)) ** 0.5);
          });
        });
        fly.done();
      },
    };
  },
};
