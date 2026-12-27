/** The player on the way out: pulled in, stuck, shot into the sky, and coming down in the Meadow. */
import * as THREE from "three";
import type { Game } from "../../game/Game.js";
import { boxMesh, cloudBoxes, dice, disposeTree, inView, Swarm, type Box } from "./kit.js";
import { landingPose, LANDING_MS, LAUNCH, launchPose, type LaunchPose } from "./launch.js";
import type { OverspaceLook } from "./looks/index.js";
import type { Portal } from "./portal.js";

/** A shell of light around the player, clear in the middle so the face shows. Takes any colour. */
let shell: THREE.CanvasTexture | null = null;
function shellTexture(): THREE.CanvasTexture {
  if (shell) return shell;
  const n = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const g = canvas.getContext("2d")!;
  const rim = g.createRadialGradient(n / 2, n / 2, n * 0.34, n / 2, n / 2, n * 0.5);
  rim.addColorStop(0, "rgba(255,255,255,0)");
  rim.addColorStop(0.5, "rgba(255,255,255,.55)");
  rim.addColorStop(0.62, "rgba(255,255,255,1)");
  rim.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rim;
  g.fillRect(0, 0, n, n);
  shell = new THREE.CanvasTexture(canvas);
  shell.colorSpace = THREE.SRGBColorSpace;
  return shell;
}

/** How much wider than the player it is. */
const SHELL = 1.24;

/** Stands in for an avatar while it is in the portal or the air; the real one is hidden. */
class StandIn {
  readonly root = new THREE.Group();
  private readonly face: THREE.Sprite;
  private readonly shell: THREE.Sprite;
  private hidden: THREE.Object3D | null = null;

  constructor(
    private readonly game: Game,
    private readonly address: string,
    light: string
  ) {
    const d = game.avatarIdenticonDiameter();
    const own = game.getAvatarIdenticonSprite(address)?.material as THREE.SpriteMaterial | undefined;
    this.face = new THREE.Sprite(new THREE.SpriteMaterial({ map: own?.map ?? null, color: own?.map ? 0xffffff : 0x8899aa, transparent: true, depthWrite: false }));
    this.face.renderOrder = 2;
    this.face.scale.setScalar(d);
    this.shell = new THREE.Sprite(new THREE.SpriteMaterial({ map: shellTexture(), color: light, transparent: true, depthWrite: false }));
    this.shell.renderOrder = 2.1;
    this.shell.scale.setScalar(d * SHELL);
    this.root.add(this.face, this.shell);
    game.scene.add(this.root);
  }

  /** Every frame: the avatar is built anew on a room change. */
  hideAvatar(): void {
    const avatar = this.game.getAvatarIdenticonSprite(this.address)?.parent ?? null;
    if (avatar !== this.hidden) this.showAvatar();
    if (avatar) avatar.visible = false;
    this.hidden = avatar;
  }

  showAvatar(): void {
    if (this.hidden) this.hidden.visible = true;
    this.hidden = null;
  }

  put(x: number, y: number, z: number, stretch: number, tilt: number, light: number): void {
    const d = this.game.avatarIdenticonDiameter();
    // As much of them as before, longer or wider.
    const wide = 1 / Math.sqrt(stretch);
    this.root.position.set(x, y, z);
    this.face.scale.set(d * wide, d * stretch, 1);
    this.shell.scale.set(d * SHELL * wide, d * SHELL * stretch, 1);
    this.face.material.rotation = this.shell.material.rotation = tilt;
    this.shell.material.opacity = light;
  }

  dispose(): void {
    this.showAvatar();
    this.root.removeFromParent();
    this.face.material.dispose();
    this.shell.material.dispose();
  }
}

type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; bornAt: number; lifeMs: number; heavy: boolean };

/** Small cubes: sparks in the portal, bursts and dust. */
class Bits {
  private readonly swarm: Swarm;
  private readonly list: (Bit | null)[];
  private next = 0;

