/** Zone 2. Mire: a sodden piece of bog in green mist. Little lights hang over it and lean toward you. */
import * as THREE from "three";
import { nodeParts } from "../../../scene.js";
import { boxMesh, inView, lerp, nearness, shade, softSprite, Swarm, type Box } from "../../kit.js";
import { air, alongEdge, rustle, strew, worldLook, type Mover, type Stage } from "./base.js";

const MOSS = 0x7f9440;
/** Of the wisps in the zone. */
const LIGHTS = [0xb6ff5a, 0x62e6ff, 0xc79bff] as const;

const reeds = (): THREE.Object3D => nodeParts("reedBed").full;

/** Not enemies here, only their light. */
function lights({ root, rnd }: Stage): Mover {
  const all = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 9) * Math.PI * 2;
    const color = LIGHTS[i % LIGHTS.length]!;
    const halo = softSprite(color, 1.5, 1.5, 0.5);
    root.add(halo);
    const far = 2.2 + rnd() * 3.4;
    return { x: Math.cos(angle) * far, z: Math.sin(angle) * far, y: 0.8 + rnd() * 0.9, phase: rnd() * 6.3, halo, color, lean: 0 };
  });
  const cores = new Swarm(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial(), all.length);
  all.forEach((l, i) => cores.mesh.setColorAt(i, new THREE.Color(l.color).lerp(new THREE.Color(0xffffff), 0.5)));
  root.add(cores.mesh);
  return ({ t, dt, self }) => {
    all.forEach((l, i) => {
      const k = t * 0.0006 + l.phase;
      l.lean += (nearness(self, l, 3) * 0.42 - l.lean) * Math.min(1, dt * 1.4);
      const x = lerp(l.x, self?.x ?? l.x, l.lean) + 0.5 * Math.sin(k);
      const z = lerp(l.z, self?.z ?? l.z, l.lean) + 0.5 * Math.cos(k * 1.3);
      const y = l.y + 0.18 * Math.sin(k * 2.6);
      l.halo.position.set(x, y, z);
      l.halo.material.opacity = 0.42 + 0.12 * Math.sin(k * 5) + 0.5 * l.lean;
      cores.put(i, (o) => {
        o.position.set(x, y, z);
        o.rotation.y = k * 2;
        o.scale.setScalar(1 + 0.12 * Math.sin(k * 5));
      });
    });
    cores.done();
  };
}

export const mire = worldLook({
  zone: 2,
  sky: { top: 0x2f4a3f, bottom: 0xc3bf76 },
  ceiling: "#dfe3ae",
  portal: { wall: "#f6ecff", light: "#d06bff" },
  clouds: { top: 0xa7ad6e, shade: 0x66774c, wind: 0.6 },
  streak: 0xe9efb4,
  halo: 0xe4e79a,
  stream: { color: 0x355e4f, bright: 0x9fcf9a, speed: 0.55 },
  props({ rnd }) {
    const [back, right, left] = [nodeParts("tree").full, reeds(), reeds()];
    const mound = new THREE.Group();
    mound.add(nodeParts("peatBank").full);
    // Toadstools that glow.
    const caps: Box[] = [];
    for (const [x, z, h] of [[0.12, 0.2, 0.2], [-0.22, 0.12, 0.14], [0.26, -0.08, 0.12], [-0.05, -0.16, 0.24]] as const) {
      caps.push(
        { at: [x, 0.14, z], size: [0.06, h, 0.06], color: 0xe8e2c4 },
        { at: [x, 0.14 + h, z], size: [0.2, 0.08, 0.2], color: shade(0x4fe0c0, 0.9 + rnd() * 0.2) },
        { at: [x, 0.22 + h, z], size: [0.12, 0.05, 0.12], color: 0xa5ffe6 }
      );
    }
    mound.add(boxMesh(caps));
    return {
      back: { body: back, scale: 1.45, react: rustle(back, 0.6) },
      right: { body: right, scale: 1.7, react: rustle(right, 1.2) },
      left: { body: left, scale: 1.9, react: rustle(left, 1.2) },
      middle: { body: mound, scale: 1.25, glow: 0x35d6b0 },
    };
  },
  dress(stage) {
    const { root, rnd } = stage;
    const bits: Box[] = [];
    // Standing water, with a lighter edge.
    strew(rnd, 0.24, (x, z) => {
      const [w, d] = [0.4 + rnd() * 0.4, 0.35 + rnd() * 0.35];
      const [px, pz] = [x + (rnd() - 0.5) * 0.25, z + (rnd() - 0.5) * 0.25];
      bits.push({ at: [px, 0.012, pz], size: [w, 0.012, d], color: 0x4d6a45 }, { at: [px, 0.02, pz], size: [w - 0.1, 0.012, d - 0.1], color: 0x2f5a4e });
      bits.push({ at: [px - w * 0.12, 0.03, pz + d * 0.1], size: [w * 0.3, 0.006, 0.03], color: 0x86b79a });
    });
    strew(rnd, 0.42, (x, z) => {
      for (let i = 0; i < 4; i++) {
        bits.push({ at: [x + (rnd() - 0.5) * 0.8, 0, z + (rnd() - 0.5) * 0.8], size: [0.05, 0.1 + rnd() * 0.26, 0.05], color: shade(MOSS, 0.75 + rnd() * 0.5) });
      }
    });
    // Roots and moss under the edge.
    alongEdge(rnd, 0.75, (x, z) => {
      const long = 0.4 + rnd() ** 2 * 1.7;
      bits.push({ at: [x, -0.2 - long, z], size: [0.09, long, 0.09], color: shade(rnd() < 0.5 ? MOSS : 0x5b4a2c, 0.6 + rnd() * 0.4) });
    });
    root.add(boxMesh(bits));

    const mist = Array.from({ length: 13 }, (_, i) => {
      const mesh = softSprite(0xc9cf8f, 8 + rnd() * 7, 2 + rnd() * 1.6, 0.42);
      root.add(mesh);
      return { mesh, right: -16 + i * 2.7, up: -8 + rnd() * 8, phase: rnd() * 6 };
    });
    const hover = lights(stage);
    const midges = air(stage, { shape: new THREE.BoxGeometry(0.045, 0.045, 0.045), colors: [0xe8f0a8, 0xcfd98a], count: 46, rise: 0.12, sway: 1.1 });
    return (f) => {
      for (const m of mist) m.mesh.position.copy(inView(m.right + 1.6 * Math.sin(f.t * 0.00018 + m.phase), m.up, 11));
      hover(f);
      midges(f);
    };
  },
});
