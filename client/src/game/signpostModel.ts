/**
 * Rough wooden signpost models (client-only look; the server stores a passable half block).
 * Three variants, picked per sign from its id so every client sees the same one:
 *  - "pair":  two hand-cut planks, top one pointed, post leaning slightly
 *  - "notch": angled + V-notched top plank, short broken lower plank, stones at the foot
 *  - "slab":  one thick slab with four corner nails on a stubby post
 * The parts are baked into one mesh per sign: they are far too small to deserve a draw
 * call each. Colours are per vertex, and `signGlow` marks the plank faces that glow.
 * Each group has its feet at y = 0 and its readable face toward +Z; the post stands behind.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type SignpostVariant = "pair" | "notch" | "slab";

const SIGNPOST_VARIANTS: readonly SignpostVariant[] = ["pair", "notch", "slab"];

const C = {
  post: 0x4b3220,
  postDark: 0x3a2617,
  p1: 0xb98652,
  p2: 0xa47343,
  p3: 0xc79763,
  p4: 0x8f6338,
  grain: 0x6e4a2a,
  grainDeep: 0x5e3d22,
  nail: 0x2a2a2e,
  stone: 0x6d6f73,
  stone2: 0x575a5f,
};

/** Stable variant for a signboard id (FNV-1a hash). */
export function signpostVariantForId(id: string): SignpostVariant {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return SIGNPOST_VARIANTS[h % SIGNPOST_VARIANTS.length]!;
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Ctx = {
  g: THREE.Group;
  u: number;
  /** Plank faces: they glow for the "readable sign" cue. */
  plankMats: THREE.MeshStandardMaterial[];
};

/** Carries a part's colour until it is baked. */
function mat(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color });
}

type PlankOpts = {
  left?: "angle";
  right?: "point" | "notch" | "broken";
  chip?: boolean;
  rough?: number;
  grain?: number;
  grainColor?: number;
};

/** Hand-cut plank: jittered edges, optional cut ends, grain scratches on the front. */
function plank(
  ctx: Ctx,
  w: number,
  h: number,
  d: number,
  color: number,
  seed: number,
  o: PlankOpts = {}
): THREE.Group {
  const r = rng(seed);
  const j = (a: number): number => (r() - 0.5) * 2 * a;
  const amp = h * (o.rough ?? 0.07);
  const steps = 5;
  const s = new THREE.Shape();
  const x0 = -w / 2;
  const x1 = w / 2;
  const y0 = -h / 2;
  const y1 = h / 2;
  if (o.left === "angle") {
    s.moveTo(x0 + h * 0.35, y0);
    s.lineTo(x0, y1 + j(amp));
  } else {
    s.moveTo(x0 + j(amp), y0 + j(amp));
    s.lineTo(x0 + j(amp), y1 + j(amp));
  }
  for (let i = 1; i < steps; i++) s.lineTo(x0 + (w * i) / steps, y1 + j(amp));
  if (o.right === "point") {
    s.lineTo(x1 - h * 0.45, y1 + j(amp));
    s.lineTo(x1, j(amp));
    s.lineTo(x1 - h * 0.45, y0 + j(amp));
  } else if (o.right === "notch") {
    s.lineTo(x1, y1 + j(amp));
    s.lineTo(x1 - h * 0.35, 0);
    s.lineTo(x1, y0 + j(amp));
  } else if (o.right === "broken") {
    s.lineTo(x1, y1 + j(amp));
    s.lineTo(x1 - h * 0.25, h * 0.15);
    s.lineTo(x1 - h * 0.05, -h * 0.1);
    s.lineTo(x1 - h * 0.3, y0);
  } else {
    s.lineTo(x1 + j(amp), y1 + j(amp));
    if (o.chip) {
      s.lineTo(x1 + j(amp), y0 + h * 0.4);
      s.lineTo(x1 - h * 0.4, y0);
    } else {
      s.lineTo(x1 + j(amp), y0 + j(amp));
    }
  }
  for (let i = steps - 1; i > 0; i--) s.lineTo(x0 + (w * i) / steps, y0 + j(amp));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  const g = new THREE.Group();
  const face = mat(color);
  ctx.plankMats.push(face);
  g.add(new THREE.Mesh(geo, face));
  const grain = mat(o.grainColor ?? C.grain);
  const n = o.grain ?? 2;
  for (let i = 0; i < n; i++) {
    const gw = w * (0.18 + r() * 0.3);
    const gm = new THREE.Mesh(new THREE.BoxGeometry(gw, h * 0.07, d * 0.1), grain);
    gm.position.set(j(w * 0.28), j(h * 0.28), d / 2 + d * 0.03);
    g.add(gm);
  }
  return g;
}

function nail(ctx: Ctx, x: number, y: number, z: number): void {
  const u = ctx.u;
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(u * 0.024, u * 0.024, u * 0.014),
    mat(C.nail)
  );
  m.position.set(x, y, z);
  ctx.g.add(m);
}

/** Rough post: tapered six-sided log with an uneven top. */
function post(
  ctx: Ctx,
  h: number,
  x: number,
  z: number,
  lean: number,
  color: number,
  w: number
): void {
  const u = ctx.u;
  const geo = new THREE.CylinderGeometry(u * w * 0.48, u * w * 0.58, h, 6, 2);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const r = rng(Math.floor(h * 1000 + x * 777));
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > h / 2 - 1e-4) pos.setY(i, pos.getY(i) - r() * u * 0.04);
    pos.setX(i, pos.getX(i) + (r() - 0.5) * u * 0.012);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, h / 2, z);
  m.rotation.z = lean;
  ctx.g.add(m);
}

