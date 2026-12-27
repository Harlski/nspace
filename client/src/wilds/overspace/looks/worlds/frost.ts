/** Zone 5. Frostfell: snow, ice that hangs from the edge, a frozen fall, and northern lights above. */
import * as THREE from "three";
import { makeWallDecor, nodeParts } from "../../../scene.js";
import { boxMesh, clamp01, inView, shade, type Box } from "../../kit.js";
import { air, alongEdge, hangSpikes, lightUp, rustle, strew, worldLook, type Mover, type Stage } from "./base.js";

const SNOW = 0xf6fbff;

/** The tree of the zones, snowed in. */
function snowTree(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(nodeParts("tree").full);
  const snow = new THREE.MeshStandardMaterial({ color: SNOW, emissive: 0x7f93a6, roughness: 0.9, flatShading: true });
  for (const [r, h, y] of [[0.36, 0.42, 0.99], [0.25, 0.42, 1.44]] as const) {
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), snow);
    cap.position.y = y;
    g.add(cap);
  }
  return g;
}

/** Curtains of light that wave across the sky. */
function aurora({ root }: Stage): Mover {
  const [w, cols] = [40, 56];
  const bands = [
    { color: 0x46ff9e, up: 6.4, high: 5.2, depth: 52, phase: 0, strong: 0.4 },
    { color: 0x7a8cff, up: 4.4, high: 4.2, depth: 56, phase: 2.1, strong: 0.3 },
  ].map((b) => {
    const geo = new THREE.PlaneGeometry(w, b.high, cols, 4);
    const pos = geo.getAttribute("position");
    const rest = new Float32Array(pos.array);
    const color = new Float32Array(pos.count * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    root.add(mesh);
    return { ...b, mesh, pos, rest, color, rgb: new THREE.Color(b.color) };
  });
  const lit = new THREE.Color();
  return ({ t, camera }) => {
    for (const b of bands) {
      b.mesh.position.copy(inView(0, b.up, b.depth));
      b.mesh.quaternion.copy(camera.quaternion);
      for (let i = 0; i < b.pos.count; i++) {
        const [x, y] = [b.rest[i * 3]!, b.rest[i * 3 + 1]!];
        const k = x * 0.32 + b.phase;
        b.pos.setY(i, y + 1.1 * Math.sin(k + t * 0.00022) + 0.45 * Math.sin(k * 2.7 - t * 0.00035));
        // Bright at the lower hem, gone at the top; folds run through it.
        const high = clamp01(y / b.high + 0.5);
        const hem = Math.min(1, high * 5) * (1 - high) ** 1.4;
        const folds = 0.55 + 0.45 * Math.sin(k * 3.4 + t * 0.0006) * Math.sin(k * 1.3 - t * 0.0002);
        const sides = clamp01((1 - Math.abs(x) / (w / 2)) * 3);
        lit.copy(b.rgb).multiplyScalar(hem * folds * sides * b.strong).toArray(b.color, i * 3);
      }
      b.pos.needsUpdate = true;
      b.mesh.geometry.getAttribute("color").needsUpdate = true;
    }
  };
}

export const frost = worldLook({
  zone: 5,
  sky: { top: 0x173264, bottom: 0xa8d5ee, stars: 0.2 },
  ceiling: "#eef8ff",
  portal: { wall: "#fff3ea", light: "#ff5a2e" },
  clouds: { top: 0xf2f9ff, shade: 0x9dbfdc },
  streak: 0xffffff,
  halo: 0xe6f6ff,
  stream: { color: 0x9cd0ea, bright: 0xffffff, speed: 0 },
  props() {
    const [back, left] = [snowTree(), snowTree()];
    const right = makeWallDecor("ice", 9, -6)!;
    const stone = new THREE.Group();
    stone.add(nodeParts("rock").full);
    stone.add(boxMesh([{ at: [0, 0.42, 0], size: [0.52, 0.13, 0.46], color: SNOW }, { at: [0.04, 0.55, -0.03], size: [0.32, 0.07, 0.28], color: 0xffffff }, { at: [0.3, 0, 0.26], size: [0.34, 0.12, 0.26], color: SNOW }]));
    return {
      back: { body: back, scale: 1.5, react: rustle(back) },
      right: { body: right, scale: 1.9, glow: 0x123a55, react: lightUp(right, 2.2, 5) },
      left: { body: left, scale: 1.3, react: rustle(left) },
      middle: { body: stone, scale: 1.1 },
    };
  },
  dress(stage) {
    const { root, rnd } = stage;
    const drifts: Box[] = [];
    strew(rnd, 0.34, (x, z) => {
      const [dx, dz, w] = [x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.5, 0.3 + rnd() * 0.35];
      drifts.push({ at: [dx, 0, dz], size: [w, 0.06, w * 0.75], color: 0xe9f3fa }, { at: [dx - 0.03, 0.06, dz - 0.02], size: [w * 0.6, 0.05, w * 0.45], color: 0xffffff });
    });
    strew(rnd, 0.16, (x, z) => {
      const [mx, mz] = [x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.5];
      for (let i = 0; i < 3; i++) drifts.push({ at: [mx + (rnd() - 0.5) * 0.24, 0, mz + (rnd() - 0.5) * 0.24], size: [0.07, 0.1 + rnd() * 0.2, 0.07], color: shade(0x9ad8f5, 0.9 + rnd() * 0.2) });
    });
    // A lip of snow along the edge.
    alongEdge(rnd, 0.85, (x, z) => drifts.push({ at: [x, -0.16 - rnd() * 0.16, z], size: [0.42, 0.2, 0.42], color: shade(SNOW, 0.96 + rnd() * 0.04) }));
    root.add(boxMesh(drifts));
    hangSpikes(stage, new THREE.MeshStandardMaterial({ color: 0xd8f1ff, emissive: 0x2a6f9e, emissiveIntensity: 0.7, roughness: 0.2, flatShading: true }), 0.95, 2);

    const lights = aurora(stage);
    const snow = air(stage, { shape: new THREE.OctahedronGeometry(0.055), colors: [0xffffff, 0xe4f3ff], count: 150, rise: -0.85, blow: -0.35, sway: 0.5 });
    return (f) => {
      lights(f);
      snow(f);
    };
  },
});
