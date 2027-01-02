/**
 * The window of a game with a world of its own: a canvas over everything else, a camera that keeps what matters
 * in the free part of it, and the sky. What stands in it belongs to each game.
 */
import * as THREE from "three";
import type { Tile } from "./shared/hops.js";

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number; minY?: number; maxY?: number };
/** Turned a little, so that rows and columns lie near the edges of the screen, but are not flat. */
export const YAW = (15 * Math.PI) / 180;
const PITCH = (54 * Math.PI) / 180;
type Rig = { x: number; y: number; z: number; dist: number; yaw: number; pitch: number };
export type Insets = { top: number; right: number; bottom: number; left: number };

const RIGHT = new THREE.Vector3();
const UP = new THREE.Vector3();
const BACK = new THREE.Vector3();
const P = new THREE.Vector3();

export class Stage {
  private root: HTMLElement | null = null;
  readonly canvas = document.createElement("canvas");
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.5, 600);
  readonly renderer: THREE.WebGLRenderer;
  readonly sky = new Sky();
  w = 0;
  h = 0;
  /** What lies over the edges of the canvas, in pixels. */
  insets: Insets = { top: 14, right: 14, bottom: 14, left: 14 };
  private goal: Rig = { x: 0, y: 0, z: 0, dist: 20, yaw: YAW, pitch: PITCH };
  private at: Rig = { ...this.goal };
  /** A finger moves the picture at the end by this much. */
  readonly tilt = { yaw: 0, pitch: 0 };
  private ratio = 1;
  private slow = 0;
  private readonly sizes: ResizeObserver | null;
  private readonly ray = new THREE.Raycaster();

  /** `watched`: in a recording, where every picture can be asked for twice. */
  constructor(readonly watched = false) {
    this.canvas.setAttribute("aria-hidden", "true");
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: watched });
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.add(this.sky.mesh);
    this.sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => this.measure());
  }

  /** The canvas is as large as this. */
  watch(root: HTMLElement): void {
    this.root = root;
    this.sizes?.observe(root);
    this.measure();
  }

  get still(): boolean {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  measure(): void {
    const { clientWidth: w, clientHeight: h } = this.root ?? { clientWidth: 0, clientHeight: 0 };
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    this.resize(Math.min(2, window.devicePixelRatio || 1));
  }

  private resize(ratio: number): void {
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  get tall(): boolean {
    return this.h > this.w;
  }

  /* ---------------- the camera ---------------- */

  private axes(yaw: number, pitch: number): void {
    BACK.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    RIGHT.set(Math.cos(yaw), 0, -Math.sin(yaw));
    UP.crossVectors(BACK, RIGHT);
  }

  /** So that all of the box is in the free part of the window. */
  fit(box: Box, { yaw = YAW, pitch = PITCH, least = 0 }: { yaw?: number; pitch?: number; least?: number } = {}): Rig {
    const { minY = 0, maxY = 0.9 } = box;
    const f = 1 / Math.tan((this.camera.fov * Math.PI) / 360);
    const aspect = this.w / Math.max(1, this.h);
    const { top, right, bottom, left } = this.insets;
    const [x0, x1] = [(2 * left) / Math.max(1, this.w) - 1, 1 - (2 * right) / Math.max(1, this.w)];
    const [y0, y1] = [(2 * bottom) / Math.max(1, this.h) - 1, 1 - (2 * top) / Math.max(1, this.h)];
    this.axes(yaw, pitch);
    const rig: Rig = { x: (box.minX + box.maxX) / 2, y: minY, z: (box.minZ + box.maxZ) / 2, dist: 24, yaw, pitch };
    for (let k = 0; k < 10; k++) {
      let [ax, bx, ay, by] = [Infinity, -Infinity, Infinity, -Infinity];
      for (let i = 0; i < 8; i++) {
        P.set(i & 1 ? box.maxX : box.minX, i & 2 ? maxY : minY, i & 4 ? box.maxZ : box.minZ).sub({ x: rig.x, y: rig.y, z: rig.z } as THREE.Vector3);
        const far = Math.max(1, rig.dist - P.dot(BACK));
        const sx = (P.dot(RIGHT) * f) / far / aspect;
        const sy = (P.dot(UP) * f) / far;
        [ax, bx, ay, by] = [Math.min(ax, sx), Math.max(bx, sx), Math.min(ay, sy), Math.max(by, sy)];
      }
      const dx = (((ax + bx) / 2 - (x0 + x1) / 2) * rig.dist * aspect) / f;
      const dy = (((ay + by) / 2 - (y0 + y1) / 2) * rig.dist) / f;
      rig.x += RIGHT.x * dx + UP.x * dy;
      rig.y += UP.y * dy;
      rig.z += RIGHT.z * dx + UP.z * dy;
      rig.dist = Math.max(least, rig.dist * Math.max((bx - ax) / Math.max(0.1, x1 - x0), (by - ay) / Math.max(0.1, y1 - y0)));
    }
    return rig;
  }

  aim(rig: Rig): void {
    this.goal = rig;
  }
  /** What the camera looks at now. */
  get target(): Readonly<{ x: number; y: number; z: number; dist: number }> {
    return this.at;
  }
  /** At once. */
  cut(rig: Rig): void {
    this.goal = rig;
    this.at = { ...rig };
  }
  /** `soft`: how many ms until half of the way is done. */
  follow(dt: number, soft: number): void {
    const k = soft <= 0 ? 1 : 1 - 0.5 ** (dt / soft);
    for (const key of ["x", "y", "z", "dist", "yaw", "pitch"] as const) this.at[key] += (this.goal[key] - this.at[key]) * k;
  }

  /** In the world, what is to the right on the screen, and what is up on it. */
  get side(): THREE.Vector3 {
    this.axes(this.at.yaw + this.tilt.yaw, this.at.pitch);
    return RIGHT;
  }
  get up(): THREE.Vector3 {
    this.axes(this.at.yaw + this.tilt.yaw, this.at.pitch);
    return UP;
  }

  render(): void {
    this.measure();
    if (!this.w) return;
    const { x, y, z, dist, yaw, pitch } = this.at;
    this.axes(yaw + this.tilt.yaw, Math.max(0.05, Math.min(Math.PI / 2 - 0.01, pitch + this.tilt.pitch)));
    this.camera.position.set(x + BACK.x * dist, y + BACK.y * dist, z + BACK.z * dist);
    this.camera.up.copy(UP);
    this.camera.lookAt(x, y, z);
    this.camera.updateMatrixWorld();
    this.sky.mesh.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }

  /** A picture that takes too long is drawn a little coarser from then on. */
  pace(dt: number): void {
    if (this.watched || dt > 200) return;
    this.slow = this.slow * 0.96 + (dt > 24 ? 0.04 : 0);
    if (this.slow < 0.6 || this.ratio <= 1) return;
    this.slow = 0;
    this.resize(Math.max(1, this.ratio - 0.5));
  }

  /* ---------------- between the window and the floor ---------------- */

  /** `x` and `y` as in a pointer event. */
  ground(x: number, y: number, height = 0): Tile | null {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width) return null;
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera);
    const { origin, direction } = this.ray.ray;
    if (direction.y > -0.01) return null;
    const k = (height - origin.y) / direction.y;
    return { x: origin.x + direction.x * k, z: origin.z + direction.z * k };
  }

  /** In pixels of the window. */
  onScreen(x: number, y: number, z: number): { x: number; y: number } {
    P.set(x, y, z).project(this.camera);
    return { x: ((P.x + 1) / 2) * this.w, y: ((1 - P.y) / 2) * this.h };
  }

  dispose(): void {
    this.sizes?.disconnect();
    this.sky.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}

