/**
 * The light on a zone's border when the player steps in: a low wall of light that starts where they
 * crossed, runs round the zone and fades.
 */
import * as THREE from "three";
import type { LandTile } from "./rules.js";

/** A straight piece of a shape's edge. `inX`, `inZ` point one tile into the shape. */
export type Edge = { x0: number; z0: number; x1: number; z1: number; inX: number; inZ: number };

/** The edges of any shape, holes included, in as few straight pieces as possible. */
export function outline(tiles: readonly LandTile[]): Edge[] {
  const at = (x: number, z: number): number => (z + 1000) * 4096 + x + 1000;
  const has = new Set(tiles.map((t) => at(t.x, t.z)));
  const edges: Edge[] = [];
  for (const { x, z } of tiles) {
    // Only the first tile of each straight run adds it.
    for (const side of [-1, 1]) {
      const edgeZ = (cx: number): boolean => has.has(at(cx, z)) && !has.has(at(cx, z + side));
      if (edgeZ(x) && !edgeZ(x - 1)) {
        let end = x;
        while (edgeZ(end + 1)) end++;
        const outer = z + side * 0.5;
        edges.push({ x0: x - 0.5, z0: outer, x1: end + 0.5, z1: outer, inX: 0, inZ: -side });
      }
      const edgeX = (cz: number): boolean => has.has(at(x, cz)) && !has.has(at(x + side, cz));
      if (edgeX(z) && !edgeX(z - 1)) {
        let end = z;
        while (edgeX(end + 1)) end++;
        const outer = x + side * 0.5;
        edges.push({ x0: outer, z0: z - 0.5, x1: outer, z1: end + 0.5, inX: -side, inZ: 0 });
      }
    }
  }
  return edges;
}

const WALL_HEIGHT = 1.3;
/** Light on the floor, in tiles into the zone and out of it. */
const FLOOR_IN = 0.9;
const FLOOR_OUT = 0.45;
const FLOOR_Y = 0.07;
/** Tiles a second, and the longest the light may take to get round a big zone. */
const SPEED = 28;
const LONGEST_RUN_S = 0.7;
/** How long one spot stays lit. The shader fades it over the second part. */
const LIT_S = 1.4;

const VERTEX = /* glsl */ `
  attribute float fade;
  varying float vFade;
  varying vec2 vAt;
  void main() {
    vFade = fade;
    vAt = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec3 colour;
  uniform vec2 crossedAt;
  uniform float time;
  uniform float speed;
  varying float vFade;
  varying vec2 vAt;
  void main() {
    float lit = time - distance(vAt, crossedAt) / speed;
    if (lit < 0.0) discard;
    float flash = exp(-lit * 6.0);
    float glow = 1.0 - smoothstep(0.4, ${LIT_S.toFixed(2)}, lit);
    float strength = pow(1.0 - vFade, 2.0) * (0.6 * glow + 0.4 * flash);
    gl_FragColor = vec4(mix(colour, vec3(1.0), 0.7 * flash), strength);
    #include <colorspace_fragment>
  }
`;

/** Per edge: the wall, and a strip of floor on either side. `fade` runs from 0 at the edge to 1. */
function glowGeometry(edges: readonly Edge[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const fade: number[] = [];
  for (const { x0, z0, x1, z1, inX, inZ } of edges) {
    const strip = (dx: number, dy: number, dz: number): void => {
      const y = FLOOR_Y;
      pos.push(x0, y, z0, x1, y, z1, x1 + dx, y + dy, z1 + dz);
      pos.push(x0, y, z0, x1 + dx, y + dy, z1 + dz, x0 + dx, y + dy, z0 + dz);
      fade.push(0, 0, 1, 0, 1, 1);
    };
    strip(0, WALL_HEIGHT, 0);
    strip(inX * FLOOR_IN, 0, inZ * FLOOR_IN);
    strip(-inX * FLOOR_OUT, 0, -inZ * FLOOR_OUT);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("fade", new THREE.Float32BufferAttribute(fade, 1));
  return g;
}

export class BorderGlow {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private startedAt: number | null = null;
  private endS = 0;

  constructor() {
    const uniforms = {
      colour: { value: new THREE.Color() },
      crossedAt: { value: new THREE.Vector2() },
      time: { value: 0 },
      speed: { value: SPEED },
    };
    this.mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  /** `allAtOnce`: no light running round, for players who asked for less motion. */
  start(edges: readonly Edge[], crossedAt: LandTile, colour: THREE.Color, allAtOnce = false): void {
    const far = Math.max(0, ...edges.map((e) => Math.max(Math.hypot(e.x0 - crossedAt.x, e.z0 - crossedAt.z), Math.hypot(e.x1 - crossedAt.x, e.z1 - crossedAt.z))));
    const speed = allAtOnce ? 1e6 : Math.max(SPEED, far / LONGEST_RUN_S);
    const u = this.mesh.material.uniforms;
    u.colour!.value.copy(colour);
    u.crossedAt!.value.set(crossedAt.x, crossedAt.z);
    u.speed!.value = speed;
    u.time!.value = 0;
    this.mesh.geometry.dispose();
    this.mesh.geometry = glowGeometry(edges);
    this.mesh.visible = true;
    this.startedAt = null;
    this.endS = far / speed + LIT_S;
  }

  /** Each frame. True while there is something to show. */
  update(nowMs: number): boolean {
    if (!this.mesh.visible) return false;
    this.startedAt ??= nowMs;
    const time = (nowMs - this.startedAt) / 1000;
    this.mesh.material.uniforms.time!.value = time;
    if (time >= this.endS) this.stop();
    return this.mesh.visible;
  }

  stop(): void {
    this.mesh.visible = false;
  }
}
