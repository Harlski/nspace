/** What the worlds of the games are made of: blocks, small bits that fly, soft disks, and the figures of the players. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { largeOf } from "../../game/identiconDataUrl.js";
import { loadIdenticonTexture } from "../../game/identiconTexture.js";
import { WAYS, type Track } from "./shared/hops.js";
import type { Stage } from "./stage.js";

export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
/** How far `t` is from `a` to `b`, from 0 to 1. */
export const part = (t: number, a: number, b: number): number => clamp((t - a) / Math.max(0.001, b - a));
export const mix = (a: number, b: number, p: number): number => a + (b - a) * p;
export const easeOut = (p: number): number => 1 - (1 - p) ** 3;
export const easeIn = (p: number): number => p * p * p;
export const easeBoth = (p: number): number => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
/** A little too far, and back. */
export const pop = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2);
/** Swings around 0 after `ms` = 0 and comes to rest. */
export const swing = (ms: number, calms = 7, fast = 22): number => (ms < 0 ? 0 : Math.exp((-ms / 1000) * calms) * Math.cos((ms / 1000) * fast));
/** Always the same for the same number. */
export const chance = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const M = new THREE.Matrix4();
const POS = new THREE.Vector3();
const ROT = new THREE.Quaternion();
const EUL = new THREE.Euler();
const SCALE = new THREE.Vector3();
const C = new THREE.Color();

/** `r`: turned around each axis. */
export type Put = { x: number; y?: number; z: number; sx?: number; sy?: number; sz?: number; rx?: number; ry?: number; rz?: number; color?: number | THREE.Color; /** Mixed into the color. */ glow?: number; to?: number };

/** Many of the same thing. Each picture begins with `clear`, then every one is put where it is now. */
export class Many<M extends THREE.Material = THREE.Material> {
  mesh: THREE.InstancedMesh<THREE.BufferGeometry, M>;
  private n = 0;

  /** `most`: how many there usually are at most. With more of them it grows. */
  constructor(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: M, most: number, { casts = false, takes = false, order = 0 } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, material, most);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = casts;
    this.mesh.receiveShadow = takes;
    this.mesh.renderOrder = order;
    this.mesh.count = 0;
    // So that the colors are there from the first picture on.
    this.mesh.setColorAt(0, C.setHex(0xffffff));
    parent.add(this.mesh);
  }

  clear(): void {
    this.n = 0;
  }
  put({ x, y = 0, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, color = 0xffffff, glow = 0, to = 0xffffff }: Put): void {
    if (sx <= 0) return;
    if (this.n >= this.mesh.instanceMatrix.count) this.grow();
    M.compose(POS.set(x, y, z), ROT.setFromEuler(EUL.set(rx, ry, rz)), SCALE.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.n, M);
    if (typeof color === "number") C.setHex(color);
    else C.copy(color);
    if (glow) C.lerp(TO.setHex(to), glow);
    this.mesh.setColorAt(this.n++, C);
  }
  done(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
  /** Somebody got further than anybody thought. */
  private grow(): void {
    const old = this.mesh;
    const mesh = new THREE.InstancedMesh(old.geometry, old.material, old.instanceMatrix.count * 2);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    mesh.setColorAt(0, C);
    mesh.instanceColor!.array.set(old.instanceColor!.array);
    Object.assign(mesh, { frustumCulled: false, castShadow: old.castShadow, receiveShadow: old.receiveShadow, renderOrder: old.renderOrder, visible: old.visible });
    old.parent?.add(mesh);
    old.removeFromParent();
    old.dispose();
    this.mesh = mesh;
  }
}
const TO = new THREE.Color();

/** A tile: its top is at height 0. */
export function slab(wide = 0.96, high = 0.3, round = 0.05): THREE.BufferGeometry {
  return new RoundedBoxGeometry(wide, high, wide, 2, round).translate(0, -high / 2, 0);
}

let soft: THREE.CanvasTexture | null = null;
/** White in the middle, and nothing at the edge. */
export function softTexture(): THREE.CanvasTexture {
  if (soft) return soft;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d");
  if (g) {
    const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    fill.addColorStop(0, "rgba(255,255,255,1)");
    fill.addColorStop(0.35, "rgba(255,255,255,.62)");
    fill.addColorStop(0.7, "rgba(255,255,255,.16)");
    fill.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = fill;
    g.fillRect(0, 0, 128, 128);
  }
  soft = new THREE.CanvasTexture(canvas);
  return soft;
}

