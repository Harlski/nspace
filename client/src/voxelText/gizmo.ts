/**
 * Outline of the selected / hovered text, the tile below it lit up with a line down to it, and,
 * while the axis sliders are up, colored bars for the directions they move it.
 */
import * as THREE from "three";
import type { VoxelTextLayer } from "./layer.js";

const BOX_EDGES = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
/** Per mark: the box, the text's footprint and the line down. */
const MAX_POINTS = (BOX_EDGES.length + 4) * 2;
/** Just above the surface, so the lit tile doesn't flicker into it. */
const TILE_LIFT = 0.03;
/** How long a found surface height is trusted, in case blocks change below. */
const SURFACE_TTL_MS = 400;

const COLORS = {
  selected: new THREE.Color(0xfbbf24),
  ghost: new THREE.Color(0xfbbf24),
  hover: new THREE.Color(0xffffff),
  invalid: new THREE.Color(0xf87171),
} as const;

/** Same colors as the sliders (`.vtext__axis--*` in style.css). */
const AXIS_COLORS = [0xf87171, 0x4ade80, 0x60a5fa] as const;
const AXIS_LENGTH = 3.2;
const AXIS_THICKNESS = 0.06;

export type GizmoMark = { id: string; look: keyof typeof COLORS };

export class VoxelTextGizmo {
  readonly group = new THREE.Group();
  readonly lines: THREE.LineSegments;
  /** Lit tile under the text: once as seen, once faintly where blocks or the text cover it. */
  private readonly tile = new THREE.Group();
  private readonly tileGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly tileMaterials: THREE.ShaderMaterial[];
  private readonly tileColor = { value: new THREE.Color() };
  private readonly axes = new THREE.Group();
  private surface = { key: "", y: 0, at: 0 };
  private readonly pos = new Float32Array(MAX_POINTS * 3);
  private readonly col = new Float32Array(MAX_POINTS * 3);
  private count = 0;

  /** @param surfaceYBelow height of what is straight below a point */
  constructor(private readonly surfaceYBelow: (x: number, y: number, z: number) => number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.lines = new THREE.LineSegments(g, mat);
    this.lines.renderOrder = 900;
    this.lines.frustumCulled = false;
    this.lines.raycast = () => {};
    this.lines.visible = false;
    this.tileMaterials = [
      this.tileMaterial(1, THREE.LessEqualDepth),
      this.tileMaterial(0.42, THREE.GreaterDepth),
    ];
    for (const m of this.tileMaterials) {
      const mesh = new THREE.Mesh(this.tileGeometry, m);
      mesh.renderOrder = 899;
      mesh.raycast = () => {};
      this.tile.add(mesh);
    }
    this.tile.name = "voxelTextTile";
    this.tile.visible = false;
    AXIS_COLORS.forEach((color, i) => {
      const size = new THREE.Vector3().setScalar(AXIS_THICKNESS).setComponent(i, AXIS_LENGTH);
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(size.x, size.y, size.z),
        new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
      );
      bar.renderOrder = 901;
      bar.raycast = () => {};
      this.axes.add(bar);
    });
    this.axes.name = "voxelTextAxes";
    this.axes.visible = false;
    this.group.add(this.tile, this.lines, this.axes);
  }

  update(layer: VoxelTextLayer, marks: readonly GizmoMark[], axes = false): void {
    this.count = 0;
    this.tile.visible = false;
    for (const m of marks.slice(0, 2)) this.addMark(layer, m);
    const picked = axes ? marks.find((m) => m.look !== "hover") : undefined;
    const c = picked && layer.corners(picked.id);
    this.axes.visible = !!c;
    if (c) {
      this.axes.position.setScalar(0);
      for (const p of c) this.axes.position.addScaledVector(p, 1 / c.length);
    }
    this.lines.visible = this.count > 0;
    if (!this.count) return;
    const g = this.lines.geometry;
    g.setDrawRange(0, this.count);
    g.getAttribute("position").needsUpdate = true;
    g.getAttribute("color").needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.tileGeometry.dispose();
    for (const m of this.tileMaterials) m.dispose();
    this.lines.geometry.dispose();
    (this.lines.material as THREE.Material).dispose();
    for (const bar of this.axes.children as THREE.Mesh[]) {
      bar.geometry.dispose();
      (bar.material as THREE.Material).dispose();
    }
  }

  /** White frame around the mark's color, to stand out on blocks of any color. */
  private tileMaterial(strength: number, depthFunc: THREE.DepthModes): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { uColor: this.tileColor, uStrength: { value: strength } },
      vertexShader: `
        varying vec2 vAt;
        void main() {
          vAt = uv - 0.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uStrength;
        varying vec2 vAt;
        void main() {
          float frame = step(0.42, max(abs(vAt.x), abs(vAt.y)));
          gl_FragColor = vec4(mix(uColor, vec3(1.0), frame), mix(0.6, 0.95, frame) * uStrength);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      depthFunc,
      toneMapped: false,
    });
  }

  private addMark(layer: VoxelTextLayer, mark: GizmoMark): void {
    const c = layer.corners(mark.id, 0.04);
    const spec = layer.get(mark.id);
    if (!c || !spec) return;
    const color = COLORS[mark.look];
    for (const i of BOX_EDGES) this.push(c[i]!, color, 1);
    if (mark.look === "hover") return;
    const tx = Math.round(spec.x);
    const tz = Math.round(spec.z);
    const bottom = spec.y - spec.unit / 2;
    const y = this.surfaceAt(tx, bottom, tz) + TILE_LIFT;
    this.tile.position.set(tx, y, tz);
    this.tileColor.value.copy(color);
    this.tile.visible = true;
    const at = (x: number, z: number) => new THREE.Vector3(x, y, z);
    // The text's footprint on that surface, and how high it hangs above it.
    const flat = spec.facing === "flat";
    const mid = (a: number, b: number) => c[a]!.clone().add(c[b]!).multiplyScalar(0.5);
    const left = flat ? mid(0, 7) : mid(0, 3);
    const right = flat ? mid(1, 6) : mid(1, 2);
    if (bottom < y + 0.1) return;
    const center = at(spec.x, spec.z);
    for (const p of [left.setY(y), right.setY(y)]) this.push(p, color, 0.7);
    for (const p of [center, center.clone().setY(bottom)]) this.push(p, color, 0.7);
  }

  private surfaceAt(x: number, y: number, z: number): number {
    const key = `${x},${z},${y.toFixed(2)}`;
    const now = performance.now();
    if (key !== this.surface.key || now - this.surface.at > SURFACE_TTL_MS) {
      // From a little above the feet: they may rest exactly on the block.
      this.surface = { key, y: this.surfaceYBelow(x, y + 0.05, z), at: now };
    }
    return this.surface.y;
  }

  private push(p: THREE.Vector3, color: THREE.Color, strength: number): void {
    const o = this.count * 3;
    p.toArray(this.pos, o);
    this.col[o] = color.r * strength;
    this.col[o + 1] = color.g * strength;
    this.col[o + 2] = color.b * strength;
    this.count++;
  }
}
