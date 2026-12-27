/**
 * Wilds gathering visuals for your own avatar (replaces the old progress bar):
 *  - a small voxel tool (axe / pickaxe / sickle / shovel) swings into the node three times per
 *    gather cycle; each hit wobbles the node, throws a few chips and lights one diamond pip;
 *  - fishing gets a rod instead: cast, bobber on the water, a "!" and a dip on the bite, then
 *    the fish leaps out to you when the catch arrives (`catchFish`);
 *  - cooking only shows the pips.
 * 3D pieces live in `root`; the pips and "!" are DOM (same size at every zoom) in `layer`.
 */
import * as THREE from "three";

export type GatherState = {
  nodeId: string;
  verb: string;
  /** When the current cycle started, on the clock of `update`. */
  startedAt: number;
  durationMs: number;
  node: { x: number; z: number; top: number; kind: string };
  avatar: { x: number; y: number; z: number };
  diameter: number;
};

type ToolKind = "axe" | "pick" | "sickle" | "shovel" | "rod" | "none";

const TOOL_FOR_VERB: Record<string, ToolKind> = {
  Chopping: "axe",
  Mining: "pick",
  Cutting: "sickle",
  Digging: "shovel",
  Fishing: "rod",
};

const CHIP_COLORS: Record<string, number[]> = {
  tree: [0x9a6232, 0x7a4a22, 0x3f9a3a],
  rock: [0x9ca3af, 0x6b7280],
  copperRock: [0xd97706, 0x9ca3af],
  ironVein: [0x8a8f98, 0xb4b9c2],
  reedBed: [0x7fb069, 0xc8d98a],
  peatBank: [0x5b3a22, 0x3d2817],
  crystalCluster: [0xc9a8ff, 0xf0e6ff],
  obsidianRock: [0x2b2440, 0x5b4a80],
};

/** Hits land at this point of each third of the cycle (wind-up before, recover after). */
const HIT_AT = 0.8;
/** Fishing timeline, as fractions of the cycle. */
const CAST_END = 0.16;
const BITE_AT = 0.8;
/** How long the caught fish takes to leap from the bobber to you. */
export const FISH_LEAP_MS = 560;
const CHIP_MS = 520;
const SPLASH_MS = 600;
const FADE_MS = 160;
/** Tools are modelled at about half a tile; drawn a bit larger so they read at game zoom. */
const TOOL_SCALE = 1.3;

const STYLE_ID = "wilds-gather-style";
const CSS = `
.wilds-gfx{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.wilds-gpips{position:absolute;left:0;top:0;will-change:transform}
.wilds-gpips>div{display:flex;gap:5px;transform:translate(-50%,-100%)}
.wilds-gpips i{display:block;width:10px;height:10px;border-radius:2px;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.3);transform:rotate(45deg);transition:background .12s,border-color .12s,box-shadow .12s}
.wilds-gpips i.on{background:#FFD24A;border-color:#fff6c8;box-shadow:0 0 6px #E9B213;animation:wilds-pip .28s ease-out}
.wilds-gpips.done i{animation:wilds-pip-done .4s ease-out}
@keyframes wilds-pip{0%{transform:rotate(45deg) scale(1.7)}100%{transform:rotate(45deg) scale(1)}}
@keyframes wilds-pip-done{0%{transform:rotate(45deg) scale(1)}40%{transform:rotate(45deg) scale(1.5);box-shadow:0 0 12px #FFD24A}100%{transform:rotate(45deg) scale(1)}}
.wilds-bang{position:absolute;left:0;top:0;will-change:transform}
.wilds-bang b{display:block;transform:translate(-50%,-100%);font:900 26px/1 Muli,Mulish,system-ui,sans-serif;color:#FFD24A;text-shadow:0 2px 0 #1F2348,0 0 2px #1F2348,0 0 8px rgba(233,178,19,.8);animation:wilds-bang .6s ease-out forwards}
@keyframes wilds-bang{0%{transform:translate(-50%,-100%) scale(.3);opacity:0}30%{transform:translate(-50%,-100%) scale(1.3);opacity:1}70%{transform:translate(-50%,-100%) scale(1);opacity:1}100%{transform:translate(-50%,-100%) scale(1);opacity:0}}
`;

const std = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true });
const WOOD = std(0x8a5a2b);
const STEEL = new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.35, metalness: 0.6, flatShading: true });
const GOLD = new THREE.MeshStandardMaterial({ color: 0xe9b213, roughness: 0.4, metalness: 0.5, flatShading: true });

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
}