let fades: THREE.CanvasTexture | null = null;
/** White along the middle, and nothing at both ends. Soft at the sides. */
export function fadeTexture(): THREE.CanvasTexture {
  if (fades) return fades;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [256, 16];
  const g = canvas.getContext("2d");
  if (g) {
    const along = g.createLinearGradient(0, 0, 256, 0);
    for (const [at, a] of [[0, 0], [0.12, 0.05], [0.3, 0.45], [0.42, 1], [0.58, 1], [0.7, 0.45], [0.88, 0.05], [1, 0]] as const) along.addColorStop(at, `rgba(255,255,255,${a})`);
    g.fillStyle = along;
    g.fillRect(0, 0, 256, 16);
    g.globalCompositeOperation = "destination-in";
    const across = g.createLinearGradient(0, 0, 0, 16);
    for (const [at, a] of [[0, 0], [0.35, 0.8], [0.5, 1], [0.65, 0.8], [1, 0]] as const) across.addColorStop(at, `rgba(255,255,255,${a})`);
    g.fillStyle = across;
    g.fillRect(0, 0, 256, 16);
  }
  fades = new THREE.CanvasTexture(canvas);
  return fades;
}

export const flatPlane = (): THREE.PlaneGeometry => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) as THREE.PlaneGeometry;
/** Light that adds to what is behind it. */
export const light = (map: THREE.Texture | null = null, opacity = 1): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });

/* ---------------- small bits ---------------- */

type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; born: number; ms: number; size: number; color: THREE.Color; spin: number; floor: number };
export type Burst = { x: number; y?: number; z: number; n: number; color: number | readonly number[]; speed?: number; up?: number; g?: number; ms?: number; size?: number; wide?: number; floor?: number };

export class Bits {
  private bits: Bit[] = [];
  private readonly many: Many;

  constructor(private readonly stage: Stage, geometry: THREE.BufferGeometry = new THREE.OctahedronGeometry(0.5), material: THREE.Material = new THREE.MeshBasicMaterial({ toneMapped: false }), private readonly most = 260) {
    this.many = new Many(stage.scene, geometry, material, most);
  }

  burst({ x, y = 0.3, z, n, color, speed = 2, up = 3, g = 9, ms = 700, size = 0.1, wide = 0.2, floor = -Infinity }: Burst, now: number): void {
    const count = this.stage.still ? Math.ceil(n / 3) : n;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 2 * Math.PI;
      const v = speed * (0.4 + 0.6 * Math.random());
      const c = typeof color === "number" ? color : color[i % color.length]!;
      this.bits.push({
        x: x + (Math.random() - 0.5) * wide, y, z: z + (Math.random() - 0.5) * wide, vx: Math.cos(a) * v, vy: up * (0.5 + 0.5 * Math.random()), vz: Math.sin(a) * v,
        g, born: now, ms: ms * (0.6 + 0.4 * Math.random()), size: size * (0.6 + 0.6 * Math.random()), color: new THREE.Color(c), spin: (Math.random() - 0.5) * 14, floor,
      });
    }
    if (this.bits.length > this.most) this.bits.splice(0, this.bits.length - this.most);
  }

  frame(now: number, dt: number): void {
    const s = Math.min(50, dt) / 1000;
    this.bits = this.bits.filter((b) => now - b.born < b.ms);
    this.many.clear();
    for (const b of this.bits) {
      b.vy -= b.g * s;
      b.x += b.vx * s;
      b.y += b.vy * s;
      b.z += b.vz * s;
      if (b.y < b.floor) {
        b.y = b.floor;
        b.vy *= -0.35;
        b.vx *= 0.6;
        b.vz *= 0.6;
      }
      const p = (now - b.born) / b.ms;
      const turn = b.spin * p;
      this.many.put({ x: b.x, y: b.y, z: b.z, sx: b.size * (1 - p * p), rx: turn, ry: turn * 0.7, color: b.color });
    }
    this.many.done();
  }

  clear(): void {
    this.bits = [];
  }
}

/* ---------------- the players ---------------- */

export const FIGURE = 0.86;

/** The face of a player on their tile. It hops, leans into the way it goes, and is flat for a moment when it lands. */
export class Figure {
  readonly root = new THREE.Group();
  readonly body: THREE.Sprite;
  readonly shade: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null = null;
  readonly edge: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null = null;
  readonly name: THREE.Sprite | null = null;
  /** 0: as it is. 1: only light and dark, in the color of `stone`. */
  readonly look = { gray: { value: 0 }, stone: { value: new THREE.Color(0xffffff) }, white: { value: 0 } };
  size = FIGURE;
  hop = 0.34;
  /** Extra, on top of what the way does. */
  lift = 0;
  spin = 0;
  flat = 0;
  /** Where it is, on the ground. */
  readonly at = new THREE.Vector3();
  landedAt = -1e9;
  private wasIn = 1;
  private readonly large: number;