  constructor(scene: THREE.Scene, color: number, count = 90) {
    this.swarm = new Swarm(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }), count);
    this.swarm.mesh.renderOrder = 2.5;
    this.list = Array.from({ length: count }, () => null);
    scene.add(this.swarm.mesh);
  }

  add(b: Bit): void {
    this.list[this.next] = b;
    this.next = (this.next + 1) % this.list.length;
  }

  burst(at: THREE.Vector3, n: number, force: number, nowMs: number, up = 1): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = force * (0.4 + Math.random() * 0.8);
      this.add({
        x: at.x, y: at.y, z: at.z,
        vx: Math.cos(a) * v, vy: up * v * (0.5 + Math.random()), vz: Math.sin(a) * v,
        size: 0.06 + Math.random() * 0.1, bornAt: nowMs, lifeMs: 500 + Math.random() * 500, heavy: true,
      });
    }
  }

  update(nowMs: number, dt: number): void {
    this.list.forEach((b, i) => {
      const age = b ? (nowMs - b.bornAt) / b.lifeMs : 1;
      if (b && age < 1) {
        if (b.heavy) b.vy -= 9 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
      } else {
        this.list[i] = null;
      }
      this.swarm.put(i, (o) => {
        if (!b || age >= 1) return void o.scale.setScalar(0);
        o.position.set(b.x, b.y, b.z);
        o.scale.setScalar(b.size * (1 - age * age));
      });
    });
    this.swarm.done();
  }

  dispose(): void {
    disposeTree(this.swarm.mesh);
  }
}

/** What there is to fly past, from just over the portal to where the view closes. */
function flightSky(look: OverspaceLook, at: { x: number; z: number }): THREE.Group {
  const rnd = dice(77);
  const root = new THREE.Group();
  root.position.set(at.x, 0, at.z);
  for (let i = 0; i < 26; i++) {
    const m = boxMesh(cloudBoxes(rnd, 2.4 + rnd() * 4, look.flight.cloud, look.flight.cloudShade));
    const side = rnd() < 0.5 ? -1 : 1;
    // A few in front of the player, most behind.
    m.position.copy(inView(side * (1.5 + rnd() * 12), 0, rnd() < 0.25 ? -7 : 9 + rnd() * 9));
    m.position.y += 21 + i * 2.7 + rnd() * 2;
    root.add(m);
  }
  const lines: Box[] = [];
  for (let i = 0; i < 90; i++) {
    const p = inView((rnd() - 0.5) * 30, 0, 6);
    lines.push({ at: [p.x, p.y + 17 + rnd() * 78, p.z], size: [0.05, 1.6 + rnd() * 3.6, 0.05], color: look.flight.streak });
  }
  root.add(boxMesh(lines, { transparent: true, opacity: 0.55, depthWrite: false }));
  return root;
}

export type RiderCues = { caught(): void; pull(force: number, ms: number): void; pop(): void };

/** One player in the portal. For your own the view comes along. */
export class Rider {
  private readonly standIn: StandIn;
  private readonly bits: Bits;
  private readonly sky: THREE.Group | null;
  private readonly standY: number;
  private readonly cued = new Set<string>();
  private sparkAt = 0;
  private shown: LaunchPose;
  /** Where your own view goes along with the ride: shaken, then up. */
  readonly view = new THREE.Vector3();
  private readonly mouth = new THREE.Vector3();

  constructor(
    game: Game,
    address: string,
    readonly own: boolean,
    private readonly startMs: number,
    readonly lengthMs: number,
    private readonly at: { x: number; z: number },
    look: OverspaceLook,
    private readonly calm: boolean,
    private readonly cues: RiderCues | null
  ) {
    this.standY = game.avatarIdenticonDiameter() / 2;
    this.standIn = new StandIn(game, address, look.portal.light);
    this.bits = new Bits(game.scene, new THREE.Color(look.portal.light).lerp(new THREE.Color(0xffffff), 0.45).getHex());
    this.sky = own && !calm ? flightSky(look, at) : null;
    if (this.sky) game.scene.add(this.sky);
    this.shown = launchPose(0, this.standY, calm);
  }

  get pose(): LaunchPose {
    return this.shown;
  }

  progress(nowMs: number): number {
    return Math.max(0, Math.min(1, (nowMs - this.startMs) / this.lengthMs));
  }

  private cue(id: string, fn: () => void): void {
    if (this.cued.has(id)) return;
    this.cued.add(id);
    fn();
  }

