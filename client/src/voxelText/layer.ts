/**
 * Draws all voxel texts of a room in a single draw call.
 *
 * Every letter is a few boxes, every box one instance of the same cube. What a text looks
 * like (place, colors, motion) lives in one row of a small float texture, so moving or
 * recoloring one uploads that texture and nothing else; motion and turning toward the
 * camera run in the vertex shader. Boxes are only laid out again when words change.
 */
import * as THREE from "three";
import { layoutVoxelText } from "./font.js";
import { voxelTextSizeInVoxels, type VoxelTextFields, type VoxelTextSpec } from "./spec.js";

const TEXELS_PER_TEXT = 6;
const FLOATS_PER_ROW = TEXELS_PER_TEXT * 4;
const DEG = Math.PI / 180;

const MOTION_CODE = { none: 0, float: 1, wave: 2, sway: 3, spin: 4, pulse: 5 } as const;
const FILL_CODE = { solid: 0, gradient: 1, rainbow: 2 } as const;
const FACING_CODE = { fixed: 0, camera: 1, flat: 2 } as const;

export type VoxelTextTint = "none" | "invalid";

type Entry = {
  spec: VoxelTextSpec;
  row: number;
  cols: number;
  rows: number;
  tint: VoxelTextTint;
  frozen: boolean;
};

export type VoxelTextHit = { id: string; distance: number; point: THREE.Vector3 };

/** Texts keep their own rhythm instead of moving in lockstep. */
function phaseOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 6283) / 1000;
}

export function isAnimatedVoxelText(f: VoxelTextFields): boolean {
  return f.fill === "rainbow" || (f.motion !== "none" && f.motionSpeed > 0);
}

const VERTEX_PARS = /* glsl */ `
uniform highp sampler2D uVtParams;
uniform float uVtTime;
uniform float uVtCameraYaw;
attribute vec4 aVtBox;
attribute vec2 aVtMeta;
varying vec3 vVtColorA;
varying vec3 vVtColorB;
varying vec3 vVtEmissive;
varying vec4 vVtCell; // column, row, columns, rows
varying vec2 vVtMode; // fill, tint
vec3 vtPos;
vec3 vtNormal;
void vtCompute() {
  int row = int(aVtMeta.y + 0.5);
  vec4 place = texelFetch(uVtParams, ivec2(0, row), 0);
  vec4 shape = texelFetch(uVtParams, ivec2(1, row), 0);
  vec4 colA = texelFetch(uVtParams, ivec2(2, row), 0);
  vec4 colB = texelFetch(uVtParams, ivec2(3, row), 0);
  vec4 glow = texelFetch(uVtParams, ivec2(4, row), 0);
  vec4 move = texelFetch(uVtParams, ivec2(5, row), 0);
  float unit = place.w;
  vec2 cell = aVtBox.xy + position.xy * aVtBox.zw;
  vVtColorA = colA.rgb;
  vVtColorB = colB.rgb;
  vVtEmissive = glow.rgb;
  vVtMode = vec2(colA.a, glow.a);
  // Pull side faces half a voxel in, so they take the color of the voxel they belong to.
  vVtCell = vec4(cell - normal.xy * 0.5 + vec2(shape.z * 0.5, 0.0), shape.zw);

  vec3 p = vec3(cell.x, cell.y - 0.5, position.z) * unit;
  vec3 n = normal;
  float yaw = shape.y > 0.5 && shape.y < 1.5 ? uVtCameraYaw : shape.x;
  float lift = 0.0;
  float angle = uVtTime * move.z + move.w;
  if (move.x > 4.5) p = p * (1.0 + 0.5 * move.y * sin(angle));
  else if (move.x > 3.5) yaw += uVtTime * move.z;
  else if (move.x > 2.5) p.z += move.y * sin(angle);
  else if (move.x > 1.5) lift = move.y * (0.5 + 0.5 * sin(angle - aVtMeta.x * 0.7));
  else if (move.x > 0.5) lift = move.y * (0.5 + 0.5 * sin(angle));

  if (shape.y > 1.5) {
    p = vec3(p.x, p.z, (shape.w - 1.0) * 0.5 * unit - p.y);
    n = vec3(n.x, n.z, -n.y);
  }
  float c = cos(yaw);
  float s = sin(yaw);
  vtPos = place.xyz + vec3(c * p.x + s * p.z, p.y + lift, c * p.z - s * p.x);
  vtNormal = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
}
`;

