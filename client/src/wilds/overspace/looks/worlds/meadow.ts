/** Zone 1. Meadow: grass and flowers under a blue sky, trees that rustle beside you, and butterflies. */
import * as THREE from "three";
import { nodeParts } from "../../../scene.js";
import { boxMesh, lerp, nearness, shade, Swarm, type Box } from "../../kit.js";
import { air, alongEdge, rustle, strew, worldLook, type Mover, type Stage } from "./base.js";

const GRASS = 0x79bf57;
const PETALS = [0xffffff, 0xffe066, 0xff8fb8, 0xc6a4ff] as const;

const tree = (): THREE.Object3D => nodeParts("tree").full;

function butterflies({ root, rnd }: Stage): Mover {
  const all = Array.from({ length: 7 }, () => ({ x: (rnd() - 0.5) * 7, z: (rnd() - 0.5) * 7, phase: rnd() * 6.3, up: 0 }));
  // One wing, hinged at the body.
  const wing = new THREE.PlaneGeometry(0.17, 0.22).translate(0.09, 0, 0).rotateX(-Math.PI / 2);
  const wings = new Swarm(wing, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), all.length * 2);
  const colors = [0xffa62b, 0x5ad1ff, 0xff7ab8, 0xfff27a];
  all.forEach((_, i) => {
    for (const side of [0, 1]) wings.mesh.setColorAt(i * 2 + side, new THREE.Color(colors[i % colors.length]!));
  });
  root.add(wings.mesh);
  return ({ t, dt, self }) => {
    all.forEach((b, i) => {
      const k = t * 0.0005 + b.phase;
      const x = b.x + 1.5 * Math.sin(k) + 0.4 * Math.sin(k * 3.1);
      const z = b.z + 1.5 * Math.cos(k * 0.8) + 0.4 * Math.cos(k * 2.7);
      // Off they go when you walk into them.
      b.up += ((self ? nearness(self, { x, z }, 1.2) : 0) - b.up) * Math.min(1, dt * 3);
      const flap = 0.35 + 0.75 * Math.sin(t * lerp(0.013, 0.024, b.up) + b.phase * 5);
      for (const side of [1, -1]) {
        wings.put(i * 2 + (side > 0 ? 0 : 1), (o) => {
          o.position.set(x, 0.7 + 0.25 * Math.sin(k * 4) + 1.5 * b.up, z);
          o.rotation.set(0, k * 1.6, side * flap);
          o.scale.x = side;
        });
      }
    });
    wings.done();
  };
}

export const meadow = worldLook({
  zone: 1,
  sky: { top: 0x57abea, bottom: 0xe6f6fb },
  ceiling: "#eaf6ff",
  portal: { wall: "#ffffff", light: "#ff4f74" },
  clouds: { top: 0xffffff, shade: 0xc3dcf3 },
  streak: 0xffffff,
  halo: 0xffffff,
  stream: { color: 0x2f7fc1, bright: 0xd8f1ff, speed: 1.5 },
  props() {
    const [back, right, left] = [tree(), tree(), tree()];
    const stone = new THREE.Group();
    stone.add(nodeParts("rock").full);
    stone.add(boxMesh([-0.42, -0.3, 0.36, 0.46].map((x, i): Box => ({ at: [x, 0, 0.3 - i * 0.14], size: [0.07, 0.2 + 0.05 * i, 0.07], color: shade(GRASS, 0.9 + i * 0.08) }))));
    return {
      back: { body: back, scale: 1.5, react: rustle(back) },
      right: { body: right, scale: 1.2, react: rustle(right) },
      left: { body: left, scale: 1.3, react: rustle(left) },
      middle: { body: stone, scale: 1.1 },
    };
  },
  dress(stage) {
    const { root, rnd } = stage;
    const plants: Box[] = [];
    strew(rnd, 0.5, (x, z) => {
      const n = 3 + Math.floor(rnd() * 3);
      const [mx, mz] = [x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.5];
      for (let i = 0; i < n; i++) {
        plants.push({ at: [mx + (rnd() - 0.5) * 0.36, 0, mz + (rnd() - 0.5) * 0.36], size: [0.05, 0.1 + rnd() * 0.14, 0.05], color: shade(GRASS, 0.82 + rnd() * 0.4) });
      }
    });
    strew(rnd, 0.34, (x, z) => {
      const petals = PETALS[Math.floor(rnd() * PETALS.length)]!;
      for (let i = 0; i < 2; i++) {
        const [fx, fz, h] = [x + (rnd() - 0.5) * 0.8, z + (rnd() - 0.5) * 0.8, 0.12 + rnd() * 0.1];
        plants.push(
          { at: [fx, 0, fz], size: [0.035, h, 0.035], color: 0x4f8f3c },
          { at: [fx, h, fz], size: [0.14, 0.05, 0.14], color: petals },
          { at: [fx, h + 0.05, fz], size: [0.06, 0.03, 0.06], color: petals === 0xffe066 ? 0xc97a1e : 0xffc93c }
        );
      }
    });
    // Grass hangs over the edge.
    alongEdge(rnd, 0.6, (x, z) => {
      const long = 0.25 + rnd() ** 2 * 0.9;
      plants.push({ at: [x, -0.12 - long, z], size: [0.12, long, 0.12], color: shade(0x5f9e4a, 0.75 + rnd() * 0.4) });
    });
    root.add(boxMesh(plants));

    const flutter = butterflies(stage);
    const petals = air(stage, { shape: new THREE.PlaneGeometry(0.11, 0.08), colors: [0xffffff, 0xffd3e2, 0xffffff, 0xd9f5b8], count: 34, rise: -0.32, blow: 0.4, sway: 0.7 }, (o, s, t) =>
      o.rotation.set(t * 0.0012 + s.phase, s.phase, t * 0.0009)
    );
    return (f) => {
      flutter(f);
      petals(f);
    };
  },
});