  update(nowMs: number, dt: number, portal: Portal): void {
    const k = this.progress(nowMs);
    const pose = launchPose(k, this.standY, this.calm);
    this.shown = pose;
    const { x, z } = this.at;
    const off = portal.offsetAt(pose, this.calm ? 0 : nowMs);
    // Trembling against the wall, on top of going where the portal goes.
    const jitter = this.calm ? 0 : pose.shake * 0.035;
    const tilt = this.calm ? 0 : pose.shake * 0.3 * Math.sin(nowMs * 0.047) + (pose.climb > 0 ? Math.sin(nowMs * 0.006) * 0.12 : 0);
    this.standIn.hideAvatar();
    this.standIn.put(
      x + off.x + (Math.random() - 0.5) * jitter,
      pose.riderY,
      z + off.z + (Math.random() - 0.5) * jitter,
      pose.stretch,
      tilt,
      Math.min(1, k / LAUNCH.down)
    );

    this.mouth.set(x, 0.1, z);
    if (!this.calm) {
      if (k >= LAUNCH.down) this.cue("caught", () => {
        this.bits.burst(this.mouth, 14, 2.2, nowMs, 0.5);
        this.cues?.caught();
      });
      LAUNCH.pulls.forEach((p, i) => {
        if (k >= p.from && k < LAUNCH.pop) this.cue(`pull${i}`, () => this.cues?.pull(p.force, (p.to - p.from) * this.lengthMs));
      });
      if (k >= LAUNCH.pop) this.cue("pop", () => {
        this.mouth.y = pose.riderY;
        this.bits.burst(this.mouth, 46, 5.5, nowMs);
        this.cues?.pop();
      });
      // Sparks rush past the stuck player, faster the harder it pulls.
      if (pose.pull > 0.05 && k < LAUNCH.pop && nowMs >= this.sparkAt) {
        this.sparkAt = nowMs + 90 - 65 * pose.pull;
        const above = Math.random() < 0.6;
        this.bits.add({
          x: x + (Math.random() - 0.5) * 0.5, y: above ? pose.riderY + 0.4 : 0.1, z: z + (Math.random() - 0.5) * 0.5,
          vx: 0, vy: (above ? 9 : 2.5) * (0.6 + pose.pull), vz: 0,
          size: 0.05 + Math.random() * 0.06, bornAt: nowMs, lifeMs: above ? 700 : 420, heavy: false,
        });
      }
    }
    this.bits.update(nowMs, dt);

    const kick = this.calm ? 0 : pose.shake * (0.06 + 0.1 * pose.shake);
    this.view.set((Math.random() - 0.5) * kick, pose.climb + (Math.random() - 0.5) * kick * 1.4, (Math.random() - 0.5) * kick);
  }

  dispose(): void {
    this.standIn.dispose();
    this.bits.dispose();
    if (this.sky) disposeTree(this.sky);
  }
}

/** Down out of the sky onto your spot in the Meadow. */
export class Landing {
  private readonly standIn: StandIn;
  private readonly bits: Bits;
  private startMs: number | null = null;
  /** Down on the ground. */
  touched = false;

  constructor(
    private readonly game: Game,
    private readonly address: string,
    light: string,
    private readonly calm: boolean,
    private readonly onTouch: () => void
  ) {
    this.standIn = new StandIn(game, address, light);
    this.standIn.root.visible = false;
    this.bits = new Bits(game.scene, 0xffffff, 26);
  }

  /** The Meadow is about to come into view. */
  start(nowMs: number): void {
    this.startMs ??= nowMs;
  }

  /** @returns false once it is over (call {@link dispose}). */
  update(nowMs: number, dt: number): boolean {
    this.standIn.hideAvatar();
    if (this.startMs === null) return true;
    const k = (nowMs - this.startMs) / LANDING_MS;
    const at = this.game.getAvatarWorldPosition(this.address);
    if (this.calm || !at) return false;
    const half = this.game.avatarIdenticonDiameter() / 2;
    const pose = landingPose(Math.min(1, k), half);
    this.standIn.root.visible = true;
    // The light goes out on the ground.
    this.standIn.put(at.x, at.y + pose.y, at.z, pose.stretch, 0, pose.touched ? Math.max(0, 1 - (k - 0.55) * 5) : 1);
    if (pose.touched && !this.touched) {
      this.touched = true;
      this.bits.burst(new THREE.Vector3(at.x, at.y + 0.08, at.z), 22, 3, nowMs, 0.55);
      this.onTouch();
    }
    this.bits.update(nowMs, dt);
    return k < 1;
  }

  dispose(): void {
    this.standIn.dispose();
    this.bits.dispose();
  }
}