function stones(ctx: Ctx, z: number): void {
  const u = ctx.u;
  const spots: Array<[number, number, number]> = [
    [-0.09, 0.05, 0.05],
    [0.08, 0.03, 0.045],
    [0.0, -0.08, 0.055],
    [-0.05, -0.06, 0.035],
  ];
  spots.forEach(([x, dz, sz], i) => {
    const m = new THREE.Mesh(
      new THREE.DodecahedronGeometry(u * sz, 0),
      mat(i % 2 ? C.stone : C.stone2)
    );
    m.position.set(u * x, u * sz * 0.55, z + u * dz);
    m.rotation.set(i, i * 2, 0);
    ctx.g.add(m);
  });
}

function buildPair(ctx: Ctx): void {
  const u = ctx.u;
  const d = u * 0.05;
  const pz = -(d / 2 + u * 0.045);
  post(ctx, u * 0.76, 0, pz, 0.04, C.post, 0.09);
  const a = plank(ctx, u * 0.66, u * 0.15, d, C.p1, 11, { right: "point", grain: 3 });
  a.position.set(u * 0.03, u * 0.64, 0);
  a.rotation.z = 0.035;
  ctx.g.add(a);
  const b = plank(ctx, u * 0.56, u * 0.13, d, C.p2, 23, { chip: true, grain: 2 });
  b.position.set(-u * 0.02, u * 0.47, 0);
  b.rotation.z = -0.05;
  ctx.g.add(b);
  nail(ctx, 0, u * 0.64, d / 2 + u * 0.006);
  nail(ctx, -u * 0.02, u * 0.47, d / 2 + u * 0.006);
}

function buildNotch(ctx: Ctx): void {
  const u = ctx.u;
  const d = u * 0.05;
  const pz = -(d / 2 + u * 0.048);
  post(ctx, u * 0.8, 0, pz, -0.03, C.post, 0.1);
  stones(ctx, pz);
  const a = plank(ctx, u * 0.64, u * 0.16, d, C.p3, 31, {
    left: "angle",
    right: "notch",
    grain: 3,
  });
  a.position.set(u * 0.04, u * 0.66, 0);
  a.rotation.z = -0.025;
  ctx.g.add(a);
  const b = plank(ctx, u * 0.42, u * 0.13, d, C.p4, 57, { right: "broken", grain: 2 });
  b.position.set(-u * 0.06, u * 0.48, 0);
  b.rotation.z = 0.06;
  ctx.g.add(b);
  nail(ctx, 0, u * 0.66, d / 2 + u * 0.006);
  nail(ctx, 0, u * 0.48, d / 2 + u * 0.006);
}

function buildSlab(ctx: Ctx): void {
  const u = ctx.u;
  const d = u * 0.08;
  const pz = -(d / 2 + u * 0.055);
  post(ctx, u * 0.62, 0, pz, 0.02, C.postDark, 0.12);
  const s = plank(ctx, u * 0.62, u * 0.3, d, C.p2, 77, {
    rough: 0.06,
    grain: 5,
    grainColor: C.grainDeep,
  });
  s.position.set(0, u * 0.5, 0);
  s.rotation.z = 0.04;
  ctx.g.add(s);
  const nails: Array<[number, number]> = [
    [-0.24, 0.6],
    [0.24, 0.62],
    [-0.23, 0.39],
    [0.25, 0.41],
  ];
  for (const [x, y] of nails) nail(ctx, u * x, u * y, d / 2 + u * 0.006);
}

/** Baked geometry per size and variant, shared by every such sign. Never disposed. */
const bakedGeometry = new Map<string, THREE.BufferGeometry>();

function signpostGeometry(u: number, variant: SignpostVariant): THREE.BufferGeometry {
  const key = `${u}|${variant}`;
  const cached = bakedGeometry.get(key);
  if (cached) return cached;
  const ctx: Ctx = { g: new THREE.Group(), u, plankMats: [] };
  if (variant === "notch") buildNotch(ctx);
  else if (variant === "slab") buildSlab(ctx);
  else buildPair(ctx);
  ctx.g.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  ctx.g.traverse((o: THREE.Object3D) => {
    if (!(o instanceof THREE.Mesh)) return;
    const material = o.material as THREE.MeshStandardMaterial;
    const part = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    part.applyMatrix4(o.matrixWorld);
    part.deleteAttribute("uv");
    part.clearGroups();
    const n = part.getAttribute("position").count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) material.color.toArray(colors, i * 3);
    part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    part.setAttribute(
      "signGlow",
      new THREE.BufferAttribute(
        new Float32Array(n).fill(ctx.plankMats.includes(material) ? 1 : 0),
        1
      )
    );
    parts.push(part);
    o.geometry.dispose();
    material.dispose();
  });
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("signpost parts do not merge");
  merged.userData.shared = true;
  bakedGeometry.set(key, merged);
  return merged;
}

/** Vertex-coloured wood whose emissive only shows where `signGlow` is 1. */
export function createSignpostMaterial(ghost = false): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0,
    flatShading: true,
    transparent: ghost,
    opacity: ghost ? 0.5 : 1,
    depthWrite: !ghost,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float signGlow;\nvarying float vSignGlow;"
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSignGlow = signGlow;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vSignGlow;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vSignGlow;"
      );
  };
  material.customProgramCacheKey = () => "signpost";
  return material;
}

/** Builds one signpost variant. `u` = one block width in world units. */
export function buildSignpostModel(
  u: number,
  variant: SignpostVariant,
  opts: { ghost?: boolean } = {}
): { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial } {
  const material = createSignpostMaterial(opts.ghost);
  const mesh = new THREE.Mesh(signpostGeometry(u, variant), material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return { mesh, material };
}

/** Tallest point of any variant, as a fraction of `u` (hint/bubble clearance). */
export const SIGNPOST_MODEL_TOP_U = 0.8;
