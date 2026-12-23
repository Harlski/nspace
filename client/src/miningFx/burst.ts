import * as THREE from "three";
import { MINE_LOOKS, type MineTier } from "./tiers.js";

/**
 * One gold block breaking open. The NIM hexagons pop out, hang for a moment, then fly into
 * the player who mined it. At most seven draw calls, whatever the tier.
 */

const POP_SEC = 0.45;
const COLLECT_AT_SEC = 0.85;
const COLLECT_STAGGER_SEC = 0.5;
const FLY_SEC = 0.42;
const RAYS_SEC = 2;
const GLOW_SEC = 1.1;
/** Hexagons keep this far from the player's face while they hang, seen from the camera. */
const FACE_CLEAR = 0.68;
const NIM_LOGO_URL = "/branding/nimiq-nim-logo.svg";
/** Width over height of the hexagon. */
const NIM_ASPECT = 64 / 56;

const iconGeo = new THREE.PlaneGeometry(1, 1);
const crumbGeo = new THREE.BoxGeometry(1, 1, 1);
const planeGeo = new THREE.PlaneGeometry(1, 1);
const ringGeo = new THREE.RingGeometry(0.9, 1, 6).rotateX(-Math.PI / 2);

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!];
}

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let shared: { nim: THREE.CanvasTexture; glow: THREE.CanvasTexture; rays: THREE.CanvasTexture } | null = null;

/** Made once, on the first mined block. */
function textures(): NonNullable<typeof shared> {
  if (shared) return shared;
  const [nimCanvas, ng] = canvas(128);
  const nim = texture(nimCanvas);
  const logo = new Image();
  logo.onload = () => {
    // A thin dark edge keeps gold readable against gold light.
    ng.shadowColor = "#5c3b00";
    ng.shadowBlur = 5;
    ng.drawImage(logo, 8, 8, 112, 112);
    ng.drawImage(logo, 8, 8, 112, 112);
    nim.needsUpdate = true;
  };
  logo.src = NIM_LOGO_URL;

  const [glowCanvas, gg] = canvas(256);
  const radial = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
  radial.addColorStop(0, "rgba(255,226,130,1)");
  radial.addColorStop(0.45, "rgba(255,196,50,0.5)");
  radial.addColorStop(1, "rgba(255,170,0,0)");
  gg.fillStyle = radial;
  gg.fillRect(0, 0, 256, 256);

  const [rayCanvas, rg] = canvas(512);
  rg.translate(256, 256);
  for (let i = 0; i < 14; i++) {
    rg.rotate((Math.PI * 2) / 14);
    const fade = rg.createLinearGradient(0, 0, 0, -250);
    fade.addColorStop(0, "rgba(255,236,150,0.95)");
    fade.addColorStop(1, "rgba(255,190,30,0)");
    rg.fillStyle = fade;
    const w = i % 2 ? 20 : 34;
    rg.beginPath();
    rg.moveTo(0, 0);
    rg.lineTo(-w, -250);
    rg.lineTo(w, -250);
    rg.fill();
  }
  shared = { nim, glow: texture(glowCanvas), rays: texture(rayCanvas) };
  return shared;
}

