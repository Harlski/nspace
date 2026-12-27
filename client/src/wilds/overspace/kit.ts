/** Building blocks shared by the looks of the Overspace. */
import * as THREE from "three";
import type { Tile } from "./layout.js";

/** `at` is the middle of the bottom face. */
export type Box = { at: readonly [number, number, number]; size: readonly [number, number, number]; color: number };

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const smooth = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Same numbers every time, so a look is the same place on every visit. */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function tileDice(x: number, z: number): number {
  return dice((x + 50) * 131 + (z + 50) * 7919)();
}

export function shade(rgb: number, by: number): number {
  return new THREE.Color(rgb).multiplyScalar(by).getHex();
}

export function mix(a: number, b: number, t: number): number {
  return new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
}

const RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const UP = new THREE.Vector3(-1, 2, -1).normalize();
const INTO = new THREE.Vector3(-1, -1, -1).normalize();

/** The spot that appears `right` and `up` of the island's middle on screen, `depth` behind it. */
export function inView(right: number, up: number, depth: number): THREE.Vector3 {
  return new THREE.Vector3().addScaledVector(RIGHT, right).addScaledVector(UP, up).addScaledVector(INTO, depth);
}

export const screenRight = (p: THREE.Vector3): number => p.dot(RIGHT);
export const screenUp = (p: THREE.Vector3): number => p.dot(UP);

const UNIT = new THREE.BoxGeometry(1, 1, 1);

/** Daylight painted on: top, right and left side as the camera sees them. Whites stay white. */
function lightOn(nx: number, ny: number, nz: number): number {
  if (ny > 0.5) return 1;
  if (ny < -0.5) return 0.45;
  return Math.abs(nx) > Math.abs(nz) ? 0.84 : 0.7;
}

/** Many boxes as one mesh with a colour each. */
export function boxMesh(
  boxes: readonly Box[],
  material: THREE.MeshBasicMaterialParameters = {}
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const src = UNIT.getAttribute("position");
  const nor = UNIT.getAttribute("normal");
  const idx = UNIT.getIndex()!;
  const n = src.count;
  const position = new Float32Array(boxes.length * n * 3);
  const color = new Float32Array(boxes.length * n * 3);
  const index: number[] = [];
  const c = new THREE.Color();
  boxes.forEach((b, i) => {
    for (let v = 0; v < n; v++) {
      const o = (i * n + v) * 3;
      position[o] = b.at[0] + src.getX(v) * b.size[0];
      position[o + 1] = b.at[1] + (src.getY(v) + 0.5) * b.size[1];
      position[o + 2] = b.at[2] + src.getZ(v) * b.size[2];
      c.setHex(b.color).multiplyScalar(lightOn(nor.getX(v), nor.getY(v), nor.getZ(v))).toArray(color, o);
    }
    for (let k = 0; k < idx.count; k++) index.push(i * n + idx.getX(k));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geo.setIndex(index);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, ...material }));
}

let softDot: THREE.CanvasTexture | null = null;
/** Soft round patch that always faces the camera: mist, halos. The picture is shared, never freed. */
export function softSprite(color: number, width: number, height: number, opacity: number): THREE.Sprite {
  if (!softDot) {
    const n = 128;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = n;
    const g = canvas.getContext("2d")!;
    const fade = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.45, "rgba(255,255,255,.45)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, n, n);
    softDot = new THREE.CanvasTexture(canvas);
    softDot.userData.shared = true;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot, color, transparent: true, opacity, depthWrite: false }));
  s.scale.set(width, height, 1);
  return s;
}

/** A cloud of a few stacked boxes, `size` tiles wide, lighter on top. */
export function cloudBoxes(rnd: () => number, size: number, top: number, bottom: number): Box[] {
  const out: Box[] = [];
  const w = size;
  const d = size * (0.5 + rnd() * 0.2);
  const h = size * 0.2;
  out.push({ at: [0, 0, 0], size: [w, h, d], color: bottom });
  out.push({ at: [w * (rnd() - 0.5) * 0.2, h * 0.6, 0], size: [w * 0.74, h * 1.1, d * 0.78], color: mix(bottom, top, 0.55) });
  out.push({ at: [w * 0.12, h * 1.4, 0], size: [w * 0.42, h * 0.9, d * 0.52], color: top });
  out.push({ at: [-w * 0.24, h * 1.1, d * 0.1], size: [w * 0.26, h * 0.8, d * 0.4], color: top });
  return out;
}

