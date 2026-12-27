import * as THREE from "three";
import { Game } from "../game/Game.js";
import { terrainObstacleHeight } from "../game/grid.js";
import type { MarkKind, RoomLayout, Walk } from "./api.js";
import { HeatScale } from "./heatScale.js";
import type { Pose } from "./timeline.js";

/** Everything here draws on top of the room, so tall blocks never hide what the player did. */
const ORDER = { dim: 900, heat: 910, trail: 920, mark: 930, actor: 940 } as const;

const MIN_VIEW = 6;
const MAX_VIEW = 220;
const DEFAULT_VIEW = 24;
/** Following catches up this fast (per second). */
const FOLLOW_RATE = 7;
const TURN_RATE = 12;
/** A jump longer than this moves the view there at once. */
const FOLLOW_JUMP_TILES = 14;

const MAX_TRAIL_QUADS = 6000;
const TRAIL_WIDTH = 0.16;
const DASH = 0.34;
const DASH_GAP = 0.26;

const PAST = new THREE.Color("#84b9f3");
const NOW = new THREE.Color("#ffffff");

export type ShownMark = { kind: MarkKind; x: number; z: number; /** 1 = just now, 0 = gone. */ fresh: number };

function overlay<T extends THREE.Material>(material: T): T {
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;
  return material;
}

/** Darkens the room so the heat on top reads. */
function makeDim(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    overlay(
      new THREE.ShaderMaterial({
        vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: "void main() { gl_FragColor = vec4(0.02, 0.03, 0.05, 0.55); }",
      })
    )
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = ORDER.dim;
  mesh.visible = false;
  return mesh;
}

/** Ribbons on the ground: where the player walked. Rewritten every frame, it is small. */
class Trail {
  readonly mesh: THREE.Mesh;
  private readonly pos = new Float32Array(MAX_TRAIL_QUADS * 12);
  private readonly col = new Float32Array(MAX_TRAIL_QUADS * 16);
  private quads = 0;

  constructor() {
    const index: number[] = [];
    for (let i = 0; i < MAX_TRAIL_QUADS; i++) {
      const v = i * 4;
      index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      overlay(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }))
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ORDER.trail;
  }

  clear(): void {
    this.quads = 0;
  }

  /** The stretch `from`..`to` (in tiles along `pts`) of one walk. */
  add(
    pts: readonly number[],
    height: (x: number, z: number, layer: number) => number,
    opts: { from?: number; to?: number; color: THREE.Color; alpha: number; dashed: boolean }
  ): void {
    const from = opts.from ?? 0;
    const to = opts.to ?? Infinity;
    let done = 0;
    for (let i = 3; i < pts.length; i += 3) {
      const ax = pts[i - 3]!;
      const az = pts[i - 2]!;
      const bx = pts[i]!;
      const bz = pts[i + 1]!;
      const len = Math.hypot(bx - ax, bz - az);
      const a = Math.max(0, from - done);
      const b = Math.min(len, to - done);
      done += len;
      if (b - a < 0.001) continue;
      const ay = height(ax, az, pts[i - 1]!) + 0.04;
      const by = height(bx, bz, pts[i + 2]!) + 0.04;
      const ux = (bx - ax) / len;
      const uz = (bz - az) / len;
      const step = opts.dashed ? DASH + DASH_GAP : b - a;
      for (let s = a; s < b; s += step) {
        const e = Math.min(b, s + (opts.dashed ? DASH : step));
        this.quad(
          ax + ux * s, ay + (by - ay) * (s / len), az + uz * s,
          ax + ux * e, ay + (by - ay) * (e / len), az + uz * e,
          -uz * TRAIL_WIDTH * 0.5, ux * TRAIL_WIDTH * 0.5,
          opts.color, opts.alpha
        );
      }
    }
  }

  private quad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    sideX: number, sideZ: number,
    c: THREE.Color, alpha: number
  ): void {
    if (this.quads >= MAX_TRAIL_QUADS) return;
    const p = this.quads * 12;
    this.pos.set(
      [ax - sideX, ay, az - sideZ, ax + sideX, ay, az + sideZ, bx - sideX, by, bz - sideZ, bx + sideX, by, bz + sideZ],
      p
    );
    for (let v = 0; v < 4; v++) this.col.set([c.r, c.g, c.b, alpha], this.quads * 16 + v * 4);
    this.quads++;
  }

  commit(): void {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.quads * 6);
    g.getAttribute("position").needsUpdate = true;
    g.getAttribute("color").needsUpdate = true;
  }
}