/* ---------------- the sky ---------------- */

export type SkyLook = { top: number; mid: number; low: number; /** 0 to 1. */ stars?: number };

/** Three colors from above to below, and stars. It changes softly from one look to another. */
export class Sky {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly u = {
    top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, stars: { value: 0 }, time: { value: 0 },
  };
  private readonly goal = { top: new THREE.Color(), mid: new THREE.Color(), low: new THREE.Color(), stars: 0 };

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(300, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
        vertexShader: "varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `
          varying vec3 dir; uniform vec3 top, mid, low; uniform float stars, time;
          float rand(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          void main() {
            vec3 d = normalize(dir);
            vec3 c = d.y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.7, d.y)) : mix(mid, low, smoothstep(0.0, 0.75, -d.y));
            if (stars > 0.0) {
              vec3 cell = floor(d * 120.0);
              float r = rand(cell);
              vec3 mid_ = (cell + 0.5 + 0.35 * (vec3(rand(cell + 1.0), rand(cell + 2.0), rand(cell + 3.0)) - 0.5)) / 120.0;
              float far = length(d - normalize(mid_)) * 120.0;
              float twinkle = 0.75 + 0.25 * sin(time * 0.0016 + r * 400.0);
              c += step(0.982, r) * smoothstep(0.1 + 0.12 * fract(r * 91.0), 0.0, far) * (0.35 + 0.65 * fract(r * 37.0)) * twinkle * stars;
            }
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
            // Without this a soft sky gets rings on many screens.
            gl_FragColor.rgb += (rand(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 200.0;
          }`,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }

  turn(look: SkyLook, atOnce = false): void {
    for (const k of ["top", "mid", "low"] as const) this.goal[k].setHex(look[k]);
    this.goal.stars = look.stars ?? 0;
    if (atOnce) this.frame(0, 0);
  }

  /** `soft`: ms until half of the way is done. */
  frame(dt: number, soft: number): void {
    const k = soft <= 0 ? 1 : 1 - 0.5 ** (dt / soft);
    for (const c of ["top", "mid", "low"] as const) this.u[c].value.lerp(this.goal[c], k);
    this.u.stars.value += (this.goal.stars - this.u.stars.value) * k;
    this.u.time.value += dt;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