  constructor(private readonly stage: Stage, address: string, readonly me: boolean, name = "", ringColor = 0xffffff) {
    const material = new THREE.SpriteMaterial({ transparent: true, opacity: 0, toneMapped: false, fog: false });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uGray: this.look.gray, uStone: this.look.stone, uWhite: this.look.white });
      shader.fragmentShader = `uniform float uGray, uWhite; uniform vec3 uStone;\n${shader.fragmentShader}`.replace(
        "#include <alphatest_fragment>",
        "diffuseColor.rgb = mix(diffuseColor.rgb, uStone * (0.35 + 0.8 * dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), uGray);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), uWhite);\n#include <alphatest_fragment>"
      );
    };
    this.large = largeOf(address);
    this.body = new THREE.Sprite(material);
    this.body.center.set(0.5, 0.08);
    // On one tile with others, this player is the one in front.
    this.body.renderOrder = me ? 6.5 : 6;
    this.shade = new THREE.Mesh(flatPlane(), new THREE.MeshBasicMaterial({ map: softTexture(), color: 0x05060c, transparent: true, opacity: 0.45, depthWrite: false }));
    this.shade.renderOrder = 3;
    this.root.add(this.shade, this.body);
    if (me) {
      this.ring = new THREE.Mesh(new THREE.RingGeometry(0.37, 0.44, 40).rotateX(-Math.PI / 2) as THREE.RingGeometry, new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, fog: false }));
      this.ring.renderOrder = 4;
      // It can be seen on a white floor, too.
      this.edge = new THREE.Mesh(new THREE.RingGeometry(0.345, 0.465, 40).rotateX(-Math.PI / 2) as THREE.RingGeometry, new THREE.MeshBasicMaterial({ color: 0x1b2038, transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false, fog: false }));
      this.edge.renderOrder = 3.9;
      this.ring.add(this.edge);
      this.root.add(this.ring);
    }
    if (name) {
      this.name = label(name);
      this.root.add(this.name);
    }
    stage.scene.add(this.root);
    void loadIdenticonTexture(address, material).then((map) => {
      material.map = map;
      material.opacity = 1;
      material.needsUpdate = true;
    }, () => {});
  }

  /** Where the track says they are. `ground`: how high the floor is under the way from and to. */
  walk(track: Track, t: number, now: number, ground = 0, off?: { x: number; z: number }): void {
    const { from, to, p } = track.pose(t);
    const x = mix(from.x, to.x, p) + (off?.x ?? 0);
    const z = mix(from.z, to.z, p) + (off?.z ?? 0);
    const far = Math.hypot(to.x - from.x, to.z - from.z);
    if (this.wasIn < 1 && p >= 1) this.landedAt = now;
    this.wasIn = p;
    const up = far > 0.01 ? Math.sin(Math.PI * p) * this.hop * Math.min(2.4, 0.6 + far * 0.4) : 0;
    this.put(x, ground, z, up, p > 0 && p < 1 ? { x: (to.x - from.x) / (far || 1), z: (to.z - from.z) / (far || 1) } : null, now);
  }

  put(x: number, y: number, z: number, up: number, way: { x: number; z: number } | null, now: number): void {
    this.at.set(x, y, z);
    this.root.position.set(x, y, z);
    const side = this.stage.side;
    const goal = way ? -(way.x * side.x + way.z * side.z) * 0.13 : 0;
    this.lean += (goal - this.lean) * 0.35;
    const rest = this.stage.still ? 0 : now - this.landedAt;
    const flat = this.flat + (rest > 0 && rest < 260 ? Math.sin(part(rest, 0, 170) * Math.PI) * 0.15 : 0) - (up > 0.02 ? 0.05 : 0);
    const high = up + this.lift;
    this.body.position.y = high;
    this.body.material.rotation = this.lean + this.spin;
    this.body.scale.set(this.size * this.large * (1 + flat * 0.8), this.size * this.large * (1 - flat), 1);
    const far = clamp(1 - high * 0.5, 0.25, 1);
    this.shade.position.y = 0.012;
    this.shade.scale.setScalar(this.size * 1.05 * far);
    // Above the face in the picture: seen from above, that is not above it in the world.
    if (this.name) this.name.position.copy(this.stage.up).multiplyScalar(this.size).setY(this.name.position.y + high);
    if (this.ring) this.ring.position.y = 0.02;
  }
  private lean = 0;

  show(yes: boolean): void {
    this.root.visible = yes;
  }
  /** As it is at the start of a run. */
  reset(): void {
    Object.assign(this, { size: FIGURE, hop: 0.34, lift: 0, spin: 0, flat: 0, landedAt: -1e9 });
    this.look.gray.value = this.look.white.value = 0;
    for (const o of [this.shade, this.ring, this.name]) if (o) o.visible = true;
    this.fade(1);
  }
  fade(p: number): void {
    if (this.body.material.map) this.body.material.opacity = p;
    this.shade.material.opacity = 0.45 * p;
    if (this.ring) this.ring.material.opacity = 0.95 * p;
    if (this.edge) this.edge.material.opacity = 0.34 * p;
    if (this.name) this.name.material.opacity = p * 0.9;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.body.material.dispose();
    for (const o of [this.shade, this.ring, this.edge]) {
      o?.geometry.dispose();
      o?.material.dispose();
    }
    this.name?.material.map?.dispose();
    this.name?.material.dispose();
  }
}

