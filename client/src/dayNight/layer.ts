import * as THREE from "three";
import type { SkyLook } from "./sky.js";

/**
 * Draws the sky behind a room, hexagon clouds drifting under it, stars, and the light of the
 * hour over everything built. Three draw calls; nothing is pickable and nothing in the room
 * is changed.
 *
 * Depth does the sorting: the room uses 0..{@link ROOM_FAR}, clouds are squeezed in behind
 * it, and empty sky stays at 1. So clouds never cut through a room, and the light sheet at
 * exactly ROOM_FAR reaches the room and nothing else.
 */

/** Of the depth range 0..1. The camera sees 2000 units and stands well within 1800. */
const ROOM_FAR = 0.9;
const FADE_IN_SEC = 1.2;
const CLOUDS = 36;
const PUFFS = 11;
/** Clouds repeat in a square of this many tiles around the camera, at {@link CLOUD_VIEW}. */
const CLOUD_FIELD = 88;
/** Tiles from top to bottom of the screen where clouds have their own size: the Hub zoomed out, without Telescope. */
const CLOUD_VIEW = 18.9;
/** How much of a camera move the clouds are left behind by; less than 1 reads as distance. */
const CLOUD_PARALLAX = 0.65;
/** Where the wind blows: to the right for a camera that hasn't been turned. */
const WIND = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };
/** After blocks, avatars and snow; before sparkles, names and payout text, which stay bright. */
const LIGHT_ORDER = 4.5;

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
uniform float uDepth;
void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, uDepth * 2.0 - 1.0, 1.0); }
`;

const SKY_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uTop; uniform vec3 uLow; uniform vec3 uBase;
uniform float uFade; uniform float uStars; uniform float uTime; uniform vec2 uSize; uniform vec2 uShift;
uniform vec3 uSide; uniform float uTilt;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 c = mix(uLow, uTop, smoothstep(0.0, 1.0, vUv.y));
  if (uStars > 0.0) {
    // Stars lie on a floor far below, so they turn with the room. At most one per cell, away
    // from the cell's edge; measured on screen, so they stay round.
    vec2 screen = (vUv - 0.5) * uSize / 45.0;
    vec2 near = vec2(-uSide.z, uSide.x);
    vec2 g = uSide.xz * screen.x - near * screen.y / uTilt + uShift;
    vec2 cell = floor(g);
    float h = hash(cell);
    vec2 at = vec2(hash(cell + 3.1), hash(cell + 7.7)) * 0.7 + 0.15;
    float r = 0.017 + 0.034 * hash(cell + 1.3);
    vec2 d = fract(g) - at;
    float star = step(0.62, h) * smoothstep(r, r * 0.35, length(vec2(dot(d, uSide.xz), dot(d, near) * uTilt)));
    c += star * uStars * (0.55 + 0.35 * sin(uTime * (0.6 + h) + h * 40.0));
  }
  gl_FragColor = vec4(mix(uBase, c, uFade), 1.0);
  #include <colorspace_fragment>
}
`;

const CLOUD_VERTEX = /* glsl */ `
attribute vec4 aAnchor; // place in the field (0..1), then offset inside the cloud
attribute vec3 aPuff; // radius, height, cloud seed
uniform float uTime; uniform vec3 uCenter; uniform float uZoom; uniform vec2 uScroll;
varying vec3 vNormalW; varying float vUp; varying float vSeed;
void main() {
  // Clouds have a place and a wind in the world, so turning the camera swings them round with
  // the ground. The place is a fraction of the field, so zooming never moves them on screen.
  vec2 wind = vec2(${WIND.x.toFixed(4)}, ${WIND.z.toFixed(4)}) * uTime * (0.3 + aPuff.z * 0.3) / ${CLOUD_FIELD.toFixed(1)};
  vec2 at = (fract(aAnchor.xy + wind + uScroll) - 0.5) * ${CLOUD_FIELD.toFixed(1)};
  vec3 p = position * aPuff.xyx + vec3(at.x + aAnchor.z, -9.0 - aPuff.z * 5.0, at.y + aAnchor.w);
  vec3 world = p * uZoom + uCenter;
  vNormalW = normal; vUp = position.y + 0.5; vSeed = aPuff.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  float d = clamp(gl_Position.z * 0.5 + 0.5, 0.0, 1.0);
  gl_Position.z = (${ROOM_FAR.toFixed(2)} + 0.001 + d * 0.098) * 2.0 - 1.0;
}
`;

