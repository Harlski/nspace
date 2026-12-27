/**
 * Three.js visuals for the Wilds room: resource nodes, gates, enemies, loot bags, attack
 * telegraphs, target ring and build-range ring. Pure view layer - all state comes from the
 * server through {@link WildsController}.
 */
import * as THREE from "three";
import type { BagWire, EnemyWire, GateWire, NodeWire, TileRect, WallStyle, WaystoneWire } from "./types.js";

export type Pickable = { kind: "node" | "enemy" | "gate" | "bag" | "waystone" | "campstone"; id: string };

type EnemyView = {
  wire: EnemyWire;
  group: THREE.Group;
  body: THREE.Object3D;
  bodyMats: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  hpBar: THREE.Group;
  hpFill: THREE.Mesh;
  from: THREE.Vector2;
  to: THREE.Vector2;
  stepStart: number;
  stepMs: number;
  flashUntil: number;
  deathAt: number;
  /** Last landed hit: squash and a small knock-back away from `knock` (unit vector). */
  hitAt: number;
  hitHeavy: boolean;
  knock: THREE.Vector2;
  /** A killing blow still on its way (attack animation): stay standing until then. */
  holdUntil: number;
};

/** Hex Pulse: swells at the attacker, flies to the target, bursts. */
type PulseView = {
  ring: THREE.Mesh;
  glow: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  chargeMs: number;
  travelMs: number;
};

type NodeView = {
  wire: NodeWire;
  group: THREE.Group;
  full: THREE.Object3D;
  depleted: THREE.Object3D;
  phase: number;
  /** Last gather hit (performance.now ms): drives a short shake. */
  shakeAt: number;
};

type TelegraphView = { group: THREE.Group; fills: THREE.Mesh[]; start: number; windupMs: number; tiles: Set<string> };

/** Short-lived effect (lightning, level-up glow); faded and removed in update(). */
/** `tick`, when set, drives the whole animation (k = 0..1) instead of the default fade. */
type FxView = {
  obj: THREE.Object3D;
  start: number;
  durMs: number;
  kind: "bolt" | "arc" | "levelUp";
  tick?: (k: number) => void;
  /** Front-half copies of the effect's meshes, kept in step with the originals each frame. */
  twins?: [THREE.Mesh, THREE.Mesh][];
  /** The cut through the player, re-aimed at the camera every frame. */
  cut?: { back: THREE.Plane; front: THREE.Plane; at: THREE.Vector3 };
};

/** Level-up looks (1 = the original pillar). */
export const LEVEL_UP_FX = [1, 2, 3, 4, 5] as const;
export type LevelUpFx = (typeof LEVEL_UP_FX)[number];

function glowMat(color: number, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Soft pool of light on the ground. Not a PointLight: a light coming or going rebuilds the
 * shader of every lit block, which shows as missing blocks during a room change.
 */
function groundGlow(color: number, radius: number, strength: number): THREE.Mesh {
  const geo = new THREE.RingGeometry(0.001, radius, 32, 8);
  const pos = geo.attributes.position!;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = Math.max(0, 1 - Math.hypot(pos.getX(i), pos.getY(i)) / radius);
    new THREE.Color(color).multiplyScalar(strength * k * k).toArray(colors, i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.rotateX(-Math.PI / 2);
  const mat = glowMat(0xffffff, 1);
  mat.vertexColors = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  return mesh;
}

const easeOut = (k: number) => 1 - (1 - k) * (1 - k);

/** Player identicon sprites draw at renderOrder 2: the back half goes before, the front half after. */
const FX_BEHIND_ORDER = 1;
const FX_FRONT_ORDER = 3;

const camDir = new THREE.Vector3();

/** Point the cut plane through `at` at the camera (horizontally): near side = front. */
function aimCut(cut: NonNullable<FxView["cut"]>, camera: THREE.Camera): void {
  camera.getWorldDirection(camDir);
  camDir.y = 0;
  if (camDir.lengthSq() < 1e-6) camDir.set(-1, 0, -1);
  camDir.normalize().negate(); // towards the camera
  cut.front.setFromNormalAndCoplanarPoint(camDir, cut.at);
  cut.back.setFromNormalAndCoplanarPoint(camDir.negate(), cut.at);
}

function syncTwins(twins: [THREE.Mesh, THREE.Mesh][]): void {
  for (const [a, b] of twins) {
    b.position.copy(a.position);
    b.quaternion.copy(a.quaternion);
    b.scale.copy(a.scale);
    b.visible = a.visible;
    (b.material as THREE.MeshBasicMaterial).opacity = (a.material as THREE.MeshBasicMaterial).opacity;
  }
}

/** Thin glowing cylinder from a to b (lightning segments). */
function segment(a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, Math.max(0.001, len), 5), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/** Jagged polyline between two points, `n` kinks, jitter `j`. */
function jagged(a: THREE.Vector3, b: THREE.Vector3, n: number, j: number): THREE.Vector3[] {
  const pts = [a.clone()];
  for (let i = 1; i < n; i++) {
    const p = a.clone().lerp(b, i / n);
    p.x += (Math.random() - 0.5) * j;
    p.y += (Math.random() - 0.5) * j * 0.5;
    p.z += (Math.random() - 0.5) * j;
    pts.push(p);
  }
  pts.push(b.clone());
  return pts;
}

const BUILD_TILE_CAP = 64;
/** Screen height (px) of floating labels; scaled per frame from the camera zoom. */
const LABEL_PX = 24;
/** How long a node wobbles after a gather hit. */
const NODE_SHAKE_MS = 280;
/** Screen width (px) of the objective progress bar. */
const BAR_PX = 64;

export type LabelPart = { text: string; color?: string };

/** Billboard text label drawn to a canvas: rounded dark pill, coloured runs of text. */
/** `plain`: no pill, outlined text instead. */
function makeLabel(bg = "rgba(15,23,42,0.85)"): { sprite: THREE.Sprite; set(parts: LabelPart[], plain?: boolean): void } {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })
  );
  sprite.renderOrder = 20;
  let last = "";
  return {
    sprite,
    set(parts, plain = false) {
      const key = JSON.stringify(parts) + (plain ? "|p" : "");
      if (key === last) return;
      last = key;
      const font = "700 44px system-ui, -apple-system, 'Segoe UI', sans-serif";
      ctx.font = font;
      const widths = parts.map((p) => ctx.measureText(p.text).width);
      const h = 64;
      const w = Math.ceil(widths.reduce((a, b) => a + b, 0)) + 40;
      canvas.width = w;
      canvas.height = h;
      ctx.font = font;
      if (!plain) {
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, h / 2);
        ctx.fill();
      }
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      let x = 20;
      parts.forEach((p, i) => {
        if (plain) {
          ctx.lineWidth = 10;
          ctx.strokeStyle = "#0b1020";
          ctx.strokeText(p.text, x, h / 2 + 2);
        }
        ctx.fillStyle = p.color ?? "#f8fafc";
        ctx.fillText(p.text, x, h / 2 + 2);
        x += widths[i]!;
      });
      tex.dispose();
      tex.needsUpdate = true;
      sprite.userData.aspect = w / h;
    },
  };
}

function barMesh(w: number, h: number, color: number, opacity: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false })
  );
  m.renderOrder = 21;
  return m;
}

const HIT_PROXY_MAT = new THREE.MeshBasicMaterial({ visible: false });

function std(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts });
}

function hitProxy(radius: number, height: number, p: Pickable): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 10), HIT_PROXY_MAT);
  m.position.y = height / 2;
  m.userData.wilds = p;
  return m;
}

function makeTree(): { full: THREE.Object3D; depleted: THREE.Object3D } {
  const full = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.6, 7), std(0x7a4a24));
  trunk.position.y = 0.3;
  full.add(trunk);
  const leaf = std(0x2f8f3a, { flatShading: true });
  const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.75, 7), leaf);
  c1.position.y = 0.85;
  const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.6, 7), leaf);
  c2.position.y = 1.25;
  full.add(c1, c2);
  const depleted = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 7), std(0x6b4423));
  depleted.position.y = 0.09;
  return { full, depleted };
}

function makeRock(copper: boolean): { full: THREE.Object3D; depleted: THREE.Object3D } {
  const full = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.38, 0),
    std(copper ? 0x6f6a66 : 0x8d9096, { flatShading: true })
  );
  body.scale.set(1.1, 0.75, 1);
  body.position.y = 0.26;
  full.add(body);
  if (copper) {
    const ore = std(0xd7802f, { flatShading: true, emissive: 0x3a1a00 });
    for (const [x, y, z] of [
      [0.2, 0.42, 0.12],
      [-0.18, 0.35, -0.16],
      [0.05, 0.5, -0.2],
    ] as const) {
      const n = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), ore);
      n.position.set(x, y, z);
      full.add(n);
    }
  }
  const depleted = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.2, 0),
    std(0x7b7e84, { flatShading: true })
  );
  depleted.scale.set(1.3, 0.4, 1.1);
  depleted.position.y = 0.06;
  return { full, depleted };
}

function makeFishingSpot(): { full: THREE.Object3D; depleted: THREE.Object3D } {
  const full = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.7 });
  for (let i = 0; i < 2; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 24), ringMat.clone());
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.03;
    r.userData.ripple = i;
    full.add(r);
  }
  const bob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), std(0xe34234));
  bob.position.y = 0.06;
  bob.userData.bob = true;
  full.add(bob);
  return { full, depleted: new THREE.Group() };
}

function makeCampfire(): { full: THREE.Object3D; depleted: THREE.Object3D } {
  const full = new THREE.Group();
  const log = std(0x6b4423);
  for (let i = 0; i < 3; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 6), log);
    l.rotation.z = Math.PI / 2;
    l.rotation.y = (i * Math.PI) / 3;
    l.position.y = 0.07;
    full.add(l);
  }
  const stones = std(0x8d9096, { flatShading: true });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07, 0), stones);
    st.position.set(Math.cos(a) * 0.34, 0.05, Math.sin(a) * 0.34);
    full.add(st);
  }
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa31a, transparent: true, opacity: 0.9 });
  for (const [r, h, y] of [
    [0.16, 0.42, 0.28],
    [0.09, 0.3, 0.36],
  ] as const) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), flameMat.clone());
    f.position.y = y;
    f.userData.flame = true;
    full.add(f);
  }
  full.add(groundGlow(0xff8a2a, 2, 0.3));
  return { full, depleted: new THREE.Group() };
}

function makeTuft(color: number, tip: number): { full: THREE.Object3D; depleted: THREE.Object3D } {
  const full = new THREE.Group();
  const m = std(color, { flatShading: true });
  const t = std(tip, { flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = 0.12 + (i % 3) * 0.08;
    const h = 0.55 + (i % 4) * 0.12;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.035, h, 4), m);
    blade.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    blade.rotation.z = Math.cos(a) * 0.15;
    full.add(blade);
    if (i % 3 === 0) {
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 6), t);
      head.position.set(Math.cos(a) * r, h + 0.04, Math.sin(a) * r);
      full.add(head);
    }
  }
  const depleted = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.06, 8), std(color));
  depleted.position.y = 0.03;
  return { full, depleted };
}

function makeMound(color: number, speck: number): { full: THREE.Object3D; depleted: THREE.Object3D } {
  const full = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    std(color, { flatShading: true })
  );
  body.scale.set(1.1, 0.55, 0.95);
  full.add(body);
  const sp = std(speck);
  for (const [x, z] of [
    [0.15, 0.1],
    [-0.18, -0.05],
    [0.02, -0.2],
  ] as const) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.1), sp);
    d.position.set(x, 0.2, z);
    full.add(d);
  }
  const depleted = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.05, 8), std(color));
  depleted.position.y = 0.025;
  return { full, depleted };
}

function makeOreRock(rock: number, ore: number, emissive = 0x000000, oreScale = 1): { full: THREE.Object3D; depleted: THREE.Object3D } {
  const full = new THREE.Group();
  const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), std(rock, { flatShading: true }));
  body.scale.set(1.1, 0.75, 1);
  body.position.y = 0.26;
  full.add(body);
  const om = std(ore, { flatShading: true, emissive, metalness: 0.4, roughness: 0.4 });
  for (const [x, y, z] of [
    [0.2, 0.42, 0.12],
    [-0.18, 0.35, -0.16],
    [0.05, 0.52, -0.2],
  ] as const) {
    const n = new THREE.Mesh(new THREE.OctahedronGeometry(0.09 * oreScale, 0), om);
    n.position.set(x, y, z);
    full.add(n);
  }
  const depleted = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), std(rock, { flatShading: true }));
  depleted.scale.set(1.3, 0.4, 1.1);
  depleted.position.y = 0.06;
  return { full, depleted };
}

