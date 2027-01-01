import * as THREE from "three";
import { Game } from "../game/Game.js";
import { terrainObstacleHeight } from "../game/grid.js";
import { stageCamera, type StageView } from "../game/stageView.js";
import type { PlayerState } from "../types.js";
import { Fingers } from "../util/fingers.js";
import type { Look, MarkKind, RoomLayout, Walk } from "./api.js";
import { drawBanners } from "./banners.js";
import { HeatScale } from "./heatScale.js";
import type { Pose } from "./timeline.js";
import { TwoFingers } from "./twoFingers.js";
import { WorldPlayer, type World } from "./world.js";

/** Everything here draws on top of the room, so tall blocks never hide what the player did. */
const ORDER = { dim: 900, heat: 910, screen: 915, trail: 920, mark: 930, actor: 940, pointer: 950 } as const;

const MIN_VIEW = 6;
const MAX_VIEW = 220;
const DEFAULT_VIEW = 24;
/** Following catches up this fast (per second). */
const FOLLOW_RATE = 7;
const TURN_RATE = 12;
/** A jump longer than this moves the view there at once. */
const FOLLOW_JUMP_TILES = 14;

/** The game's own angle, looking down along the diagonal of a cube. */
export const GAME_TILT = Math.atan(Math.SQRT1_2);
const MIN_TILT = (14 * Math.PI) / 180;
/** Not quite straight down, where a camera has no "up". */
const TOP_TILT = (89.7 * Math.PI) / 180;
const DRAG_TURN = 0.007;
const DRAG_TILT = 0.005;
/** A press that moves less than this is a click. */
const CLICK_PX = 5;
/** … or a finger, which is never that steady. */
const TAP_PX = 10;
/** Clicking picks a player this near on screen. */
const PICK_PX = 34;
const SAME_SPOT_PX = 8;
/** Names and looks are looked at again this often. */
const LOOKS_EVERY_MS = 250;

const MAX_TRAIL_QUADS = 6000;
const TRAIL_WIDTH = 0.16;
const DASH = 0.34;
const DASH_GAP = 0.26;

const PAST = new THREE.Color("#84b9f3");
const NOW = new THREE.Color("#ffffff");
const POINTER = new THREE.Color("#ffd23f");
const SCREEN = new THREE.Color("#ffd23f");

/** One player to draw now. */
export type ShownPerson = {
  address: string;
  name: string;
  look: Look;
  pose: Pose;
  /** What they are saying, and how long ago they said it on the viewer's clock. */
  said: { text: string; ageMs: number } | null;
};

/** What the player had on screen: middle, size and turn (in radians), in tiles. */
export type Screen = { x: number; z: number; high: number; wide: number; yaw: number };

export type View = { x: number; z: number; yaw: number; tilt: number; size: number };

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

  constructor(renderOrder: number) {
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
    this.mesh.renderOrder = renderOrder;
  }

  clear(): void {
    this.quads = 0;
  }

  /** A straight line on the ground. */
  line(ax: number, az: number, bx: number, bz: number, width: number, color: THREE.Color, alpha: number): void {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.001) return;
    const side = width / 2 / len;
    this.quad(ax, 0.06, az, bx, 0.06, bz, (az - bz) * side, (bx - ax) * side, color, alpha);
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
  else if (kind === "refused") badge("#dc3c3d", "–");
  else if (kind === "mine" || kind === "mine_start") badge("#a86a00", "◆");
  else badge("#2370cd", "+");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** An arrow like the one on a desktop, drawn so its tip is on the spot. */
function pointerTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.beginPath();
  for (const [x, y] of [[6, 4], [6, 50], [18, 39], [26, 57], [35, 53], [27, 36], [43, 36]] as const) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = "#ffd23f";
  g.strokeStyle = "#0b1119";
  g.lineWidth = 5;
  g.lineJoin = "round";
  g.stroke();
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class ReplayStage {
  /** Keep the player in the middle. Turned off by dragging the view. */
  follow = true;
  roomId = "";
  onFollowChange: (on: boolean) => void = () => {};
  /** Somebody in the room was clicked. */
  onPick: (address: string) => void = () => {};
  onViewChange: () => void = () => {};

  readonly game: Game;
  private readonly world: WorldPlayer;
  private readonly view: View = { x: 0, z: 0, yaw: 0, tilt: GAME_TILT, size: DEFAULT_VIEW };
  private targetYaw = 0;
  private targetTilt = GAME_TILT;
  private gliding = false;
  /** All of a floor that is played on, as it was in view for the players. And how much was in view before that. */
  private field: { view: StageView; before: number; fresh: boolean } | null = null;
  private readonly root = new THREE.Group();
  private readonly dim = makeDim();
  private readonly trail = new Trail(ORDER.trail);
  private readonly pointerTrail = new Trail(ORDER.pointer);
  private readonly pointer: THREE.Sprite;
  private heat: THREE.Mesh | null = null;
  private readonly ring: THREE.Mesh;
  /** The Subject again, faintly over everything, so a wall never hides them. */
  private readonly ghost: THREE.Sprite;
  private readonly marks: THREE.Sprite[] = [];
  private readonly markTextures = new Map<MarkKind, THREE.Texture>();
  private people = new Map<string, { x: number; y: number; z: number }>();
  private peopleSig = "";
  private looksAt = 0;
  private target = "";
  private subject = "";
  private dots: number | null = null;
  private readonly unlisten: (() => void)[] = [];

  /** `host` holds the picture, `input` lies over it and takes the pointer. */
  constructor(private readonly host: HTMLElement, private readonly input: HTMLElement) {
    this.game = new Game(host);
    drawBanners(this.game);
    this.world = new WorldPlayer(this.game);
    host.style.pointerEvents = "none";
    this.ghost = new THREE.Sprite(overlay(new THREE.SpriteMaterial({ color: "#9dc8f7", toneMapped: false, opacity: 0.45 })));
    this.ghost.center.set(0.5, 0);
    const d = this.game.avatarIdenticonDiameter();
    this.ghost.scale.set(d, d, 1);
    this.ghost.renderOrder = ORDER.actor + 1;
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.46, 32),
      overlay(new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, toneMapped: false }))
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = ORDER.actor;
    this.pointer = new THREE.Sprite(overlay(new THREE.SpriteMaterial({ map: pointerTexture(), toneMapped: false })));
    this.pointer.center.set(0.09, 0.94);
    this.pointer.renderOrder = ORDER.pointer + 1;
    this.ring.visible = this.ghost.visible = this.pointer.visible = false;
    this.root.add(this.dim, this.trail.mesh, this.pointerTrail.mesh, this.pointer, this.ring, this.ghost);
    this.game.overlayView().scene.add(this.root);
    this.listen();
  }

  /** Show a room as it is now, or a plain floor of `bounds` when its layout is gone. */
  showRoom(roomId: string, layout: RoomLayout | null, bounds: RoomLayout["roomBounds"], focus: { x: number; z: number }): void {
    this.showWorld({ roomId, layout: layout ?? { roomId, roomBounds: bounds }, changes: [] }, 0, focus);
  }

  /** Show a room as it was at `t`. Cheap to call every frame. */
  showWorld(world: World, t: number, focus: { x: number; z: number }): void {
    if (!this.world.show(world, t)) return;
    this.roomId = world.roomId;
    Object.assign(this.view, { x: focus.x, z: focus.z });
    this.gliding = false;
    this.peopleSig = "";
    this.applyView();
  }

  setActorPicture(dataUrl: string | null): void {
    if (!dataUrl) {
      this.ghost.material.map = null;
      this.ghost.material.color.set("#9dc8f7");
      this.ghost.material.needsUpdate = true;
      return;
    }
    new THREE.TextureLoader().load(dataUrl, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      this.ghost.material.map = tex;
      this.ghost.material.color.set("#ffffff");
      this.ghost.material.needsUpdate = true;
      this.game.overlayView().requestFrame();
    });
  }

  /**
   * Everybody to draw now. `subject` gets the ring; `target` is who the camera follows.
   * They are the game's own avatars, with its name labels and chat bubbles.
   */
  setPeople(list: readonly ShownPerson[], subject: string, target: string): void {
    const at = new Map<string, { x: number; y: number; z: number }>();
    for (const { address, pose } of list) at.set(address, { x: pose.x, y: this.heightOf(pose), z: pose.z });
    this.people = at;
    this.target = target;
    this.subject = subject;
    const sig = list.map((p) => `${p.address}\0${p.name}`).join("\n");
    const now = performance.now();
    if (sig !== this.peopleSig || now - this.looksAt > LOOKS_EVERY_MS) {
      this.peopleSig = sig;
      this.looksAt = now;
      this.game.syncState(
        list.map((p): PlayerState => ({
          ...p.look,
          address: p.address,
          displayName: p.name,
          ...at.get(p.address)!,
          vx: 0,
          vz: 0,
        }))
      );
    }
    this.game.poseOthers([...at].map(([address, p]) => ({ address, ...p })));
    this.game.setChatBubbles(list.flatMap((p) => (p.said ? [{ address: p.address, ...p.said }] : [])));
    const me = at.get(subject);
    this.ring.visible = this.ghost.visible = me !== undefined;
    if (me) {
      this.ring.position.set(me.x, me.y + 0.05, me.z);
      this.ghost.position.set(me.x, me.y, me.z);
    }
  }

  /** Where the mouse was, with the way it came; null when there was none over the room. */
  setPointer(at: { x: number; z: number } | null, trail: readonly { x: number; z: number; fresh: number }[], screen: Screen | null): void {
    this.pointer.visible = at !== null;
    if (at) {
      const size = this.view.size * 0.045;
      this.pointer.scale.set(size, size, 1);
      this.pointer.position.set(at.x, 0.1, at.z);
    }
    this.pointerTrail.clear();
    const width = this.view.size * 0.004;
    for (let i = 1; i < trail.length; i++) {
      const [a, b] = [trail[i - 1]!, trail[i]!];
      this.pointerTrail.line(a.x, a.z, b.x, b.z, width, POINTER, b.fresh * 0.8);
    }
    if (screen) {
      const c = screenCorners(screen);
      c.forEach((p, i) => {
        const q = c[(i + 1) % 4]!;
        this.pointerTrail.line(p.x, p.z, q.x, q.z, width * 1.3, SCREEN, 0.85);
      });
    }
    this.pointerTrail.commit();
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

  /** Picture dots for each CSS pixel; null for what the screen has. */
  setDots(dots: number | null): void {
    this.dots = dots;
    this.resize();
  }

  private resize(): void {
    this.game.resize(this.dots ?? undefined);
    this.applyView();
  }

  /** Of one picture: without the ring below whoever this replay is about. */
  withoutRing(): void {
    this.ring.visible = this.ghost.visible = false;
  }

  /** Everything that is not part of the room itself, for a Clip. */
  setOverlays(on: boolean): void {
    this.root.visible = on;
    this.game.overlayView().requestFrame();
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

  setFollow(on: boolean): void {
    if (this.follow === on) return;
    this.follow = on;
    this.onFollowChange(on);
  }

  /** To the next quarter, from any angle. */
  turn(quarters: number): void {
    const q = Math.PI / 2;
    const at = this.targetYaw / q;
    this.targetYaw = (Math.abs(at - Math.round(at)) < 0.01 ? Math.round(at) + quarters : quarters > 0 ? Math.ceil(at) : Math.floor(at)) * q;
    this.onViewChange();
  }

  /** Moves over to who is followed now, however far that is, instead of jumping there. */
  glide(): void {
    this.gliding = true;
  }

  /** Straight down, and back to the game's angle. */
  toggleTop(): void {
    this.targetTilt = this.isTop ? GAME_TILT : TOP_TILT;
    this.onViewChange();
  }

  get isTop(): boolean {
    return this.targetTilt > TOP_TILT - 0.02;
  }

  getView(): View {
    return { ...this.view };
  }

  /** At once, without easing. */
  setView(v: Partial<View>): void {
    Object.assign(this.view, v);
    if (v.yaw !== undefined) this.targetYaw = v.yaw;
    if (v.tilt !== undefined) this.targetTilt = Math.min(TOP_TILT, Math.max(MIN_TILT, v.tilt));
    this.view.tilt = this.targetTilt;
    this.applyView();
  }

  /** Look at what the player had on screen, all of it. */
  lookThrough(s: Screen): void {
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    this.setView({ x: s.x, z: s.z, yaw: s.yaw, tilt: GAME_TILT, size: Math.max(s.high, s.wide / aspect) * 1.04 });
  }

  /** Where the camera would follow now. */
  targetAt(): { x: number; y: number; z: number } | null {
    return this.people.get(this.target) ?? null;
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

  /** Instead of following one player, for as long as nobody moves the view by hand. */
  setField(view: StageView | null): void {
    if (view && this.field) this.field.view = view;
    else if (view) this.field = { view, before: this.view.size, fresh: true };
    else if (this.field) {
      if (this.follow) this.view.size = this.field.before;
      this.field = null;
    }
  }

  private frameField(dtSec: number): void {
    const { view, fresh } = this.field!;
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    const goal = stageCamera(view, { width, height, yaw: this.view.yaw });
    const f = fresh ? 1 : 1 - Math.exp(-FOLLOW_RATE * dtSec);
    this.view.x += (goal.x - this.view.x) * f;
    this.view.z += (goal.z - this.view.z) * f;
    this.view.size += (goal.frustum - this.view.size) * f;
    this.field!.fresh = false;
  }

  frame(dtSec: number): void {
    if (this.field && this.follow) this.frameField(dtSec);
    const at = this.follow && !this.field ? this.targetAt() : null;
    if (at) {
      const dx = at.x - this.view.x;
      const dz = at.z - this.view.z;
      const far = Math.hypot(dx, dz);
      if (far < 1) this.gliding = false;
      const f = far > FOLLOW_JUMP_TILES && !this.gliding ? 1 : 1 - Math.exp(-FOLLOW_RATE * dtSec);
      this.view.x += dx * f;
      this.view.z += dz * f;
    }
    const ease = (now: number, to: number): number =>
      Math.abs(to - now) < 0.002 ? to : now + (to - now) * (1 - Math.exp(-TURN_RATE * dtSec));
    this.view.yaw = ease(this.view.yaw, this.targetYaw);
    this.view.tilt = ease(this.view.tilt, this.targetTilt);
    this.applyView();
    this.game.tick(dtSec);
  }

  private applyView(): void {
    const { x, z, yaw, tilt, size } = this.view;
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    const half = size / 2;
    this.game.setSceneView({ x, y: 0, z, yaw, tilt, left: -half * aspect, right: half * aspect, top: half, bottom: -half });
  }

  private heightOf(pose: Pose): number {
    if (pose.y !== undefined) return pose.y;
    const a = this.height(pose.from.x, pose.from.z, pose.from.layer);
    const b = this.height(pose.to.x, pose.to.z, pose.to.layer);
    return a + (b - a) * pose.f;
  }

  private pickPerson(clientX: number, clientY: number): string | null {
    const box = this.host.getBoundingClientRect();
    const { camera } = this.game.overlayView();
    const near: { address: string; px: number }[] = [];
    const v = new THREE.Vector3();
    for (const [address, p] of this.people) {
      v.set(p.x, p.y + 0.6, p.z).project(camera);
      const px = Math.hypot(((v.x + 1) / 2) * box.width + box.left - clientX, ((1 - v.y) / 2) * box.height + box.top - clientY);
      if (px < PICK_PX) near.push({ address, px });
    }
    near.sort((a, b) => a.px - b.px);
    // Of several on one tile, whoever is followed, and else anybody but the Subject, who is looked at already.
    const spot = near.filter((n) => n.px <= near[0]!.px + SAME_SPOT_PX && n.address !== this.subject);
    return (spot.find((n) => n.address === this.target) ?? spot[0] ?? near[0])?.address ?? null;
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
    const pointers = new Fingers();
    /** The right button, or Shift, turns the view as in the game. */
    let turning = false;
    let pressed: { x: number; y: number } | null = null;
    let fingers: TwoFingers | null = null;
    const pinching = (): TwoFingers | null => (pointers.size === 2 ? new TwoFingers(...pointers.pair()!) : null);
    on("contextmenu", (e) => e.preventDefault());
    on("pointerdown", (e) => {
      pointers.down(e, { x: e.clientX, y: e.clientY });
      this.input.setPointerCapture(e.pointerId);
      turning = e.button === 2 || e.shiftKey;
      pressed = pointers.size === 1 && !turning ? { x: e.clientX, y: e.clientY } : null;
      fingers = pinching();
    });
    on("pointermove", (e) => {
      const was = pointers.move(e, { x: e.clientX, y: e.clientY });
      if (!was) return void (fingers = pinching());
      if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < (e.pointerType === "touch" ? TAP_PX : CLICK_PX)) return;
      // What was under the finger when it landed stays under it.
      const from = pressed ?? was;
      pressed = null;
      if (fingers) {
        const m = fingers.move(...pointers.pair()!);
        if (m && m.spread !== 1) this.zoom(1 / m.spread, m.x, m.y);
        else if (m && (m.turn || m.slide)) this.swing(m.turn, m.slide * DRAG_TILT);
      } else if (turning) this.swing((was.x - e.clientX) * DRAG_TURN, (e.clientY - was.y) * DRAG_TILT);
      else if (pointers.size === 1) this.pan(from, { x: e.clientX, y: e.clientY });
    });
    on("pointerup", (e) => {
      pointers.lift(e.pointerId);
      fingers = null;
      const who = pressed && this.pickPerson(e.clientX, e.clientY);
      pressed = null;
      if (who) this.onPick(who);
    });
    on("pointercancel", (e) => {
      pointers.lift(e.pointerId);
      pressed = fingers = null;
    });
    on("wheel", (e) => {
      e.preventDefault();
      this.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0016), e.clientX, e.clientY);
    }, { passive: false });

    const resized = new ResizeObserver(() => this.resize());
    resized.observe(this.host);
    this.unlisten.push(() => resized.disconnect());
  }

  /** Turn and tilt by hand. */
  private swing(yaw: number, tilt: number): void {
    this.setView({ yaw: this.view.yaw + yaw, tilt: this.view.tilt + tilt });
    this.onViewChange();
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
    if (this.field) this.setFollow(false);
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

/** The ground a game screen shows: wider than high, but stretched away from the viewer. */
export function screenCorners(s: Screen): { x: number; z: number }[] {
  const away = s.high / 2 / Math.sin(GAME_TILT);
  const side = s.wide / 2;
  // At turn 0 the camera looks from the (+x, +z) corner.
  const a = s.yaw + Math.PI / 4;
  const [ux, uz] = [Math.sin(a), Math.cos(a)];
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([f, r]) => ({
    x: s.x + ux * away * f! + uz * side * r!,
    z: s.z + uz * away * f! - ux * side * r!,
  }));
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
