import * as THREE from "three";
import { cameraFacingYaw } from "../voxelText/layer.js";
import type { RoomWarpRing } from "../game/roomWarp.js";
import { type DressedTree, type HolidayPlan, tileNoise } from "./plan.js";
import { HOLIDAY_LOOKS, type HolidayLook, type HolidayState } from "./theme.js";

/**
 * Draws Holiday Dressing: snow caps, fairy lights, stars, presents, snowfall, fireworks.
 *
 * Purely visual and never pickable. Everything that moves runs in shaders from a clock, so
 * a frame costs a few uniforms and at most ten draw calls however many trees are dressed.
 */

const GROW_SEC = 0.7;
const SNOW_COLOR = 0xf2f7ff;
const FLAKES = 260;
/** Flakes live in a box of this size that follows the camera; they wrap at its sides. */
const SNOW_BOX = new THREE.Vector3(44, 13, 44);

const BURSTS = 3;
const SPARKS = 150;
const BURST_LIFE_SEC = 2.6;
const BURST_GAP_SEC: readonly [number, number] = [1.6, 4.2];
const BURST_COLORS = [0xffd27a, 0xff6a5a, 0x7cc8ff, 0xf4f8ff, 0x9be58a, 0xd79bff];

const BULB_SIZE = 0.27;
const WALL_BULB_GAP = 0.5;
const WIRE_COLOR = 0x1d2a24;

/** On a new block a decoration waits until the block has mostly grown; it leaves a bit sooner. */
const RING_IN_WAIT_MS = 210;
const RING_IN_MS = 170;
const RING_OUT_MS = 160;

/** Size (0..1) of a decoration at `at` while the ring of a room change passes. */
const RING_GLSL = /* glsl */ `
uniform vec4 uRing; // origin x, z, farthest distance, spread in ms
uniform vec3 uRingAt; // 0 = no ring, 1 = arriving, 2 = leaving; ms so far; extra delay
float ringSize(vec2 at) {
  if (uRingAt.x < 0.5) return 1.0;
  float delay = uRingAt.z + uRing.w * min(1.0, distance(at, uRing.xy) / max(0.001, uRing.z));
  bool arriving = uRingAt.x < 1.5;
  float t = clamp((uRingAt.y - delay) / (arriving ? ${RING_IN_MS}.0 : ${RING_OUT_MS}.0), 0.0, 1.0);
  return arriving ? t * (2.0 - t) : 1.0 - t * t;
}
`;

type LightInstance = { x: number; y: number; z: number; color: number; size: number };

/** Outer radius of a square pyramid (sides along the axes) at an angle, for a half side `a`. */
function squareRadius(angle: number, a: number): number {
  return a / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
}

/** Fairy lights winding up a pine. */
export function treeLightPositions(tree: DressedTree): { x: number; y: number; z: number }[] {
  const out: { x: number; y: number; z: number }[] = [];
  let angle = tileNoise(tree.x, tree.z, 3) * Math.PI * 2;
  tree.tiers.forEach((tier, i) => {
    const next = tree.tiers[i + 1];
    // Stop where the next tier starts, and leave the tip of the last one to the star.
    const visible = next ? (next.baseY - tier.baseY) / tier.height : 0.8;
    const bulbs = next ? 9 : 7;
    for (let n = 0; n < bulbs; n++) {
      const t = 0.05 + ((visible - 0.12) * n) / (bulbs - 1);
      const r = squareRadius(angle, tier.halfSide * (1 - t)) + 0.03;
      out.push({
        x: tree.x + Math.cos(angle) * r,
        y: tier.baseY + tier.height * t,
        z: tree.z + Math.sin(angle) * r,
      });
      angle += 2.05;
    }
  });
  return out;
}

function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : 0.46;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false });
  geo.translate(0, 0, -0.2);
  return geo;
}