const FRAGMENT_PARS = /* glsl */ `
uniform float uVtTime;
varying vec3 vVtColorA;
varying vec3 vVtColorB;
varying vec3 vVtEmissive;
varying vec4 vVtCell;
varying vec2 vVtMode;
vec3 vtHue(float h) {
  vec3 k = abs(fract(h + vec3(0.0, 2.0, 1.0) / 3.0) * 6.0 - 3.0) - 1.0;
  vec3 c = clamp(k, 0.0, 1.0);
  return mix(vec3(0.75), c * c, 0.82);
}
`;

const FRAGMENT_COLOR = /* glsl */ `
{
  vec3 vtColor = vVtColorA;
  if (vVtMode.x > 1.5) {
    vtColor = vtHue(fract((floor(vVtCell.x) - floor(vVtCell.y)) * 0.018 - uVtTime * 0.12));
  } else if (vVtMode.x > 0.5) {
    vtColor = mix(vVtColorB, vVtColorA, clamp(floor(vVtCell.y) / max(1.0, vVtCell.w - 1.0), 0.0, 1.0));
  }
  if (vVtMode.y > 0.5) vtColor = mix(vtColor, vec3(0.9, 0.05, 0.05), 0.7);
  diffuseColor.rgb = vtColor;
  vtGlow = vVtMode.x > 0.5 || vVtMode.y > 0.5 ? vtColor * vVtEmissive.r : vVtEmissive;
}
`;

function createMaterial(uniforms: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.05 });
  mat.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_PARS}`)
      .replace("#include <beginnormal_vertex>", "vtCompute();\nvec3 objectNormal = vtNormal;")
      .replace("#include <begin_vertex>", "vec3 transformed = vtPos;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_PARS}`)
      .replace("#include <color_fragment>", `vec3 vtGlow;\n${FRAGMENT_COLOR}`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = vtGlow;");
  };
  mat.customProgramCacheKey = () => "voxel-text";
  return mat;
}

export class VoxelTextLayer {
  readonly mesh: THREE.Mesh;
  private readonly entries = new Map<string, Entry>();
  private readonly freeRows: number[] = [];
  private rowCount = 0;
  private params: THREE.DataTexture;
  private boxCapacity = 0;
  private layoutDirty = false;
  private timeSec = 0;
  private cameraYaw = 0;
  private readonly uniforms = {
    uVtParams: { value: null as THREE.Texture | null },
    uVtTime: { value: 0 },
    uVtCameraYaw: { value: 0 },
  };
  private readonly frustum = new THREE.Frustum();
  private readonly matScratch = new THREE.Matrix4();
  private readonly sphereScratch = new THREE.Sphere();
  private readonly colorScratch = new THREE.Color();

  constructor() {
    this.params = this.createParams(16);
    this.mesh = new THREE.Mesh(this.createGeometry(64), createMaterial(this.uniforms));
    this.mesh.name = "voxelText";
    // Bounds are checked per text in update(); picking goes through pick().
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false;
  }

  get size(): number {
    return this.entries.size;
  }

  get(id: string): VoxelTextSpec | null {
    return this.entries.get(id)?.spec ?? null;
  }

  list(): VoxelTextSpec[] {
    return [...this.entries.values()].map((e) => e.spec);
  }

  setAll(specs: readonly VoxelTextSpec[]): void {
    const keep = new Set(specs.map((s) => s.id));
    for (const id of [...this.entries.keys()]) if (!keep.has(id)) this.remove(id);
    for (const s of specs) this.set(s);
  }

  set(spec: VoxelTextSpec): void {
    let e = this.entries.get(spec.id);
    const relayout =
      !e || e.spec.text !== spec.text || e.spec.letterSpacing !== spec.letterSpacing;
    if (!e) {
      e = { spec, row: this.takeRow(), cols: 0, rows: 0, tint: "none", frozen: false };
      this.entries.set(spec.id, e);
    }
    e.spec = spec;
    if (relayout) {
      const size = voxelTextSizeInVoxels(spec.text, spec.letterSpacing);
      e.cols = size.cols;
      e.rows = size.rows;
      this.layoutDirty = true;
    }
    this.writeRow(e);
  }

