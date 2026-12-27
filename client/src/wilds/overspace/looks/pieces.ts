/**
 * 3. Pieces: you, in bits, among the stars. They come together around the portal as you walk up to
 * it, and drift apart again if you walk away.
 */
import * as THREE from "three";
import { clamp01, dice, inView, lerp, nearness, shade, smooth, tileDice } from "../kit.js";
import { onIsland, PORTAL, RIM, SCENERY } from "../layout.js";
import type { OverspaceLook } from "./types.js";

/** Half the width of the whole picture, in tiles. */
const SIZE = 2.7;
/** Where it comes together, on screen: around the portal, over the head of whoever stands under it. */
const HOME = { right: 2.12, up: 1.76, depth: -6 };

type Triangle = readonly [THREE.Vector2, THREE.Vector2, THREE.Vector2];

/** A square cut into triangles, corners at -1..1. */
function cut(): Triangle[] {
  const out: Triangle[] = [];
  const n = 4;
  const at = (i: number, j: number) => new THREE.Vector2((i / n) * 2 - 1, (j / n) * 2 - 1);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      // The slant alternates, so the pieces do not all look alike.
      if ((i + j) % 2 === 0) out.push([at(i, j), at(i + 1, j), at(i + 1, j + 1)], [at(i, j), at(i + 1, j + 1), at(i, j + 1)]);
      else out.push([at(i, j), at(i + 1, j), at(i, j + 1)], [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    }
  }
  return out;
}

export const pieces: OverspaceLook = {
  sky: { top: 0x04050f, bottom: 0x33206f, stars: 1 },
  ceiling: "#c9c2ff",
  portal: { wall: "#dfe7ff", light: "#21d4c5" },
  flight: { cloud: 0x4a3f94, cloudShade: 0x2a2266, streak: 0xcfd6ff },
  fall: { light: 0xe6e4ff, halo: 0x7a6bff },
  floor(x, z) {
    const edge = !onIsland(x + 1, z) || !onIsland(x - 1, z) || !onIsland(x, z + 1) || !onIsland(x, z - 1);
    return edge ? 0x5560cf : shade(0x343c86, 0.8 + tileDice(x, z) * 0.35);
  },
  build(ctx) {
    const root = new THREE.Group();
    const rnd = dice(5);

    const crystal = new THREE.MeshStandardMaterial({ color: 0x5a4fd0, emissive: 0x2b2590, emissiveIntensity: 0.9, roughness: 0.35, flatShading: true });
    const spike = new THREE.ConeGeometry(0.6, 1, 4);
    const spikes = new THREE.InstancedMesh(spike, crystal, RIM.length);
    const o = new THREE.Object3D();
    RIM.forEach(({ x, z }, i) => {
      const long = 0.8 + rnd() * 2.4;
      o.position.set(x * 0.97, -0.5 - long / 2, z * 0.97);
      o.rotation.set(Math.PI, rnd() * 3, 0);
      o.scale.set(0.8 + rnd() * 0.5, long, 0.8 + rnd() * 0.5);
      o.updateMatrix();
      spikes.setMatrixAt(i, o.matrix);
    });
    root.add(spikes);

    const face = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, depthWrite: false, visible: false });
    void ctx.face.then((map) => {
      if (!map) return;
      face.map = map;
      face.visible = true;
      face.needsUpdate = true;
    });
    const shards = cut().map((tri) => {
      const mid = new THREE.Vector2().add(tri[0]).add(tri[1]).add(tri[2]).divideScalar(3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(tri.flatMap((p) => [(p.x - mid.x) * SIZE, (p.y - mid.y) * SIZE, 0]), 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(tri.flatMap((p) => [(p.x + 1) / 2, (p.y + 1) / 2]), 2));
      const mesh = new THREE.Mesh(geo, face);
      mesh.renderOrder = 0.5;
      root.add(mesh);
      const angle = rnd() * Math.PI * 2;
      const away = 7 + rnd() * 8;
      return {
        mesh,
        home: mid.multiplyScalar(SIZE),
        // Around the island rather than over it.
        far: { right: Math.cos(angle) * away, up: Math.sin(angle) * away * 0.62, depth: 8 + rnd() * 12 },
        axis: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
        turn: 0.7 + rnd() * 2.4,
        phase: rnd() * 6.3,
        wait: rnd() * 0.45,
      };
    });

    const stones = SCENERY.map((tile) => {
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42),
        new THREE.MeshStandardMaterial({ color: 0x8f86ff, emissive: 0x6f63ff, emissiveIntensity: 0.5, roughness: 0.25, flatShading: true })
      );
      mesh.scale.y = 1.6;
      root.add(mesh);
      return { mesh, tile };
    });

    let whole = 0;
    const spin = new THREE.Quaternion();
    return {
      root,
      update({ nowMs, dtSec, camera, self, climb }) {
        const pace = ctx.calm ? 0.3 : 1;
        const near = self ? clamp01(1 - (Math.hypot(self.x - PORTAL.x, self.z - PORTAL.z) - 1.2) / 5) : 0;
        whole += (near - whole) * Math.min(1, dtSec * 2.2);
        for (const s of shards) {
          const t = smooth((whole * 1.45 - s.wait) / 1);
          const drift = nowMs * 0.00035 * pace + s.phase;
          s.mesh.position.copy(
            inView(
              lerp(s.far.right + Math.sin(drift) * 1.2, HOME.right + s.home.x, t),
              lerp(s.far.up + Math.cos(drift * 1.3) * 0.9, HOME.up + s.home.y, t),
              lerp(s.far.depth, HOME.depth, t)
            )
          );
          s.mesh.quaternion.copy(camera.quaternion);
          spin.setFromAxisAngle(s.axis, (1 - t) * (s.turn + Math.sin(drift * 1.7) * 0.6));
          s.mesh.quaternion.multiply(spin);
          s.mesh.scale.setScalar(lerp(0.8, 1, t));
        }
        face.opacity = clamp01(1 - climb / 14);
        for (const s of stones) {
          const n = nearness(self, s.tile, 2);
          s.mesh.position.set(s.tile.x, 0.8 + 0.25 * n + 0.08 * Math.sin(nowMs * 0.0015 * pace + s.tile.z), s.tile.z);
          s.mesh.rotation.y = nowMs * 0.0006 * pace + s.tile.x;
          s.mesh.material.emissiveIntensity = 0.45 + 1.1 * n;
        }
      },
    };
  },
};
