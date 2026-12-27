/** The map in the gift window: every Space drawn the way up the game shows them, to pan, zoom and tap. */
import { LAND_GAP, boundsOf, landOwnerHue, type LandRect } from "../land/rules.js";
import type { GoldPlaces, GoldSpace } from "./types.js";

type Room = GoldPlaces["rooms"][number];
type Point = { x: number; y: number };

const NS = "http://www.w3.org/2000/svg";
const FLAT = 0.54;
/** Less movement than this is a tap. */
const TAP_PX = 8;
const project = (x: number, z: number): Point => ({ x: x - z, y: (x + z) * FLAT });

/** Corners of a tile rectangle on the map. `grow`: tiles to add all round. */
export function rectPath(r: LandRect, grow = 0): string {
  const x0 = r.minX - 0.5 - grow;
  const z0 = r.minZ - 0.5 - grow;
  const x1 = r.maxX + 0.5 + grow;
  const z1 = r.maxZ + 0.5 + grow;
  const p = [project(x0, z0), project(x1, z0), project(x1, z1), project(x0, z1)];
  return `M${p.map((q) => `${q.x} ${q.y}`).join("L")}Z`;
}

const pathOf = (parts: readonly LandRect[], grow = 0): string => parts.map((p) => rectPath(p, grow)).join("");

function middleOf(parts: readonly LandRect[]): Point {
  const b = boundsOf(parts);
  return project((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2);
}

/** Where the stream camera looks so that the whole Space and the path round it are in view. */
export function goldView(parts: readonly LandRect[]): { x: number; z: number; size: number } {
  const b = boundsOf(parts);
  const across = b.maxX - b.minX + b.maxZ - b.minZ + 2;
  return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, size: across * 0.6 + 6 };
}

export class GoldMap {
  readonly root = document.createElement("div");
  private readonly svg = document.createElementNS(NS, "svg");
  private readonly label = document.createElement("div");
  private readonly shapes = new Map<number, SVGPathElement>();
  private room: Room | null = null;
  private picked: GoldSpace | null = null;
  /** Middle of the view and its width, in map units. */
  private view = { x: 0, y: 0, w: 60 };
  private widest = 60;
  private readonly fingers = new Map<number, Point>();
  private moved = 0;
  private readonly resize = new ResizeObserver(() => this.draw());

