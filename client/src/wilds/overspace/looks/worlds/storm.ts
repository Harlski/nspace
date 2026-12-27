/** Zone 6. Stormcrown: bare slate in the rain. Lightning far off, and spires that hum when you come near. */
import * as THREE from "three";
import { makeWallDecor, nodeParts } from "../../../scene.js";
import { boxMesh, clamp01, dice, inView, shade, softSprite, type Box } from "../../kit.js";
import { viewSize } from "../../view.js";
import { air, alongEdge, lightUp, rustle, strew, worldLook, type Mover, type Stage } from "./base.js";

/** Rain falls across the picture, not straight down. */
const SLANT = -0.34;
const FLASH_MS = 520;
/** A rest between two bolts: a flash now and then, never a flicker. */
const REST_MS = [4200, 5200] as const;

/** A jagged line from the clouds down, with a branch or two. */
function bolt(seed: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const rnd = dice(seed);
  const position: number[] = [];
  const line = (x: number, y: number, to: number, wide: number, branches: boolean): void => {
    while (y > to) {
      const [nx, ny] = [x + (rnd() - 0.5) * 1.5, y - 0.6 - rnd() * 0.7];
      const w = wide * clamp01((y - to) / 5 + 0.25);
      position.push(x - w, y, 0, x + w, y, 0, nx - w, ny, 0, x + w, y, 0, nx + w, ny, 0, nx - w, ny, 0);
      if (branches && rnd() < 0.28) line(nx, ny, ny - 2.4, wide * 0.5, false);
      [x, y] = [nx, ny];
    }
  };
  line(0, 0, -9.5, 0.075, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.visible = false;
  return mesh;
}

function lightning({ root, rnd, calm }: Stage): Mover {
  // With reduced motion the sky stays quiet.
  if (calm) return () => {};
  const bolts = [3, 17, 29].map(bolt);
  const glow = softSprite(0xcfd6ff, 20, 17, 0);
  root.add(...bolts, glow);
  let next: number | null = null;
  // Beside the island, as far out as the window is wide.
  let now = { mesh: bolts[0]!, side: -0.6, up: 8 };
  return ({ nowMs, camera }) => {
    const { halfW } = viewSize(camera);
    next ??= nowMs + 1500;
    if (nowMs > next + FLASH_MS) next = nowMs + REST_MS[0] + rnd() * REST_MS[1];
    const k = (nowMs - next) / FLASH_MS;
    if (k < 0) {
      if (now.mesh.visible) {
        now.mesh.visible = glow.visible = false;
        now = { mesh: bolts[Math.floor(rnd() * bolts.length)]!, side: (rnd() < 0.5 ? -1 : 1) * (0.42 + rnd() * 0.4), up: 7 + rnd() * 2 };
      }
      return;
    }
    now.mesh.visible = glow.visible = true;
    now.mesh.position.copy(inView(now.side * halfW, now.up, 21));
    now.mesh.quaternion.copy(camera.quaternion);
    now.mesh.material.opacity = (1 - k) ** 1.5;
    glow.position.copy(inView(now.side * halfW, now.up - 3, 48));
    glow.material.opacity = 0.62 * (1 - k) ** 2;
  };
}

export const storm = worldLook({
  zone: 6,
  sky: { top: 0x0e1326, bottom: 0x5a6590 },
  ceiling: "#c9d2f5",
  portal: { wall: "#fffbe6", light: "#ffd02e" },
  clouds: { top: 0x6d7799, shade: 0x343c5c, wind: 3.2 },
  streak: 0xdfe6ff,
  halo: 0x9fb0f0,
  light: 0xf0f3ff,
  stream: { color: 0x2c3a66, bright: 0xb9c8ff, speed: 1.9 },
  props() {
    const [back, right] = [makeWallDecor("crystal", 5, -7)!, makeWallDecor("rock", 6, 4)!];
    const [left, middle] = [nodeParts("tree").full, nodeParts("ironVein").full];
    return {
      back: { body: back, scale: 2, glow: 0x7f8cff, react: lightUp(back, 1, 4) },
      right: { body: right, scale: 1.7 },
      // The wind never lets go of it.
      left: { body: left, scale: 1.25, react: rustle(left, 3.4) },
      middle: { body: middle, scale: 1.15 },
    };
  },
  dress(stage) {
    const { root, rnd } = stage;
    const wet: Box[] = [];
    strew(rnd, 0.22, (x, z) => {
      const [w, d, px, pz] = [0.35 + rnd() * 0.4, 0.3 + rnd() * 0.35, x + (rnd() - 0.5) * 0.3, z + (rnd() - 0.5) * 0.3];
      wet.push({ at: [px, 0.012, pz], size: [w, 0.012, d], color: 0x6b78a0 }, { at: [px + 0.03, 0.02, pz + 0.02], size: [w * 0.45, 0.008, 0.035], color: 0xc3cff5 });
    });
    strew(rnd, 0.42, (x, z) => {
      const w = 0.12 + rnd() * 0.2;
      wet.push({ at: [x + (rnd() - 0.5) * 0.7, 0, z + (rnd() - 0.5) * 0.7], size: [w, w * 0.55, w * 0.8], color: shade(0x4d5569, 0.8 + rnd() * 0.5) });
    });
    // Water runs off all round.
    alongEdge(rnd, 0.3, (x, z) => {
      const long = 0.5 + rnd() * 1.5;
      wet.push({ at: [x, -0.02 - long, z], size: [0.045, long, 0.045], color: shade(0x9fb0e6, 0.8 + rnd() * 0.3) });
    });
    root.add(boxMesh(wet));

    const flash = lightning(stage);
    const way = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), inView(SLANT, -1, 0).normalize());
    const rain = air(stage, { shape: new THREE.BoxGeometry(0.022, 0.6, 0.022), colors: [0xb4c2f0, 0x8d9cd0], count: 170, rise: -11, blow: 11 * SLANT }, (o) => o.quaternion.copy(way));
    return (f) => {
      flash(f);
      rain(f);
    };
  },
});