function makeCrystals(color: number, emissive: number, height = 0.75): { full: THREE.Object3D; depleted: THREE.Object3D } {
  const full = new THREE.Group();
  const m = std(color, { flatShading: true, emissive, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 });
  for (const [x, z, h, tilt] of [
    [0, 0, height, 0],
    [0.18, 0.08, height * 0.65, 0.35],
    [-0.16, 0.1, height * 0.55, -0.4],
    [0.04, -0.18, height * 0.5, 0.25],
  ] as const) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.11, h, 5), m);
    c.position.set(x, h / 2, z);
    c.rotation.z = tilt;
    full.add(c);
  }
  const depleted = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 5), m.clone());
  depleted.position.y = 0.04;
  return { full, depleted };
}

export function nodeParts(kind: NodeWire["kind"]): { full: THREE.Object3D; depleted: THREE.Object3D } {
  switch (kind) {
    case "tree":
      return makeTree();
    case "fishingSpot":
      return makeFishingSpot();
    case "campfire":
      return makeCampfire();
    case "reedBed":
      return makeTuft(0x9bb04a, 0x6b4a2a);
    case "peatBank":
      return makeMound(0x4a3524, 0x2b1d12);
    case "ironVein":
      return makeOreRock(0x5c5f66, 0xb9c2cc);
    case "crystalCluster":
      return makeCrystals(0x9fd8ff, 0x1d5a8a);
    case "obsidianRock":
      return makeOreRock(0x3b3440, 0x1a1420, 0x2a0a3a, 1.6);
    case "copperRock":
      return makeRock(true);
    default:
      return makeRock(false);
  }
}

/** Decor on a wall tile, by style. Water walls are just floor colour. */
export function makeWallDecor(style: WallStyle, x: number, z: number): THREE.Object3D | null {
  const h = ((x * 73856093) ^ (z * 19349663)) >>> 0;
  const r = (n: number) => ((h >>> n) & 255) / 255;
  const g = new THREE.Group();
  switch (style) {
    case "hedge": {
      const m = std(0x2f6b2c, { flatShading: true });
      for (let i = 0; i < 2; i++) {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34 + r(i * 4) * 0.12, 0), m);
        b.position.set((r(i * 3) - 0.5) * 0.4, 0.3 + i * 0.25, (r(i * 5) - 0.5) * 0.4);
        g.add(b);
      }
      const thorn = std(0x5b3a1e);
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.3, 4), thorn);
      t.position.set(0.2, 0.75, 0.1);
      t.rotation.z = -0.6;
      g.add(t);
      return g;
    }
    case "rock": {
      const m = std(0x6f6a66, { flatShading: true });
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 + r(2) * 0.15, 0), m);
      b.scale.set(1, 1.1 + r(6) * 0.6, 1);
      b.position.y = 0.4;
      b.rotation.y = r(9) * 3;
      g.add(b);
      return g;
    }
    case "crystal": {
      const parts = makeCrystals(0xc4b5fd, 0x4c1d95, 0.9 + r(3) * 0.5);
      g.add(parts.full);
      g.rotation.y = r(7) * 3;
      return g;
    }
    case "ice": {
      const parts = makeCrystals(0xe0f2fe, 0x0c4a6e, 0.55 + r(3) * 0.45);
      g.add(parts.full);
      g.rotation.y = r(7) * 3;
      return g;
    }
    case "lava": {
      if (r(1) < 0.55) return null;
      const m = new THREE.MeshBasicMaterial({ color: 0xffc04d, transparent: true, opacity: 0.85 });
      const bub = new THREE.Mesh(new THREE.SphereGeometry(0.07 + r(4) * 0.06, 8, 6), m);
      bub.position.set((r(2) - 0.5) * 0.6, 0.04, (r(6) - 0.5) * 0.6);
      bub.userData.bubble = r(3) * 6;
      g.add(bub);
      return g;
    }
    default:
      return null;
  }
}

function makeWaystone(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.16, 8), std(0x6b7280, { flatShading: true }));
  base.position.y = 0.08;
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.25, 0.3), std(0x9ca3af, { flatShading: true }));
  pillar.position.y = 0.78;
  const rune = new THREE.Mesh(
    new THREE.BoxGeometry(0.31, 0.5, 0.31),
    std(0x67e8f9, { emissive: 0x0e7490, emissiveIntensity: 1.2 })
  );
  rune.position.y = 0.85;
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.2, 0),
    std(0xa5f3fc, { emissive: 0x22d3ee, emissiveIntensity: 1.5, transparent: true, opacity: 0.95 })
  );
  gem.position.y = 1.75;
  gem.userData.spin = true;
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.7, 32),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.45, depthWrite: false })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.03;
  halo.userData.halo = true;
  g.add(base, pillar, rune, gem, halo, groundGlow(0x67e8f9, 2, 0.22));
  return g;
}

/** Camp stone: a squat mossy marker with a warm rune - travel, ranked run, leaderboard. */
function makeCampStone(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.14, 7), std(0x57534e, { flatShading: true }));
  base.position.y = 0.07;
  const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), std(0x78716c, { flatShading: true }));
  stone.scale.set(1, 1.35, 0.8);
  stone.position.y = 0.55;
  const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), std(0x4d7c0f, { flatShading: true }));
  moss.scale.set(1.6, 0.45, 1.2);
  moss.position.set(0.05, 0.9, 0);
  const rune = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.26, 0.04),
    std(0xfbbf24, { emissive: 0xd97706, emissiveIntensity: 1.4 })
  );
  rune.position.set(0, 0.55, 0.31);
  rune.userData.pulse = true;
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.7, 0.03), std(0x7d5a35));
  flag.position.set(0.32, 0.95, -0.1);
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.16, 0.02),
    std(0xf59e0b, { emissive: 0x92400e, emissiveIntensity: 0.4 })
  );
  cloth.position.set(0.46, 1.2, -0.1);
  cloth.userData.wave = true;
  g.add(base, stone, moss, rune, flag, cloth, groundGlow(0xfbbf24, 1.5, 0.18));
  return g;
}

function makeGate(toll: boolean): THREE.Group {
  const g = new THREE.Group();
  const wood = std(toll ? 0x9a6b2f : 0x7d5a35);
  for (const dx of [-0.38, 0.38]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 0.14), wood);
    post.position.set(dx, 0.6, 0);
    g.add(post);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.18), wood);
  lintel.position.y = 1.22;
  g.add(lintel);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.22, 0.04),
    std(toll ? 0xf2c14e : 0xd8d2c4, { emissive: toll ? 0x3b2a00 : 0x000000 })
  );
  sign.position.set(0, 0.98, 0.1);
  sign.userData.sign = true;
  g.add(sign);
  // Closed bar across a locked barrier; hidden once the run has paid for it.
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.12), std(0x5b3a1e));
  bar.position.y = 0.55;
  bar.userData.bar = true;
  g.add(bar);
  // Face across the river (the gates sit on X-axis banks).
  g.rotation.y = Math.PI / 2;
  return g;
}

/** Voxel size for enemy models (a tile is ~14 voxels). */
const VOX = 0.07;

/** Small deterministic hash of an id (enemy variants). */
function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Voxel enemy model. `id` seeds a variant (palette + accessory) and a slight size jitter so
 * a zone's enemies don't all look identical. Front faces +z. Units below are voxels.
 */
