import * as THREE from "three";
import type { Game } from "../game/Game.js";
import type { GameSound } from "../sound/index.js";
import { BEAT_MS } from "../sound/rules.js";
import { HIT_MS, type Bodies, type Toward } from "./bodies.js";

export type Claim = {
  x: number;
  z: number;
  y: number;
  /** Time passed, 0..1; below 0 while the server has not agreed yet. */
  frac: number;
  holdMs: number;
};

/** The last knock stays clear of the server's answer. */
const CLEAR_MS = 180;
/** Knocks after the bar is full, while the server decides. */
const MORE_KNOCKS = 8;
const DENT_MS = 120;
const CHIPS_EACH = 3;
const CHIPS = 24;
const CHIP_MS = 700;
/** The hexagons of a payout fly to the player: the name comes back when they are in. */
const NAME_BACK_MS = 1300;

/** How many knocks fit into the time a block takes, one per beat of the music. */
export function knocksIn(holdMs: number): number {
  return Math.max(1, Math.floor((holdMs - CLEAR_MS - HIT_MS) / BEAT_MS) + 1);
}

/** Which of the five pictures of cracks shows after the nth knock (from 0). */
export function crackStage(n: number, knocks: number): number {
  return Math.min(4, Math.round((n / Math.max(1, knocks - 1)) * 4));
}

let crackTextures: THREE.CanvasTexture[] | null = null;
/** Five pictures, each with a few cracks more; the same on every block. */
function cracks(): THREE.CanvasTexture[] {
  if (crackTextures) return crackTextures;
  let seed = 7;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const lines = Array.from({ length: 10 }, (_, i) => {
    let a = i * 2.4 + rnd();
    let p: [number, number] = [64 + rnd() * 26, 64 + rnd() * 26];
    const line = [p];
    for (let j = 0; j < 3 + (i % 3); j++) {
      a += rnd() * 1.4;
      const far = 13 + 16 * (rnd() + 0.5);
      line.push((p = [p[0] + Math.cos(a) * far, p[1] + Math.sin(a) * far]));
    }
    return line;
  });
  crackTextures = [2, 4, 6, 8, 10].map((n) => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.lineJoin = g.lineCap = "round";
    for (const line of lines.slice(0, n)) {
      // A light edge beside each dark line, so it reads as a cut.
      for (const [dx, color, width] of [
        [1.6, "rgba(255,236,170,0.75)", 3],
        [0, "rgba(94,58,0,0.95)", 4],
      ] as const) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        line.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dx) : g.moveTo(x + dx, y + dx)));
        g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    return t;
  });
  return crackTextures;
}

/** Round shapes wrap a picture once around all their sides; the cracks belong on each one. */
export function crackGeometry(block: THREE.BufferGeometry): THREE.BufferGeometry {
  const own = block.clone();
  const uv = own.attributes["uv"]!;
  let sides = 1;
  let count = uv.count;
  if (block instanceof THREE.SphereGeometry) sides = 2;
  else if (block instanceof THREE.CylinderGeometry) {
    const { radialSegments, heightSegments } = block.parameters;
    sides = radialSegments;
    // The caps come after the sides and have the whole picture already.
    count = (radialSegments + 1) * (heightSegments + 1);
  }
  for (let i = 0; i < count; i++) uv.setX(i, uv.getX(i) * sides);
  return own;
}

type Work = {
  claim: Claim;
  key: string;
  beganMs: number | null;
  knocks: number;
  done: number;
  /** Knocks on their way to the block. */
  coming: { atMs: number; n: number }[];
  hitMs: number;
  crack: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null;
};
type Chip = { fromMs: number; at: THREE.Vector3; v: THREE.Vector3; size: number };

/**
 * The seconds at a gold block: your hexagon knocks on it and it cracks. This shows the time that
 * has really passed and nothing else. The amount is drawn on the server at the end, so nothing here
 * builds up to it: every knock is like the one before, and they go on until the server answers.
 */
export class Mining {
  private work: Work | null = null;
  private nameBackMs = 0;
  private readonly chips: Chip[] = [];
  private readonly chipMesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();

