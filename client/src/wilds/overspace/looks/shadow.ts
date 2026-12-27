/**
 * 4. Shadow: the colour is gone and the thing that got you stands behind the island, huge. It keeps
 * its eyes on you, also when you leave.
 */
import * as THREE from "three";
import { makeEnemyBody } from "../../scene.js";
import type { EnemyKind } from "../../types.js";
import { boxMesh, dice, inView, lerp, nearness, shade, softSprite, Swarm, tileDice, type Box } from "../kit.js";
import { RIM, SCENERY } from "../layout.js";
import type { OverspaceLook } from "./types.js";

const HEIGHT = 9;
/** Its feet are hidden behind the island. */
const PLACE = { right: 1.6, up: -1.2, depth: 16 };

export const shadow: OverspaceLook = {
  sky: { top: 0x24262c, bottom: 0xa7aab2 },
  ceiling: "#e9eaee",
  // With the place where you fell, the only colour left.
  portal: { wall: "#fff3d6", light: "#ff9f1c" },
  flight: { cloud: 0x9b9ea6, cloudShade: 0x6d7078, streak: 0xffffff },
  fall: { light: 0xffffff, halo: 0xffffff },
  floor: (x, z) => shade(0xa2a5ad, 0.78 + tileDice(x, z) * 0.26),
  build(ctx) {
    const root = new THREE.Group();
    const rnd = dice(31);

    const rock: Box[] = [];
    for (const { x, z } of RIM) {
      const long = 0.7 + rnd() * 2.7;
      rock.push({ at: [x * 0.98, -0.45 - long, z * 0.98], size: [0.98, long, 0.98], color: shade(0x4b4d54, 0.75 + rnd() * 0.4) });
    }
    root.add(boxMesh(rock));

    const { body } = makeEnemyBody((ctx.enemy ?? "golem") as EnemyKind, "shadow");
    const dark = new THREE.MeshStandardMaterial({ color: 0x363942, roughness: 1, flatShading: true });
    const eyes = new THREE.MeshBasicMaterial({ color: 0xffffff });
    body.traverse((o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const own = m.material as THREE.Material;
      // Models use unlit materials for their faces, which are drawn in near black by day.
      m.material = own instanceof THREE.MeshBasicMaterial && !own.transparent ? eyes : dark;
      own.dispose();
    });
    const size = new THREE.Box3().setFromObject(body);
    const beast = new THREE.Group();
    body.position.y -= size.min.y;
    beast.add(body);
    const scale = HEIGHT / Math.max(0.1, size.max.y - size.min.y);
    beast.position.copy(inView(PLACE.right, PLACE.up, PLACE.depth));
    root.add(beast);

    // Mist all around: the island and the beast stand on nothing.
    const mist = Array.from({ length: 16 }, (_, i) => {
      const mesh = softSprite(0xd3d5db, 9 + rnd() * 8, 2.6 + rnd() * 2, 0.5);
      root.add(mesh);
      return { mesh, right: -16 + i * 2.2, up: -7.5 + rnd() * 6, phase: rnd() * 6 };
    });

    const pillars = SCENERY.map((tile, i) => {
      const h = 0.7 + rnd() * 1.1;
      const c = 0x6b6e76;
      const mesh = boxMesh([
        { at: [0, 0, 0], size: [0.86, 0.2, 0.86], color: shade(c, 0.85) },
        { at: [0, 0.2, 0], size: [0.56, h, 0.56], color: c },
        { at: [0.06, 0.2 + h, -0.05], size: [0.4, 0.18 + rnd() * 0.2, 0.36], color: shade(c, 1.12) },
      ]);
      mesh.position.set(tile.x, 0, tile.z);
      mesh.rotation.y = i * 0.4;
      root.add(mesh);
      return { mesh, tile };
    });

    const N = 110;
    const flakes = Array.from({ length: N }, () => ({ right: -17 + rnd() * 34, up: -11 + rnd() * 22, depth: -9 + rnd() * 26, speed: 0.35 + rnd() * 0.6, phase: rnd() * 6 }));
    const ash = new Swarm(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0xe6e8ed }), N);
    root.add(ash.mesh);

    let yaw = Math.PI / 4;
    let lookUp = 0;
    return {
      root,
      update({ nowMs, dtSec, self, climb }) {
        const pace = ctx.calm ? 0.3 : 1;
        if (self) {
          const want = Math.atan2(self.x - beast.position.x, self.z - beast.position.z);
          // It exaggerates: a few steps to the side are a clear turn of the head.
          yaw += (Math.PI / 4 + (want - Math.PI / 4) * 2.6 - yaw) * Math.min(1, dtSec * 1.6);
        }
        lookUp += ((climb > 0 ? 0.5 : 0) - lookUp) * Math.min(1, dtSec * 4);
        const breath = Math.sin(nowMs * 0.0013 * pace);
        beast.rotation.set(-lookUp, yaw, 0, "YXZ");
        beast.scale.set(scale * (1 + 0.012 * breath), scale * (1 + 0.028 * breath), scale * (1 + 0.012 * breath));
        // A blink now and then.
        const blink = nowMs % 5200 < 150;
        eyes.color.setHex(blink ? 0x2a2c33 : 0xffffff);
        for (const m of mist) m.mesh.position.copy(inView(m.right + 1.4 * Math.sin(nowMs * 0.0002 * pace + m.phase), m.up, 12));
        for (const p of pillars) p.mesh.position.y = lerp(0, -0.12, nearness(self, p.tile, 1.4));
        flakes.forEach((f, i) => {
          f.up -= f.speed * dtSec * pace;
          if (f.up < -11) f.up = 11;
          ash.put(i, (o) => {
            o.position.copy(inView(f.right + 0.6 * Math.sin(nowMs * 0.0008 + f.phase), f.up, f.depth));
            o.rotation.set(f.phase, nowMs * 0.001 + f.phase, 0);
          });
        });
        ash.done();
      },
    };
  },
};