/** Tool with the grip at the origin, the handle along +y and the striking side facing +z. */
function makeTool(kind: ToolKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === "axe") {
    g.add(box(0.045, 0.46, 0.045, WOOD, 0, 0.2, 0));
    g.add(box(0.03, 0.13, 0.13, STEEL, 0, 0.38, 0.07));
    g.add(box(0.05, 0.06, 0.05, GOLD, 0, 0.38, 0));
  } else if (kind === "pick") {
    g.add(box(0.045, 0.46, 0.045, WOOD, 0, 0.2, 0));
    const head = box(0.04, 0.05, 0.34, STEEL, 0, 0.41, 0);
    g.add(head);
    g.add(box(0.035, 0.05, 0.05, STEEL, 0, 0.39, 0.18), box(0.035, 0.05, 0.05, STEEL, 0, 0.39, -0.18));
  } else if (kind === "sickle") {
    g.add(box(0.045, 0.22, 0.045, WOOD, 0, 0.09, 0));
    const a = box(0.025, 0.2, 0.035, STEEL, 0, 0.29, 0.02);
    a.rotation.x = 0.35;
    const b = box(0.025, 0.035, 0.16, STEEL, 0, 0.38, 0.11);
    b.rotation.x = 0.4;
    g.add(a, b);
  } else if (kind === "shovel") {
    g.add(box(0.045, 0.44, 0.045, WOOD, 0, 0.19, 0));
    g.add(box(0.14, 0.16, 0.025, STEEL, 0, 0.47, 0.01));
  } else if (kind === "rod") {
    const rod = box(0.035, 0.95, 0.035, WOOD, 0, 0.42, 0);
    const reel = box(0.07, 0.07, 0.07, GOLD, 0.04, 0.12, 0);
    const tip = new THREE.Object3D();
    tip.position.set(0, 0.9, 0);
    tip.name = "tip";
    g.add(rod, reel, tip);
  }
  g.traverse((c: THREE.Object3D) => {
    if (c instanceof THREE.Mesh) c.castShadow = true;
  });
  return g;
}

