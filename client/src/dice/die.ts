/** Dice: how a die looks, and how it tumbles from one tile to the next. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * As the server sends it. `roll` is there while the die cannot be rolled again, which ends in
 * `leftMs`; `from` in it only comes with the change that rolled it.
 */
export type DieWire = {
  face: number;
  roll?: { address: string; displayName: string; leftMs: number; from?: { x: number; z: number; ms: number } };
};

/** How long the result stands once the die lies still. Same as in `server/src/dice/index.ts`. */
export const DIE_REST_MS = 5000;

/** Edge length, in block widths. */
export const DIE_EDGE = 0.7;
const PIP = 0x1f2348;
const BODY = 0xfffaf0;

/** Which way each face points on an unturned die; opposite faces add up to seven. */
const FACES: readonly { face: number; normal: THREE.Vector3 }[] = [
  { face: 1, normal: new THREE.Vector3(0, 1, 0) },
  { face: 6, normal: new THREE.Vector3(0, -1, 0) },
  { face: 2, normal: new THREE.Vector3(0, 0, 1) },
  { face: 5, normal: new THREE.Vector3(0, 0, -1) },
  { face: 3, normal: new THREE.Vector3(1, 0, 0) },
  { face: 4, normal: new THREE.Vector3(-1, 0, 0) },
];
const UP = new THREE.Vector3(0, 1, 0);

const CORNERS: readonly [number, number][] = [[-1, -1], [1, 1], [-1, 1], [1, -1]];
const PIPS: Record<number, readonly [number, number][]> = {
  1: [[0, 0]],
  2: CORNERS.slice(0, 2),
  3: [[0, 0], ...CORNERS.slice(0, 2)],
  4: CORNERS,
  5: [[0, 0], ...CORNERS],
  6: [...CORNERS, [-1, 0], [1, 0]],
};

function paint(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const part = g.index ? g.toNonIndexed() : g;
  if (part !== g) g.dispose();
  part.deleteAttribute("uv");
  part.clearGroups();
  const n = part.getAttribute("position").count;
  const c = new THREE.Color(hex);
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return part;
}

/** One geometry for every die, with an edge of 1. Never disposed. */
let geometry: THREE.BufferGeometry | null = null;

function dieGeometry(): THREE.BufferGeometry {
  if (geometry) return geometry;
  const parts = [paint(new RoundedBoxGeometry(1, 1, 1, 2, 0.13), BODY)];
  const q = new THREE.Quaternion();
  for (const { face, normal } of FACES) {
    q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    for (const [px, py] of PIPS[face]!) {
      const pip = new THREE.CircleGeometry(face === 1 ? 0.15 : 0.1, 16);
      pip.translate(px * 0.25, py * 0.25, 0.506).applyQuaternion(q);
      parts.push(paint(pip, PIP));
    }
  }
  geometry = mergeGeometries(parts);
  if (!geometry) throw new Error("die parts do not merge");
  geometry.userData.shared = true;
  for (const p of parts) p.dispose();
  return geometry;
}

export function makeDieMesh(ghost: boolean): THREE.Mesh {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.45,
    metalness: 0,
    transparent: ghost,
    opacity: ghost ? 0.55 : 1,
    depthWrite: !ghost,
  });
  // Above 1: in the light of a room plain white comes out grey, and the pips stay dark.
  material.color.setScalar(1.35);
  return new THREE.Mesh(dieGeometry(), material);
}

/** Lying still with `face` up. A little askew, the same on every screen. */
export function dieAtRest(face: number, x: number, z: number): THREE.Quaternion {
  const { normal } = FACES.find((f) => f.face === face) ?? FACES[0]!;
  const h = Math.imul((x * 31 + z) * 31 + face, 2654435761) >>> 0;
  const askew = (h / 4294967296 - 0.5) * 0.7;
  return new THREE.Quaternion()
    .setFromAxisAngle(UP, askew)
    .multiply(new THREE.Quaternion().setFromUnitVectors(normal, UP));
}

/** The face that points up. */
export function faceUp(q: THREE.Quaternion): number {
  const height = (n: THREE.Vector3): number => n.clone().applyQuaternion(q).y;
  return FACES.reduce((a, b) => (height(b.normal) > height(a.normal) ? b : a)).face;
}

/** Hops: when each one ends (part of the whole roll) and how high it goes, in edges. */
const HOPS: readonly { end: number; high: number }[] = [
  { end: 0.42, high: 1 },
  { end: 0.7, high: 0.4 },
  { end: 0.86, high: 0.12 },
];
/** When it hits the floor, for the sound. */
export const DIE_KNOCKS = HOPS.map((h) => h.end);

function hopHeight(t: number): number {
  let start = 0;
  for (const { end, high } of HOPS) {
    if (t < end) {
      const u = (t - start) / (end - start);
      return high * 4 * u * (1 - u);
    }
    start = end;
  }
  return 0;
}

/**
 * Where a rolling die is, `t` from 0 to 1. `dx`/`dz`: tiles it covers. `x`/`z` count back from
 * where it ends; `lift` is how far its middle is above the floor, in edges.
 */
export function rollPose(
  t: number,
  o: { dx: number; dz: number; from: THREE.Quaternion; to: THREE.Quaternion }
): { x: number; z: number; lift: number; turn: THREE.Quaternion } {
  const done = Math.min(1, Math.max(0, t / 0.9));
  const left = (1 - done) ** 2.2;
  const tiles = Math.hypot(o.dx, o.dz);
  // Top over bottom in the direction it goes; on the spot it spins about a slanted axis.
  const axis = tiles > 0 ? new THREE.Vector3(o.dz, 0, -o.dx).normalize() : new THREE.Vector3(1, 0.4, 0.3).normalize();
  const spin = Math.PI * (2 + tiles);
  const back = (part: number): THREE.Quaternion => new THREE.Quaternion().setFromAxisAngle(axis, -spin * part);
  const turn = back((1 - done) ** 1.5).multiply(o.to);
  // It starts the way it lay, and has forgotten that after the first hop.
  const held = Math.max(0, 1 - t / 0.3);
  if (held > 0) {
    const start = back(1).multiply(o.to);
    const fix = o.from.clone().multiply(start.invert());
    turn.premultiply(new THREE.Quaternion().slerp(fix, held));
  }
  // Half the height of a turned cube, so that it stands on the floor and never in it.
  const m = new THREE.Matrix4().makeRotationFromQuaternion(turn).elements;
  const half = (Math.abs(m[1]!) + Math.abs(m[5]!) + Math.abs(m[9]!)) / 2;
  return { x: -o.dx * left, z: -o.dz * left, lift: half + hopHeight(t), turn };
}

/** Size of a die that has just landed, `ms` after that: a pop, so that the result is seen. */
export function landedScale(ms: number): number {
  const t = ms / DIE_POP_MS;
  return t > 0 && t < 1 ? 1 + 0.3 * Math.sin(Math.PI * t) : 1;
}
export const DIE_POP_MS = 320;