  remove(id: string): boolean {
    const e = this.entries.get(id);
    if (!e) return false;
    this.entries.delete(id);
    this.freeRows.push(e.row);
    this.layoutDirty = true;
    return true;
  }

  setTint(id: string, tint: VoxelTextTint): void {
    const e = this.entries.get(id);
    if (!e || e.tint === tint) return;
    e.tint = tint;
    this.writeRow(e);
  }

  /** Hold a text still (while it is dragged). */
  setFrozen(id: string, frozen: boolean): void {
    const e = this.entries.get(id);
    if (!e || e.frozen === frozen) return;
    e.frozen = frozen;
    this.writeRow(e);
  }

  /** Call once a frame with the final camera. True while something visible is moving. */
  update(dtSec: number, camera: THREE.Camera, hidden: boolean): boolean {
    if (this.layoutDirty) this.layout();
    this.timeSec += dtSec;
    if (hidden || this.entries.size === 0) {
      this.mesh.visible = false;
      return false;
    }
    camera.updateMatrixWorld();
    this.cameraYaw = cameraFacingYaw(camera);
    this.uniforms.uVtTime.value = this.timeSec;
    this.uniforms.uVtCameraYaw.value = this.cameraYaw;
    this.matScratch.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.matScratch);
    let visible = false;
    let moving = false;
    for (const e of this.entries.values()) {
      const s = e.spec;
      const h = e.rows * s.unit;
      this.sphereScratch.center.set(s.x, s.y + (s.facing === "flat" ? 0 : h / 2), s.z);
      this.sphereScratch.radius = Math.hypot(e.cols * s.unit, h) * 0.75 + s.motionAmp;
      if (!this.frustum.intersectsSphere(this.sphereScratch)) continue;
      visible = true;
      if (!e.frozen && isAnimatedVoxelText(s)) {
        moving = true;
        break;
      }
    }
    this.mesh.visible = visible;
    return moving;
  }

  /** Current turn of a text around the vertical axis, spin and camera-facing included. */
  yawRad(id: string): number {
    const e = this.entries.get(id);
    if (!e) return 0;
    const s = e.spec;
    const base = s.facing === "camera" ? this.cameraYaw : s.yawDeg * DEG;
    return s.motion === "spin" && !e.frozen ? base + this.timeSec * s.motionSpeed : base;
  }

  /** Nearest text under a pick ray, by its bounding box. */
  pick(ray: THREE.Ray, accept?: (spec: VoxelTextSpec) => boolean): VoxelTextHit | null {
    const local = new THREE.Ray();
    const box = new THREE.Box3();
    const at = new THREE.Vector3();
    let best: VoxelTextHit | null = null;
    for (const e of this.entries.values()) {
      if (accept && !accept(e.spec)) continue;
      const m = this.localMatrix(e);
      local.copy(ray).applyMatrix4(this.matScratch.copy(m).invert());
      const pad = 0.05;
      const { unit } = e.spec;
      const halfW = (e.cols * unit) / 2;
      box.min.set(-halfW - pad, -unit / 2 - pad, -unit / 2 - pad);
      box.max.set(halfW + pad, (e.rows - 0.5) * unit + pad, unit / 2 + pad);
      if (!local.intersectBox(box, at)) continue;
      const point = at.clone().applyMatrix4(m);
      const distance = point.distanceTo(ray.origin);
      if (!best || distance < best.distance) best = { id: e.spec.id, distance, point };
    }
    return best;
  }

  /** The eight corners of a text's box: bottom four, then top four, going around. */
  corners(id: string, padWorld = 0): THREE.Vector3[] | null {
    const e = this.entries.get(id);
    if (!e) return null;
    const { unit } = e.spec;
    const w = (e.cols * unit) / 2 + padWorld;
    const y0 = -unit / 2 - padWorld;
    const y1 = (e.rows - 0.5) * unit + padWorld;
    const d = unit / 2 + padWorld;
    const m = this.localMatrix(e);
    const ring = [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ] as const;
    return [y0, y1].flatMap((y) =>
      ring.map(([x, z]) => new THREE.Vector3(x, y, z).applyMatrix4(m))
    );
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.params.dispose();
    this.entries.clear();
  }

  /** Text space (upright, bottom row at 0) to world, without the small motions. */
  private localMatrix(e: Entry): THREE.Matrix4 {
    const s = e.spec;
    const m = new THREE.Matrix4().makeRotationY(this.yawRad(s.id));
    if (s.facing === "flat") {
      m.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
      m.multiply(new THREE.Matrix4().makeTranslation(0, -((e.rows - 1) / 2) * s.unit, 0));
    }
    return m.premultiply(new THREE.Matrix4().makeTranslation(s.x, s.y, s.z));
  }

  private takeRow(): number {
    const free = this.freeRows.pop();
    if (free !== undefined) return free;
    const row = this.rowCount++;
    if (row >= this.params.image.height) {
      const old = this.params;
      this.params = this.createParams(old.image.height * 2);
      (this.params.image.data as unknown as Float32Array).set(
        old.image.data as unknown as Float32Array
      );
      old.dispose();
    }
    return row;
  }

  private createParams(rows: number): THREE.DataTexture {
    const tex = new THREE.DataTexture(
      new Float32Array(rows * FLOATS_PER_ROW),
      TEXELS_PER_TEXT,
      rows,
      THREE.RGBAFormat,
      THREE.FloatType
    );
    tex.needsUpdate = true;
    this.uniforms.uVtParams.value = tex;
    return tex;
  }

  private writeRow(e: Entry): void {
    const s = e.spec;
    const data = this.params.image.data as unknown as Float32Array;
    const o = e.row * FLOATS_PER_ROW;
    const c = this.colorScratch;
    data.set([s.x, s.y, s.z, s.unit], o);
    data.set([s.yawDeg * DEG, FACING_CODE[s.facing], e.cols, e.rows], o + 4);
    c.setHex(s.color);
    data.set([c.r, c.g, c.b, FILL_CODE[s.fill]], o + 8);
    c.setHex(s.color2);
    data.set([c.r, c.g, c.b, 0], o + 12);
    const tint = e.tint === "invalid" ? 1 : 0;
    // Multi-colored fills glow in their own colors: only the strength is passed.
    if (s.fill !== "solid" || tint) c.setRGB(1, 1, 1);
    else c.setHex(s.emissive);
    const glow = s.emissiveIntensity;
    data.set([c.r * glow, c.g * glow, c.b * glow, tint], o + 16);
    const motion = e.frozen ? 0 : MOTION_CODE[s.motion];
    data.set([motion, s.motionAmp, s.motionSpeed, phaseOf(s.id)], o + 20);
    this.params.needsUpdate = true;
  }

  private createGeometry(capacity: number): THREE.InstancedBufferGeometry {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(box.getIndex());
    g.setAttribute("position", box.getAttribute("position"));
    g.setAttribute("normal", box.getAttribute("normal"));
    g.setAttribute(
      "aVtBox",
      new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    );
    g.setAttribute(
      "aVtMeta",
      new THREE.InstancedBufferAttribute(new Uint16Array(capacity * 2), 2)
    );
    g.instanceCount = 0;
    this.boxCapacity = capacity;
    return g;
  }

  private layout(): void {
    this.layoutDirty = false;
    const boxes: number[] = [];
    const meta: number[] = [];
    for (const e of this.entries.values()) {
      layoutVoxelText(e.spec.text, e.spec.letterSpacing, (x, y, w, h, letter) => {
        boxes.push(x, y, w, h);
        meta.push(letter, e.row);
      });
    }
    const count = meta.length / 2;
    if (count > this.boxCapacity) {
      this.mesh.geometry.dispose();
      this.mesh.geometry = this.createGeometry(Math.max(count, this.boxCapacity * 2));
    }
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry;
    for (const [name, values] of [
      ["aVtBox", boxes],
      ["aVtMeta", meta],
    ] as const) {
      const attr = g.getAttribute(name) as THREE.InstancedBufferAttribute;
      (attr.array as Float32Array).set(values);
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, values.length);
      attr.needsUpdate = true;
    }
    g.instanceCount = count;
  }
}

/** Yaw that turns a text's front toward the camera. */
export function cameraFacingYaw(camera: THREE.Camera): number {
  const m = camera.matrixWorld.elements;
  // Camera back axis; seen from straight above, screen-down plays its part.
  const flat = Math.hypot(m[8]!, m[10]!) < 1e-3;
  return flat ? Math.atan2(-m[4]!, -m[6]!) : Math.atan2(m[8]!, m[10]!);
}