const CLOUD_FRAGMENT = /* glsl */ `
uniform vec3 uCloud; uniform vec3 uCloudSide; uniform vec3 uLow; uniform vec3 uBase; uniform float uFade;
varying vec3 vNormalW; varying float vUp; varying float vSeed;
void main() {
  float lit = 0.5 + 0.5 * dot(normalize(vNormalW), normalize(vec3(0.75, 0.2, 0.35)));
  vec3 c = vNormalW.y > 0.5 ? uCloud : mix(uCloudSide, uCloud, lit * 0.45 + vUp * 0.2);
  c = mix(c, uLow, vSeed * 0.3);
  gl_FragColor = vec4(mix(uBase, c, uFade), 1.0);
  #include <colorspace_fragment>
}
`;

const LIGHT_FRAGMENT = /* glsl */ `
uniform vec3 uTint; uniform float uFade;
void main() { gl_FragColor = vec4(mix(vec3(1.0), uTint, uFade), 1.0); }
`;

function noise(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function cloudGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1, 0.86, 1, 6).rotateY(Math.PI / 6);
  const anchor = new Float32Array(CLOUDS * PUFFS * 4);
  const puff = new Float32Array(CLOUDS * PUFFS * 3);
  const cols = Math.ceil(Math.sqrt(CLOUDS));
  for (let c = 0; c < CLOUDS; c++) {
    const x = ((c % cols) + 0.15 + noise(c, 1) * 0.7) / cols;
    const z = (Math.floor(c / cols) + 0.15 + noise(c, 2) * 0.7) / cols;
    const s = 0.45 + noise(c, 3) * 0.6;
    // Each cloud points its own way, so the sky looks alike from every side of the room.
    const turn = noise(c, 5) * Math.PI;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    for (let i = 0; i < PUFFS; i++) {
      // Big in the middle, small at the ends, and about as wide as it is long.
      const t = i / (PUFFS - 1) - 0.5;
      const along = t * 5 * s + (noise(c, 10 + i) - 0.5) * 1.2 * s;
      const across = (noise(c, 30 + i) - 0.5) * 3.4 * s * (1 - Math.abs(t));
      const r = s * (0.42 + (0.5 - Math.abs(t)) * 1.15 + noise(c, 50 + i) * 0.4);
      const at = c * PUFFS + i;
      anchor.set([x, z, along * cos - across * sin, along * sin + across * cos], at * 4);
      puff.set([r, r * (0.55 + noise(c, 70 + i) * 0.5), noise(c, 4)], at * 3);
    }
  }
  geo.setAttribute("aAnchor", new THREE.InstancedBufferAttribute(anchor, 4));
  geo.setAttribute("aPuff", new THREE.InstancedBufferAttribute(puff, 3));
  return geo;
}

export type SkyFrame = {
  dtSec: number;
  camera: THREE.OrthographicCamera;
  center: { x: number; z: number };
  bufferHeight: number;
  look: SkyLook;
  /** The room's own sky, which this one fades in from. */
  background: THREE.Color;
  /** Clouds and stars stand still. */
  reducedMotion: boolean;
  /** Fade out instead of in: the next room has no day and night. */
  leaving?: boolean;
};

