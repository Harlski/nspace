/** Zone 4. Ember Ridge: burnt rock with fire in its cracks. Lava runs over the edge, embers rise. */
import * as THREE from "three";
import { makeWallDecor, nodeParts } from "../../../scene.js";
import { boxMesh, glowDisc, shade, type Box } from "../../kit.js";
import { SCENERY } from "../../layout.js";
import { air, alongEdge, lightUp, strew, worldLook } from "./base.js";

const LAVA = 0xe2521c;

export const ember = worldLook({
  zone: 4,
  sky: { top: 0x1c0d10, bottom: 0xd9531e },
  ceiling: "#ffc08a",
  portal: { wall: "#e8f8ff", light: "#35b8ff" },
  clouds: { top: 0x7a4236, shade: 0x3a2023, wind: 1.3 },
  streak: 0xffd08a,
  halo: 0xff8a3a,
  light: 0xffeadb,
  stream: { color: LAVA, bright: 0xffd76a, speed: 0.6 },
  props() {
    const [back, left] = [makeWallDecor("rock", 5, -7)!, makeWallDecor("rock", 6, 4)!];
    const [right, middle] = [nodeParts("obsidianRock").full, nodeParts("obsidianRock").full];
    // Warm to the touch: the ore turns from violet to fire.
    for (const o of [right, middle]) {
      o.traverse((m: THREE.Object3D) => {
        const mat = (m as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (mat?.emissive && mat.emissive.getHex() !== 0) mat.emissive.setHex(0xa8300a);
      });
    }
    return {
      back: { body: back, scale: 1.7, glow: LAVA },
      right: { body: right, scale: 1.6, glow: LAVA, react: lightUp(right, 0.7, 3) },
      left: { body: left, scale: 1.4, glow: LAVA },
      middle: { body: middle, scale: 1.2, glow: LAVA, react: lightUp(middle, 0.7, 3) },
    };
  },
  dress(stage) {
    const { root, rnd } = stage;
    const cracks: Box[] = [];
    // A crack wanders over a tile or two, wide in the middle.
    strew(rnd, 0.3, (x, z) => {
      let [cx, cz] = [x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.5];
      const n = 3 + Math.floor(rnd() * 3);
      let along = rnd() < 0.5;
      for (let i = 0; i < n; i++) {
        const long = 0.16 + rnd() * 0.22;
        const wide = 0.035 + 0.035 * Math.sin(((i + 0.5) / n) * Math.PI);
        const dir = rnd() < 0.8 ? 1 : -1;
        const size: Box["size"] = along ? [long, 0.01, wide] : [wide, 0.01, long];
        const [mx, mz] = along ? [cx + (dir * long) / 2, cz] : [cx, cz + (dir * long) / 2];
        cracks.push({ at: [mx, 0.016, mz], size, color: rnd() < 0.4 ? 0xffc24a : 0xff7426 });
        if (along) cx += dir * long;
        else cz += dir * long;
        along = !along;
      }
    });
    // It shows in the broken edge too, and drips from it.
    alongEdge(rnd, 0.4, (x, z) => {
      const long = 0.2 + rnd() ** 2 * 1.3;
      cracks.push({ at: [x, -0.5 - long, z], size: [0.07, long, 0.07], color: rnd() < 0.35 ? 0xffb340 : 0xff6a1f });
    });
    const fire = boxMesh(cracks);
    root.add(fire);

    const cinders: Box[] = [];
    strew(rnd, 0.45, (x, z) => {
      const w = 0.1 + rnd() * 0.18;
      cinders.push({ at: [x + (rnd() - 0.5) * 0.7, 0, z + (rnd() - 0.5) * 0.7], size: [w, w * 0.6, w * 0.85], color: shade(0x3b302e, 0.7 + rnd() * 0.7) });
    });
    root.add(boxMesh(cinders));

    const spring = SCENERY[2]!;
    const heat = glowDisc(0xff6a1f, 2.4, 0.9);
    heat.position.set(spring.x, 0.04, spring.z);
    root.add(heat);

    const embers = air(stage, { shape: new THREE.BoxGeometry(0.075, 0.075, 0.075), colors: [0xffb24a, 0xff7a2f, 0xffe39a], count: 90, rise: 1, sway: 0.6 }, (o, s, t) => {
      o.rotation.set(t * 0.002 + s.phase, s.phase, 0);
      o.scale.setScalar(0.55 + 0.45 * Math.sin(t * 0.006 + s.phase * 7));
    });
    return (f) => {
      const breath = 0.5 + 0.5 * Math.sin(f.t * 0.0014);
      fire.material.color.setScalar(0.68 + 0.32 * breath);
      heat.material.color.setScalar(0.7 + 0.3 * breath);
      embers(f);
    };
  },
});
