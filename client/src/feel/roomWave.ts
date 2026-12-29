import * as THREE from "three";
import type { Game } from "../game/Game.js";

const REACH = 5;
const WAVE_MS = 1000;
const LIGHT = 0.36;
/** Blocks give way by this much, as they do when a room grows in. */
const SINK = 0.05;
/** Just over the floor, under the markers of the pointer. */
const FLOOR_Y = 0.0125;
/** Pale on purpose: gold light is only for gold. */
const PALE = new THREE.Color(0xa9bcff);
const MOST_TILES = (2 * REACH + 2) ** 2;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** How far a tile is lit, 0..1, `ms` after the start and `far` tiles from the middle. */
export function waveAt(far: number, ms: number): number {
  const k = clamp01(ms / WAVE_MS);
  const front = (1 - (1 - k) ** 3) * REACH;
  return Math.max(0, 1 - Math.abs(far - front) / 1.1) * (1 - k) ** 1.2;
}

/** The room answers: one ring of light runs out over the bare floor. One draw call. */
export class RoomWave {
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly c = new THREE.Color();
  private wave: { fromMs: number; tiles: [x: number, z: number, far: number][]; blocks: [key: string, far: number][] } | null = null;

  constructor(private readonly game: Game) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      MOST_TILES
    );
    this.mesh.setColorAt(0, this.c.setRGB(0, 0, 0));
    this.mesh.name = "room-wave";
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.userData["skipBlockPickAndBounds"] = true;
  }

  start(x: number, z: number): void {
    this.clear();
    const tiles: [number, number, number][] = [];
    const blocks: [string, number][] = [];
    for (let tx = Math.ceil(x - REACH); tx <= x + REACH; tx++) {
      for (let tz = Math.ceil(z - REACH); tz <= z + REACH; tz++) {
        const far = Math.hypot(tx - x, tz - z);
        if (far > REACH) continue;
        if (this.game.isBareFloor(tx, tz)) tiles.push([tx, tz, far]);
        for (let y = 0; y < 3; y++) if (this.game.getPlacedAt(tx, tz, y)) blocks.push([`${tx},${tz},${y}`, far]);
      }
    }
    this.wave = { fromMs: performance.now(), tiles, blocks };
    this.game.overlayView().scene.add(this.mesh);
    this.game.requestRenderFor(250);
  }

  /** @returns true while it runs. */
  update(nowMs: number): boolean {
    const w = this.wave;
    if (!w) return false;
    const ms = nowMs - w.fromMs;
    if (ms >= WAVE_MS) {
      this.clear();
      return true;
    }
    const size = this.game.getFloorTileQuadSize();
    let n = 0;
    for (const [x, z, far] of w.tiles) {
      const lit = waveAt(far, ms) * LIGHT;
      if (lit < 0.004) continue;
      this.mesh.setMatrixAt(n, this.m.makeScale(size, 1, size).setPosition(x, FLOOR_Y, z));
      this.mesh.setColorAt(n++, this.c.copy(PALE).multiplyScalar(lit));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    for (const [key, far] of w.blocks) {
      const v = waveAt(far, ms);
      this.game.poseBlock(key, v > 0.01 ? { lift: -v * SINK } : null);
    }
    return true;
  }

  clear(): void {
    for (const [key] of this.wave?.blocks ?? []) this.game.poseBlock(key, null);
    this.wave = null;
    this.mesh.removeFromParent();
  }

  dispose(): void {
    this.clear();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
