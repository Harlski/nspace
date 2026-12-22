/**
 * Outline of the selected / hovered text, with lines to the ground that show where it stands
 * and, while the axis sliders are up, colored lines for the directions they move it.
 */
import * as THREE from "three";
import type { VoxelTextLayer } from "./layer.js";

const BOX_EDGES = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
const MAX_POINTS = (BOX_EDGES.length + 6) * 2 + 6;
const GROUND_Y = 0.03;

const COLORS = {
  selected: new THREE.Color(0xfbbf24),
  ghost: new THREE.Color(0xfbbf24),
  hover: new THREE.Color(0xffffff),
  invalid: new THREE.Color(0xf87171),
} as const;

/** Same colors as the sliders (`.vtext__axis--*` in style.css). */
const AXES = [
  { dir: new THREE.Vector3(1, 0, 0), color: new THREE.Color(0xf87171) },
  { dir: new THREE.Vector3(0, 1, 0), color: new THREE.Color(0x4ade80) },
  { dir: new THREE.Vector3(0, 0, 1), color: new THREE.Color(0x60a5fa) },
] as const;
const AXIS_REACH = 1.6;

export type GizmoMark = { id: string; look: keyof typeof COLORS };

export class VoxelTextGizmo {
  readonly lines: THREE.LineSegments;
  private readonly pos = new Float32Array(MAX_POINTS * 3);
  private readonly col = new Float32Array(MAX_POINTS * 3);
  private count = 0;

  constructor() {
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
  }

  update(layer: VoxelTextLayer, marks: readonly GizmoMark[], axes = false): void {
    this.count = 0;
    for (const m of marks.slice(0, 2)) this.addMark(layer, m);
    const picked = axes ? marks.find((m) => m.look === "selected") : undefined;
    const c = picked && layer.corners(picked.id);
    if (c) {
      const mid = c.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(c.length);
      for (const { dir, color } of AXES) {
        for (const s of [-AXIS_REACH, AXIS_REACH]) this.push(mid.clone().addScaledVector(dir, s), color, 1);
      }
    }
    this.lines.visible = this.count > 0;
    if (!this.count) return;
    const g = this.lines.geometry;
    g.setDrawRange(0, this.count);
    g.getAttribute("position").needsUpdate = true;
    g.getAttribute("color").needsUpdate = true;
  }

  dispose(): void {
    this.lines.removeFromParent();
    this.lines.geometry.dispose();
    (this.lines.material as THREE.Material).dispose();
  }

  private addMark(layer: VoxelTextLayer, mark: GizmoMark): void {
    const c = layer.corners(mark.id, 0.04);
    const spec = layer.get(mark.id);
    if (!c || !spec) return;
    const color = COLORS[mark.look];
    for (const i of BOX_EDGES) this.push(c[i]!, color, 1);
    if (mark.look === "hover") return;
    // Where the ends touch the ground, and how high the text hangs above it.
    const flat = spec.facing === "flat";
    const mid = (a: number, b: number) => c[a]!.clone().add(c[b]!).multiplyScalar(0.5);
    const left = flat ? mid(0, 7) : mid(0, 3);
    const right = flat ? mid(1, 6) : mid(1, 2);
    if (Math.min(left.y, right.y) < GROUND_Y + 0.12) return;
    const l0 = left.clone().setY(GROUND_Y);
    const r0 = right.clone().setY(GROUND_Y);
    for (const p of [left, l0, right, r0, l0, r0]) this.push(p, color, 0.55);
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