/** Soft pool of light on the ground (not a light: those rebuild the shader of every block). */
export function glowDisc(color: number, radius: number, strength: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const geo = new THREE.RingGeometry(0.001, radius, 32, 8);
  const pos = geo.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const k = clamp01(1 - Math.hypot(pos.getX(i), pos.getY(i)) / radius);
    c.setHex(color).multiplyScalar(strength * k * k).toArray(colors, i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  mesh.position.y = 0.03;
  return mesh;
}

/** Many loose copies of one shape, moved one by one. */
export class Swarm {
  readonly mesh: THREE.InstancedMesh;
  private readonly o = new THREE.Object3D();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    // They wander far from where the first frame put them.
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  put(i: number, place: (o: THREE.Object3D) => void): void {
    this.o.position.set(0, 0, 0);
    this.o.rotation.set(0, 0, 0);
    this.o.scale.set(1, 1, 1);
    place(this.o);
    this.o.updateMatrix();
    this.mesh.setMatrixAt(i, this.o.matrix);
  }

  done(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** 1 beside `tile`, 0 from `reach` tiles away. */
export function nearness(at: { x: number; z: number } | null, tile: Tile, reach: number): number {
  return at ? smooth(1 - (Math.hypot(at.x - tile.x, at.z - tile.z) - 0.8) / reach) : 0;
}

/** Free what a look made. Textures from outside (identicons are shared) stay. */
export function disposeTree(root: THREE.Object3D, keep: ReadonlySet<THREE.Texture> = new Set()): void {
  root.traverse((o: THREE.Object3D) => {
    const m = o as Partial<THREE.Mesh>;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    // Every sprite shares the one geometry inside three.js.
    if (!(o instanceof THREE.Sprite)) m.geometry?.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      const map = (mat as THREE.MeshBasicMaterial).map;
      if (map && !map.userData.shared && !keep.has(map)) map.dispose();
      mat.dispose();
    }
  });
  root.removeFromParent();
}

// ---------------------------------------------------------------- sky

export type SkyColors = {
  top: number;
  bottom: number;
  /** 0..1: how many stars. */
  stars?: number;
};

/** The whole background, drawn straight onto the screen behind everything. */
export class SkyBackdrop {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(colors: SkyColors) {
    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(colors.top) },
        bottom: { value: new THREE.Color(colors.bottom) },
        stars: { value: colors.stars ?? 0 },
        time: { value: 0 },
        climb: { value: 0 },
      },
      vertexShader: `varying vec2 at; void main(){ at = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }`,
      fragmentShader: `
        varying vec2 at;
        uniform vec3 top, bottom;
        uniform float stars, time, climb;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec3 c = mix(bottom, top, smoothstep(0., 1., at.y + climb));
          if (stars > 0.) {
            vec2 p = gl_FragCoord.xy / 34.;
            p.y += climb * 40.;
            vec2 cell = floor(p);
            float h = hash(cell);
            if (h > 1. - stars * .22) {
              vec2 d = fract(p) - .5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - .5) * .7;
              float size = .018 + .05 * hash(cell + 1.3);
              float twinkle = .65 + .35 * sin(time * (1. + 2. * hash(cell + 5.)) + h * 90.);
              c += vec3(.85, .9, 1.) * twinkle * (1. - smoothstep(size * .4, size, length(d)));
            }
          }
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  /** `climb` 0..1: how far the player has gone up. */
  update(nowMs: number, climb: number): void {
    const u = this.mesh.material.uniforms;
    u.time!.value = (nowMs / 1000) % 1000;
    u.climb!.value = climb;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