const POINT_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
uniform float uCore;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = smoothstep(uCore + 0.12, uCore, d);
  float halo = (1.0 - d) * (1.0 - d) * 0.42;
  vec3 c = mix(vColor, vec3(1.0), core * 0.07);
  // Premultiplied: the core covers what is behind it, the halo only adds light.
  gl_FragColor = vec4(c * (core + halo) * vAlpha, core * vAlpha);
  #include <colorspace_fragment>
}
`;

const LIGHT_VERTEX = /* glsl */ `
attribute vec3 aColor;
attribute vec2 aMeta; // size, phase
uniform float uTime;
uniform float uGrow;
uniform float uPxPerUnit;
${RING_GLSL}
varying vec3 vColor;
varying float vAlpha;
void main() {
  float ring = ringSize(position.xz);
  vColor = aColor;
  vAlpha = ring * (0.72 + 0.28 * sin(uTime * 1.7 + aMeta.y));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = max(2.0, aMeta.x * uGrow * ring * uPxPerUnit);
}
`;

const SNOW_VERTEX = /* glsl */ `
attribute vec3 aMeta; // fall speed, sway phase, size
uniform float uTime;
uniform float uGrow;
uniform float uPxPerUnit;
uniform vec3 uCenter;
uniform vec3 uBox;
uniform float uFade;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec3 p = position * uBox;
  p.y -= uTime * aMeta.x;
  p.x += sin(uTime * 0.6 + aMeta.y) * 0.5 + uTime * 0.12;
  p.z += cos(uTime * 0.5 + aMeta.y) * 0.4;
  // Wrap in world space, so flakes stay put while the camera moves over them.
  vec3 corner = vec3(uCenter.x - uBox.x * 0.5, 0.0, uCenter.z - uBox.z * 0.5);
  p = corner + mod(p - corner, uBox);
  vColor = vec3(1.0);
  // Appear softly at the top and melt just above the ground.
  vAlpha = 0.8 * uGrow * uFade * smoothstep(0.0, 0.6, p.y) * smoothstep(uBox.y, uBox.y - 2.0, p.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = max(1.5, aMeta.z * uPxPerUnit);
}
`;

const BURST_VERTEX = /* glsl */ `
attribute vec4 aSpark; // direction * speed, burst index
uniform float uPxPerUnit;
uniform vec4 uBurst[${BURSTS}]; // center, age in seconds (< 0 = none)
uniform vec3 uBurstColor[${BURSTS}];
uniform float uFade;
varying vec3 vColor;
varying float vAlpha;
const float RISE = 0.8;
void main() {
  int i = int(aSpark.w + 0.5);
  vec4 b = uBurst[i];
  float age = b.w;
  float isRocket = step(position.x, 0.5);
  vec3 p = b.xyz;
  float size = 0.0;
  vAlpha = 0.0;
  if (age >= 0.0 && age < RISE) {
    float t = age / RISE;
    p.y -= (1.0 - t) * (1.0 - t) * 5.0;
    size = 0.26 * isRocket;
    vAlpha = 0.9 * isRocket;
  } else if (age >= RISE) {
    float t = age - RISE;
    float fade = clamp(1.0 - t / ${(BURST_LIFE_SEC - 0.8).toFixed(2)}, 0.0, 1.0);
    p += aSpark.xyz * (1.0 - exp(-t * 2.6));
    p.y -= t * t * 0.45;
    size = mix(0.12, 0.34, fade);
    vAlpha = fade * (0.75 + 0.25 * sin(t * 22.0 + position.x * 9.0));
  }
  vColor = uBurstColor[i];
  vAlpha *= uFade;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = size > 0.0 ? max(2.0, size * uPxPerUnit) : 0.0;
}
`;

function pointMaterial(
  vertexShader: string,
  uniforms: Record<string, THREE.IUniform>,
  core: number,
  depthTest: boolean
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: POINT_FRAGMENT,
    uniforms: { ...uniforms, uCore: { value: core } },
    transparent: true,
    depthWrite: false,
    depthTest,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

export type HolidayFrame = {
  dtSec: number;
  camera: THREE.OrthographicCamera;
  /** Where the camera looks, on the ground. */
  center: { x: number; z: number };
  /** Height of the drawing buffer. */
  bufferHeight: number;
  /** Room still loading or growing in: keep everything out of sight. */
  hidden: boolean;
  reducedMotion: boolean;
  /** Room change in progress, and whether this layer dresses the old room or the new one. */
  ring: { warp: RoomWarpRing; leaving: boolean } | null;
};

export class HolidayLayer {
  readonly group = new THREE.Group();
  private state: HolidayState | null = null;
  private readonly uniforms = {
    uTime: { value: 0 },
    uGrow: { value: 0 },
    uPxPerUnit: { value: 30 },
    uYaw: { value: 0 },
    uRing: { value: new THREE.Vector4() },
    uRingAt: { value: new THREE.Vector3() },
    uFade: { value: 1 },
    uCenter: { value: new THREE.Vector3() },
    uBox: { value: SNOW_BOX },
    uBurst: {
      value: Array.from({ length: BURSTS }, () => new THREE.Vector4(0, 0, 0, -1)),
    },
    uBurstColor: { value: Array.from({ length: BURSTS }, () => new THREE.Color(0xffffff)) },
  };
  private readonly boxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly coneGeo = new THREE.ConeGeometry(Math.SQRT2, 1, 4, 1).rotateY(Math.PI / 4);
  private readonly hexGeo = new THREE.CylinderGeometry(1, 1, 1, 6).rotateY(Math.PI / 6);
  private readonly starGeo = starGeometry();
  private readonly solidMat = this.growingMaterial(false);
  private readonly starMat = this.growingMaterial(true);
  private readonly lightMat = pointMaterial(LIGHT_VERTEX, this.uniforms, 0.3, true);
  private readonly wireMat = this.wireMaterial();
  /** Rebuilt with every plan. */
  private placed: (THREE.InstancedMesh | THREE.Points | THREE.LineSegments)[] = [];
  private readonly snowfall: THREE.Points;
  private readonly fireworks: THREE.Points;
  private nextBurstIn = 0.5;

  constructor() {
    this.group.name = "holiday-dressing";
    this.group.visible = false;
    this.group.matrixAutoUpdate = false;
    // The shaders below take care of the ring.
    this.group.userData.followsRoomWarp = true;
    this.snowfall = this.makeSnowfall();
    this.fireworks = this.makeFireworks();
    this.group.add(this.snowfall, this.fireworks);
  }

  get active(): HolidayState | null {
    return this.state;
  }

  /** Returns true when the look changed and the caller must send a new plan. */
  setState(state: HolidayState | null): boolean {
    const same =
      state?.theme === this.state?.theme && state?.fireworks === this.state?.fireworks;
    if (same) return false;
    this.state = state;
    this.clearPlaced();
    this.restart();
    return true;
  }

  /** Grow in again, e.g. after entering a room. */
  restart(): void {
    this.uniforms.uGrow.value = 0;
    this.nextBurstIn = 0.5;
    for (const b of this.uniforms.uBurst.value) b.w = -1;
  }

  /** The ring brings the decorations in: no growing on top of it. */
  skipGrow(): void {
    this.uniforms.uGrow.value = 1;
  }

  setPlan(plan: HolidayPlan): void {
    this.clearPlaced();
    if (!this.state) return;
    const look = HOLIDAY_LOOKS[this.state.theme];
    this.placeSolids(plan, look);
    this.placeLights(plan, look);
  }

  clearPlaced(): void {
    for (const o of this.placed) {
      this.group.remove(o);
      // Instanced meshes share their geometry; points and lines own theirs.
      if (o instanceof THREE.InstancedMesh) o.dispose();
      else o.geometry.dispose();
    }
    this.placed = [];
  }

  /** @returns true while something on screen moves. */
  update(f: HolidayFrame): boolean {
    const state = this.state;
    if (!state || f.hidden) {
      this.group.visible = false;
      return false;
    }
    this.group.visible = true;
    const look = HOLIDAY_LOOKS[state.theme];
    const u = this.uniforms;
    const growing = u.uGrow.value < 1;
    u.uGrow.value = f.reducedMotion ? 1 : Math.min(1, u.uGrow.value + f.dtSec / GROW_SEC);
    if (!f.reducedMotion) u.uTime.value += f.dtSec;
    u.uPxPerUnit.value =
      (f.bufferHeight * f.camera.zoom) / Math.max(0.001, f.camera.top - f.camera.bottom);
    u.uYaw.value = cameraFacingYaw(f.camera);
    this.applyRing(f);

    this.snowfall.visible = look.snow && !f.reducedMotion;
    this.fireworks.visible = state.fireworks && !f.reducedMotion;
    if (this.fireworks.visible) this.stepFireworks(f);
    return growing || !f.reducedMotion;
  }

  /** A rocket or its sparks are in the air. */
  get bursting(): boolean {
    return this.fireworks.visible && this.uniforms.uBurst.value.some((b) => b.w >= 0);
  }

  private applyRing(f: HolidayFrame): void {
    const u = this.uniforms;
    const w = f.ring?.warp;
    const leaving = f.ring?.leaving === true;
    // The old room is drawn shifted, so that the player keeps their place on screen.
    const shift = w && leaving ? w.shift : { x: 0, y: 0, z: 0 };
    this.group.matrix.makeTranslation(shift.x, shift.y, shift.z);
    this.group.matrixWorldNeedsUpdate = true;
    u.uCenter.value.set(f.center.x - shift.x, 0, f.center.z - shift.z);
    u.uFade.value = !w ? 1 : leaving ? 1 - w.mix : w.mix;
    u.uRingAt.value.set(
      !w ? 0 : leaving ? 2 : 1,
      w?.elapsedMs ?? 0,
      !w || leaving ? 0 : w.leadMs + RING_IN_WAIT_MS
    );
    if (!w) return;
    const o = leaving ? w.from : { x: w.from.x + w.shift.x, z: w.from.z + w.shift.z };
    u.uRing.value.set(o.x, o.z, w.maxDist, w.spreadMs);
  }

  dispose(): void {
    this.clearPlaced();
    this.snowfall.geometry.dispose();
    (this.snowfall.material as THREE.Material).dispose();
    this.fireworks.geometry.dispose();
    (this.fireworks.material as THREE.Material).dispose();
    for (const g of [this.boxGeo, this.coneGeo, this.hexGeo, this.starGeo]) g.dispose();
    for (const m of [this.solidMat, this.starMat, this.lightMat, this.wireMat]) m.dispose();
  }

  private add<T extends THREE.Object3D>(o: T): T {
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.raycast = () => {};
    o.userData.skipBlockPickAndBounds = true;
    this.group.add(o);
    return o;
  }

  private wireMaterial(): THREE.LineBasicMaterial {
    const mat = new THREE.LineBasicMaterial({ color: WIRE_COLOR });
    mat.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uRing = this.uniforms.uRing;
      shader.uniforms.uRingAt = this.uniforms.uRingAt;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${RING_GLSL}\nvarying float vRing;`)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRing = ringSize(position.xz);");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vRing;")
        .replace("void main() {", "void main() {\nif (vRing < 0.5) discard;");
    };
    mat.customProgramCacheKey = () => "holiday-wire";
    return mat;
  }

  /** Lit material whose instances scale up from their own center. */
  private growingMaterial(star: boolean): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.6,
      metalness: 0.05,
      emissive: 0xffffff,
      // Room light alone leaves white blocks grey; snow and gold should read as such.
      emissiveIntensity: star ? 0.5 : 0.38,
    });
    mat.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uGrow = this.uniforms.uGrow;
      shader.uniforms.uYaw = this.uniforms.uYaw;
      shader.uniforms.uRing = this.uniforms.uRing;
      shader.uniforms.uRingAt = this.uniforms.uRingAt;
      const turn = star
        ? "transformed.xz = mat2(cos(uYaw), -sin(uYaw), sin(uYaw), cos(uYaw)) * transformed.xz;"
        : "";
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\nuniform float uGrow;\nuniform float uYaw;\n${RING_GLSL}`)
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>\n${turn}\ntransformed *= uGrow * ringSize(instanceMatrix[3].xz);`
        );
      // Glow in the instance's own color.
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "totalEmissiveRadiance *= diffuseColor.rgb;"
      );
    };
    mat.customProgramCacheKey = () => `holiday-${star ? "star" : "solid"}`;
    return mat;
  }

  private placeSolids(plan: HolidayPlan, look: HolidayLook): void {
    const box: { m: THREE.Matrix4; c: number }[] = [];
    const cone: { m: THREE.Matrix4; c: number }[] = [];
    const hex: { m: THREE.Matrix4; c: number }[] = [];
    const star: { m: THREE.Matrix4; c: number }[] = [];
    const at = (x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
        new THREE.Vector3(sx, sy, sz)
      );

    for (const t of plan.trees) {
      if (look.snow) {
        const tip = t.tiers[t.tiers.length - 1];
        if (tip) {
          // The tip again in white, a little bigger so it wraps the green one.
          const h = tip.height * 0.46;
          const half = tip.halfSide * 0.46 + 0.02;
          cone.push({ m: at(t.x, t.topY - h / 2 + 0.03, t.z, half, h, half), c: SNOW_COLOR });
        }
        for (const f of t.faces) {
          const w = f.hex ? 1 : 2;
          (f.hex ? hex : box).push({
            m: at(t.x, f.y + 0.02, t.z, (f.halfX + 0.02) * w, 0.12, (f.halfZ + 0.02) * w),
            c: SNOW_COLOR,
          });
        }
      }
      if (!t.lit) continue;
      star.push({ m: at(t.x, t.topY + 0.14, t.z, 0.2, 0.2, 0.2), c: look.star });
      if (look.presents.length === 0) continue;
      // Tucked against the trunk, on the tree's own tile, so nobody walks through them.
      const n = 2 + Math.floor(tileNoise(t.x, t.z, 5) * 2);
      for (let i = 0; i < n; i++) {
        const corner = Math.floor(tileNoise(t.x, t.z, 6) * 4) + i;
        const [paper, ribbon] =
          look.presents[(i + Math.floor(tileNoise(t.x, t.z, 7) * 9)) % look.presents.length]!;
        const s = 0.24 + tileNoise(t.x, t.z, 8 + i) * 0.08;
        const h = s * (0.7 + tileNoise(t.x, t.z, 12 + i) * 0.35);
        const a = Math.PI / 4 + (corner * Math.PI) / 2;
        const px = t.x + Math.cos(a) * 0.44;
        const pz = t.z + Math.sin(a) * 0.44;
        const yaw = (tileNoise(t.x, t.z, 16 + i) - 0.5) * 0.7;
        box.push({ m: at(px, h / 2, pz, s, h, s, yaw), c: paper });
        box.push({ m: at(px, h / 2 + 0.006, pz, s + 0.012, h, s * 0.2, yaw), c: ribbon });
        box.push({ m: at(px, h / 2 + 0.006, pz, s * 0.2, h, s + 0.012, yaw), c: ribbon });
      }
    }

    const color = new THREE.Color();
    for (const [geo, mat, list] of [
      [this.boxGeo, this.solidMat, box],
      [this.coneGeo, this.solidMat, cone],
      [this.hexGeo, this.solidMat, hex],
      [this.starGeo, this.starMat, star],
    ] as const) {
      if (list.length === 0) continue;
      const mesh = this.add(new THREE.InstancedMesh(geo, mat, list.length));
      list.forEach((e, i) => {
        mesh.setMatrixAt(i, e.m);
        mesh.setColorAt(i, color.setHex(e.c));
      });
      this.placed.push(mesh);
    }
  }

  private placeLights(plan: HolidayPlan, look: HolidayLook): void {
    const lights: LightInstance[] = [];
    const wire: number[] = [];
    for (const t of plan.trees) {
      if (!t.lit) continue;
      treeLightPositions(t).forEach((p, i) => {
        lights.push({ ...p, color: look.treeLights[i % look.treeLights.length]!, size: BULB_SIZE });
      });
    }
    for (const e of plan.edges) {
      const n = Math.max(2, Math.round(Math.hypot(e.x1 - e.x0, e.z1 - e.z0) / WALL_BULB_GAP));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        lights.push({
          x: e.x0 + (e.x1 - e.x0) * t,
          y: e.y + 0.07,
          z: e.z0 + (e.z1 - e.z0) * t,
          color: look.wallLights[i % look.wallLights.length]!,
          size: BULB_SIZE,
        });
      }
      wire.push(e.x0, e.y + 0.02, e.z0, e.x1, e.y + 0.02, e.z1);
    }

    if (wire.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
      this.placed.push(this.add(new THREE.LineSegments(geo, this.wireMat)));
    }
    if (lights.length > 0) {
      const pos = new Float32Array(lights.length * 3);
      const col = new Float32Array(lights.length * 3);
      const meta = new Float32Array(lights.length * 2);
      const c = new THREE.Color();
      lights.forEach((l, i) => {
        pos.set([l.x, l.y, l.z], i * 3);
        c.setHex(l.color).toArray(col, i * 3);
        meta.set([l.size, (i * 2.399) % (Math.PI * 2)], i * 2);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
      geo.setAttribute("aMeta", new THREE.BufferAttribute(meta, 2));
      const points = this.add(new THREE.Points(geo, this.lightMat));
      points.renderOrder = 5;
      this.placed.push(points);
    }
  }

  private makeSnowfall(): THREE.Points {
    const pos = new Float32Array(FLAKES * 3);
    const meta = new Float32Array(FLAKES * 3);
    for (let i = 0; i < FLAKES; i++) {
      pos.set([tileNoise(i, 1, 21), tileNoise(i, 2, 21), tileNoise(i, 3, 21)], i * 3);
      meta.set(
        [0.55 + tileNoise(i, 4, 21) * 0.5, tileNoise(i, 5, 21) * 6.28, 0.07 + tileNoise(i, 6, 21) * 0.07],
        i * 3
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aMeta", new THREE.BufferAttribute(meta, 3));
    const points = this.add(
      new THREE.Points(geo, pointMaterial(SNOW_VERTEX, this.uniforms, 0.45, true))
    );
    points.renderOrder = 6;
    return points;
  }

  private makeFireworks(): THREE.Points {
    const n = BURSTS * SPARKS;
    const pos = new Float32Array(n * 3);
    const spark = new Float32Array(n * 4);
    for (let b = 0; b < BURSTS; b++) {
      for (let i = 0; i < SPARKS; i++) {
        // Even directions on a sphere; mixed speeds fill the ball instead of drawing a shell.
        const y = 1 - (2 * (i + 0.5)) / SPARKS;
        const r = Math.sqrt(1 - y * y);
        const a = i * 2.39996 + b;
        const speed = 2.6 * (0.45 + 0.55 * Math.sqrt(tileNoise(i, b, 31)));
        const at = b * SPARKS + i;
        pos[at * 3] = i;
        spark.set([Math.cos(a) * r * speed, y * speed, Math.sin(a) * r * speed, b], at * 4);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSpark", new THREE.BufferAttribute(spark, 4));
    // In the sky: drawn over the room, never cut off by a wall.
    const points = this.add(
      new THREE.Points(geo, pointMaterial(BURST_VERTEX, this.uniforms, 0.35, false))
    );
    points.renderOrder = 7;
    points.visible = false;
    return points;
  }

  private stepFireworks(f: HolidayFrame): void {
    const bursts = this.uniforms.uBurst.value;
    for (const b of bursts) {
      if (b.w < 0) continue;
      b.w += f.dtSec;
      if (b.w > BURST_LIFE_SEC) b.w = -1;
    }
    this.nextBurstIn -= f.dtSec;
    if (this.nextBurstIn > 0) return;
    const free = bursts.findIndex((b) => b.w < 0);
    if (free < 0) return;
    const viewHeight = (f.camera.top - f.camera.bottom) / f.camera.zoom;
    // Above and behind what the camera looks at: the upper part of the screen, at any zoom.
    const yaw = this.uniforms.uYaw.value;
    const side = (Math.random() - 0.5) * viewHeight * 1.1;
    const back = viewHeight * Math.random() * 0.16;
    bursts[free]!.set(
      f.center.x + Math.cos(yaw) * side - Math.sin(yaw) * back,
      viewHeight * (0.17 + Math.random() * 0.09),
      f.center.z - Math.sin(yaw) * side - Math.cos(yaw) * back,
      0
    );
    this.uniforms.uBurstColor.value[free]!.setHex(
      BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)]!
    );
    this.nextBurstIn =
      BURST_GAP_SEC[0] + Math.random() * (BURST_GAP_SEC[1] - BURST_GAP_SEC[0]);
  }
}