function makeFish(): THREE.Group {
  const g = new THREE.Group();
  const scale = std(0x60a5fa);
  g.add(box(0.07, 0.1, 0.2, scale));
  const tail = box(0.03, 0.12, 0.06, std(0x3b82f6), 0, 0, -0.12);
  g.add(tail, box(0.075, 0.025, 0.025, std(0x1f2348), 0, 0.02, 0.07));
  return g;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type Chip = { mesh: THREE.Mesh; vel: THREE.Vector3; born: number };
type Splash = { mesh: THREE.Mesh; born: number };
type Leap = { fish: THREE.Group; from: THREE.Vector3; born: number };

export class GatherFx {
  readonly root = new THREE.Group();
  readonly layer: HTMLElement;
  private readonly rig = new THREE.Group();
  private readonly hand = new THREE.Group();
  private readonly tools = new Map<ToolKind, THREE.Group>();
  private readonly line: THREE.Line;
  private readonly linePos: Float32Array;
  private readonly bobber: THREE.Group;
  private readonly pips: HTMLElement;
  private readonly pipEls: HTMLElement[];
  private bang: { el: HTMLElement; at: THREE.Vector3; born: number } | null = null;
  private readonly chips: Chip[] = [];
  private readonly splashes: Splash[] = [];
  private leap: Leap | null = null;
  private cur: { nodeId: string; startedAt: number; tool: ToolKind; hits: number; bit: boolean } | null = null;
  private pipsOn = -1;
  private visibleSince = 0;
  private lastState: GatherState | null = null;
  private now = 0;
  private readonly v = new THREE.Vector3();
  private readonly bobAt = new THREE.Vector3();

  constructor(
    private readonly o: {
      shakeNode: (id: string, nowMs: number) => void;
      camera: () => THREE.Camera;
      canvasRect: () => DOMRect;
    }
  ) {
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement("style");
      st.id = STYLE_ID;
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    this.layer = document.createElement("div");
    this.layer.className = "wilds-gfx";
    this.pips = document.createElement("div");
    this.pips.className = "wilds-gpips";
    const row = document.createElement("div");
    this.pipEls = [0, 1, 2].map(() => row.appendChild(document.createElement("i")));
    this.pips.append(row);
    this.pips.style.display = "none";
    this.layer.append(this.pips);

    this.rig.add(this.hand);
    for (const k of ["axe", "pick", "sickle", "shovel", "rod"] as ToolKind[]) {
      const t = makeTool(k);
      t.visible = false;
      this.tools.set(k, t);
      this.hand.add(t);
    }
    this.linePos = new Float32Array(12 * 3);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(this.linePos, 3));
    this.line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xe5e7eb, transparent: true, opacity: 0.9 }));
    this.line.frustumCulled = false;
    this.bobber = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), red);
    const bot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white);
    this.bobber.add(top, bot);
    this.rig.visible = false;
    this.line.visible = false;
    this.bobber.visible = false;
    this.root.add(this.rig, this.line, this.bobber);
  }

  /** Call every frame with the current gather state (or null when not gathering). */
  update(now: number, s: GatherState | null): void {
    this.lastState = s;
    this.now = now;
    this.updateParticles(now);
    if (!s) {
      this.hide();
      return;
    }
    const tool = TOOL_FOR_VERB[s.verb] ?? "none";
    // `wildsSelf` re-sends rebase the cycle start by a few ms: keep one clock per cycle.
    const c = this.cur;
    if (!c || c.nodeId !== s.nodeId || c.tool !== tool || Math.abs(c.startedAt - s.startedAt) > 250) {
      if (!c || c.nodeId !== s.nodeId) this.visibleSince = now;
      this.cur = { nodeId: s.nodeId, startedAt: s.startedAt, tool, hits: 0, bit: false };
      this.setPips(0, false);
    }
    const cur = this.cur!;
    const frac = Math.max(0, Math.min(1, (now - cur.startedAt) / s.durationMs));

    for (const [k, t] of this.tools) t.visible = k === tool;
    this.rig.visible = tool !== "none";
    this.rig.position.set(s.avatar.x, s.avatar.y, s.avatar.z);
    const yaw = Math.atan2(s.node.x - s.avatar.x, s.node.z - s.avatar.z);
    this.rig.rotation.y = yaw;
    // Hold the tool on the side facing the camera so the sprite doesn't hide it.
    const cam = this.o.camera().position;
    const side = Math.cos(yaw) * (cam.x - s.avatar.x) - Math.sin(yaw) * (cam.z - s.avatar.z) >= 0 ? 1 : -1;
    this.hand.position.set(side * s.diameter * 0.58, s.diameter * 0.4, 0.18);
    const fadeIn = Math.min(1, (now - this.visibleSince) / FADE_MS);
    this.hand.scale.setScalar(TOOL_SCALE * (0.4 + 0.6 * ease(fadeIn)));

    if (tool === "rod") this.updateRod(now, frac, s, cur);
    else {
      this.line.visible = false;
      this.bobber.visible = false;
      this.updateSwing(now, frac, s, cur, tool);
    }
  }

  /** Place the pips and "!" on screen. Call after `update`, with this frame's camera. */
  project(): void {
    const s = this.lastState;
    if (s && this.cur) this.projectPips(s, this.cur.tool);
    this.projectBang();
  }

  /** The fish landed (a fishing `wildsGain`): leap it from the bobber to you. Returns the delay. */
  catchFish(now: number): number {
    if (!this.bobber.visible || !this.lastState) return 0;
    if (this.leap) this.root.remove(this.leap.fish);
    const fish = makeFish();
    this.root.add(fish);
    this.leap = { fish, from: this.bobAt.clone(), born: now };
    this.addSplash(this.bobAt, now);
    this.setPips(3, true);
    return FISH_LEAP_MS;
  }

  /** A cycle finished with an item: flash the pips. */
  completed(): void {
    this.setPips(3, true);
  }

  clear(): void {
    this.hide();
    for (const c of this.chips) this.root.remove(c.mesh);
    for (const s of this.splashes) this.root.remove(s.mesh);
    this.chips.length = 0;
    this.splashes.length = 0;
    if (this.leap) this.root.remove(this.leap.fish);
    this.leap = null;
    this.bang?.el.remove();
    this.bang = null;
    this.root.removeFromParent();
  }

  // ------------------------------------------------------------------ tools

  private updateSwing(now: number, frac: number, s: GatherState, cur: NonNullable<GatherFx["cur"]>, tool: ToolKind): void {
    const third = Math.min(2.999, frac * 3);
    const p = third % 1;
    // Raise behind the head, snap into the node, settle back.
    let a: number;
    if (p < HIT_AT * 0.75) a = lerp(0.35, -1.0, ease(p / (HIT_AT * 0.75)));
    else if (p < HIT_AT) {
      const q = (p - HIT_AT * 0.75) / (HIT_AT * 0.25);
      a = lerp(-1.0, 1.55, q * q);
    } else a = lerp(1.55, 0.35, ease((p - HIT_AT) / (1 - HIT_AT)));
    const hand = this.tools.get(tool);
    if (hand) hand.rotation.x = a;
    let hits = 0;
    for (let k = 0; k < 3; k++) if (frac * 3 >= k + HIT_AT) hits = k + 1;
    if (hits > cur.hits) {
      cur.hits = hits;
      this.o.shakeNode(s.nodeId, now);
      this.addChips(s, now);
      this.setPips(hits, false);
    }
  }

  private updateRod(now: number, frac: number, s: GatherState, cur: NonNullable<GatherFx["cur"]>): void {
    const rod = this.tools.get("rod")!;
    // Bobber rests on the water a little in front of the spot.
    const dx = s.avatar.x - s.node.x;
    const dz = s.avatar.z - s.node.z;
    const len = Math.hypot(dx, dz) || 1;
    const wx = s.node.x + (dx / len) * 0.12;
    const wz = s.node.z + (dz / len) * 0.12;
    const t = now / 1000;
    let a: number;
    let bobY = 0.07 + Math.sin(t * 3.2) * 0.02;
    let cast = 1;
    if (frac < CAST_END) {
      const q = frac / CAST_END;
      a = q < 0.4 ? lerp(0.6, -0.7, ease(q / 0.4)) : lerp(-0.7, 0.95, ease((q - 0.4) / 0.6));
      cast = q < 0.45 ? 0 : (q - 0.45) / 0.55;
    } else if (frac < BITE_AT) {
      a = 0.95 + Math.sin(t * 2) * 0.03;
    } else {
      const q = (frac - BITE_AT) / (1 - BITE_AT);
      a = 0.95 + 0.25 * Math.sin(Math.min(1, q * 2) * Math.PI) + (q > 0.6 ? -0.5 * ease((q - 0.6) / 0.4) : 0);
      bobY = 0.07 - 0.06 * Math.abs(Math.sin(q * 18)) * (1 - q * 0.5);
      if (!cur.bit) {
        cur.bit = true;
        this.bobAt.set(wx, 0.07, wz);
        this.addSplash(this.bobAt, now);
        this.showBang(wx, 0.35, wz, now);
      }
    }
    rod.rotation.x = a;
    this.rig.updateMatrixWorld(true);
    const tip = rod.getObjectByName("tip")!;
    tip.getWorldPosition(this.v);
    // Cast: the bobber arcs from the rod tip out to the water.
    if (cast < 1) {
      const k = ease(cast);
      this.bobAt.set(lerp(this.v.x, wx, k), lerp(this.v.y, bobY, k) + Math.sin(k * Math.PI) * 0.35, lerp(this.v.z, wz, k));
      if (cast > 0 && cast + 0.08 >= 1) this.addSplash(new THREE.Vector3(wx, 0.07, wz), now);
    } else this.bobAt.set(wx, bobY, wz);
    this.bobber.visible = !this.leap || now - this.leap.born > FISH_LEAP_MS * 0.3;
    this.bobber.position.copy(this.bobAt);
    // Line from the tip to the bobber with a little sag.
    this.line.visible = true;
    const n = this.linePos.length / 3;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      this.linePos[i * 3] = lerp(this.v.x, this.bobAt.x, u);
      this.linePos[i * 3 + 1] = lerp(this.v.y, this.bobAt.y + 0.04, u) - Math.sin(u * Math.PI) * 0.08 * cast;
      this.linePos[i * 3 + 2] = lerp(this.v.z, this.bobAt.z, u);
    }
    (this.line.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    const on = Math.min(3, Math.floor(frac * 3.0001));
    if (on > cur.hits) {
      cur.hits = on;
      this.setPips(on, false);
    }
  }

  private hide(): void {
    this.rig.visible = false;
    this.line.visible = false;
    if (!this.leap) this.bobber.visible = false;
    this.pips.style.display = "none";
    this.cur = null;
    this.pipsOn = -1;
  }

  // ------------------------------------------------------------------ pips / bang

  private setPips(on: number, done: boolean): void {
    if (on === this.pipsOn && !done) return;
    this.pipsOn = on;
    this.pipEls.forEach((p, i) => p.classList.toggle("on", i < on));
    this.pips.classList.remove("done");
    if (done) {
      void this.pips.offsetWidth;
      this.pips.classList.add("done");
    }
  }

  private projectPips(s: GatherState, tool: ToolKind): void {
    const at =
      tool === "rod"
        ? this.v.set(this.bobAt.x, 0.3, this.bobAt.z)
        : this.v.set(s.node.x, Math.min(s.node.top, 1.6) + 0.18, s.node.z);
    const p = this.toScreen(at);
    if (!p) {
      this.pips.style.display = "none";
      return;
    }
    this.pips.style.display = "";
    this.pips.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
  }

  private showBang(x: number, y: number, z: number, now: number): void {
    this.bang?.el.remove();
    const el = document.createElement("div");
    el.className = "wilds-bang";
    el.innerHTML = "<b>!</b>";
    el.style.visibility = "hidden";
    this.layer.append(el);
    this.bang = { el, at: new THREE.Vector3(x, y, z), born: now };
  }

  private projectBang(): void {
    const b = this.bang;
    if (!b) return;
    if (this.now - b.born > 650) {
      b.el.remove();
      this.bang = null;
      return;
    }
    const p = this.toScreen(this.v.copy(b.at));
    if (!p) return;
    b.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
    b.el.style.visibility = "";
  }

  private toScreen(at: THREE.Vector3): { x: number; y: number } | null {
    const canvas = this.o.canvasRect();
    if (canvas.width <= 0) return null;
    const box = this.layer.getBoundingClientRect();
    at.project(this.o.camera());
    return {
      x: canvas.left + ((at.x + 1) / 2) * canvas.width - box.left,
      y: canvas.top + ((1 - at.y) / 2) * canvas.height - box.top,
    };
  }

  // ------------------------------------------------------------------ particles

  private addChips(s: GatherState, now: number): void {
    const colors = CHIP_COLORS[s.node.kind] ?? [0xcbd5e1];
    // Chips burst from the side of the node facing you.
    const dx = s.avatar.x - s.node.x;
    const dz = s.avatar.z - s.node.z;
    const len = Math.hypot(dx, dz) || 1;
    const y = Math.min(s.node.top, 1.2) * 0.45;
    for (let i = 0; i < 5; i++) {
      const size = 0.04 + Math.random() * 0.035;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), std(colors[i % colors.length]!));
      mesh.position.set(s.node.x + (dx / len) * 0.25, y, s.node.z + (dz / len) * 0.25);
      const spread = (Math.random() - 0.5) * 1.6;
      const vel = new THREE.Vector3(
        (dx / len) * 1.1 + (-dz / len) * spread,
        1.4 + Math.random() * 1.2,
        (dz / len) * 1.1 + (dx / len) * spread
      );
      this.root.add(mesh);
      this.chips.push({ mesh, vel, born: now });
    }
  }

  private addSplash(at: THREE.Vector3, now: number): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.06, 0.1, 24),
      new THREE.MeshBasicMaterial({ color: 0xdff3ff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(at.x, 0.06, at.z);
    this.root.add(mesh);
    this.splashes.push({ mesh, born: now });
  }

  private updateParticles(now: number): void {
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const c = this.chips[i]!;
      const age = now - c.born;
      if (age > CHIP_MS) {
        this.root.remove(c.mesh);
        c.mesh.geometry.dispose();
        this.chips.splice(i, 1);
        continue;
      }
      const dt = 1 / 60;
      c.vel.y -= 9 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      if (c.mesh.position.y < 0.03) {
        c.mesh.position.y = 0.03;
        c.vel.multiplyScalar(0.4);
        c.vel.y = Math.abs(c.vel.y) * 0.3;
      }
      c.mesh.rotation.x += 0.3;
      c.mesh.rotation.z += 0.2;
      c.mesh.scale.setScalar(age > CHIP_MS * 0.6 ? 1 - (age - CHIP_MS * 0.6) / (CHIP_MS * 0.4) : 1);
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i]!;
      const k = (now - s.born) / SPLASH_MS;
      if (k >= 1) {
        this.root.remove(s.mesh);
        s.mesh.geometry.dispose();
        this.splashes.splice(i, 1);
        continue;
      }
      s.mesh.scale.setScalar(1 + k * 3);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    }
    const l = this.leap;
    if (l) {
      const k = (now - l.born) / FISH_LEAP_MS;
      const st = this.lastState;
      if (k >= 1 || !st) {
        this.root.remove(l.fish);
        this.leap = null;
      } else {
        const to = this.v.set(st.avatar.x, st.avatar.y + st.diameter * 0.6, st.avatar.z);
        l.fish.position.set(lerp(l.from.x, to.x, k), lerp(l.from.y, to.y, k) + Math.sin(k * Math.PI) * 0.9, lerp(l.from.z, to.z, k));
        l.fish.rotation.set(-1.2 + k * 2.6, Math.atan2(to.x - l.from.x, to.z - l.from.z), Math.sin(now / 40) * 0.4);
        l.fish.scale.setScalar(k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1);
      }
    }
  }
}