  constructor(private readonly onPick: (space: GoldSpace) => void) {
    this.root.className = "gold-map";
    this.svg.setAttribute("aria-hidden", "true");
    this.label.className = "gold-label";
    this.label.hidden = true;
    const zoom = document.createElement("div");
    zoom.className = "gold-zoom";
    for (const [sign, factor] of [["+", 0.6], ["−", 1 / 0.6]] as const) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = sign;
      // Search does the same for the keyboard and for screen readers.
      b.tabIndex = -1;
      b.setAttribute("aria-hidden", "true");
      b.addEventListener("click", () => this.zoom(factor));
      zoom.append(b);
    }
    this.root.append(this.svg, this.label, zoom);
    this.resize.observe(this.root);
    this.listen();
  }

  dispose(): void {
    this.resize.disconnect();
  }

  setRoom(room: Room): void {
    const same = this.room?.id === room.id;
    this.room = room;
    this.shapes.clear();
    const shape = (d: string, fill: string, stroke = ""): SVGPathElement => {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      p.setAttribute("fill", fill);
      if (stroke) p.setAttribute("stroke", stroke);
      return p;
    };
    const ground = room.spaces.map((s) => shape(pathOf(s.parts, LAND_GAP), "#2c3347"));
    const plaza = shape(rectPath(room.plaza), "#3b4663", "#7480a0");
    const spaces = room.spaces.map((s) => {
      const hue = landOwnerHue(s.owner);
      const p = shape(pathOf(s.parts), `hsl(${hue} 42% 32%)`, `hsl(${hue} 85% 74%)`);
      p.dataset.id = String(s.id);
      p.classList.toggle("no", s.no !== undefined);
      this.shapes.set(s.id, p);
      return p;
    });
    this.svg.replaceChildren(shape(rectPath(room.plaza, LAND_GAP), "#2c3347"), ...ground, plaza, ...spaces);
    if (!same) this.fit();
    this.draw();
  }

  pick(space: GoldSpace | null, show = false): void {
    this.picked = space;
    for (const [id, p] of this.shapes) p.classList.toggle("on", id === space?.id);
    if (space && show) {
      const m = middleOf(space.parts);
      this.view = { ...m, w: Math.min(this.view.w, 90) };
    }
    this.draw();
  }

  private fit(): void {
    const all = [this.room!.plaza, ...this.room!.spaces.flatMap((s) => s.parts)];
    const corners = all.flatMap((r) => [project(r.minX, r.minZ), project(r.maxX, r.minZ), project(r.maxX, r.maxZ), project(r.minX, r.maxZ)]);
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const { width, height } = this.size();
    this.widest = Math.max(x1 - x0 + 10, ((y1 - y0 + 10) * width) / height, 40);
    this.view = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: this.widest };
  }

  private size(): { width: number; height: number } {
    const r = this.root.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : { width: 700, height: 380 };
  }

  private zoom(factor: number, at?: Point): void {
    const { width, height } = this.size();
    const w = Math.max(16, Math.min(this.widest * 1.2, this.view.w * factor));
    const p = at ?? { x: width / 2, y: height / 2 };
    // What is under the pointer stays there.
    const shift = (this.view.w - w) / width;
    this.view = { x: this.view.x + (p.x - width / 2) * shift, y: this.view.y + (p.y - height / 2) * shift, w };
    this.draw();
  }

  private draw(): void {
    const { width, height } = this.size();
    const { x, y, w } = this.view;
    const h = (w * height) / width;
    this.svg.setAttribute("viewBox", `${x - w / 2} ${y - h / 2} ${w} ${h}`);
    this.label.hidden = !this.picked;
    if (!this.picked) return;
    this.label.textContent = this.picked.name || this.picked.ownerName;
    const m = middleOf(this.picked.parts);
    const half = this.label.offsetWidth / 2 + 6;
    const left = ((m.x - x) / w + 0.5) * width;
    const top = ((m.y - y) / h + 0.5) * height;
    this.label.style.left = `${Math.max(half, Math.min(width - half, left))}px`;
    this.label.style.top = `${Math.max(18, Math.min(height - 18, top))}px`;
  }

  private listen(): void {
    const at = (e: MouseEvent): Point => {
      const r = this.root.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    this.svg.addEventListener("pointerdown", (e) => {
      if (this.fingers.size === 0) this.moved = 0;
      this.fingers.set(e.pointerId, at(e));
      this.svg.setPointerCapture(e.pointerId);
    });
    this.svg.addEventListener("pointermove", (e) => {
      const from = this.fingers.get(e.pointerId);
      if (!from) return;
      const to = at(e);
      const other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
      this.fingers.set(e.pointerId, to);
      this.moved += Math.hypot(to.x - from.x, to.y - from.y);
      if (this.moved < TAP_PX) return;
      const perPx = this.view.w / this.size().width;
      const share = other ? 0.5 : 1;
      this.view.x -= (to.x - from.x) * perPx * share;
      this.view.y -= (to.y - from.y) * perPx * share;
      if (other) {
        const before = Math.hypot(from.x - other.x, from.y - other.y);
        const after = Math.hypot(to.x - other.x, to.y - other.y);
        if (before > 0 && after > 0) return this.zoom(before / after, { x: (to.x + other.x) / 2, y: (to.y + other.y) / 2 });
      }
      this.draw();
    });
    const up = (e: PointerEvent): void => {
      if (!this.fingers.delete(e.pointerId) || e.type !== "pointerup" || this.moved >= TAP_PX || this.fingers.size > 0) return;
      // The pointer is captured, so ask what is really under it.
      const hit = document.elementsFromPoint(e.clientX, e.clientY).find((n): n is SVGPathElement => n instanceof SVGPathElement && n.dataset.id !== undefined);
      const space = hit && this.room?.spaces.find((s) => s.id === Number(hit.dataset.id));
      if (space) this.onPick(space);
    };
    this.svg.addEventListener("pointerup", up);
    this.svg.addEventListener("pointercancel", up);
    this.root.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom(e.deltaY > 0 ? 1.18 : 1 / 1.18, at(e));
      },
      { passive: false }
    );
  }
}