export function makeEnemyBody(
  kind: EnemyWire["kind"],
  id = ""
): {
  body: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
} {
  const body = new THREE.Group();
  const mats: THREE.MeshStandardMaterial[] = [];
  const h = hashId(id || kind);
  const variant = h % 3;
  const pick = <T,>(opts: readonly T[]): T => opts[variant % opts.length]!;
  const mat = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = std(color, { flatShading: true, roughness: 0.8, ...opts });
    mats.push(m);
    return m;
  };
  const flat = (color: number) => new THREE.MeshBasicMaterial({ color });
  /** Box of w*h*d voxels; x/z = centre, y = bottom. */
  const box = (
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    hh: number,
    d: number,
    parent: THREE.Object3D = body
  ) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w * VOX, hh * VOX, d * VOX), m);
    b.position.set(x * VOX, (y + hh / 2) * VOX, z * VOX);
    parent.add(b);
    return b;
  };
  const eyesAt = (y: number, z: number, spread: number, color = 0x111111, w = 1, hh = 2) => {
    const em = flat(color);
    for (const dx of [-spread, spread]) box(em, dx, y, z, w, hh, 0.6);
  };

  if (kind === "slime") {
    const [c, core] = pick([
      [0x5fd35f, 0x2f8f2f],
      [0x4fb8e8, 0x1f6f9f],
      [0xe879b9, 0x9d3d75],
    ] as const);
    const skin = mat(c, { transparent: true, opacity: 0.88, roughness: 0.3 });
    box(mat(core), 0, 1, 0, 4, 3, 4);
    box(skin, 0, 0, 0, 9, 5, 9);
    box(skin, 0, 5, 0, 7, 2, 7);
    box(skin, 0, 7, 0, 3, 1, 3);
    eyesAt(3, 4.6, 2);
    if (variant === 2) {
      const gold = mat(0xfacc15, { metalness: 0.5, roughness: 0.4 });
      box(gold, 0, 8, 0, 4, 1, 4);
      for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]] as const) box(gold, x, 9, z, 1, 1, 1);
    } else if (variant === 1) {
      box(mat(0x3f8f2f), 0.5, 8, 0, 1, 2, 1);
      box(mat(0x6ad06a), 1.5, 9.5, 0, 2, 1, 1);
    }
  } else if (kind === "mushroom") {
    const capC = pick([0xd2453c, 0x8b5cf6, 0xb7793a] as const);
    const stem = mat(0xefe3c8);
    const cap = mat(capC);
    const spot = flat(0xffffff);
    box(stem, -1.5, 0, 0, 2, 1, 3);
    box(stem, 1.5, 0, 0, 2, 1, 3);
    box(stem, 0, 1, 0, 5, 5, 5);
    box(cap, 0, 6, 0, 11, 2, 11);
    box(cap, 0, 8, 0, 9, 2, 9);
    box(cap, 0, 10, 0, 5, 1, 5);
    for (const [x, y, z] of [[3, 10, 2], [-3, 10, -1], [0, 11, -1.5], [5.6, 7, 1], [-5.6, 7, -2], [1, 7, 5.6]] as const) {
      box(spot, x, y, z, 2, 0.6, 2);
    }
    eyesAt(3, 2.6, 1.2);
    if (variant === 1) for (const dx of [-3, 3]) box(stem, dx, 3, 0, 2, 1, 1); // little arms
  } else if (kind === "toad") {
    const [skinC, bellyC, spotC] = pick([
      [0x5a7d3a, 0xc9c27a, 0x3f5a26],
      [0x7a5a3a, 0xd8c39a, 0x553c24],
      [0x3a7d6a, 0xb7d1a0, 0x24574a],
    ] as const);
    const skin = mat(skinC, { roughness: 0.55 });
    const belly = mat(bellyC);
    box(skin, 0, 0, -1, 11, 5, 9);
    box(skin, 0, 5, -1, 9, 2, 7);
    box(belly, 0, 0, 3.6, 8, 3, 1.5);
    for (const dx of [-4.5, 4.5]) {
      box(skin, dx, 0, -4, 3, 2, 4);
      box(skin, dx * 0.8, 0, 3.5, 2, 1, 2);
      box(skin, dx * 0.6, 7, 1.5, 3, 3, 3);
      box(flat(0xfff3a0), dx * 0.6, 8, 3.1, 2, 2, 0.4);
      box(flat(0x111111), dx * 0.6, 8.4, 3.4, 1, 1.2, 0.4);
    }
    box(flat(0x3b1d1d), 0, 3, 3.7, 6, 0.6, 0.6);
    if (variant !== 0) {
      const sp = mat(spotC);
      for (const [x, z] of [[-2, -3], [3, -1], [0, -5], [-3, 1]] as const) box(sp, x, 7, z, 2, 0.5, 2);
    }
  } else if (kind === "wisp") {
    const [coreC, emis, auraC] = pick([
      [0xd9f99d, 0x84cc16, 0xbef264],
      [0xa5f3fc, 0x0891b2, 0x67e8f9],
      [0xe9d5ff, 0x9333ea, 0xd8b4fe],
    ] as const);
    const core = mat(coreC, { emissive: emis, emissiveIntensity: 1.1, transparent: true, opacity: 0.92 });
    const aura = new THREE.MeshBasicMaterial({ color: auraC, transparent: true, opacity: 0.22, depthWrite: false });
    box(core, 0, 7, 0, 5, 5, 5);
    box(aura, 0, 5.5, 0, 8, 8, 8);
    box(core, 0, 5, 0, 3, 2, 3);
    box(core, 0.5, 3, -0.5, 2, 2, 2);
    box(core, 1, 1.5, -1, 1, 1.5, 1);
    eyesAt(9, 2.6, 1, 0x1a1a2e, 1, 1);
    if (variant === 2) for (const [x, y] of [[-4, 11], [4, 10], [0, 13]] as const) box(core, x, y, 0, 1, 1, 1);
  } else if (kind === "bat") {
    const [furC, wingC] = pick([
      [0x4b3b5c, 0x2e2338],
      [0x5c4033, 0x3a281f],
      [0x2a2a33, 0x16161c],
    ] as const);
    const fur = mat(furC);
    const wing = mat(wingC, { side: THREE.DoubleSide });
    box(fur, 0, 8, 0, 5, 5, 4);
    box(fur, 0, 7, -0.5, 3, 1, 3);
    for (const dx of [-1.5, 1.5]) box(fur, dx, 13, 0, 1, 2, 1);
    eyesAt(10.5, 2.1, 1, 0xff4d4d, 1, 1);
    box(flat(0xffffff), 0.7, 8.6, 2.1, 0.5, 0.8, 0.3);
    for (const dx of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(dx * 2.5 * VOX, 10 * VOX, 0);
      w.userData.wing = dx;
      box(wing, dx * 2.5, -1, 0, 5, 3, 0.6, w);
      box(wing, dx * 5.5, -2, 0, 2, 3, 0.6, w);
      box(wing, dx * 2, -3, 0, 2, 2, 0.6, w);
      body.add(w);
    }
    if (variant === 1) box(fur, 0, 4, -1, 1, 4, 1); // tail
  } else if (kind === "golem") {
    const [stoneC, gemC, gemE] = pick([
      [0x6b6780, 0x93c5fd, 0x1e40af],
      [0xa08a6a, 0xfca5a5, 0xb91c1c],
      [0x5f6b5a, 0x86efac, 0x15803d],
    ] as const);
    const stone = mat(stoneC);
    const dark = mat(new THREE.Color(stoneC).multiplyScalar(0.75).getHex());
    const gem = mat(gemC, { emissive: gemE, emissiveIntensity: 0.9 });
    for (const dx of [-2.5, 2.5]) box(dark, dx, 0, 0, 3, 5, 4);
    box(stone, 0, 5, 0, 10, 8, 7);
    box(dark, 0, 5, 0, 8, 1, 7.2);
    box(stone, 0, 13, 0.5, 5, 4, 5);
    box(gem, 0, 8, 3.6, 3, 3, 1);
    for (const dx of [-6.5, 6.5]) {
      box(stone, dx, 4, 0, 3, 9, 4);
      box(dark, dx, 3, 0, 4, 3, 5);
    }
    eyesAt(14.5, 3.1, 1.2, gemC, 1.4, 1);
    for (const [x, y, z, hgt] of [[-4, 13, -1, 3], [4.5, 13, 0, 2], [3, 17, -1, 2]] as const) box(gem, x, y, z, 1, hgt, 1);
    if (variant === 2) {
      const moss = mat(0x4d7c2f);
      box(moss, -2, 13, -2, 4, 0.6, 3);
      box(moss, 3, 12.6, 1, 3, 0.6, 3);
    }
  } else if (kind === "imp") {
    const [skinC, emis] = pick([
      [0xc2410c, 0x7c2d12],
      [0xb91c1c, 0x7f1d1d],
      [0x7e22ce, 0x4c1d95],
    ] as const);
    const skin = mat(skinC, { emissive: emis, emissiveIntensity: 0.5 });
    const horn = mat(0x292524);
    for (const dx of [-1.2, 1.2]) box(skin, dx, 0, 0, 2, 3, 2);
    box(skin, 0, 3, 0, 5, 4, 4);
    box(skin, 0, 7, 0.5, 6, 5, 5);
    for (const dx of [-2.2, 2.2]) {
      box(horn, dx, 12, 0.5, 1, 2, 1);
      box(horn, dx * 1.3, 13.5, 0.5, 1, 1, 1);
    }
    eyesAt(9, 3.1, 1.4, 0xffe066, 1.2, 1);
    box(skin, 0, 3, -3, 1, 1, 3);
    box(skin, 0, 4, -4.5, 1, 2, 1);
    const fire = box(new THREE.MeshBasicMaterial({ color: 0xffd166 }), 4, 5, 2, 2.5, 2.5, 2.5);
    fire.userData.flame = true;
    box(skin, 3, 4, 1, 1, 3, 1);
    if (variant === 1) for (const dx of [-1, 1]) box(mat(0x450a0a, { side: THREE.DoubleSide }), dx * 3.5, 6, -2, 3, 3, 0.5); // wings
  } else if (kind === "brute") {
    const [rockC, magC] = pick([
      [0x3f3430, 0xff6a1a],
      [0x2b2b30, 0xf43f5e],
      [0x4a3b2a, 0xfacc15],
    ] as const);
    const rock = mat(rockC);
    const dark = mat(new THREE.Color(rockC).multiplyScalar(0.7).getHex());
    const magma = mat(magC, { emissive: magC, emissiveIntensity: 1.1 });
    for (const dx of [-3, 3]) box(dark, dx, 0, 0, 4, 4, 5);
    box(rock, 0, 4, 0, 13, 9, 9);
    box(rock, 0, 13, 0, 11, 2, 7);
    box(rock, 0, 11, 4, 6, 4, 4);
    eyesAt(13, 6.1, 1.5, magC, 1.2, 1);
    for (const dx of [-8.5, 8.5]) {
      box(rock, dx, 3, 1, 4, 7, 4);
      box(dark, dx, 0, 2, 5, 4, 5);
    }
    for (const [x, y, z, w] of [[3, 9, 4.6, 3], [-4, 7, 4.6, 2], [1, 5, 4.6, 4], [-2, 11, 3.6, 2]] as const) box(magma, x, y, z, w, 0.8, 0.4);
    for (const dx of [-2.5, 2.5]) {
      box(magma, dx, 15, 1, 1, 2, 1);
      box(magma, dx * 1.2, 16.5, 1, 1, 1, 1);
    }
    if (variant === 1) box(mat(0x71717a, { metalness: 0.6, roughness: 0.4 }), 0, 13, -1, 12, 3, 8); // armour plate
  } else if (kind === "wolf") {
    const [furC, darkC] = pick([
      [0xdbe4ea, 0x9fb1bf],
      [0xb8c4cf, 0x6f8090],
      [0xeef3f6, 0xb9cbd8],
    ] as const);
    const fur = mat(furC);
    const dark = mat(darkC);
    for (const [dx, dz] of [[-2, -3.5], [2, -3.5], [-2, 3], [2, 3]] as const) box(dark, dx, 0, dz, 2, 4, 2);
    box(fur, 0, 4, 0, 6, 5, 11);
    box(dark, 0, 8.6, -0.5, 4, 0.8, 9);
    box(fur, 0, 6, 6, 5, 5, 5);
    box(fur, 0, 6, 9.2, 3, 2.5, 3);
    box(flat(0x1f2937), 0, 7.6, 10.8, 1.4, 1, 0.4);
    for (const dx of [-1.6, 1.6]) box(dark, dx, 11, 5.5, 1.2, 2, 1);
    eyesAt(8.6, 8.6, 1.3, 0x7dd3fc, 1, 1);
    const tail = box(fur, 0, 7, -6.5, 2, 2, 4);
    tail.rotation.x = 0.5;
    if (variant === 1) box(mat(0x60a5fa, { emissive: 0x1e3a8a, emissiveIntensity: 0.6 }), 0, 9.2, 1, 5, 0.6, 3); // frost mane
  } else if (kind === "yeti") {
    const [furC, faceC] = pick([
      [0xf1f5f9, 0x64748b],
      [0xe2e8f0, 0x475569],
      [0xdbeafe, 0x3b5b7a],
    ] as const);
    const fur = mat(furC);
    const shade = mat(new THREE.Color(furC).multiplyScalar(0.82).getHex());
    const face = mat(faceC);
    for (const dx of [-3, 3]) box(shade, dx, 0, 0, 4, 5, 5);
    box(fur, 0, 5, 0, 14, 10, 9);
    box(shade, 0, 5, 4.6, 8, 6, 0.4);
    box(fur, 0, 15, 0.5, 8, 6, 7);
    box(face, 0, 15.5, 4.1, 5, 4, 0.6);
    eyesAt(17, 4.5, 1.2, 0x7dd3fc, 1, 1);
    box(flat(0xf8fafc), 0, 15.6, 4.5, 3, 0.8, 0.3);
    for (const dx of [-8.5, 8.5]) {
      box(fur, dx, 2, 0.5, 4, 12, 5);
      box(shade, dx, 0, 1.5, 4.5, 3, 4.5);
    }
    if (variant === 2) for (const dx of [-3, 3]) box(mat(0xcbd5e1), dx, 21, 0, 1, 2, 1); // horns
  } else if (kind === "hawk") {
    const [featherC, wingC] = pick([
      [0x475569, 0x1e293b],
      [0x6b4f2a, 0x3b2a14],
      [0x334155, 0x0f172a],
    ] as const);
    const feather = mat(featherC);
    const wing = mat(wingC, { side: THREE.DoubleSide });
    const bolt = mat(0xfde047, { emissive: 0xfacc15, emissiveIntensity: 0.9 });
    box(feather, 0, 7, 0, 4, 4, 6);
    box(feather, 0, 10, 3, 3, 3, 3);
    box(mat(0xf59e0b), 0, 10.5, 5, 1.2, 1.2, 1.6);
    box(feather, 0, 7.5, -4.5, 3, 1, 3);
    eyesAt(11.5, 4.6, 1, 0xfde047, 1, 1);
    for (const dx of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(dx * 2 * VOX, 9 * VOX, 0);
      w.userData.wing = dx;
      box(wing, dx * 3, -0.5, 0, 6, 1, 4, w);
      box(wing, dx * 7, -0.5, -0.5, 3, 1, 3, w);
      box(bolt, dx * 4, 0.6, 0, 3, 0.4, 0.8, w);
      body.add(w);
    }
    if (variant === 1) box(bolt, 0, 13, 2.5, 1, 2, 1); // crest
  } else if (kind === "titan") {
    const [stoneC, stormC] = pick([
      [0x3f4656, 0x60a5fa],
      [0x4b4458, 0xc084fc],
      [0x3a4a4f, 0x67e8f9],
    ] as const);
    const stone = mat(stoneC);
    const dark = mat(new THREE.Color(stoneC).multiplyScalar(0.7).getHex());
    const storm = mat(stormC, { emissive: stormC, emissiveIntensity: 1.2 });
    for (const dx of [-3.5, 3.5]) box(dark, dx, 0, 0, 5, 6, 6);
    box(stone, 0, 6, 0, 15, 11, 9);
    box(storm, 0, 10, 4.6, 4, 4, 0.6);
    box(stone, 0, 17, 0.5, 7, 5, 6);
    eyesAt(18.5, 3.6, 1.6, stormC, 1.4, 1);
    for (const dx of [-10, 10]) {
      box(stone, dx, 4, 0, 5, 12, 5);
      box(dark, dx, 15, 0, 7, 3, 7);
      box(storm, dx, 18, 0, 1, 3, 1);
    }
    for (const [x, hgt] of [[-2.5, 3], [0, 4], [2.5, 3]] as const) box(storm, x, 22, 0.5, 1, hgt, 1);
    if (variant === 1) box(mat(0x94a3b8, { metalness: 0.6, roughness: 0.4 }), 0, 13, -1, 14, 3, 8);
  } else {
    // beetle
    const [shellC, bellyC] = pick([
      [0x4b5563, 0x374151],
      [0x0f766e, 0x134e4a],
      [0x92400e, 0x451a03],
    ] as const);
    const shell = mat(shellC, { roughness: 0.45 });
    const belly = mat(bellyC);
    box(belly, 0, 1, 0, 8, 2, 10);
    box(shell, 0, 3, -0.5, 9, 3, 10);
    box(shell, 0, 6, -0.5, 7, 1, 8);
    box(belly, 0, 3, -0.5, 0.6, 4.2, 10.2);
    box(belly, 0, 2, 5.5, 5, 3, 3);
    for (const dx of [-1.5, 1.5]) box(belly, dx, 2, 7.5, 1, 1, 2);
    eyesAt(4, 7.1, 1.5, 0xfde68a, 1, 1);
    for (const z of [-3, 0, 3]) for (const dx of [-5, 5]) box(belly, dx, 0, z, 2, 1, 1);
    if (variant !== 0) box(shell, 0, 4, 8, 1, 3, 1); // horn
  }
  // Slight size jitter per individual.
  body.scale.setScalar(0.92 + ((h >>> 8) % 17) / 100);
  return { body, mats };
}