export class SkyLayer {
  readonly group = new THREE.Group();
  private readonly u = {
    uTop: { value: new THREE.Color() },
    uLow: { value: new THREE.Color() },
    uBase: { value: new THREE.Color() },
    uCloud: { value: new THREE.Color() },
    uCloudSide: { value: new THREE.Color() },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uStars: { value: 0 },
    uFade: { value: 0 },
    uTime: { value: 0 },
    uSize: { value: new THREE.Vector2(1, 1) },
    uShift: { value: new THREE.Vector2() },
    uCenter: { value: new THREE.Vector3() },
    uSide: { value: new THREE.Vector3(1, 0, 0) },
    /** How steeply the camera looks down: 1 = straight down. */
    uTilt: { value: 1 },
    uZoom: { value: 1 },
    /** How far walking has shifted the clouds, as a fraction of the field. */
    uScroll: { value: new THREE.Vector2() },
  };
  private readonly meshes: THREE.Mesh[];
  private readonly light: THREE.Mesh;

  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1);
    const sky = new THREE.Mesh(
      quad,
      new THREE.ShaderMaterial({
        uniforms: { ...this.u, uDepth: { value: 1 } },
        vertexShader: FULLSCREEN_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        depthTest: false,
        depthWrite: false,
      })
    );
    sky.renderOrder = -1000;
    const clouds = new THREE.InstancedMesh(
      cloudGeometry(),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: CLOUD_VERTEX,
        fragmentShader: CLOUD_FRAGMENT,
      }),
      CLOUDS * PUFFS
    );
    clouds.renderOrder = -900;
    this.light = new THREE.Mesh(
      quad.clone(),
      new THREE.ShaderMaterial({
        uniforms: { ...this.u, uDepth: { value: ROOM_FAR } },
        vertexShader: FULLSCREEN_VERTEX,
        fragmentShader: LIGHT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        // Only where something in the room is in front of the sheet.
        depthFunc: THREE.GreaterDepth,
        blending: THREE.CustomBlending,
        blendSrc: THREE.DstColorFactor,
        blendDst: THREE.ZeroFactor,
      })
    );
    this.light.renderOrder = LIGHT_ORDER;
    this.meshes = [sky, clouds, this.light];
    for (const m of this.meshes) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.raycast = () => {};
      m.userData.skipBlockPickAndBounds = true;
      this.group.add(m);
    }
    this.group.name = "day-night-sky";
  }

  /** Fade in from the room's own sky again, e.g. after entering a room. */
  restart(): void {
    this.u.uFade.value = 0;
  }

  /** The view jumped to another room, but the picture did not: keep the clouds where they are. */
  recenter(center: { x: number; z: number }): void {
    this.u.uCenter.value.set(center.x, 0, center.z);
  }

  /** Carry on where another sky is: same clouds, same stars, already faded in. */
  continueFrom(o: SkyLayer): void {
    this.u.uTime.value = o.u.uTime.value;
    this.u.uScroll.value.copy(o.u.uScroll.value);
    this.u.uCenter.value.copy(o.u.uCenter.value);
    this.u.uFade.value = 1;
  }

  /** There at once, without fading in. */
  appear(): void {
    this.u.uFade.value = 1;
  }

  /** True once a {@link SkyFrame.leaving} sky is gone. */
  get faded(): boolean {
    return this.u.uFade.value <= 0;
  }

  /** @returns true while something on screen moves. */
  update(f: SkyFrame): boolean {
    const u = this.u;
    const fading = f.leaving || u.uFade.value < 1;
    const step = f.dtSec / FADE_IN_SEC;
    u.uFade.value = Math.min(1, Math.max(0, u.uFade.value + (f.leaving ? -step : step)));
    if (!f.reducedMotion) u.uTime.value += f.dtSec;
    u.uTop.value.setHex(f.look.top);
    u.uLow.value.setHex(f.look.low);
    u.uCloud.value.setHex(f.look.cloud);
    u.uCloudSide.value.setHex(f.look.cloudSide);
    // Multiplied onto finished pixels, so no colour conversion.
    u.uTint.value.setHex(f.look.tint, THREE.LinearSRGBColorSpace);
    u.uStars.value = f.look.stars;
    u.uBase.value.copy(f.background);
    this.light.visible = f.look.tint !== 0xffffff;

    const cam = f.camera;
    const viewH = (cam.top - cam.bottom) / cam.zoom;
    const viewW = (cam.right - cam.left) / cam.zoom;
    // Clouds keep their size on screen at any zoom: they are far away, and holding the
    // Telescope zooms so fast that anything else looks like they rush past. The second part
    // keeps the field wider than the view on very wide screens.
    u.uZoom.value = Math.max(
      viewH / CLOUD_VIEW,
      ((viewW + viewH * Math.sqrt(3)) * Math.SQRT1_2 * 1.25) / CLOUD_FIELD
    );
    // In CSS-like pixels, so stars are the same size on phones and big screens.
    const px = 900 / Math.max(1, f.bufferHeight);
    u.uSize.value.set((f.bufferHeight * viewW * px) / viewH, f.bufferHeight * px);
    const side = u.uSide.value.setFromMatrixColumn(cam.matrixWorld, 0);
    side.y = 0;
    side.normalize();
    u.uTilt.value = Math.max(0.2, Math.abs(cam.matrixWorld.elements[9]!));
    // Walking shifts the sky a little. Added up step by step: worked out from the position, it
    // would jump whenever the camera zooms.
    const dx = f.center.x - u.uCenter.value.x;
    const dz = f.center.z - u.uCenter.value.z;
    u.uCenter.value.set(f.center.x, 0, f.center.z);
    const perTile = CLOUD_PARALLAX / (CLOUD_FIELD * u.uZoom.value);
    const scroll = u.uScroll.value;
    scroll.set((scroll.x - dx * perTile) % 1, (scroll.y - dz * perTile) % 1);
    u.uShift.value.set(f.center.x * 0.03, f.center.z * 0.03);
    return fading || !f.reducedMotion;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      if (m instanceof THREE.InstancedMesh) m.dispose();
    }
  }
}