/** Start loading the logo, so the first burst already has it. */
export function warmMineTextures(): void {
  textures();
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const easeOut = (k: number): number => 1 - (1 - k) ** 3;

type Icon = {
  delay: number;
  offset: THREE.Vector3;
  size: number;
  roll: number;
  spin: number;
  phase: number;
  leaveAt: number;
};
type Crumb = { v: THREE.Vector3; size: number; turn: THREE.Vector3 };

export type MineBurstOptions = {
  tier: MineTier;
  /** Middle of the block. */
  origin: THREE.Vector3;
  /** Middle of the miner's identicon; null once they are gone. */
  collector: () => THREE.Vector3 | null;
  camera: THREE.Camera;
  /** Light and text only: nothing flies or turns. */
  reducedMotion: boolean;
};

/** Placed blocks use group orders 0 to 2. */
const ABOVE_GLASS = 3;

export class MineBurst {
  readonly group = new THREE.Group();
  private readonly look;
  private readonly origin: THREE.Vector3;
  private readonly icons: Icon[] = [];
  private readonly crumbs: Crumb[] = [];
  private readonly iconMesh: THREE.InstancedMesh | null = null;
  private readonly crumbMesh: THREE.InstancedMesh | null = null;
  private readonly glow: THREE.Mesh | null = null;
  private readonly rays: THREE.Mesh | null = null;
  private readonly rings: THREE.Mesh[] = [];
  private readonly lastCollector = new THREE.Vector3();
  private readonly endSec: number;
  private t = 0;

  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly roll = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly e = new THREE.Euler();

  constructor(private readonly opts: MineBurstOptions) {
    const look = (this.look = MINE_LOOKS[opts.tier]);
    const tex = textures();
    this.origin = opts.origin.clone();
    this.lastCollector.copy(opts.collector() ?? opts.origin);
    this.group.name = "mine-burst";

    const flat = (map: THREE.Texture | null, color = 0xffffff): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({ map, color, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });

    if (look.glow > 0) {
      // Under the players, so nobody disappears in the light.
      this.glow = this.add(new THREE.Mesh(planeGeo, flat(tex.glow)), -1);
    }
    if (opts.reducedMotion) {
      this.endSec = GLOW_SEC;
      return;
    }
    if (look.rays > 0) this.rays = this.add(new THREE.Mesh(planeGeo, flat(tex.rays)), -2);
    if (look.ring > 0) {
      for (let i = 0; i < 2; i++) this.rings.push(this.add(new THREE.Mesh(ringGeo, flat(null, 0xffe082)), -1));
    }

    const right = new THREE.Vector3().setFromMatrixColumn(opts.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(opts.camera.matrixWorld, 1);
    for (let i = 0; i < look.icons; i++) {
      // Golden angle: an even spread all the way round.
      const a = i * 2.39996 + Math.random() * 0.4;
      const d = look.reach * Math.sqrt((i + 0.8) / look.icons) * (0.85 + Math.random() * 0.2);
      const offset = new THREE.Vector3(
        Math.cos(a) * d,
        0.25 + look.reach * (0.15 + 0.4 * Math.random()),
        Math.sin(a) * d
      );
      this.clearFace(offset, right, up);
      this.icons.push({
        delay: Math.random() * 0.07,
        offset,
        size: look.iconSize * (0.7 + Math.random() * 0.6),
        roll: (Math.random() - 0.5) * 1.1,
        spin: 3 + Math.random() * 5,
        phase: Math.random() * Math.PI,
        leaveAt: COLLECT_AT_SEC + (COLLECT_STAGGER_SEC * i) / look.icons,
      });
    }
    this.iconMesh = this.add(new THREE.InstancedMesh(iconGeo, flat(tex.nim), look.icons), 80);
    // Glass blocks are their own draw group after everything else, and would tint the icons.
    const front = new THREE.Group();
    front.renderOrder = ABOVE_GLASS;
    front.add(this.iconMesh);
    this.group.add(front);

    for (let i = 0; i < look.crumbs; i++) {
      const a = Math.random() * Math.PI * 2;
      const out = look.reach * (0.5 + Math.random());
      this.crumbs.push({
        v: new THREE.Vector3(Math.cos(a) * out, 2.2 + Math.random() * 2.2, Math.sin(a) * out),
        size: 0.05 + Math.random() * 0.08,
        turn: new THREE.Vector3(Math.random() * 9, Math.random() * 9, 0),
      });
    }
    this.crumbMesh = this.add(
      new THREE.InstancedMesh(
        crumbGeo,
        new THREE.MeshStandardMaterial({ color: 0xffc107, emissive: 0xffc107, emissiveIntensity: 0.35 }),
        look.crumbs
      ),
      0
    );
    this.endSec = Math.max(
      COLLECT_AT_SEC + COLLECT_STAGGER_SEC + FLY_SEC,
      look.rays > 0 ? RAYS_SEC : 0
    );
  }

  /** @returns false when it is over. */
  update(dtSec: number): boolean {
    this.t += dtSec;
    const { t, look } = this;
    const cam = this.opts.camera.quaternion;
    const collector = this.opts.collector();
    if (collector) this.lastCollector.copy(collector);

    if (this.glow) {
      const k = clamp01(t / GLOW_SEC);
      this.glow.position.copy(this.origin);
      this.glow.quaternion.copy(cam);
      this.glow.scale.setScalar(look.glow * (0.5 + 0.5 * easeOut(clamp01(t / 0.2))));
      this.fade(this.glow, 0.85 * (1 - k) * (1 - k));
    }
    if (this.rays) {
      const k = clamp01(t / RAYS_SEC);
      this.rays.position.copy(this.origin);
      this.rays.position.y += 0.4;
      this.rays.quaternion.copy(cam).multiply(this.roll.setFromAxisAngle(AXIS_Z, t * 0.35));
      this.rays.scale.setScalar(look.rays * (0.35 + 0.65 * easeOut(clamp01(t / 0.35))));
      this.fade(this.rays, 0.8 * (1 - k) ** 1.4);
    }
    this.rings.forEach((ring, i) => {
      const k = clamp01((t - i * 0.12) / 0.65);
      ring.position.set(this.origin.x, 0.06, this.origin.z);
      ring.scale.setScalar(Math.max(0.01, look.ring * easeOut(k) * (i ? 0.75 : 1)));
      this.fade(ring, k > 0 ? (1 - k) * (i ? 0.7 : 1) : 0);
    });
    this.updateIcons(cam);
    this.updateCrumbs();
    return t < this.endSec;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      // Shapes and pictures are shared between bursts.
      (o.material as THREE.Material).dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    this.group.clear();
  }

  private updateIcons(cam: THREE.Quaternion): void {
    const mesh = this.iconMesh;
    if (!mesh) return;
    this.icons.forEach((ic, i) => {
      const pop = easeOut(clamp01((this.t - ic.delay) / POP_SEC));
      const fly = clamp01((this.t - ic.leaveAt) / FLY_SEC);
      this.p.copy(ic.offset).multiplyScalar(pop).add(this.origin);
      // Up and over on the way out, then a slow sink while they hang.
      this.p.y += Math.sin(pop * Math.PI) * 0.35 - Math.max(0, this.t - POP_SEC) * 0.12;
      const pull = fly * fly;
      this.p.lerp(this.lastCollector, pull);
      this.p.y += Math.sin(pull * Math.PI) * 0.35;
      const size = pop <= 0 || fly >= 1 ? 0 : ic.size * Math.min(1, pop * 1.6) * (1 - 0.6 * pull);
      // Turning over like a tossed coin, fast at first.
      const flip = Math.max(0.16, Math.abs(Math.cos(ic.phase + ic.spin * easeOut(clamp01(this.t / 1.1)))));
      this.q.copy(cam).multiply(this.roll.setFromAxisAngle(AXIS_Z, ic.roll));
      this.s.set(size * NIM_ASPECT * flip, size, 1);
      mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  private updateCrumbs(): void {
    const mesh = this.crumbMesh;
    if (!mesh) return;
    const t = this.t;
    this.crumbs.forEach((c, i) => {
      this.p.copy(c.v).multiplyScalar(t);
      this.p.y -= 5.5 * t * t;
      this.p.add(this.origin);
      const landed = this.p.y < 0.04;
      this.s.setScalar(landed ? 0 : c.size * (1 - clamp01((t - 0.6) / 0.6)));
      this.q.setFromEuler(this.e.set(c.turn.x * t, c.turn.y * t, 0));
      mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Slides a resting place sideways when it would cover the miner's face. */
  private clearFace(offset: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): void {
    const rel = this.p.copy(this.origin).add(offset).sub(this.lastCollector);
    const x = rel.dot(right);
    const y = rel.dot(up);
    const d = Math.hypot(x, y);
    if (d >= FACE_CLEAR) return;
    const push = FACE_CLEAR + Math.random() * 0.25 - d;
    const nx = d > 0.01 ? x / d : 1;
    const ny = d > 0.01 ? y / d : 0;
    offset.addScaledVector(right, nx * push).addScaledVector(up, ny * push);
  }

  private fade(o: THREE.Mesh, opacity: number): void {
    (o.material as THREE.MeshBasicMaterial).opacity = opacity;
    o.visible = opacity > 0.004;
  }

  private add<T extends THREE.Mesh>(o: T, order: number): T {
    o.frustumCulled = false;
    o.renderOrder = order;
    o.raycast = () => {};
    o.userData.skipBlockPickAndBounds = true;
    this.group.add(o);
    return o;
  }
}

const AXIS_Z = new THREE.Vector3(0, 0, 1);
