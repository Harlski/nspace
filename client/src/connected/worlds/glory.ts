/**
 * What a world does when somebody is better than ever, or the best of all: it throws its own things into the air.
 * They fly close to the camera, so they look the same however the end of a game is built. Each picture follows from
 * the time alone, so a recording can stand still in the middle of it.
 */
import * as THREE from "three";
import type { HallGameId } from "../hallTypes.js";
import type { Stage } from "./stage.js";
import { Many, chance, easeOut, light, part, softTexture, starShape } from "./things.js";

/** 1: their own best. 2: the first place. */
export type Honour = { level: 1 | 2; /** Since it began. */ ms: number };

/** In halves of the window, from its middle. `s`: size, 1 is as usual. */
type Spot = { x: number; y: number; s: number; turn: number };
type Kind = {
  shape(): THREE.BufferGeometry;
  colors: readonly number[];
  /** `i` of `n`, `wide`: how much wider than high the window is. */
  fly(i: number, ms: number, wide: number): Spot | null;
  /** So many for a first place. */
  n: number;
  size: number;
  glows?: true;
  /** Always seen from the front. */
  flat?: true;
};

const FOR_MS = 3400;

/** Thrown up from both lower corners, and down again. */
const thrown = (i: number, ms: number, wide: number): Spot | null => {
  const t = (ms - chance(i) * 420) / 1000;
  if (t < 0) return null;
  const side = i & 1 ? 1 : -1;
  const x = side * wide * 0.96 - side * t * (0.25 + chance(i + 40) * 0.95) * wide * 0.8;
  const y = -1.12 + t * (2.1 + chance(i + 80) * 1.5) - t * t * 1.45;
  return y < -1.25 ? null : { x, y, s: 1, turn: t * (3 + chance(i + 9) * 5) };
};
/** Down from above, some fast and some slow. */
const rains = (slow: number) => (i: number, ms: number, wide: number): Spot | null => {
  const t = (ms - chance(i) * 1300) / 1000;
  const y = 1.15 - t * (0.75 + chance(i + 20) * 0.7) * slow;
  return t < 0 || y < -1.2 ? null : { x: (chance(i + 60) * 2 - 1) * wide + Math.sin(t * 2.4 + i) * 0.05, y, s: 0.7 + chance(i + 5) * 0.6, turn: t * (1.5 + chance(i + 9) * 3) };
};
const rises = (i: number, ms: number, wide: number): Spot | null => {
  const t = (ms - chance(i) * 900) / 1000;
  if (t < 0) return null;
  const y = -1.15 + easeOut(part(t, 0, 3.4)) * (0.7 + chance(i + 20) * 1.7);
  return { x: (chance(i + 60) * 2 - 1) * wide + Math.sin(t * 1.3 + i) * 0.04, y, s: (0.6 + chance(i + 5) * 0.8) * (1 - part(ms, FOR_MS - 1100, FOR_MS)), turn: 0 };
};

