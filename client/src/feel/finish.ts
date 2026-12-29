import * as THREE from "three";
import type { Game } from "../game/Game.js";

/** Fewer blocks than this are not a build yet. */
const FROM_BLOCKS = 8;
/** This long without building means: finished, or at least looking at it. */
const REST_MS = 10_000;
/** It stays special: at most this often. */
const AGAIN_MS = 600_000;
/** The light needs this long from the first block to the last, however many there are. */
const RUN_MS = 1500;
const BLOCK_MS = 620;
const AFTERGLOW_MS = 900;
const PALE = 0xcfd8ff;
/** Of a very large build, the last ones. Each is drawn on its own while it is lit. */
const MOST = 150;

type Lit = { object: THREE.Object3D; from: number; mats: THREE.MeshBasicMaterial[]; drop: () => void };

/**
 * Once you rest, one soft light runs over what you just built, in the order you placed it. Only you
 * see it, it is silent, and it asks for nothing.
 */
export class BuildLight {
  private readonly own = new Set<string>();
  private lastMs = 0;
  private litMs = -Infinity;
  /** Whether this rest has been looked at: the light comes when building stops, or not at all. */
  private rested = true;
  private run: { fromMs: number; lit: Lit[] } | null = null;

  constructor(private readonly game: Pick<Game, "copyOfBlock" | "overlayView">) {}

  /** The player's own block is in the world. */
  placed(key: string, nowMs: number): void {
    this.own.delete(key);
    this.own.add(key);
    this.building(nowMs);
  }

  removed(key: string, nowMs: number): void {
    if (this.own.delete(key)) this.building(nowMs);
  }

  private building(nowMs: number): void {
    this.lastMs = nowMs;
    this.rested = false;
    this.stop();
  }

  update(nowMs: number): boolean {
    if (this.run) return this.light(this.run, nowMs);
    if (this.rested || nowMs - this.lastMs < REST_MS) return false;
    this.rested = true;
    if (this.own.size < FROM_BLOCKS || nowMs - this.litMs < AGAIN_MS) return false;
    const keys = [...this.own].slice(-MOST);
    this.own.clear();
    const lit: Lit[] = [];
    keys.forEach((key, i) => {
      // Somebody may have taken it away since.
      const copy = this.game.copyOfBlock(key);
      if (!copy) return;
      const mats: THREE.MeshBasicMaterial[] = [];
      copy.object.scale.multiplyScalar(1.004);
      copy.object.visible = false;
      copy.object.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const own = o.material as THREE.Material | THREE.Material[];
        for (const m of Array.isArray(own) ? own : [own]) m.dispose();
        const mat = new THREE.MeshBasicMaterial({
          color: PALE,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        o.material = mat;
        o.renderOrder = 2;
        mats.push(mat);
      });
      this.game.overlayView().scene.add(copy.object);
      lit.push({ object: copy.object, from: (i / Math.max(1, keys.length - 1)) * RUN_MS, mats, drop: copy.drop });
    });
    if (!lit.length) return false;
    this.litMs = nowMs;
    this.run = { fromMs: nowMs, lit };
    return true;
  }

  private light(run: { fromMs: number; lit: Lit[] }, nowMs: number): boolean {
    const ms = nowMs - run.fromMs;
    const end = RUN_MS + BLOCK_MS;
    // When the light is through, all of it glows once together: this is one thing now.
    const g = (ms - end + 150) / AFTERGLOW_MS;
    const all = g <= 0 || g >= 1 ? 0 : Math.sin(g * Math.PI) ** 2 * 0.2;
    for (const l of run.lit) {
      const k = (ms - l.from) / BLOCK_MS;
      const pass = k <= 0 || k >= 1 ? 0 : k < 0.18 ? k / 0.18 : (1 - (k - 0.18) / 0.82) ** 2;
      const opacity = Math.max(pass * 0.4, all);
      l.object.visible = opacity > 0.002;
      for (const m of l.mats) m.opacity = opacity;
    }
    if (ms > end + AFTERGLOW_MS) this.stop();
    return true;
  }

  private stop(): void {
    this.run?.lit.forEach((l) => l.drop());
    this.run = null;
  }

  clear(): void {
    this.stop();
    this.own.clear();
    this.rested = true;
  }
}