function makeHpBar(): { bar: THREE.Group; fill: THREE.Mesh } {
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.09),
    new THREE.MeshBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: 0.75, depthTest: false })
  );
  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.66, 0.06),
    new THREE.MeshBasicMaterial({ color: 0x4ade80, depthTest: false })
  );
  fill.position.z = 0.001;
  bg.renderOrder = 998;
  fill.renderOrder = 999;
  bar.add(bg, fill);
  return { bar, fill };
}

const CAMP_CURTAIN_FADE_MS = 700;

/**
 * Four open walls of additive gold light standing on the camp's edge, bright at the ground and
 * fading out at the top (vertex alpha). Animated in `update`.
 */
function makeCampCurtain(x0: number, x1: number, z0: number, z1: number): { group: THREE.Group; mat: THREE.MeshBasicMaterial } {
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const wall = (w: number): THREE.PlaneGeometry => {
    const g = new THREE.PlaneGeometry(w, 1);
    const pos = g.getAttribute("position");
    const col: number[] = [];
    for (let k = 0; k < pos.count; k++) col.push(1, 0.82, 0.3, pos.getY(k) > 0 ? 0 : 1);
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    return g;
  };
  const group = new THREE.Group();
  const w = x1 - x0;
  const d = z1 - z0;
  for (const [len, x, z, ry] of [
    [w, (x0 + x1) / 2, z0, 0],
    [w, (x0 + x1) / 2, z1, 0],
    [d, x0, (z0 + z1) / 2, Math.PI / 2],
    [d, x1, (z0 + z1) / 2, Math.PI / 2],
  ] as const) {
    const m = new THREE.Mesh(wall(len), mat);
    m.position.set(x, 0.5, z);
    m.rotation.y = ry;
    m.renderOrder = 3;
    group.add(m);
  }
  return { group, mat };
}

/** Gold cubes rising out of a loot bag's neck. */
const BAG_SPARKLES = 9;

/**
 * Loot bag: a faceted sack tied with gold, a soft gold glow on the ground and small gold cubes
 * drifting up out of the neck (animated in `update`). A grave adds a headstone behind it.
 */
export function makeBag(kind: "drop" | "grave"): THREE.Group {
  const g = new THREE.Group();
  const z = kind === "grave" ? 0.08 : 0;
  if (kind === "grave") {
    const stone = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.1), std(0x9ca3af));
    stone.position.set(0, 0.21, -0.14);
    g.add(stone);
  }
  const sack = new THREE.Group();
  sack.position.z = z;
  sack.userData.sack = true;
  const cloth = std(0xc0904f, { flatShading: true, roughness: 0.85 });
  const clothDark = std(0x9a6d3a, { flatShading: true, roughness: 0.85 });
  const gold = std(0xe9b213, { flatShading: true, metalness: 0.55, roughness: 0.35, emissive: 0x3a2800 });
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), cloth);
  body.scale.set(1, 0.88, 1);
  body.position.y = 0.18;
  body.castShadow = true;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.08, 7), clothDark);
  neck.position.y = 0.36;
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 5, 10), gold);
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.37;
  const frill = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.05, 0.075, 7), cloth);
  frill.position.y = 0.43;
  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.02), clothDark);
  patch.position.set(0.07, 0.17, 0.18);
  patch.rotation.z = 0.3;
  sack.add(body, neck, tie, frill, patch);
  g.add(sack);
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.22, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.015, z);
  glow.userData.bagGlow = true;
  g.add(glow);
  for (let k = 0; k < BAG_SPARKLES; k++) {
    const c = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, 0.05),
      new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0, depthWrite: false })
    );
    c.userData.sparkle = k / BAG_SPARKLES;
    c.userData.baseZ = z;
    g.add(c);
  }
  return g;
}

export class WildsScene {
  readonly root = new THREE.Group();
  private readonly nodes = new Map<string, NodeView>();
  private readonly enemies = new Map<string, EnemyView>();
  private lowXp = false;
  private lastCamera: THREE.Camera | null = null;
  /** Number over the fought enemy's bar (see ENEMY_HP_STYLES in fxLab). */
  private enemyHpStyle = 1;
  private readonly gates = new Map<string, THREE.Group>();
  private readonly bags = new Map<string, THREE.Group>();
  private readonly telegraphs = new Map<string, TelegraphView>();
  private readonly walls = new THREE.Group();
  /** Border and lanterns in world coordinates; `campAnchor` sits at the camp's centre. */
  private readonly camp = new THREE.Group();
  private readonly campAnchor = new THREE.Group();
  /** Gold light curtain around the camp while an ability pick is waiting. */
  private campCurtain: { group: THREE.Group; mat: THREE.MeshBasicMaterial } | null = null;
  private campCurtainOn = false;
  /** 0..1 fade of the curtain, eased toward `campCurtainOn`. */
  private campCurtainK = 0;
  private readonly fx: FxView[] = [];
  private readonly pulses: PulseView[] = [];
  private waystone: { wire: WaystoneWire; group: THREE.Group } | null = null;
  private campStone: { id: string; group: THREE.Group } | null = null;
  private readonly pickables: THREE.Object3D[] = [];
  private readonly targetRing: THREE.Mesh;
  private readonly buildFill: THREE.InstancedMesh;
  private readonly buildEdges: THREE.LineSegments;
  private buildTilesKey = "";
  /** World-space progress bar over the current objective (gather cycle / next swing). */
  private readonly progress = new THREE.Group();
  private readonly progressFill: THREE.Mesh;
  private readonly enemyLabel = makeLabel();
  private enemyLabelId: string | null = null;
  private readonly gateLabels = new Map<string, ReturnType<typeof makeLabel>>();
  private readonly gateShake = new Map<string, number>();
  private readonly danger = makeLabel("rgba(220,38,38,0.95)");
  private readonly hitRings: Array<{ mesh: THREE.Mesh; start: number }> = [];
  private readonly playerHp = new Map<string, ReturnType<typeof makeLabel>>();
  /** World units per screen pixel (set by the controller each frame). */
  private worldPerPx = 0.015;
  private targetId: { kind: Pickable["kind"]; id: string } | null = null;
  private time = 0;

  private wallList: Array<{ x: number; z: number; style: WallStyle }> = [];