/** A hat, as the crowd wears it. */
const hat = (): THREE.BufferGeometry => new THREE.LatheGeometry([[0, 0.42], [0.3, 0.42], [0.28, -0.1], [0.55, -0.12], [0.55, -0.2], [0, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 14);

const KINDS: Partial<Record<HallGameId, Kind>> = {
  // Lines of light, from all sides. This time none of them hurts.
  crossfire: {
    shape: () => new THREE.PlaneGeometry(1, 1), colors: [0xffd45e, 0x35d6ff, 0x9a86ff, 0xff63b5, 0xffffff, 0x5dea96], n: 26, size: 1, glows: true, flat: true,
    fly: (i, ms, wide) => {
      const p = part(ms, i * 62, i * 62 + 620);
      if (p <= 0 || p >= 1) return null;
      return { x: (chance(i + 3) * 1.8 - 0.9) * wide, y: chance(i + 33) * 1.8 - 0.9, s: Math.sin(p * Math.PI), turn: ((i % 4) * Math.PI) / 4 + 0.26 };
    },
  },
  "long-run": { shape: () => new THREE.BoxGeometry(1, 0.3, 1), colors: [0xffffff, 0xffe08a, 0xff9fb2, 0x7fd86c, 0x8fc7e8], n: 84, size: 0.062, fly: thrown },
  vault: { shape: () => new THREE.OctahedronGeometry(0.62), colors: [0xffcf5c, 0xff7c9a, 0x5dd6a8, 0x6fb7ff, 0xffe9a8], n: 80, size: 0.066, fly: rains(1.25) },
  slide: { shape: () => new THREE.CylinderGeometry(0.55, 0.55, 0.16, 6), colors: [0xffffff, 0x8fd0f2, 0xffd45e, 0x5aa9d6], n: 84, size: 0.05, fly: rains(0.75) },
  "hidden-path": { shape: () => new THREE.PlaneGeometry(1, 1), colors: [0xffc46b, 0xffe9bd, 0x7fe8d6], n: 60, size: 0.2, glows: true, flat: true, fly: rises },
  "paint-rush": { shape: () => new THREE.SphereGeometry(0.5, 12, 8), colors: [0xf43f7f, 0x2563eb, 0xf59e0b, 0x10b981, 0x8b5cf6], n: 90, size: 0.058, fly: thrown },
  "blend-in": { shape: hat, colors: [0x2b2f45, 0xb8321c, 0x2f6b6b, 0xe9c46a, 0x5b3a2e], n: 54, size: 0.1, fly: thrown },
  skid: { shape: starShape, colors: [0xffc933, 0xffe9a8, 0xffffff, 0x8fe3ff], n: 74, size: 0.085, fly: rains(0.9) },
  overboard: { shape: () => new THREE.SphereGeometry(0.5, 12, 8), colors: [0xffffff, 0x8fdcff, 0x2aa5dd, 0xff6b4a, 0xffe08a], n: 90, size: 0.06, fly: thrown },
};
const UP = new THREE.Vector3();
const SIDE = new THREE.Vector3();
const AHEAD = new THREE.Vector3();
const AT = new THREE.Vector3();
const EUL = new THREE.Euler();
const TURN = new THREE.Quaternion();
const COLOR = new THREE.Color();
/** Of the way from the camera to what it looks at. */
const NEAR = 0.5;

export class Glory {
  private many: Many | null = null;
  private readonly kind: Kind | undefined;

  constructor(private readonly stage: Stage, game: string) {
    this.kind = KINDS[game as HallGameId];
  }

  /** After the camera is where it will be in this picture. Null: nothing of it is there. */
  frame(is: Honour | null): void {
    const { kind, stage } = this;
    if (!kind || !is || is.ms < 0 || is.ms > FOR_MS || stage.still) {
      if (this.many) this.many.mesh.visible = false;
      return;
    }
    if (!this.many) {
      const material = kind.glows ? light(softTexture()) : new THREE.MeshLambertMaterial({ transparent: true });
      material.depthTest = false;
      this.many = new Many(stage.scene, kind.shape(), material, kind.n, { order: 20 });
    }
    this.many.mesh.visible = true;
    this.many.clear();
    const { camera } = stage;
    camera.matrixWorld.extractBasis(SIDE, UP, AHEAD);
    const far = stage.target.dist * NEAR;
    const half = far * Math.tan((camera.fov * Math.PI) / 360);
    const wide = camera.aspect;
    const n = is.level === 2 ? kind.n : Math.round(kind.n * 0.34);
    // On a narrow window they would be large.
    const size = half * kind.size * Math.min(1, 0.55 + wide * 0.4);
    for (let i = 0; i < n; i++) {
      const s = kind.fly(i, is.ms, wide);
      if (!s) continue;
      AT.copy(camera.position).addScaledVector(AHEAD, -far).addScaledVector(SIDE, s.x * half).addScaledVector(UP, s.y * half);
      if (kind.flat) {
        TURN.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), s.turn));
        EUL.setFromQuaternion(TURN);
      } else EUL.set(s.turn, s.turn * 0.7 + i, s.turn * 0.4);
      const line = kind.fly === KINDS.crossfire!.fly;
      COLOR.setHex(kind.colors[i % kind.colors.length]!);
      if (line) COLOR.multiplyScalar(s.s);
      this.many.put({ x: AT.x, y: AT.y, z: AT.z, sx: line ? half * wide * 3.4 : size * s.s, sy: line ? half * 0.05 : size * s.s, sz: size * s.s, rx: EUL.x, ry: EUL.y, rz: EUL.z, color: COLOR });
    }
    this.many.done();
  }
}