/** Small drawn signs for what happened on a tile. */
function markTexture(kind: MarkKind): THREE.Texture {
  const size = 96;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const mid = size / 2;
  const ring = (r: number, color: string, width: number): void => {
    g.beginPath();
    g.arc(mid, mid, r, 0, Math.PI * 2);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  };
  const badge = (fill: string, glyph: string): void => {
    g.beginPath();
    g.arc(mid, mid, 36, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = "#0b1119";
    g.stroke();
    g.fillStyle = "#ffffff";
    g.font = "700 46px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(glyph, mid, mid + 3);
  };
  if (kind === "click") {
    ring(26, "#0b1119", 14);
    ring(26, "#ffffff", 7);
  } else if (kind === "blocked") badge("#dc3c3d", "✕");
  else if (kind === "repeat") badge("#dc3c3d", "↻");
  else if (kind === "mine_left") badge("#dc3c3d", "!");
  else if (kind === "mine_empty") badge("#dc3c3d", "∅");
  else if (kind === "mine" || kind === "mine_start") badge("#a86a00", "◆");
  else badge("#2370cd", "+");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class ReplayStage {
  /** Keep the player in the middle. Turned off by dragging the view. */
  follow = true;
  roomId = "";
  onFollowChange: (on: boolean) => void = () => {};

  private readonly game: Game;
  private readonly view = { x: 0, z: 0, yaw: 0, size: DEFAULT_VIEW };
  private targetYaw = 0;
  private readonly root = new THREE.Group();
  private readonly dim = makeDim();
  private readonly trail = new Trail();
  private heat: THREE.Mesh | null = null;
  private readonly actor = new THREE.Group();
  private readonly actorSprite: THREE.Sprite;
  private readonly marks: THREE.Sprite[] = [];
  private readonly markTextures = new Map<MarkKind, THREE.Texture>();
  private actorAt: { x: number; y: number; z: number } | null = null;
  private readonly unlisten: (() => void)[] = [];

  /** `host` holds the picture, `input` lies over it and takes the pointer. */
  constructor(private readonly host: HTMLElement, private readonly input: HTMLElement) {
    this.game = new Game(host);
    host.style.pointerEvents = "none";
    this.actorSprite = new THREE.Sprite(overlay(new THREE.SpriteMaterial({ color: "#9dc8f7", toneMapped: false })));
    this.actorSprite.center.set(0.5, 0);
    this.actorSprite.scale.set(1.15, 1.15, 1);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.46, 32),
      overlay(new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, toneMapped: false }))
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    ring.renderOrder = ORDER.actor;
    this.actorSprite.renderOrder = ORDER.actor + 1;
    this.actor.add(ring, this.actorSprite);
    this.actor.visible = false;
    this.root.add(this.dim, this.trail.mesh, this.actor);
    this.game.overlayView().scene.add(this.root);
    this.listen();
  }

  /** Show a room, or a plain floor of `bounds` when its layout is gone. */
  showRoom(roomId: string, layout: RoomLayout | null, bounds: RoomLayout["roomBounds"], focus: { x: number; z: number }): void {
    this.roomId = roomId;
    this.game.applyRoomLayoutSnapshot(layout ?? { roomId, roomBounds: bounds });
    Object.assign(this.view, { x: focus.x, z: focus.z });
    this.applyView();
  }

  setActorPicture(dataUrl: string): void {
    new THREE.TextureLoader().load(dataUrl, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      this.actorSprite.material.map = tex;
      this.actorSprite.material.color.set("#ffffff");
      this.actorSprite.material.needsUpdate = true;
      this.game.overlayView().requestFrame();
    });
  }

  setPose(pose: Pose | null): void {
    this.actor.visible = pose !== null;
    this.actorAt = null;
    if (!pose) return;
    const a = this.height(pose.from.x, pose.from.z, pose.from.layer);
    const b = this.height(pose.to.x, pose.to.z, pose.to.layer);
    this.actorAt = { x: pose.x, y: a + (b - a) * pose.f, z: pose.z };
    this.actor.position.set(this.actorAt.x, this.actorAt.y, this.actorAt.z);
  }

  /** Past walks fade with age. The one going on shows its way ahead faintly. */
  setTrail(walks: readonly Walk[], t: number): void {
    this.trail.clear();
    const height = (x: number, z: number, layer: number): number => this.height(x, z, layer);
    walks.forEach((w, i) => {
      const dashed = w.source === "guess";
      if (t >= w.t1) {
        const age = (walks.length - 1 - i) / walks.length;
        this.trail.add(w.pts, height, { color: PAST, alpha: 0.75 * (1 - age) + 0.08, dashed });
        return;
      }
      let length = 0;
      for (let p = 3; p < w.pts.length; p += 3) {
        length += Math.hypot(w.pts[p]! - w.pts[p - 3]!, w.pts[p + 1]! - w.pts[p - 2]!);
      }
      const at = length * ((t - w.t0) / (w.t1 - w.t0));
      this.trail.add(w.pts, height, { from: at, color: NOW, alpha: 0.35, dashed });
      this.trail.add(w.pts, height, { to: at, color: NOW, alpha: 0.9, dashed });
    });
    this.trail.commit();
  }

  setMarks(shown: readonly ShownMark[]): void {
    while (this.marks.length < shown.length) {
      const s = new THREE.Sprite(overlay(new THREE.SpriteMaterial({ toneMapped: false })));
      s.renderOrder = ORDER.mark;
      this.marks.push(s);
      this.root.add(s);
    }
    this.marks.forEach((s, i) => {
      const m = shown[i];
      s.visible = m !== undefined;
      if (!m) return;
      const map = this.markTexture(m.kind);
      if (s.material.map !== map) {
        s.material.map = map;
        s.material.needsUpdate = true;
      }
      s.material.opacity = Math.min(1, m.fresh * 2);
      const size = m.kind === "click" ? 0.7 : 0.95;
      s.scale.set(size, size, 1);
      s.position.set(m.x, this.topOf(m.x, m.z) + 0.1, m.z);
    });
  }

  /** Tile heat on the dimmed room; null for none. */
  setHeat(cells: readonly number[] | null): void {
    if (this.heat) {
      this.root.remove(this.heat);
      this.heat.geometry.dispose();
      (this.heat.material as THREE.Material).dispose();
      this.heat = null;
    }
    this.dim.visible = cells !== null;
    if (cells && cells.length > 0) {
      this.heat = heatMesh(cells);
      this.root.add(this.heat);
    }
    this.game.overlayView().requestFrame();
  }

  /** Tile under a screen point. */
  tileAt(clientX: number, clientY: number): { x: number; z: number } | null {
    const p = this.groundAt(clientX, clientY);
    return p ? { x: Math.round(p.x), z: Math.round(p.z) } : null;
  }

  /** Where the player's head is on screen, relative to the stage. */
  actorOnScreen(): { x: number; y: number } | null {
    if (!this.actorAt) return null;
    const v = new THREE.Vector3(this.actorAt.x, this.actorAt.y + 1.25, this.actorAt.z).project(this.game.overlayView().camera);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
    return { x: ((v.x + 1) / 2) * this.host.clientWidth, y: ((1 - v.y) / 2) * this.host.clientHeight };
  }

  setFollow(on: boolean): void {
    if (this.follow === on) return;
    this.follow = on;
    this.onFollowChange(on);
  }

  turn(quarters: number): void {
    this.targetYaw += (quarters * Math.PI) / 2;
  }

  /** Frame the tiles that matter, for a heatmap without a player to follow. */
  fit(b: { minX: number; maxX: number; minZ: number; maxZ: number }): void {
    this.view.x = (b.minX + b.maxX) / 2;
    this.view.z = (b.minZ + b.maxZ) / 2;
    const across = (b.maxX - b.minX + b.maxZ - b.minZ + 4) * Math.SQRT1_2;
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    this.view.size = Math.min(MAX_VIEW, Math.max(MIN_VIEW, across / Math.min(aspect, 1.6)));
    this.applyView();
  }

  frame(dtSec: number): void {
    if (this.follow && this.actorAt) {
      const dx = this.actorAt.x - this.view.x;
      const dz = this.actorAt.z - this.view.z;
      const f = Math.hypot(dx, dz) > FOLLOW_JUMP_TILES ? 1 : 1 - Math.exp(-FOLLOW_RATE * dtSec);
      this.view.x += dx * f;
      this.view.z += dz * f;
    }
    const turn = this.targetYaw - this.view.yaw;
    this.view.yaw = Math.abs(turn) < 0.002 ? this.targetYaw : this.view.yaw + turn * (1 - Math.exp(-TURN_RATE * dtSec));
    this.applyView();
    this.game.tick(dtSec);
  }

  private applyView(): void {
    const { x, z, yaw, size } = this.view;
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    const half = size / 2;
    this.game.setSceneView({ x, y: 0, z, yaw, left: -half * aspect, right: half * aspect, top: half, bottom: -half });
  }

  private block(x: number, z: number): ReturnType<ReturnType<Game["overlayView"]>["block"]> {
    const { block } = this.game.overlayView();
    const tx = Math.round(x);
    const tz = Math.round(z);
    return block(`${tx},${tz}`) ?? block(`${tx},${tz},0`);
  }

  /** Height a player on `layer` stands at. The room may have changed since. */
  private height(x: number, z: number, layer: number): number {
    if (layer < 1) return 0;
    const b = this.block(x, z);
    return b && !b.passable && !b.ramp ? terrainObstacleHeight(b) : 0;
  }

  private topOf(x: number, z: number): number {
    const b = this.block(x, z);
    return b ? terrainObstacleHeight(b) : 0;
  }

  private markTexture(kind: MarkKind): THREE.Texture {
    let t = this.markTextures.get(kind);
    if (!t) this.markTextures.set(kind, (t = markTexture(kind)));
    return t;
  }

  private groundAt(clientX: number, clientY: number): THREE.Vector3 | null {
    const ray = this.game.pickRayAt(clientX, clientY)?.ray;
    if (!ray || Math.abs(ray.direction.y) < 1e-6) return null;
    // Not `intersectPlane`: a wide orthographic view starts rays below the floor.
    return ray.origin.clone().addScaledVector(ray.direction, -ray.origin.y / ray.direction.y);
  }

  private listen(): void {
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions): void => {
      this.input.addEventListener(type, fn as EventListener, opts);
      this.unlisten.push(() => this.input.removeEventListener(type, fn as EventListener, opts));
    };
    const pointers = new Map<number, { x: number; y: number }>();
    on("pointerdown", (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.input.setPointerCapture(e.pointerId);
    });
    on("pointermove", (e) => {
      const was = pointers.get(e.pointerId);
      if (!was) return;
      if (pointers.size === 2) {
        const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
        const before = Math.hypot(was.x - other.x, was.y - other.y);
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (before > 0 && after > 0) this.zoom(before / after, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
      } else this.pan(was, { x: e.clientX, y: e.clientY });
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    const up = (e: PointerEvent): void => void pointers.delete(e.pointerId);
    on("pointerup", up);
    on("pointercancel", up);
    on("wheel", (e) => {
      e.preventDefault();
      this.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0016), e.clientX, e.clientY);
    }, { passive: false });

    const resized = new ResizeObserver(() => {
      this.game.resize();
      this.applyView();
    });
    resized.observe(this.host);
    this.unlisten.push(() => resized.disconnect());
  }

  private pan(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const a = this.groundAt(from.x, from.y);
    const b = this.groundAt(to.x, to.y);
    if (!a || !b || (a.x === b.x && a.z === b.z)) return;
    this.setFollow(false);
    this.view.x += a.x - b.x;
    this.view.z += a.z - b.z;
    this.applyView();
  }

  private zoom(by: number, clientX: number, clientY: number): void {
    const size = Math.min(MAX_VIEW, Math.max(MIN_VIEW, this.view.size * by));
    const before = this.follow ? null : this.groundAt(clientX, clientY);
    this.view.size = size;
    this.applyView();
    // The spot under the cursor stays put, unless the player holds the middle.
    const after = before && this.groundAt(clientX, clientY);
    if (before && after) {
      this.view.x += before.x - after.x;
      this.view.z += before.z - after.z;
      this.applyView();
    }
  }

  dispose(): void {
    for (const off of this.unlisten) off();
    this.setHeat(null);
    this.game.dispose();
  }
}

function heatMesh(cells: readonly number[]): THREE.Mesh {
  const scale = new HeatScale(cells);
  const n = cells.length / 4;
  const pos = new Float32Array(n * 12);
  const col = new Float32Array(n * 16);
  const index = new Uint32Array(n * 6);
  const c = new THREE.Color();
  const half = 0.47;
  for (let i = 0; i < n; i++) {
    const x = cells[i * 4]!;
    const z = cells[i * 4 + 1]!;
    const [r, g, b, a] = scale.color(cells[i * 4 + 2]!);
    c.setRGB(r, g, b, THREE.SRGBColorSpace);
    pos.set([x - half, 0.02, z - half, x + half, 0.02, z - half, x - half, 0.02, z + half, x + half, 0.02, z + half], i * 12);
    for (let v = 0; v < 4; v++) col.set([c.r, c.g, c.b, a], i * 16 + v * 4);
    const v = i * 4;
    index.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  const mesh = new THREE.Mesh(g, overlay(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  mesh.renderOrder = ORDER.heat;
  mesh.frustumCulled = false;
  return mesh;
}
