/** Zone 3. Crystal Hollow: dark stone full of crystals that light up beside you. Shards float around it. */
import * as THREE from "three";
import { makeWallDecor, nodeParts } from "../../../scene.js";
import { boxMesh, shade, Swarm, type Box } from "../../kit.js";
import { air, hangSpikes, lightUp, strew, worldLook, type Mover, type Stage } from "./base.js";

const VIOLET = 0x9b6bff;
const ICE_BLUE = 0x5cb8ff;

function shards({ root, rnd }: Stage): Mover {
  const all = Array.from({ length: 16 }, (_, i) => {
    const angle = ((i + rnd() * 0.7) / 16) * Math.PI * 2;
    const far = 6.4 + rnd() * 3.2;
    return { x: Math.cos(angle) * far, z: Math.sin(angle) * far, y: -1.6 + rnd() * 3.4, size: 0.16 + rnd() * 0.32, phase: rnd() * 6.3 };
  });
  const swarm = new Swarm(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshStandardMaterial({ emissive: 0x4b2fb0, emissiveIntensity: 1, roughness: 0.25, flatShading: true }),
    all.length
  );
  all.forEach((_, i) => swarm.mesh.setColorAt(i, new THREE.Color(i % 3 === 0 ? 0x9fd8ff : 0xc4b5fd)));
  root.add(swarm.mesh);
  return ({ t }) => {
    all.forEach((s, i) =>
      swarm.put(i, (o) => {
        o.position.set(s.x, s.y + 0.22 * Math.sin(t * 0.0009 + s.phase), s.z);
        o.rotation.set(0.2 * Math.sin(t * 0.0006 + s.phase), t * 0.0004 + s.phase, 0.25);
        o.scale.set(s.size * 0.62, s.size * 1.5, s.size * 0.62);
      })
    );
    swarm.done();
  };
}

export const hollow = worldLook({
  zone: 3,
  sky: { top: 0x140f2e, bottom: 0x7a5cc4, stars: 0.35 },
  ceiling: "#d9ccff",
  portal: { wall: "#eafffa", light: "#2ff0c0" },
  clouds: { top: 0x8573c4, shade: 0x4a3d86, wind: 0.7 },
  streak: 0xe0d4ff,
  halo: 0xb79cff,
  stream: { color: 0x2b4f7a, bright: 0x9fd8ff, speed: 1 },
  props() {
    // Turned by where they stand in the zone, so any two tiles will do.
    const [back, left] = [makeWallDecor("crystal", 5, -7)!, makeWallDecor("crystal", 6, 3)!];
    const middle = nodeParts("crystalCluster").full;
    return {
      back: { body: back, scale: 1.8, glow: VIOLET, react: lightUp(back) },
      right: { body: nodeParts("ironVein").full, scale: 1.6 },
      left: { body: left, scale: 1.45, glow: VIOLET, react: lightUp(left) },
      middle: { body: middle, scale: 1.25, glow: ICE_BLUE, react: lightUp(middle) },
    };
  },
  dress(stage) {
    const { root, rnd } = stage;
    const chips: Box[] = [];
    strew(rnd, 0.3, (x, z) => {
      const color = rnd() < 0.65 ? 0xb79cff : 0x9fd8ff;
      const [mx, mz] = [x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.5];
      for (let i = 0; i < 3; i++) {
        const w = 0.06 + rnd() * 0.05;
        chips.push({ at: [mx + (rnd() - 0.5) * 0.26, 0, mz + (rnd() - 0.5) * 0.26], size: [w, 0.08 + rnd() * 0.2, w], color: shade(color, 0.8 + rnd() * 0.3) });
      }
    });
    // Loose stones.
    strew(rnd, 0.3, (x, z) => {
      const w = 0.12 + rnd() * 0.16;
      chips.push({ at: [x + (rnd() - 0.5) * 0.6, 0, z + (rnd() - 0.5) * 0.6], size: [w, w * 0.6, w * 0.9], color: shade(0x7b7690, 0.8 + rnd() * 0.4) });
    });
    root.add(boxMesh(chips));
    hangSpikes(stage, new THREE.MeshStandardMaterial({ color: 0xb49cff, emissive: 0x4c1d95, emissiveIntensity: 1.2, roughness: 0.3, flatShading: true }), 0.75, 2.2);

    const float = shards(stage);
    const dust = air(stage, { shape: new THREE.OctahedronGeometry(0.05), colors: [0xffffff, 0xd6c4ff, 0xa9dcff], count: 60, rise: 0.14, sway: 0.8 }, (o, s, t) =>
      o.scale.setScalar(Math.max(0, Math.sin(t * 0.0016 + s.phase * 4)) ** 0.7)
    );
    return (f) => {
      float(f);
      dust(f);
    };
  },
});