  constructor() {
    this.root.name = "wilds";
    this.campAnchor.add(this.camp);
    this.targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9, depthWrite: false })
    );
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.y = 0.035;
    this.targetRing.visible = false;
    // Build mode: the placeable area as one region - soft fill plus an outline on its border.
    const fillGeo = new THREE.PlaneGeometry(1, 1);
    fillGeo.rotateX(-Math.PI / 2);
    this.buildFill = new THREE.InstancedMesh(
      fillGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }),
      BUILD_TILE_CAP
    );
    this.buildFill.count = 0;
    this.buildFill.frustumCulled = false;
    this.buildFill.renderOrder = 2;
    this.buildEdges = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })
    );
    this.buildEdges.frustumCulled = false;
    this.buildEdges.renderOrder = 3;
    const bg = barMesh(0.84, 0.14, 0x0f172a, 0.85);
    this.progressFill = barMesh(0.76, 0.08, 0xfacc15, 1);
    this.progressFill.position.z = 0.001;
    this.progress.add(bg, this.progressFill);
    this.progress.visible = false;
    this.enemyLabel.sprite.visible = false;
    this.danger.set([{ text: "!" }]);
    this.danger.sprite.visible = false;
    this.root.add(
      this.targetRing,
      this.buildFill,
      this.buildEdges,
      this.walls,
      this.campAnchor,
      this.progress,
      this.danger.sprite
    );
  }

  /** Everything in the zone, one object per place, for the ring of a room change. */
  *places(): Iterable<THREE.Object3D> {
    for (const c of this.root.children) {
      if (c === this.walls) yield* this.walls.children;
      else yield c;
    }
  }

  /**
   * Leaving the zone: give up its trees, enemies, gates… so they can stay on screen while the
   * next room replaces them, and forget them here.
   */
  release(give: (obj: THREE.Object3D, dispose: () => void) => void): void {
    const out: THREE.Object3D[] = [
      ...[...this.nodes.values(), ...this.enemies.values()].map((v) => v.group),
      ...this.gates.values(),
      ...this.bags.values(),
      ...this.walls.children,
    ];
    if (this.waystone) out.push(this.waystone.group);
    if (this.campStone) out.push(this.campStone.group);
    if (this.camp.children.length > 0) {
      const camp = new THREE.Group();
      camp.position.copy(this.campAnchor.position);
      const inner = new THREE.Group();
      inner.position.copy(this.camp.position);
      inner.add(...this.camp.children);
      camp.add(inner);
      out.push(camp);
    }
    this.nodes.clear();
    this.enemies.clear();
    this.gates.clear();
    this.bags.clear();
    this.waystone = null;
    this.campStone = null;
    this.campCurtain = null;
    for (const o of out) {
      o.removeFromParent();
      give(o, () => this.removeObj(o));
    }
    this.clear();
  }

  clear(): void {
    for (const id of [...this.nodes.keys()]) this.removeObj(this.nodes.get(id)!.group);
    for (const id of [...this.enemies.keys()]) this.removeObj(this.enemies.get(id)!.group);
    for (const g of this.gates.values()) this.removeObj(g);
    for (const g of this.bags.values()) this.removeObj(g);
    for (const t of this.telegraphs.values()) this.removeObj(t.group);
    for (const c of [...this.walls.children]) this.removeObj(c);
    for (const c of [...this.camp.children]) this.removeObj(c);
    for (const f of this.fx) this.removeObj(f.obj);
    this.fx.length = 0;
    for (const p of this.pulses) {
      this.removeObj(p.ring);
      this.removeObj(p.glow);
    }
    this.pulses.length = 0;
    if (this.waystone) this.removeObj(this.waystone.group);
    this.waystone = null;
    if (this.campStone) this.removeObj(this.campStone.group);
    this.campStone = null;
    this.nodes.clear();
    this.enemies.clear();
    this.gates.clear();
    this.bags.clear();
    this.telegraphs.clear();
    this.pickables.length = 0;
    this.targetId = null;
    this.targetRing.visible = false;
    this.setBuildTiles(null);
    this.progress.visible = false;
    this.enemyLabel.sprite.removeFromParent();
    this.enemyLabelId = null;
    this.gateLabels.clear();
    this.danger.sprite.visible = false;
    for (const l of this.playerHp.values()) l.sprite.removeFromParent();
    this.playerHp.clear();
    for (const r of this.hitRings) this.removeObj(r.mesh);
    this.hitRings.length = 0;
  }

  private removeObj(o: THREE.Object3D): void {
    o.parent?.remove(o);
    o.traverse((c: THREE.Object3D) => {
      const i = this.pickables.indexOf(c);
      if (i >= 0) this.pickables.splice(i, 1);
      if (c instanceof THREE.Mesh) {
        c.geometry.dispose();
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        for (const m of mats) if (m !== HIT_PROXY_MAT) m.dispose();
      }
    });
  }

  private addPickable(group: THREE.Group, proxy: THREE.Mesh): void {
    group.add(proxy);
    this.pickables.push(proxy);
  }

  // ------------------------------------------------------------------ nodes

  upsertNode(w: NodeWire): void {
    let v = this.nodes.get(w.id);
    if (!v) {
      const group = new THREE.Group();
      group.position.set(w.x, 0, w.z);
      const parts = nodeParts(w.kind);
      group.add(parts.full, parts.depleted);
      group.rotation.y = ((w.x * 31 + w.z * 17) % 7) * 0.5;
      this.addPickable(
        group,
        hitProxy(0.55, w.kind === "tree" || w.kind === "reedBed" ? 1.4 : 0.8, { kind: "node", id: w.id })
      );
      this.root.add(group);
      v = { wire: w, group, full: parts.full, depleted: parts.depleted, phase: Math.random() * 6, shakeAt: -1e9 };
      this.nodes.set(w.id, v);
    }
    v.wire = w;
    v.full.visible = w.available;
    v.depleted.visible = !w.available;
  }

  // ------------------------------------------------------------------ gates

  upsertGate(w: GateWire): void {
    let g = this.gates.get(w.id);
    if (!g) {
      g = makeGate(w.kind === "barrier");
      g.position.set(w.x, 0, w.z);
      this.addPickable(g, hitProxy(0.6, 1.4, { kind: "gate", id: w.id }));
      this.root.add(g);
      this.gates.set(w.id, g);
    }
    // Locked barrier: barred, gold sign. Paid this run (or a return gate): open, green sign.
    const open = w.unlocked;
    g.traverse((c: THREE.Object3D) => {
      if (c.userData.bar) c.visible = !open;
      if (c.userData.sign && c instanceof THREE.Mesh) {
        const m = c.material as THREE.MeshStandardMaterial;
        m.color.setHex(open ? 0x86efac : 0xf2c14e);
        m.emissive.setHex(open ? 0x0b3d1a : 0x3b2a00);
      }
    });
  }

  // ------------------------------------------------------------------ zone dressing

  /** What stands on the ground, by tile: for the piece of it that goes to the Overspace. */
  groundThings(): Array<{ kind: "wall"; style: WallStyle; x: number; z: number } | { kind: "node"; node: NodeWire["kind"]; x: number; z: number }> {
    const nodes = [...this.nodes.values()].map((v) => ({ kind: "node" as const, node: v.wire.kind, x: v.wire.x, z: v.wire.z }));
    return [...this.wallList.map((w) => ({ kind: "wall" as const, ...w })), ...nodes];
  }

  setWalls(list: Array<{ x: number; z: number; style: WallStyle }>): void {
    this.wallList = list;
    for (const c of [...this.walls.children]) this.removeObj(c);
    for (const w of list) {
      const d = makeWallDecor(w.style, w.x, w.z);
      if (!d) continue;
      d.position.set(w.x, 0, w.z);
      this.walls.add(d);
    }
  }

  setWaystone(w: WaystoneWire): void {
    if (this.waystone) {
      this.gateLabels.get(this.waystone.wire.id)?.sprite.removeFromParent();
      this.gateLabels.delete(this.waystone.wire.id);
      this.removeObj(this.waystone.group);
    }
    const g = makeWaystone();
    g.position.set(w.x, 0, w.z);
    this.addPickable(g, hitProxy(0.6, 2, { kind: "waystone", id: w.id }));
    this.root.add(g);
    this.waystone = { wire: w, group: g };
  }

  setCampStone(c: { id: string; x: number; z: number }): void {
    if (this.campStone) this.removeObj(this.campStone.group);
    const g = makeCampStone();
    g.position.set(c.x, 0, c.z);
    g.rotation.y = -Math.PI / 4;
    this.addPickable(g, hitProxy(0.6, 1.5, { kind: "campstone", id: c.id }));
    this.root.add(g);
    this.campStone = { id: c.id, group: g };
  }

  /**
   * Safe camp border: a warm outline on the ground and lantern posts at the corners, so it
   * reads as "the place to rest" at a glance.
   */
  setSafeCamp(r: TileRect | null): void {
    for (const c of [...this.camp.children]) this.removeObj(c);
    this.campCurtain = null;
    if (!r) return;
    const x0 = r.minX - 0.5;
    const x1 = r.maxX + 0.5;
    const z0 = r.minZ - 0.5;
    const z1 = r.maxZ + 0.5;
    this.campAnchor.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    this.camp.position.copy(this.campAnchor.position).negate();
    const y = 0.045;
    const pts = [
      [x0, z0, x1, z0],
      [x1, z0, x1, z1],
      [x1, z1, x0, z1],
      [x0, z1, x0, z0],
    ].flatMap(([ax, az, bx, bz]) => [ax!, y, az!, bx!, y, bz!]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const line = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.85, depthWrite: false })
    );
    line.renderOrder = 2;
    this.camp.add(line);
    this.campCurtain = makeCampCurtain(x0, x1, z0, z1);
    this.campCurtain.group.visible = this.campCurtainK > 0;
    this.camp.add(this.campCurtain.group);
    // Lanterns on the corners away from the map edge (the west edge is the hub door wall).
    for (const [x, z] of [
      [r.maxX + 0.35, r.minZ - 0.35],
      [r.maxX + 0.35, r.maxZ + 0.35],
    ] as const) {
      const post = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), std(0x6b4a2a));
      pole.position.y = 0.45;
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.2, 0.2),
        std(0xfde68a, { emissive: 0xf59e0b, emissiveIntensity: 1.4 })
      );
      lamp.position.y = 0.98;
      lamp.userData.lamp = true;
      post.add(pole, lamp);
      post.position.set(x, 0, z);
      this.camp.add(post);
    }
  }

  /** Show the gold light curtain around the camp (an ability pick is waiting there). */
  setCampCall(on: boolean): void {
    this.campCurtainOn = on;
  }

  /** Lightning bolt striking (x,z). */
  bolt(x: number, z: number, nowMs: number): void {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 1, depthWrite: false });
    const glow = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.45, depthWrite: false });
    const pts = jagged(new THREE.Vector3(x + 0.3, 5, z - 0.2), new THREE.Vector3(x, 0.3, z), 7, 0.7);
    for (let i = 0; i + 1 < pts.length; i++) {
      g.add(segment(pts[i]!, pts[i + 1]!, 0.035, mat), segment(pts[i]!, pts[i + 1]!, 0.09, glow));
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.15, 0.6, 24),
      new THREE.MeshBasicMaterial({ color: 0xbfdbfe, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.06, z);
    ring.userData.ring = true;
    g.add(ring);
    g.renderOrder = 15;
    this.root.add(g);
    this.fx.push({ obj: g, start: nowMs, durMs: 320, kind: "bolt" });
  }

  /** Lightning arcing from one enemy to another. */
  arc(x: number, z: number, x2: number, z2: number, nowMs: number): void {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xbfdbfe, transparent: true, opacity: 1, depthWrite: false });
    const pts = jagged(new THREE.Vector3(x, 0.6, z), new THREE.Vector3(x2, 0.6, z2), 5, 0.4);
    for (let i = 0; i + 1 < pts.length; i++) g.add(segment(pts[i]!, pts[i + 1]!, 0.03, mat));
    this.root.add(g);
    this.fx.push({ obj: g, start: nowMs, durMs: 260, kind: "arc" });
  }

  /** Gold column + rising ring around a player who just levelled up (no number shown). */
  /**
   * Make an effect wrap around the player instead of sitting behind them: every mesh is cut
   * at the vertical plane through (x, z) facing the camera. The far half draws before the
   * identicon, a clipped copy of the near half after it.
   */
  private wrapAroundPlayer(
    g: THREE.Group,
    x: number,
    z: number
  ): { twins: [THREE.Mesh, THREE.Mesh][]; cut: NonNullable<FxView["cut"]> } {
    const cut = { back: new THREE.Plane(), front: new THREE.Plane(), at: new THREE.Vector3(x, 0, z) };
    if (this.lastCamera) aimCut(cut, this.lastCamera);
    const { back, front } = cut;
    const meshes: THREE.Mesh[] = [];
    g.traverse((o: THREE.Object3D) => {
      if (o instanceof THREE.Mesh) meshes.push(o);
    });
    const twins: [THREE.Mesh, THREE.Mesh][] = [];
    for (const m of meshes) {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.clippingPlanes = [back];
      m.renderOrder = FX_BEHIND_ORDER;
      const fm = mat.clone();
      fm.clippingPlanes = [front];
      const twin = new THREE.Mesh(m.geometry.clone(), fm);
      twin.renderOrder = FX_FRONT_ORDER;
      twin.userData = {};
      m.parent!.add(twin);
      twins.push([m, twin]);
    }
    return { twins, cut };
  }

  levelUp(x: number, z: number, nowMs: number, variant: LevelUpFx = 1): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.root.add(g);
    const push = (durMs: number, tick?: (k: number) => void) => {
      tick?.(0);
      const { twins, cut } = this.wrapAroundPlayer(g, x, z);
      syncTwins(twins);
      this.fx.push({ obj: g, start: nowMs, durMs, kind: "levelUp", tick, twins, cut });
    };
    const flatRing = (r0: number, r1: number, color: number, opacity: number) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), glowMat(color, opacity));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.04;
      g.add(m);
      return m;
    };
    const fade = (m: THREE.Mesh, o: number) => ((m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, o));

    if (variant === 2) {
      // Burst: three shockwaves roll out across the ground while sparks shoot up.
      const rings = [0, 1, 2].map(() => flatRing(0.3, 0.42, 0xfacc15, 0.9));
      const sparks: { m: THREE.Mesh; a: number; v: number; d: number }[] = [];
      for (let i = 0; i < 16; i++) {
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), glowMat(i % 3 ? 0xfde047 : 0xffffff, 1));
        g.add(m);
        sparks.push({ m, a: (i / 16) * Math.PI * 2 + Math.random() * 0.3, v: 1.6 + Math.random() * 1.4, d: 0.25 + Math.random() * 0.45 });
      }
      push(1200, (k) => {
        rings.forEach((r, i) => {
          const t = Math.min(1, Math.max(0, (k - i * 0.14) / 0.6));
          r.visible = t > 0;
          r.scale.setScalar(1 + easeOut(t) * 3.2);
          fade(r, 0.9 * (1 - t));
        });
        for (const s of sparks) {
          const t = Math.min(1, k / 0.85);
          s.m.position.set(Math.cos(s.a) * s.d * (1 + t), s.v * easeOut(t) * 1.3 - t * t * 0.9, Math.sin(s.a) * s.d * (1 + t));
          s.m.rotation.y += 0.2;
          fade(s.m, 1 - t);
        }
      });
      return;
    }

    if (variant === 3) {
      // Spiral: two gold ribbons of motes wind up around the player.
      const motes: { m: THREE.Mesh; phase: number; strand: number }[] = [];
      for (let i = 0; i < 28; i++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), glowMat(i % 2 ? 0xfde047 : 0xfef3c7, 1));
        g.add(m);
        motes.push({ m, phase: (i >> 1) / 14, strand: i % 2 });
      }
      const base = flatRing(0.0, 0.55, 0xfacc15, 0.35);
      push(1400, (k) => {
        for (const o of motes) {
          const t = k * 1.35 - o.phase * 0.35;
          const on = t > 0 && t < 1;
          o.m.visible = on;
          if (!on) continue;
          const ang = t * Math.PI * 4 + o.strand * Math.PI;
          const r = 0.62 - t * 0.12;
          o.m.position.set(Math.cos(ang) * r, 0.1 + t * 2.1, Math.sin(ang) * r);
          o.m.scale.setScalar(1 - t * 0.6);
          fade(o.m, Math.min(1, (1 - t) * 2));
        }
        base.scale.setScalar(0.6 + easeOut(k) * 0.6);
        fade(base, 0.35 * (1 - k));
      });
      return;
    }

    if (variant === 4) {
      // Nova: a bright flash swells and pops, leaving a fading ground ring.
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), glowMat(0xfff7cc, 0.8));
      orb.position.y = 0.45;
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), glowMat(0xfacc15, 0.45));
      shell.position.y = 0.45;
      g.add(orb, shell);
      const ring = flatRing(0.45, 0.6, 0xfacc15, 0.9);
      push(1000, (k) => {
        const pop = Math.min(1, k / 0.25);
        orb.scale.setScalar(0.3 + easeOut(pop) * 1.4);
        fade(orb, 0.8 * (1 - Math.min(1, k / 0.45)));
        shell.scale.setScalar(0.5 + easeOut(k) * 2.4);
        fade(shell, 0.45 * (1 - k));
        ring.scale.setScalar(1 + easeOut(k) * 2.5);
        fade(ring, 0.9 * (1 - k));
      });
      return;
    }

    if (variant === 5) {
      // Halo: a crown of light settles over the head and spins, the ground glows beneath.
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.05, 8, 48), glowMat(0xfde047, 1));
      halo.rotation.x = Math.PI / 2;
      const glow = flatRing(0, 0.7, 0xfde047, 0.4);
      const beams: THREE.Mesh[] = [];
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1.6), glowMat(0xfef08a, 0.5));
        const a = (i / 6) * Math.PI * 2;
        b.position.set(Math.cos(a) * 0.62, 0.8, Math.sin(a) * 0.62);
        b.rotation.y = -a;
        g.add(b);
        beams.push(b);
      }
      g.add(halo);
      push(1500, (k) => {
        const drop = easeOut(Math.min(1, k / 0.4));
        // Comes down from above and settles around the middle of the identicon.
        halo.position.y = 2.6 - drop * 2.15;
        halo.rotation.z = k * Math.PI * 3;
        const out = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        fade(halo, out);
        glow.scale.setScalar(0.5 + drop * 0.6);
        fade(glow, 0.4 * out);
        for (const b of beams) {
          b.scale.y = Math.max(0.01, drop);
          fade(b, 0.5 * out * (1 - Math.min(1, k / 0.9)));
        }
      });
      return;
    }

    // 1 — Pillar (original): soft column with a ring rising through it.
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 1.8, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })
    );
    col.position.y = 0.9;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.66, 36),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.userData.rise = true;
    g.add(col, ring);
    push(1100);
  }

  // ------------------------------------------------------------------ bags

  setBags(list: BagWire[]): void {
    const keep = new Set(list.map((b) => b.id));
    for (const [id, g] of this.bags) {
      if (!keep.has(id)) {
        this.removeObj(g);
        this.bags.delete(id);
      }
    }
    for (const b of list) {
      if (this.bags.has(b.id)) continue;
      const g = makeBag(b.kind);
      g.position.set(b.x, 0, b.z);
      g.userData.bag = b;
      if (!b.mine) {
        // Someone else's bag: faded, no sparkle.
        g.traverse((c: THREE.Object3D) => {
          if (c.userData.sparkle !== undefined || c.userData.bagGlow) c.visible = false;
          else if (c instanceof THREE.Mesh) {
            const m = c.material as THREE.MeshStandardMaterial;
            m.transparent = true;
            m.opacity = 0.35;
          }
        });
      }
      this.addPickable(g, hitProxy(0.45, 0.7, { kind: "bag", id: b.id }));
      this.root.add(g);
      this.bags.set(b.id, g);
    }
  }

  // ------------------------------------------------------------------ enemies

  upsertEnemy(w: EnemyWire, nowMs: number): void {
    let v = this.enemies.get(w.id);
    if (!v) {
      const group = new THREE.Group();
      const { body, mats } = makeEnemyBody(w.kind, w.id);
      group.add(body);
      const { bar, fill } = makeHpBar();
      bar.position.y =
        w.kind === "titan"
          ? 1.85
          : w.kind === "yeti"
            ? 1.7
            : w.kind === "golem" || w.kind === "brute"
              ? 1.45
              : w.kind === "bat" || w.kind === "imp" || w.kind === "hawk"
                ? 1.22
                : w.kind === "wisp"
                  ? 1.08
                  : w.kind === "beetle"
                    ? 0.7
                    : 0.92;
      group.add(bar);
      this.addPickable(group, hitProxy(0.55, 1, { kind: "enemy", id: w.id }));
      this.root.add(group);
      v = {
        wire: w,
        group,
        body,
        bodyMats: mats,
        baseColors: mats.map((m) => m.color.clone()),
        hpBar: bar,
        hpFill: fill,
        from: new THREE.Vector2(w.fromX, w.fromZ),
        to: new THREE.Vector2(w.x, w.z),
        stepStart: nowMs,
        stepMs: 0,
        flashUntil: 0,
        deathAt: 0,
        hitAt: -Infinity,
        hitHeavy: false,
        knock: new THREE.Vector2(),
        holdUntil: 0,
      };
      group.position.set(w.x, 0, w.z);
      this.enemies.set(w.id, v);
    }
    const wasAlive = v.wire.alive;
    const moved = v.to.x !== w.x || v.to.y !== w.z;
    if (moved && w.stepMs > 0) {
      // Start the step from where we are drawn now, so late packets never teleport backwards.
      v.from.set(v.group.position.x, v.group.position.z);
      v.to.set(w.x, w.z);
      v.stepStart = nowMs;
      v.stepMs = w.stepMs;
    } else if (moved || !w.alive || !wasAlive) {
      v.from.set(w.x, w.z);
      v.to.set(w.x, w.z);
      v.stepMs = 0;
    }
    if (wasAlive && !w.alive) v.deathAt = Math.max(nowMs, v.holdUntil);
    if (!wasAlive && w.alive) {
      v.group.visible = true;
      v.group.scale.setScalar(1);
      v.group.position.set(w.x, 0, w.z);
    }
    v.wire = w;
    this.syncHp(v);
  }

  setEnemyHp(id: string, hp: number, maxHp: number, nowMs: number): void {
    const v = this.enemies.get(id);
    if (!v) return;
    v.wire = { ...v.wire, hp, maxHp };
    v.flashUntil = nowMs + 120;
    this.syncHp(v);
  }

  private syncHp(v: EnemyView): void {
    const f = Math.max(0, Math.min(1, v.wire.hp / Math.max(1, v.wire.maxHp)));
    v.hpFill.scale.x = Math.max(0.001, f);
    v.hpFill.position.x = -0.33 * (1 - f);
    (v.hpFill.material as THREE.MeshBasicMaterial).color.setHex(
      f > 0.5 ? 0x4ade80 : f > 0.25 ? 0xfacc15 : 0xef4444
    );
    const engaged = this.targetId?.kind === "enemy" && this.targetId.id === v.wire.id;
    v.hpBar.visible = v.wire.alive && (f < 1 || engaged || v.wire.mode === "chase");
    if (this.enemyLabelId === v.wire.id) {
      const st = this.enemyHpStyle;
      this.enemyLabel.sprite.visible = v.wire.alive && st !== 0;
      const hp = Math.max(0, Math.round(v.wire.hp));
      const max = v.wire.maxHp;
      const tone = this.lowXp ? "#9ca3af" : f > 0.5 ? "#86efac" : f > 0.25 ? "#fde047" : "#fca5a5";
      const white = this.lowXp ? "#9ca3af" : "#f8fafc";
      const grey = "#94a3b8";
      const parts: LabelPart[] =
        st === 2
          ? [{ text: String(hp), color: tone }]
          : st === 3
            ? [{ text: `${Math.ceil(f * 100)}%`, color: tone }]
            : st === 4
              ? [{ text: String(hp), color: white }, { text: ` / ${max}`, color: grey }]
              : st === 5
                ? [{ text: "\u2665 ", color: this.lowXp ? grey : "#f87171" }, { text: String(hp), color: white }]
                : [{ text: `${hp}/${max}`, color: white }];
      this.enemyLabel.set(parts, st === 4);
    }
  }

  /** Keep a dying enemy standing until a blow already on its way lands. */
  holdEnemy(id: string, untilMs: number): void {
    const v = this.enemies.get(id);
    if (!v) return;
    v.holdUntil = Math.max(v.holdUntil, untilMs);
    if (!v.wire.alive && v.deathAt < untilMs) v.deathAt = untilMs;
  }

  /** A blow lands: white flash, squash, and a small knock-back away from (fromX, fromZ). */
  hitEnemy(id: string, fromX: number, fromZ: number, nowMs: number, heavy = false): void {
    const v = this.enemies.get(id);
    if (!v) return;
    v.flashUntil = nowMs + 140;
    v.hitAt = nowMs;
    v.hitHeavy = heavy;
    v.knock.set(v.group.position.x - fromX, v.group.position.z - fromZ);
    if (v.knock.lengthSq() > 1e-6) v.knock.normalize();
  }

  /** Height of the enemy's HP bar (where its damage numbers start). */
  enemyTopY(id: string): number {
    return this.enemies.get(id)?.hpBar.position.y ?? 1;
  }

  /**
   * Hex Pulse: a gold hexagon swells at `from` for `chargeMs`, then flies to `to` in
   * `travelMs` and bursts. Heights are where the identicon / enemy body are.
   */
  hexPulse(from: THREE.Vector3, to: THREE.Vector3, nowMs: number, chargeMs: number, travelMs: number): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.33, 6, 1),
      new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: THREE.DoubleSide })
    );
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 6),
      new THREE.MeshBasicMaterial({ color: 0xe9b213, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: THREE.DoubleSide })
    );
    ring.renderOrder = 16;
    glow.renderOrder = 15;
    ring.position.copy(from);
    glow.position.copy(from);
    this.root.add(glow, ring);
    this.pulses.push({ ring, glow, from: from.clone(), to: to.clone(), start: nowMs, chargeMs, travelMs });
  }

  enemyWorldPos(id: string): THREE.Vector3 | null {
    const v = this.enemies.get(id);
    return v ? v.group.position.clone() : null;
  }

  // ------------------------------------------------------------------ telegraphs

  addTelegraph(id: string, tiles: Array<[number, number]>, windupMs: number, nowMs: number): void {
    const group = new THREE.Group();
    const fills: THREE.Mesh[] = [];
    for (const [x, z] of tiles) {
      const edge = new THREE.Mesh(
        new THREE.PlaneGeometry(0.94, 0.94),
        new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.28, depthWrite: false })
      );
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(x, 0.025, z);
      const fill = new THREE.Mesh(
        new THREE.PlaneGeometry(0.94, 0.94),
        new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.55, depthWrite: false })
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(x, 0.03, z);
      fill.scale.setScalar(0.01);
      group.add(edge, fill);
      fills.push(fill);
    }
    this.root.add(group);
    this.telegraphs.set(id, { group, fills, start: nowMs, windupMs, tiles: new Set(tiles.map(([x, z]) => `${x},${z}`)) });
  }

  endTelegraph(id: string): void {
    const t = this.telegraphs.get(id);
    if (!t) return;
    this.removeObj(t.group);
    this.telegraphs.delete(id);
  }

  // ------------------------------------------------------------------ targeting / build ring

  setTarget(t: { kind: Pickable["kind"]; id: string } | null): void {
    this.targetId = t;
    for (const v of this.enemies.values()) this.syncHp(v);
  }

  /**
   * Outline the given tiles (`y` = height of the surface to draw on). `tone` "remove" tints
   * them red. Pass null to hide. Cheap to call every frame: rebuilds only on change.
   */
  setBuildTiles(
    tiles: Array<{ x: number; z: number; y: number }> | null,
    tone: "place" | "remove" = "place"
  ): void {
    const list = (tiles ?? []).slice(0, BUILD_TILE_CAP);
    const key = tone + "|" + list.map((t) => `${t.x},${t.z},${t.y}`).join(";");
    if (key === this.buildTilesKey) return;
    this.buildTilesKey = key;
    const m = new THREE.Matrix4();
    list.forEach((t, i) => {
      m.makeTranslation(t.x, t.y + 0.03, t.z);
      this.buildFill.setMatrixAt(i, m);
    });
    this.buildFill.count = list.length;
    this.buildFill.instanceMatrix.needsUpdate = true;
    // Outline only the region's border: an edge is drawn where the neighbour isn't in the set.
    const inSet = new Set(list.map((t) => `${t.x},${t.z}`));
    const pts: number[] = [];
    const h = 0.5;
    for (const t of list) {
      const y = t.y + 0.04;
      if (!inSet.has(`${t.x},${t.z - 1}`)) pts.push(t.x - h, y, t.z - h, t.x + h, y, t.z - h);
      if (!inSet.has(`${t.x},${t.z + 1}`)) pts.push(t.x - h, y, t.z + h, t.x + h, y, t.z + h);
      if (!inSet.has(`${t.x - 1},${t.z}`)) pts.push(t.x - h, y, t.z - h, t.x - h, y, t.z + h);
      if (!inSet.has(`${t.x + 1},${t.z}`)) pts.push(t.x + h, y, t.z - h, t.x + h, y, t.z + h);
    }
    this.buildEdges.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    this.buildEdges.geometry = g;
    const color = tone === "remove" ? 0xf87171 : 0xffffff;
    (this.buildFill.material as THREE.MeshBasicMaterial).color.setHex(color);
    (this.buildEdges.material as THREE.LineBasicMaterial).color.setHex(color);
  }

  /**
   * Touch-friendly pick in screen space: the pickable whose vertical axis (base to top) passes
   * closest to the tap, within `tolPx`. Complements the exact ray pick for fat fingers.
   */
  pickScreen(
    clientX: number,
    clientY: number,
    camera: THREE.Camera,
    rect: DOMRect,
    tolPx: number,
    /** Extra px of tolerance for some pickables (moving enemies, the current fight). */
    bonusPx: (p: Pickable) => number = () => 0
  ): Pickable | null {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const toScreen = (v: THREE.Vector3) => {
      v.project(camera);
      return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
    };
    let best: Pickable | null = null;
    let bestD = 0;
    for (const o of this.pickables) {
      const p = o.userData.wilds as Pickable | undefined;
      if (!p) continue;
      if (p.kind === "enemy" && !this.enemies.get(p.id)?.wire.alive) continue;
      o.getWorldPosition(a);
      const half = (o as THREE.Mesh).position.y;
      b.copy(a);
      a.y -= half;
      b.y += half;
      const sa = toScreen(a);
      const sb = toScreen(b);
      const dx = sb.x - sa.x;
      const dy = sb.y - sa.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((clientX - sa.x) * dx + (clientY - sa.y) * dy) / len2));
      // Distance past the object's own tolerance edge: < 0 is inside, more negative is better.
      const d = Math.hypot(clientX - (sa.x + dx * t), clientY - (sa.y + dy * t)) - tolPx - bonusPx(p);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** World position just above a pickable (for bars / labels). */
  topOf(t: { kind: Pickable["kind"]; id: string }): THREE.Vector3 | null {
    let g: THREE.Object3D | undefined;
    if (t.kind === "node") g = this.nodes.get(t.id)?.group;
    else if (t.kind === "enemy") g = this.enemies.get(t.id)?.group;
    else if (t.kind === "gate") g = this.gates.get(t.id);
    else if (t.kind === "bag") g = this.bags.get(t.id);
    else if (t.kind === "waystone") g = this.waystone?.group;
    else if (t.kind === "campstone") g = this.campStone?.group;
    if (!g) return null;
    const proxy = g.children.find((c: THREE.Object3D) => c.userData.wilds);
    const top = proxy ? proxy.position.y * 2 : 1;
    return new THREE.Vector3(g.position.x, g.position.y + top + 0.25, g.position.z);
  }

  /** Progress bar over the objective. `frac` < 0 = indeterminate (walking there / waiting). */
  setProgress(at: THREE.Vector3 | null, frac: number, color = 0xfacc15): void {
    this.progress.visible = !!at;
    if (!at) return;
    this.progress.position.copy(at);
    const f = frac < 0 ? 0.3 : Math.max(0.001, Math.min(1, frac));
    this.progressFill.scale.x = f;
    // Indeterminate: a short chunk sliding back and forth.
    this.progressFill.position.x =
      frac < 0 ? -0.266 + 0.532 * (0.5 + 0.5 * Math.sin(this.time * 4)) : -0.38 * (1 - f);
    (this.progressFill.material as THREE.MeshBasicMaterial).color.setHex(color);
  }

  /** "hp/max" over the enemy you are fighting. */
  /** Grey enemy labels: this zone's enemies give you reduced experience. */
  setLowXp(on: boolean): void {
    if (on === this.lowXp) return;
    this.lowXp = on;
    const v = this.enemyLabelId ? this.enemies.get(this.enemyLabelId) : undefined;
    if (v) this.syncHp(v);
  }

  setEnemyHpStyle(style: number): void {
    if (style === this.enemyHpStyle) return;
    this.enemyHpStyle = style;
    const v = this.enemyLabelId ? this.enemies.get(this.enemyLabelId) : undefined;
    if (v) this.syncHp(v);
  }

  setEnemyLabel(id: string | null): void {
    if (id === this.enemyLabelId) return;
    this.enemyLabelId = id;
    this.enemyLabel.sprite.removeFromParent();
    const v = id ? this.enemies.get(id) : undefined;
    this.enemyLabel.sprite.visible = !!v && this.enemyHpStyle !== 0;
    if (!v) return;
    v.group.add(this.enemyLabel.sprite);
    this.enemyLabel.sprite.position.set(0, v.hpBar.position.y + 0.3, 0);
    this.syncHp(v);
  }

  /** Cost label over a locked barrier (red where you are short); null removes it. */
  setGateCost(id: string, parts: LabelPart[] | null): void {
    const isWaystone = this.waystone?.wire.id === id;
    const g = this.gates.get(id) ?? (isWaystone ? this.waystone!.group : undefined);
    let l = this.gateLabels.get(id);
    if (!parts || !g) {
      if (l) l.sprite.removeFromParent();
      this.gateLabels.delete(id);
      return;
    }
    if (!l) {
      l = makeLabel();
      l.sprite.position.set(0, isWaystone ? 2.35 : 1.85, 0);
      g.add(l.sprite);
      this.gateLabels.set(id, l);
    }
    l.set(parts);
  }

  /** Where a node stands and how tall it is (for gather effects). */
  /** Tiles a live enemy stands on: where it is stepping to and, mid-step, where it came from. */
  enemyTiles(id: string): Array<{ x: number; z: number }> | null {
    const w = this.enemies.get(id)?.wire;
    if (!w || !w.alive) return null;
    return [
      { x: w.x, z: w.z },
      { x: w.fromX, z: w.fromZ },
    ];
  }

  nodeAnchor(id: string): { x: number; z: number; top: number; kind: NodeWire["kind"]; yaw: number } | null {
    const v = this.nodes.get(id);
    if (!v) return null;
    const proxy = v.group.children.find((c: THREE.Object3D) => c.userData.wilds);
    const top = proxy ? proxy.position.y * 2 : 0.8;
    return { x: v.group.position.x, z: v.group.position.z, top, kind: v.wire.kind, yaw: v.group.rotation.y };
  }

  /** Short squash-and-wobble on a node when a tool hits it. */
  shakeNode(id: string, nowMs: number): void {
    const v = this.nodes.get(id);
    if (v) v.shakeAt = nowMs;
  }

  /** Wiggle a gate's cost label (tried to open it without enough materials). */
  shakeGate(id: string, nowMs: number): void {
    this.gateShake.set(id, nowMs);
  }

  /** Red pulse at the player's feet when hit. */
  flashHit(x: number, z: number, nowMs: number): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xff2d2d, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.06, z);
    this.root.add(mesh);
    this.hitRings.push({ mesh, start: nowMs });
  }

  setWorldPerPx(v: number): void {
    if (Number.isFinite(v) && v > 0) this.worldPerPx = v;
  }

  private sizeLabel(sp: THREE.Sprite, px = LABEL_PX): void {
    const h = px * this.worldPerPx;
    sp.scale.set(h * ((sp.userData.aspect as number) || 1), h, 1);
  }

  /** "hp/max" over a player's head (combat only); null `at` removes it. */
  setPlayerHp(address: string, at: THREE.Vector3 | null, hp = 0, maxHp = 1): void {
    let l = this.playerHp.get(address);
    if (!at) {
      if (l) {
        l.sprite.removeFromParent();
        this.playerHp.delete(address);
      }
      return;
    }
    if (!l) {
      l = makeLabel();
      this.root.add(l.sprite);
      this.playerHp.set(address, l);
    }
    const f = hp / Math.max(1, maxHp);
    l.set([{ text: `${Math.max(0, Math.round(hp))}/${maxHp}`, color: f > 0.5 ? "#86efac" : f > 0.25 ? "#fde047" : "#fca5a5" }]);
    l.sprite.position.copy(at);
    this.sizeLabel(l.sprite, 20);
  }

  /** Dev only: a grid of every enemy kind x 3 variants, rows along +x from (x,z). */
  debugEnemyGallery(x: number, z: number, kinds: string[]): void {
    const g = new THREE.Group();
    g.name = "wilds-enemy-gallery";
    kinds.forEach((kind, row) => {
      for (let v = 0; v < 3; v++) {
        // Find ids that hash to each variant so the gallery shows all three.
        let id = "";
        for (let i = 0; i < 64; i++) if (hashId(`${kind}:g${i}`) % 3 === v) { id = `${kind}:g${i}`; break; }
        const { body } = makeEnemyBody(kind as EnemyWire["kind"], id);
        body.position.set(x + row * 1.3, 0, z + v * 1.3);
        g.add(body);
      }
    });
    this.root.add(g);
  }

  /** True if (x,z) is inside any live telegraph. */
  isDangerAt(x: number, z: number): boolean {
    const k = `${x},${z}`;
    for (const t of this.telegraphs.values()) if (t.tiles.has(k)) return true;
    return false;
  }

  /** "!" warning above the player while they stand in a telegraph. */
  setDanger(at: THREE.Vector3 | null): void {
    this.danger.sprite.visible = !!at;
    if (at) this.danger.sprite.position.copy(at);
  }



  pick(raycaster: THREE.Raycaster): Pickable | null {
    const hits = raycaster.intersectObjects(this.pickables, false);
    for (const h of hits) {
      const p = h.object.userData.wilds as Pickable | undefined;
      if (!p) continue;
      if (p.kind === "enemy" && !this.enemies.get(p.id)?.wire.alive) continue;
      return p;
    }
    return null;
  }

  /** Dev/debug: telegraphs currently on the ground. */
  debugTelegraphCount(): number {
    return this.telegraphs.size;
  }

  /** Live positions of pickable objects (build-tile checks, dev debug hook). */
  listObjects(): Array<{ kind: string; id: string; x: number; z: number; alive?: boolean }> {
    const out: Array<{ kind: string; id: string; x: number; z: number; alive?: boolean }> = [];
    for (const v of this.nodes.values())
      out.push({ kind: `node:${v.wire.kind}`, id: v.wire.id, x: v.group.position.x, z: v.group.position.z, alive: v.wire.available });
    for (const v of this.enemies.values())
      out.push({ kind: `enemy:${v.wire.kind}`, id: v.wire.id, x: v.group.position.x, z: v.group.position.z, alive: v.wire.alive });
    for (const [id, g] of this.gates) out.push({ kind: "gate", id, x: g.position.x, z: g.position.z });
    for (const [id, g] of this.bags) out.push({ kind: "bag", id, x: g.position.x, z: g.position.z });
    if (this.waystone) {
      const p = this.waystone.group.position;
      out.push({ kind: "waystone", id: this.waystone.wire.id, x: p.x, z: p.z });
    }
    if (this.campStone) {
      const p = this.campStone.group.position;
      out.push({ kind: "campstone", id: this.campStone.id, x: p.x, z: p.z });
    }
    return out;
  }

  // ------------------------------------------------------------------ per-frame

  /** Returns true while anything is animating (the room is always alive). */
  update(dtSec: number, nowMs: number, camera: THREE.Camera): boolean {
    this.lastCamera = camera;
    this.time += dtSec;
    for (const v of this.nodes.values()) {
      const sk = (nowMs - v.shakeAt) / NODE_SHAKE_MS;
      if (sk >= 0 && sk < 1) {
        const e = Math.sin(sk * Math.PI * 3) * (1 - sk);
        v.full.rotation.set(e * 0.07, 0, e * 0.09);
        v.full.scale.set(1 + 0.05 * (1 - sk) * Math.sin(sk * Math.PI), 1 - 0.06 * Math.sin(sk * Math.PI), 1 + 0.05 * (1 - sk) * Math.sin(sk * Math.PI));
      } else if (v.full.scale.y !== 1 || v.full.rotation.z !== 0) {
        v.full.rotation.set(0, 0, 0);
        v.full.scale.set(1, 1, 1);
      }
      if (v.wire.kind === "campfire") {
        for (const c of v.full.children) {
          if (!c.userData.flame) continue;
          const f = 1 + Math.sin(this.time * 11 + c.position.y * 20) * 0.12;
          c.scale.set(f, 1 + Math.sin(this.time * 7 + v.phase) * 0.18, f);
        }
        continue;
      }
      if (v.wire.kind !== "fishingSpot" || !v.wire.available) continue;
      for (const c of v.full.children) {
        if (c.userData.ripple !== undefined) {
          const k = ((this.time * 0.6 + v.phase + c.userData.ripple * 0.5) % 1 + 1) % 1;
          c.scale.setScalar(1 + k * 1.6);
          ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
        } else if (c.userData.bob) {
          c.position.y = 0.06 + Math.sin(this.time * 3 + v.phase) * 0.025;
        }
      }
    }
    for (const v of this.enemies.values()) {
      const w = v.wire;
      if (!w.alive) {
        const k = v.deathAt ? Math.max(0, Math.min(1, (nowMs - v.deathAt) / 350)) : 1;
        v.group.scale.setScalar(Math.max(0.001, 1 - k));
        v.group.visible = k < 1;
        continue;
      }
      const t = v.stepMs > 0 ? Math.min(1, (nowMs - v.stepStart) / v.stepMs) : 1;
      v.group.position.x = v.from.x + (v.to.x - v.from.x) * t;
      v.group.position.z = v.from.y + (v.to.y - v.from.y) * t;
      const dx = v.to.x - v.from.x;
      const dz = v.to.y - v.from.y;
      if (Math.abs(dx) + Math.abs(dz) > 0.01) v.body.rotation.y = Math.atan2(dx, dz);
      // Idle breathing / step hop / wind-up swell.
      const hop = t < 1 ? Math.sin(t * Math.PI) * (w.kind === "slime" || w.kind === "toad" ? 0.18 : 0.06) : 0;
      const floaty =
        w.kind === "bat" || w.kind === "wisp" || w.kind === "hawk" ? Math.sin(this.time * 3 + v.from.x) * 0.08 : 0;
      v.body.position.y = hop + floaty;
      if (w.kind === "bat" || w.kind === "hawk") {
        const speed = w.kind === "hawk" ? 9 : 18;
        for (const c of v.body.children) {
          if (c.userData.wing) c.rotation.z = (c.userData.wing as number) * Math.sin(this.time * speed) * 0.5;
        }
      }
      const windup = w.mode === "windup";
      const swell = windup ? 1 + 0.12 * (0.5 + 0.5 * Math.sin(nowMs / 60)) : 1;
      const squash = w.kind === "slime" ? 1 + Math.sin(this.time * 4 + v.from.x) * 0.04 : 1;
      // Hit reaction: squash flat and get knocked back a little, then spring back.
      const hk = (nowMs - v.hitAt) / 300;
      let hitSquash = 1;
      v.body.position.x = 0;
      v.body.position.z = 0;
      if (hk >= 0 && hk < 1) {
        const p = Math.sin(hk * Math.PI) * (1 - hk * 0.5);
        hitSquash = 1 + (v.hitHeavy ? 0.24 : 0.16) * p;
        const kb = (v.hitHeavy ? 0.16 : 0.1) * p;
        v.body.position.x = v.knock.x * kb;
        v.body.position.z = v.knock.y * kb;
      }
      v.body.scale.set(swell * squash * hitSquash, (swell / squash) / hitSquash, swell * squash * hitSquash);
      const flash = nowMs < v.flashUntil;
      v.bodyMats.forEach((m, i) => {
        if (flash) m.color.setHex(0xffffff);
        else if (windup) m.color.copy(v.baseColors[i]!).lerp(new THREE.Color(0xff3b30), 0.45);
        else m.color.copy(v.baseColors[i]!);
      });
      v.hpBar.quaternion.copy(camera.quaternion);
    }
    this.progress.quaternion.copy(camera.quaternion);
    this.progress.scale.setScalar((BAR_PX * this.worldPerPx) / 0.84);
    this.sizeLabel(this.enemyLabel.sprite, 22);
    this.sizeLabel(this.danger.sprite, 30);
    for (const l of this.gateLabels.values()) this.sizeLabel(l.sprite);
    for (let i = this.hitRings.length - 1; i >= 0; i--) {
      const r = this.hitRings[i]!;
      const k = (nowMs - r.start) / 380;
      if (k >= 1) {
        this.removeObj(r.mesh);
        this.hitRings.splice(i, 1);
        continue;
      }
      r.mesh.scale.setScalar(0.8 + k * 1.2);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    }
    for (const [id, at] of this.gateShake) {
      const l = this.gateLabels.get(id);
      const k = (nowMs - at) / 450;
      if (!l || k >= 1) {
        if (l) l.sprite.position.x = 0;
        this.gateShake.delete(id);
        continue;
      }
      l.sprite.position.x = Math.sin(k * Math.PI * 8) * 0.08 * (1 - k);
    }
    for (const t of this.telegraphs.values()) {
      const k = Math.min(1, (nowMs - t.start) / Math.max(1, t.windupMs));
      for (const f of t.fills) f.scale.setScalar(Math.max(0.01, k));
    }
    if (this.waystone) {
      for (const c of this.waystone.group.children) {
        if (c.userData.spin) {
          c.rotation.y += dtSec * 1.6;
          c.position.y = 1.75 + Math.sin(this.time * 2) * 0.08;
        } else if (c.userData.halo) {
          c.scale.setScalar(1 + Math.sin(this.time * 2.4) * 0.08);
        }
      }
    }
    if (this.campStone) {
      for (const c of this.campStone.group.children) {
        if (c.userData.pulse) {
          const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
          m.emissiveIntensity = 1.1 + Math.sin(this.time * 2.2) * 0.5;
        } else if (c.userData.wave) {
          c.rotation.y = Math.sin(this.time * 3) * 0.35;
        }
      }
    }
    for (const d of this.walls.children) {
      for (const c of d.children) {
        if (c.userData.bubble === undefined) continue;
        const k = ((this.time * 0.5 + c.userData.bubble) % 1 + 1) % 1;
        c.scale.setScalar(0.4 + k);
        c.position.y = 0.03 + k * 0.05;
      }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]!;
      const k = (nowMs - f.start) / f.durMs;
      if (k >= 1) {
        this.removeObj(f.obj);
        this.fx.splice(i, 1);
        continue;
      }
      if (f.cut) aimCut(f.cut, camera);
      if (f.tick) {
        f.tick(k);
        if (f.twins) syncTwins(f.twins);
        continue;
      }
      f.obj.traverse((c: THREE.Object3D) => {
        if (!(c instanceof THREE.Mesh)) return;
        const m = c.material as THREE.MeshBasicMaterial;
        if (m.userData.base === undefined) m.userData.base = m.opacity;
        // Lightning flickers then fades; the level-up glow eases out.
        const flicker = f.kind === "levelUp" ? 1 : k < 0.5 && Math.random() < 0.3 ? 0.4 : 1;
        m.opacity = (m.userData.base as number) * (1 - k) * flicker;
        if (c.userData.ring) c.scale.setScalar(1 + k * 1.5);
        if (c.userData.rise) {
          c.position.y = 0.05 + k * 1.7;
          c.scale.setScalar(1 + k * 0.3);
        }
      });
      if (f.twins) syncTwins(f.twins);
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i]!;
      const t = nowMs - p.start;
      const ringMat = p.ring.material as THREE.MeshBasicMaterial;
      const glowMat = p.glow.material as THREE.MeshBasicMaterial;
      const burstMs = 200;
      if (t >= p.chargeMs + p.travelMs + burstMs) {
        this.removeObj(p.ring);
        this.removeObj(p.glow);
        this.pulses.splice(i, 1);
        continue;
      }
      p.ring.quaternion.copy(camera.quaternion);
      p.glow.quaternion.copy(camera.quaternion);
      if (t < p.chargeMs) {
        // Glow builds behind the identicon.
        const k = t / p.chargeMs;
        p.glow.position.copy(p.from);
        p.glow.scale.setScalar(0.7 + k * 0.5);
        glowMat.opacity = 0.45 * k;
        p.ring.position.copy(p.from);
        p.ring.scale.setScalar(0.6 + k * 0.5);
        ringMat.opacity = k;
      } else if (t < p.chargeMs + p.travelMs) {
        const k = (t - p.chargeMs) / p.travelMs;
        glowMat.opacity = 0.45 * (1 - k);
        p.ring.position.lerpVectors(p.from, p.to, k * k);
        p.ring.scale.setScalar(1.1 + k * 0.5);
        p.ring.rotateZ((t - p.chargeMs) / 1000 * 9);
        ringMat.opacity = 1;
      } else {
        const k = (t - p.chargeMs - p.travelMs) / burstMs;
        glowMat.opacity = 0;
        p.ring.position.copy(p.to);
        p.ring.scale.setScalar(1.6 + k * 1.6);
        ringMat.opacity = 1 - k;
      }
    }
    const cc = this.campCurtain;
    if (cc) {
      const target = this.campCurtainOn ? 1 : 0;
      const step = dtSec / (CAMP_CURTAIN_FADE_MS / 1000);
      this.campCurtainK = target > this.campCurtainK
        ? Math.min(1, this.campCurtainK + step)
        : Math.max(0, this.campCurtainK - step);
      cc.group.visible = this.campCurtainK > 0;
      if (cc.group.visible) {
        // Breathes up and down; fades with the on/off state.
        const h = 0.75 + 0.35 * Math.sin(this.time * 2);
        for (const w of cc.group.children) {
          w.scale.y = h;
          w.position.y = h / 2;
        }
        cc.mat.opacity = (0.55 + 0.25 * Math.sin(this.time * 2)) * this.campCurtainK;
      }
    }
    for (const c of this.camp.children) {
      for (const l of c.children) {
        if (!l.userData.lamp) continue;
        const m = (l as THREE.Mesh).material as THREE.MeshStandardMaterial;
        m.emissiveIntensity = 1.2 + Math.sin(this.time * 3 + c.position.z) * 0.25;
      }
    }
    for (const g of this.bags.values()) {
      const t = this.time + g.position.x * 0.7;
      for (const c of g.children) {
        if (c.userData.sack) {
          c.rotation.y = Math.sin(t * 0.9) * 0.25;
          c.position.y = 0.02 + Math.sin(t * 2.5) * 0.02;
        } else if (c.userData.bagGlow) {
          ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.1 * Math.sin(t * 2.5);
        } else if (c.userData.sparkle !== undefined && c.visible) {
          // Each cube spirals up out of the neck, fading in then out.
          const ph = c.userData.sparkle as number;
          const q = (t * 0.45 + ph) % 1;
          const a = ph * 40;
          const r = 0.04 + q * 0.15;
          c.position.set(Math.sin(a) * r, 0.46 + q * 0.65, (c.userData.baseZ as number) + Math.cos(a) * r);
          ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.min(1, q * 4) * (1 - q);
          c.rotation.set(t * 3, t * 2, 0);
        }
      }
    }
    // Target ring follows its target.
    if (this.targetId) {
      let pos: THREE.Vector3 | null = null;
      if (this.targetId.kind === "enemy") pos = this.enemyWorldPos(this.targetId.id);
      else if (this.targetId.kind === "node") pos = this.nodes.get(this.targetId.id)?.group.position ?? null;
      else if (this.targetId.kind === "gate") pos = this.gates.get(this.targetId.id)?.position ?? null;
      else if (this.targetId.kind === "waystone") pos = this.waystone?.group.position ?? null;
      else if (this.targetId.kind === "campstone") pos = this.campStone?.group.position ?? null;
      else pos = this.bags.get(this.targetId.id)?.position ?? null;
      this.targetRing.visible = !!pos;
      if (pos) {
        this.targetRing.position.set(pos.x, 0.035, pos.z);
        const color = this.targetId.kind === "enemy" ? 0xef4444 : 0xfacc15;
        (this.targetRing.material as THREE.MeshBasicMaterial).color.setHex(color);
        this.targetRing.scale.setScalar(1 + Math.sin(this.time * 5) * 0.06);
      }
    } else {
      this.targetRing.visible = false;
    }
    return true;
  }
}