  constructor(
    private readonly game: Game,
    private readonly bodies: Bodies,
    private readonly sound: Pick<GameSound, "goldKnock">,
    private readonly me: () => string,
    private readonly still: () => boolean
  ) {
    this.chipMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0xffc107, emissive: 0xffc107, emissiveIntensity: 0.3, roughness: 0.65 }),
      CHIPS
    );
    this.chipMesh.frustumCulled = false;
    this.chipMesh.raycast = () => {};
    this.chipMesh.userData["skipBlockPickAndBounds"] = true;
  }

  get busy(): boolean {
    return this.work !== null;
  }

  /** Every frame while the player stands at the block and claims it. */
  progress(claim: Claim): void {
    const key = `${claim.x},${claim.z},${claim.y}`;
    if (this.work?.key !== key) this.stop();
    if (!this.work) {
      this.work = { claim, key, beganMs: null, knocks: 0, done: 0, coming: [], hitMs: 0, crack: null };
      // The player's own name would lie right over the block.
      this.game.setHideSelfNameTag(true);
      this.game.requestRenderFor(250);
    }
    const w = this.work;
    w.claim = claim;
    if (!this.still()) this.bodies.bend(this.me(), this.toward(claim));
    if (claim.frac < 0 || w.beganMs !== null) return;
    w.beganMs = performance.now() - claim.frac * claim.holdMs;
    w.knocks = knocksIn(claim.holdMs);
  }

  /** @param paid the server has paid for this block. */
  stop(paid = false): void {
    const w = this.work;
    if (!w) return;
    this.work = null;
    if (paid) this.nameBackMs = performance.now() + NAME_BACK_MS;
    else this.game.setHideSelfNameTag(false);
    this.bodies.bend(this.me(), null);
    w.crack?.removeFromParent();
    w.crack?.geometry.dispose();
    w.crack?.material.dispose();
    this.game.poseBlock(w.key, null);
  }

  /** @returns true while something moves. */
  update(nowMs: number): boolean {
    const w = this.work;
    if (this.nameBackMs && nowMs > this.nameBackMs) {
      this.nameBackMs = 0;
      if (!w) this.game.setHideSelfNameTag(false);
    }
    if (w && w.beganMs !== null) {
      while (w.done < w.knocks + MORE_KNOCKS && nowMs >= w.beganMs + w.done * BEAT_MS) this.knock(w, nowMs);
      while (w.coming.length && nowMs >= w.coming[0]!.atMs) this.hit(w, w.coming.shift()!.n, nowMs);
      if (w.hitMs && !this.still()) {
        const k = 1 - (nowMs - w.hitMs) / DENT_MS;
        this.game.poseBlock(w.key, k > 0 ? { tall: 1 - 0.06 * k, wide: 1 + 0.03 * k } : null);
        if (k <= 0) w.hitMs = 0;
      }
    }
    this.drawChips(nowMs);
    return w !== null || this.chips.length > 0 || this.nameBackMs > 0;
  }

  clear(): void {
    this.stop();
    if (this.nameBackMs) this.game.setHideSelfNameTag(false);
    this.nameBackMs = 0;
    this.chips.length = 0;
    this.chipMesh.removeFromParent();
  }

  dispose(): void {
    this.clear();
    this.chipMesh.geometry.dispose();
    (this.chipMesh.material as THREE.Material).dispose();
    this.chipMesh.dispose();
  }

  private knock(w: Work, nowMs: number): void {
    const n = w.done++;
    const to = this.toward(w.claim);
    if (to && !this.still()) this.bodies.push(this.me(), to);
    this.sound.goldKnock(n === 0, HIT_MS);
    w.coming.push({ atMs: nowMs + HIT_MS, n });
  }

  private hit(w: Work, n: number, nowMs: number): void {
    w.hitMs = nowMs;
    this.crack(w, crackStage(n, w.knocks));
    if (!this.still()) this.breakOff(w, nowMs);
  }

  private toward(c: Claim): Toward | null {
    const p = this.game.getAvatarWorldPosition(this.me());
    if (!p) return null;
    const far = Math.hypot(c.x - p.x, c.z - p.z) || 1;
    return { dx: (c.x - p.x) / far, dz: (c.z - p.z) / far };
  }

  private crack(w: Work, stage: number): void {
    const block = this.game.ownBlockMesh(w.key)?.children.find((c): c is THREE.Mesh => c instanceof THREE.Mesh);
    if (!block?.geometry.attributes["uv"]) return;
    if (w.crack?.parent !== block) {
      w.crack?.removeFromParent();
      w.crack?.geometry.dispose();
      const geometry = crackGeometry(block.geometry);
      w.crack ??= new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
      );
      w.crack.geometry = geometry;
      w.crack.scale.setScalar(1.004);
      w.crack.renderOrder = 1;
      w.crack.raycast = () => {};
      w.crack.userData["skipBlockPickAndBounds"] = true;
      block.add(w.crack);
    }
    w.crack.material.map = cracks()[stage]!;
    w.crack.material.needsUpdate = true;
  }

  private breakOff(w: Work, nowMs: number): void {
    const to = this.toward(w.claim);
    if (!to) return;
    const c = this.game.placedBlockCenter(w.claim.x, w.claim.z, w.claim.y);
    for (let i = 0; i < CHIPS_EACH; i++) {
      // Off to the sides of the one who knocks, so the face stays free.
      const side = (i % 2 ? 1 : -1) * (0.7 + Math.random() * 0.7);
      this.chips.push({
        fromMs: nowMs,
        at: new THREE.Vector3(c.x - to.dx * 0.42, c.y + 0.15, c.z - to.dz * 0.42),
        v: new THREE.Vector3(to.dz * side - to.dx * 0.5, 1.5 + Math.random() * 0.8, -to.dx * side - to.dz * 0.5),
        size: 0.05 + Math.random() * 0.045,
      });
    }
    this.chips.splice(0, Math.max(0, this.chips.length - CHIPS));
  }

  private drawChips(nowMs: number): void {
    while (this.chips.length && nowMs - this.chips[0]!.fromMs > CHIP_MS) this.chips.shift();
    if (!this.chips.length) {
      this.chipMesh.removeFromParent();
      return;
    }
    if (!this.chipMesh.parent) this.game.overlayView().scene.add(this.chipMesh);
    this.chips.forEach((c, i) => {
      const t = (nowMs - c.fromMs) / 1000;
      const s = c.size * Math.min(1, (CHIP_MS / 1000 - t) / 0.3);
      this.m.makeRotationFromEuler(new THREE.Euler(t * 8, t * 6, 0)).scale(new THREE.Vector3(s, s, s));
      this.m.setPosition(c.at.x + c.v.x * t, Math.max(0.03, c.at.y + c.v.y * t - 5.2 * t * t), c.at.z + c.v.z * t);
      this.chipMesh.setMatrixAt(i, this.m);
    });
    this.chipMesh.count = this.chips.length;
    this.chipMesh.instanceMatrix.needsUpdate = true;
  }
}