/** What is left of a time, as a ring that closes. */
export class Arc {
  readonly mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  constructor(parent: THREE.Object3D, color: number, inner = 0.5, outer = 0.6, order = 5) {
    const flat = new THREE.RingGeometry(inner, outer, 72, 1, Math.PI / 2, -2 * Math.PI).rotateX(-Math.PI / 2) as THREE.RingGeometry;
    this.mesh = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }
  /** `left`: from 1 to 0. */
  show(left: number, x = 0, y = 0, z = 0, size = 1): void {
    this.mesh.visible = left > 0;
    this.mesh.geometry.setDrawRange(0, Math.ceil(clamp(left) * 72) * 6);
    this.mesh.position.set(x, y, z);
    this.mesh.scale.setScalar(size);
  }
}

/** It is there now and then. Nobody says why. */
export class Moth {
  private readonly wings: THREE.Mesh[] = [];
  private readonly root = new THREE.Group();
  constructor(parent: THREE.Object3D) {
    const wing = new THREE.BufferGeometry();
    wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.11, 0.24, 0, -0.17, 0.17, 0, 0.05, 0, 0, -0.11, 0.17, 0, 0.05, 0, 0, 0.11, 0.02, 0, 0.06, 0.15, 0, 0.05, 0.11, 0, 0.19], 3));
    const material = new THREE.MeshBasicMaterial({ color: 0xf5ecd8, side: THREE.DoubleSide, transparent: true, opacity: 0.92, toneMapped: false });
    for (const side of [1, -1]) {
      const m = new THREE.Mesh(wing, material);
      m.scale.x = side;
      m.renderOrder = 8;
      this.wings.push(m);
      this.root.add(m);
    }
    this.root.visible = false;
    parent.add(this.root);
  }
  frame(run: number, t: number, now: number, stage: Stage): void {
    const from = 9000 + chance(run * 3.7) * 26_000;
    const p = (t - from) / 11_000;
    this.root.visible = chance(run * 1.31 + 5) < 1 / 12 && p > 0 && p < 1 && !stage.still;
    if (!this.root.visible) return;
    const { x, y, z } = stage.target;
    const a = p * 7 + run;
    this.root.position.set(x + (p - 0.5) * 11 + Math.sin(a * 2.1) * 1.1, y + 1.6 + Math.sin(a * 3.3) * 0.5, z + Math.cos(a * 1.3) * 2);
    this.root.rotation.y = -Math.PI / 2 + Math.sin(a * 2.1) * 0.8;
    const beat = Math.sin(now / 38) * 0.95;
    this.wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * beat));
  }
}

/** A name over a head. */
export function label(text: string, color = "#fff", back = "rgba(8, 10, 24, .55)"): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  const font = "700 34px system-ui, sans-serif";
  let wide = 60;
  if (g) {
    g.font = font;
    let shown = text;
    while (shown.length > 1 && g.measureText(shown).width > 250) shown = `${shown.slice(0, -2)}…`;
    wide = Math.ceil(g.measureText(shown).width) + 28;
    canvas.width = wide;
    canvas.height = 48;
    g.font = font;
    g.fillStyle = back;
    g.beginPath();
    g.roundRect(0, 0, wide, 48, 24);
    g.fill();
    g.fillStyle = color;
    g.textBaseline = "middle";
    g.fillText(shown, 14, 26);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false, fog: false }));
  sprite.center.set(0.5, 0);
  sprite.scale.set((wide / 48) * 0.3, 0.3, 1);
  sprite.renderOrder = 9;
  return sprite;
}

/** One color for each player, that can be told apart by everybody. */
export const PAINTS = [0xf43f7f, 0x2563eb, 0xf59e0b, 0x10b981, 0x8b5cf6, 0x0ea5b7, 0xb45309, 0x64748b] as const;
export const wayOf = (d: number): { x: number; z: number } => WAYS[d]!;

/** Everything in it is given back to the graphics card. Faces are shared, and stay. */
export function forget(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const k of [m.material ?? []].flat()) k.dispose();
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
}

/** A star that stands up, with its points rounded off a little. */
export function starShape(): THREE.BufferGeometry {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.235 : 0.5;
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  return new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 }).translate(0, 0, -0.06);
}
