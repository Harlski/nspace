/**
 * Rock paper scissors above the heads of two players: a closed box each while they choose, then
 * both choices at once, then the winning one acts on the losing one (rock smashes scissors,
 * scissors cut paper, paper wraps rock).
 *
 * It only draws. The server decides the round and sends both choices together, so nothing in here
 * can show a choice early: {@link RpsShowdown.lock} is not told what was chosen.
 *
 * Every pose is worked out from the time since the reveal, so a viewer who arrives late or drops
 * frames sees the same thing as everybody else.
 */
import * as THREE from "three";
import { noise, RPS_MODELS, type RpsChoice, type Voxel } from "./voxelModels.js";

export type RpsSide = 0 | 1;

export type RpsHost = {
  parent: THREE.Object3D;
  /** World point over the head of a player where the middle of the model goes; false when they are not in view. */
  anchor(side: RpsSide, out: THREE.Vector3): boolean;
  /** Turn of the camera around the y axis: `atan2(x, z)` of the direction from the scene to the camera. */
  cameraYaw(): number;
  /** Extra size for far zoom levels. 1 when left out. */
  scale?(): number;
  /** Moments to play a sound at. */
  onCue?(cue: RpsCue): void;
  reducedMotion?: boolean;
};

export type RpsCue = "shake" | "open" | "smash" | "snip" | "wrap" | "clash" | "win";

const BEATS: Record<RpsChoice, RpsChoice> = { rock: "scissors", paper: "rock", scissors: "paper" };

/** Side whose animation wins, or null when nobody's does. No choice loses to any choice. */
export function rpsWinner(a: RpsChoice | null, b: RpsChoice | null): RpsSide | null {
  if (a === b) return null;
  if (!a) return 1;
  if (!b) return 0;
  return BEATS[a] === b ? 0 : 1;
}

/** World size of one voxel. Models are about a tile wide. */
const UNIT = 0.075;
/** From the middle of a model down to the floor, in voxels. */
const DROP = 1.55 / UNIT;
/** Players further apart than this (world units): the winner jumps most of the way. */
const FAR = 6;
const GRAVITY = 130;

const SHAKE_MS = 300;
/** The boxes open. Showing the choices anywhere else before this would give them away. */
export const OPEN_AT = 3 * SHAKE_MS;
const GO_AT = 2050;
const REACH_AT = 2450;
const SMASH_AT = 2740;
const SNIPS = 3;
const CUT_MS = 780;
const CRUSHED_AT = 3250;
const BACK_AT = 3550;
const DEBRIS_MS = 1000;
/** The box is gone soon, so that it never hides what was in it. */
const BOX_GONE_MS = 480;
const EXTRAS = 42;

type Timeline = { cheerAt: number; outAt: number; end: number; cues: readonly (readonly [number, RpsCue])[] };

/** When things happen after the reveal, in ms. */
export function rpsTimeline(a: RpsChoice | null, b: RpsChoice | null, reducedMotion = false): Timeline {
  const winner = rpsWinner(a, b);
  const start = [[0, "shake"], [SHAKE_MS, "shake"], [2 * SHAKE_MS, "shake"], [OPEN_AT, "open"]] as const;
  if (reducedMotion) {
    const cues = [[OPEN_AT, "open"], ...(winner === null ? [] : [[1500, "win"] as const])] as const;
    return { cheerAt: 1500, outAt: 3000, end: 3300, cues };
  }
  if (!a && !b) return { cheerAt: Infinity, outAt: 1700, end: 2000, cues: start };
  if (winner === null) return { cheerAt: Infinity, outAt: 3300, end: 3600, cues: [...start, [2350, "clash"]] };
  if (!a || !b) return { cheerAt: 1700, outAt: 2500, end: 2800, cues: [...start, [1700, "win"]] };
  const act: (readonly [number, RpsCue])[] =
    BEATS.rock === (winner === 0 ? b : a)
      ? [[SMASH_AT, "smash"]]
      : BEATS.paper === (winner === 0 ? b : a)
        ? [[REACH_AT, "wrap"]]
        : Array.from({ length: SNIPS }, (_, i) => [REACH_AT + ((i + 0.5) * CUT_MS) / SNIPS, "snip"] as const);
  return { cheerAt: 3950, outAt: 4650, end: 4950, cues: [...start, ...act, [3950, "win"]] };
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const span = (t: number, from: number, to: number): number => clamp01((t - from) / (to - from));
const smooth = (k: number): number => k * k * (3 - 2 * k);
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Grows past full size, then settles. */
const pop = (k: number): number => (k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);

type Material = { material: THREE.MeshStandardMaterial; geometry: THREE.BoxGeometry };

function createLook(): Material {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
  // Lit like the room, but never so dark that a choice is hard to read.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "totalEmissiveRadiance = diffuseColor.rgb * 0.5;"
    );
  };
  material.customProgramCacheKey = () => "rps-voxel";
  return { material, geometry: new THREE.BoxGeometry(1, 1, 1) };
}

const color = new THREE.Color();
const dummy = new THREE.Object3D();

/** One voxel model drawn as instances of a cube. */
class Actor {
  readonly mesh: THREE.InstancedMesh;
  private atRest = false;

  constructor(
    readonly voxels: readonly Voxel[],
    look: Material
  ) {
    this.mesh = new THREE.InstancedMesh(look.geometry, look.material, voxels.length);
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
    voxels.forEach((v, i) => this.mesh.setColorAt(i, color.setHex(v.color)));
    this.rest();
  }

  /** Every voxel in its place. Costs nothing while nothing moved. */
  rest(): void {
    if (this.atRest) return;
    this.each((v) => dummy.position.set(v.x, v.y, v.z));
    this.atRest = true;
  }

  /** Place every voxel: `place` sets `dummy`, which starts at the origin, unturned, full size. */
  each(place: (v: Voxel, i: number) => void): void {
    this.voxels.forEach((v, i) => {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      place(v, i);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.atRest = false;
  }

  /** Fly apart: `sec` since it broke, `push` gives each voxel its speed. */
  shatter(
    sec: number,
    floor: number,
    push: (v: Voxel, i: number) => readonly [number, number, number],
    goneMs = DEBRIS_MS
  ): void {
    const size = 1 - span(sec * 1000, goneMs * 0.4, goneMs);
    this.each((v, i) => {
      const [vx, vy, vz] = push(v, i);
      dummy.position.set(v.x + vx * sec, Math.max(floor, v.y + vy * sec - 0.5 * GRAVITY * sec * sec), v.z + vz * sec);
      dummy.rotation.set(vz * sec * 0.3, vx * sec * 0.2, -vx * sec * 0.3);
      dummy.scale.setScalar(Math.max(1e-4, size));
    });
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}

/** Where one model is: offsets in voxels, seen from the camera (x right, y up, z closer). */
type Pose = { x: number; y: number; z: number; roll: number; spin: number; size: number; squash: number };

const pose = (p: Partial<Pose> = {}): Pose => ({ x: 0, y: 0, z: 0, roll: 0, spin: 0, size: 1, squash: 1, ...p });

type Round = { choices: readonly [RpsChoice | null, RpsChoice | null]; start: number; winner: RpsSide | null; time: Timeline; cue: number };

export class RpsShowdown {
  private readonly look = createLook();
  private readonly root = new THREE.Group();
  private readonly boxes: readonly [Actor, Actor];
  private readonly extras: Actor;
  private items: [Actor | null, Actor | null] = [null, null];
  private readonly lockedAt: [number | null, number | null] = [null, null];
  private readonly anchors = [new THREE.Vector3(), new THREE.Vector3()] as const;
  private readonly right = new THREE.Vector3();
  private readonly toward = new THREE.Vector3();
  private readonly delta = new THREE.Vector3();
  private round: Round | null = null;
  private yaw = 0;
  private unit = UNIT;

  constructor(private readonly host: RpsHost) {
    this.root.name = "rpsShowdown";
    this.boxes = [new Actor(RPS_MODELS.box, this.look), new Actor(RPS_MODELS.box, this.look)];
    this.extras = new Actor(
      Array.from({ length: EXTRAS }, () => ({ x: 0, y: 0, z: 0, color: 0xffffff, part: 0 as const })),
      this.look
    );
    this.root.add(this.boxes[0].mesh, this.boxes[1].mesh, this.extras.mesh);
    host.parent.add(this.root);
  }

  /** A player has chosen. What they chose is not known here. */
  lock(side: RpsSide, nowMs: number): void {
    if (!this.round) this.lockedAt[side] ??= nowMs;
  }

  /** Show both choices. `startMs` may lie in the past for a viewer who arrives late. */
  reveal(a: RpsChoice | null, b: RpsChoice | null, startMs: number): void {
    this.dropItems();
    this.items = [a, b].map((choice) => {
      if (!choice) return null;
      const actor = new Actor(RPS_MODELS[choice], this.look);
      this.root.add(actor.mesh);
      return actor;
    }) as [Actor | null, Actor | null];
    this.round = {
      choices: [a, b],
      start: startMs,
      winner: rpsWinner(a, b),
      time: rpsTimeline(a, b, this.host.reducedMotion),
      cue: 0,
    };
  }

  /** Back to two closed boxes, for the next round. */
  nextRound(): void {
    this.dropItems();
    this.round = null;
    this.lockedAt[0] = this.lockedAt[1] = null;
  }

  /** Call once a frame. False once the reveal has played to its end. */
  update(nowMs: number): boolean {
    for (const child of this.root.children) child.visible = false;
    const seen = [this.host.anchor(0, this.anchors[0]), this.host.anchor(1, this.anchors[1])] as const;
    this.yaw = this.host.cameraYaw();
    this.unit = UNIT * (this.host.scale?.() ?? 1);
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.toward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));

    const round = this.round;
    if (!round) {
      for (const side of [0, 1] as const) if (seen[side]) this.drawWaiting(side, nowMs);
      return true;
    }
    const t = Math.max(0, nowMs - round.start);
    while (round.cue < round.time.cues.length && round.time.cues[round.cue]![0] <= t) {
      const [at, cue] = round.time.cues[round.cue++]!;
      // Sounds a late viewer missed stay silent.
      if (t - at < 200) this.host.onCue?.(cue);
    }
    if (t >= round.time.end) return false;
    for (const side of [0, 1] as const) if (seen[side]) this.drawBox(side, t);
    // The fight needs both ends; a player out of view leaves only the other one's choice.
    if (this.host.reducedMotion || !seen[0] || !seen[1]) this.drawStill(round, t, seen);
    else if (round.winner === null) this.drawTie(round, t);
    else this.drawWin(round, t, round.winner);
    return true;
  }

  dispose(): void {
    this.dropItems();
    for (const a of [...this.boxes, this.extras]) a.dispose();
    this.look.geometry.dispose();
    this.look.material.dispose();
    this.root.removeFromParent();
  }

  private dropItems(): void {
    for (const item of this.items) item?.dispose();
    this.items = [null, null];
  }

  private place(actor: Actor, side: RpsSide, p: Pose): void {
    if (p.size <= 0.001) return;
    const m = actor.mesh;
    m.visible = true;
    m.position
      .copy(this.anchors[side])
      .addScaledVector(this.right, p.x * this.unit)
      .addScaledVector(this.toward, p.z * this.unit);
    m.position.y += p.y * this.unit;
    m.rotation.set(0, this.yaw + p.spin, p.roll, "YXZ");
    const s = this.unit * p.size;
    m.scale.set(s / Math.sqrt(p.squash), s * p.squash, s / Math.sqrt(p.squash));
  }

  /** From one player to the other, in voxels as seen from the camera. */
  private way(from: RpsSide): { x: number; y: number; z: number; length: number; far: boolean } {
    const d = this.delta.subVectors(this.anchors[from === 0 ? 1 : 0], this.anchors[from]);
    const world = d.length();
    return {
      x: d.dot(this.right) / this.unit,
      y: d.y / this.unit,
      z: d.dot(this.toward) / this.unit,
      length: Math.max(1, world / this.unit),
      far: world > FAR,
    };
  }

  private drawWaiting(side: RpsSide, nowMs: number): void {
    const box = this.boxes[side];
    box.rest();
    const at = this.lockedAt[side];
    const sway = Math.sin(nowMs / 420 + side * 2);
    if (this.host.reducedMotion) return this.place(box, side, pose({ spin: 0.5, size: at === null ? 0.7 : 1 }));
    if (at === null) return this.place(box, side, pose({ y: sway * 0.6, spin: 0.5 + sway * 0.35, size: 0.7 }));
    const k = span(nowMs, at, at + 350);
    const hop = Math.sin(k * Math.PI) * 5;
    this.place(box, side, pose({ y: hop, spin: 0.5 + (1 - smooth(k)) * Math.PI, size: lerp(0.7, 1, pop(k)) }));
  }

  private drawBox(side: RpsSide, t: number): void {
    const box = this.boxes[side];
    if (this.host.reducedMotion) {
      if (t >= OPEN_AT) return;
      box.rest();
      return this.place(box, side, pose({ spin: 0.5 }));
    }
    if (t < OPEN_AT) {
      box.rest();
      const k = (t % SHAKE_MS) / SHAKE_MS;
      const turn = Math.floor(t / SHAKE_MS) % 2 === 0 ? 1 : -1;
      const up = Math.sin(k * Math.PI);
      const land = k > 0.85 || k < 0.12;
      return this.place(box, side, pose({ y: up * 5, roll: up * 0.22 * turn, spin: 0.5, squash: land ? 0.86 : 1 }));
    }
    const sec = (t - OPEN_AT) / 1000;
    if (sec * 1000 >= BOX_GONE_MS) return;
    const empty = !this.round!.choices[side];
    const push = (v: Voxel, i: number): readonly [number, number, number] => {
      const burst = empty ? 1 : 3 + noise(i) * 3;
      return [v.x * burst, empty ? noise(i) * 6 : v.y * burst + 18, v.z * burst];
    };
    box.shatter(sec, -DROP, push, BOX_GONE_MS);
    this.place(box, side, pose({ spin: 0.5 }));
  }

  /** Slight turn toward the viewer's right so that the depth of the voxels shows. */
  private restPose(side: RpsSide, t: number): Pose {
    return pose({ y: Math.sin(t / 260 + side) * 0.5, spin: 0.35, size: pop(span(t, OPEN_AT, OPEN_AT + 260)) });
  }

  private outSize(round: Round, t: number): number {
    return 1 - smooth(span(t, round.time.outAt, round.time.end));
  }

  private openScissors(actor: Actor, angle: number): void {
    if (angle === 0) return actor.rest();
    actor.each((v) => {
      const a = v.part === 0 ? -angle : angle;
      const c = Math.cos(a);
      const s = Math.sin(a);
      dummy.position.set(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
      dummy.rotation.z = a;
    });
  }

  /** The way a choice looks when nothing happens to it. */
  private relax(actor: Actor, choice: RpsChoice): void {
    if (choice === "scissors") this.openScissors(actor, 0.3);
    else actor.rest();
  }

  private drawStill(round: Round, t: number, seen: readonly [boolean, boolean]): void {
    if (t < OPEN_AT) return;
    for (const side of [0, 1] as const) {
      const actor = this.items[side];
      if (!actor || !seen[side]) continue;
      this.relax(actor, round.choices[side]!);
      const done = t >= round.time.cheerAt && round.winner !== null;
      const size = !done ? 1 : round.winner === side ? 1.3 : 0.55;
      this.place(actor, side, pose({ spin: 0.35, size: size * this.outSize(round, t) }));
    }
  }

  private drawTie(round: Round, t: number): void {
    if (t < OPEN_AT) return;
    const hit = 2350;
    for (const side of [0, 1] as const) {
      const actor = this.items[side];
      if (!actor) continue;
      this.relax(actor, round.choices[side]!);
      const p = this.restPose(side, t);
      const way = this.way(side);
      // Meet in the middle; from far away a short lunge says the same.
      const reach = way.far ? 9 : Math.max(0, way.length / 2 - 5);
      const k = t < hit ? span(t, GO_AT, hit) ** 2 : 1 - smooth(span(t, hit, hit + 480));
      p.x += (way.x / way.length) * reach * k;
      p.y += (way.y / way.length) * reach * k;
      p.z += (way.z / way.length) * reach * k;
      if (t >= hit) {
        const after = (t - hit) / 1000;
        p.y += Math.sin(span(t, hit, hit + 480) * Math.PI) * 6;
        p.roll = Math.sin(after * 22) * 0.45 * Math.exp(-after * 3.5) * (side === 0 ? 1 : -1);
        p.squash = 1 - 0.3 * Math.exp(-after * 14);
      }
      p.size *= this.outSize(round, t);
      this.place(actor, side, p);
    }
    const way = this.way(0);
    if (!way.far && this.items[0]) {
      this.drawExtras(0, t - hit, [0xfde047, 0xffffff, 0xf59e0b], 24, 24, {
        x: way.x / 2,
        y: way.y / 2,
        z: way.z / 2 + 3,
      });
    }
  }

  private drawWin(round: Round, t: number, winner: RpsSide): void {
    if (t < OPEN_AT) return;
    const loser: RpsSide = winner === 0 ? 1 : 0;
    const choice = round.choices[winner]!;
    const mine = this.items[winner]!;
    const theirs = this.items[loser];
    const p = this.restPose(winner, t);
    if (theirs) {
      const act = this.act(choice, mine, theirs, loser, t, this.way(winner).x >= 0 ? 1 : -1);
      this.travel(p, act, winner, t);
    } else this.relax(mine, choice);

    if (t >= round.time.cheerAt) {
      const k = span(t, round.time.cheerAt, round.time.cheerAt + 600);
      p.y += Math.abs(Math.sin(k * Math.PI * 2)) * 6 * (1 - k * 0.4);
      p.spin += smooth(k) * Math.PI * 2;
      p.size *= 1 + 0.25 * Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5);
      this.drawExtras(winner, t - round.time.cheerAt, [0xf5b70a, 0xffffff, 0x21bca5, 0x0582ca], 30, 34, { x: 0, y: 6, z: 0 });
    }
    p.size *= this.outSize(round, t);
    this.place(mine, winner, p);
  }

  /** Bring `p` from its own player to the pose `act` at the other one, and home again. */
  private travel(p: Pose, act: Pose, winner: RpsSide, t: number): void {
    const way = this.way(winner);
    const k = smooth(span(t, GO_AT, REACH_AT)) * (1 - smooth(span(t, BACK_AT, BACK_AT + 400)));
    if (k === 0) return;
    let along = k;
    if (way.far) {
      // Vanish at home, appear a couple of tiles from the other player.
      const near = 1 - 2.2 / (way.length * this.unit);
      along = k < 0.5 ? k * 0.1 : lerp(near, 1, (k - 0.5) * 2);
      p.size *= clamp01(Math.abs(k - 0.5) * 5);
    }
    const arc = Math.sin(k * Math.PI) * 7;
    p.x = way.x * along + act.x * k;
    p.y = p.y * (1 - k) + way.y * along + act.y * k + arc;
    p.z = way.z * along + act.z * k;
    p.roll = act.roll * k;
    p.spin = lerp(p.spin, act.spin, k);
    p.squash = lerp(1, act.squash, k);
    p.size *= lerp(1, act.size, k);
  }

  /** What the winner does. Draws the loser, and returns the winner's pose as seen from the loser. */
  private act(choice: RpsChoice, mine: Actor, theirs: Actor, loser: RpsSide, t: number, dir: number): Pose {
    if (choice === "rock") return this.smash(mine, theirs, loser, t);
    if (choice === "scissors") return this.cut(mine, theirs, loser, t, dir);
    return this.wrap(mine, theirs, loser, t);
  }

  private smash(rock: Actor, scissors: Actor, loser: RpsSide, t: number): Pose {
    rock.rest();
    const p = this.restPose(loser, t);
    if (t < SMASH_AT) {
      this.openScissors(scissors, 0.3);
      // It sees it coming.
      if (t > REACH_AT - 150) p.roll = Math.sin(t / 16) * 0.07;
      this.place(scissors, loser, p);
    } else if (t < SMASH_AT + DEBRIS_MS) {
      scissors.shatter((t - SMASH_AT) / 1000, -DROP, (v, i) => {
        const away = Math.sign(v.x || noise(i) - 0.5);
        return [away * (12 + noise(i + 9) * 26), noise(i + 40) * 34 - 2, (noise(i + 70) - 0.4) * 40];
      });
      this.place(scissors, loser, pose({ spin: 0.35 }));
      this.drawExtras(loser, t - SMASH_AT, [0xffffff, 0xcbd5e1, 0xfde047], 30, 12, { x: 0, y: -4, z: 2 });
    }
    const raise = smooth(span(t, REACH_AT, SMASH_AT - 110));
    const fall = span(t, SMASH_AT - 110, SMASH_AT) ** 2;
    const after = Math.max(0, t - SMASH_AT) / 1000;
    const hit = t >= SMASH_AT ? Math.exp(-after * 9) : 0;
    const bounce = t >= SMASH_AT ? Math.abs(Math.sin(after * 9)) * 4 * Math.exp(-after * 4) : 0;
    return pose({
      y: lerp(lerp(14, 19, raise), -1, fall) + bounce,
      z: 1,
      spin: 0.35,
      roll: raise * (1 - fall) * 0.35,
      size: 1.15,
      squash: 1 - 0.38 * hit,
    });
  }

  private cut(scissors: Actor, paper: Actor, loser: RpsSide, t: number, dir: number): Pose {
    const k = span(t, REACH_AT, REACH_AT + CUT_MS);
    const cutting = k > 0 && k < 1;
    const angle = cutting ? 0.06 + 0.4 * Math.abs(Math.cos(k * SNIPS * Math.PI)) : 0.3;
    this.openScissors(scissors, t < REACH_AT ? lerp(0.3, 0.46, span(t, GO_AT, REACH_AT)) : angle);

    const doneAt = REACH_AT + CUT_MS;
    if (t < REACH_AT) {
      paper.rest();
      this.place(paper, loser, this.restPose(loser, t));
    } else if (t < doneAt + DEBRIS_MS) {
      const sec = Math.max(0, t - doneAt) / 1000;
      const left = Math.max(1e-4, 1 - span(sec * 1000, DEBRIS_MS * 0.6, DEBRIS_MS));
      paper.each((v) => {
        const up = v.part === 0;
        // While it is being cut the halves open like a mouth, hinged on the far edge.
        const hinge = dir * 5;
        const open = (up ? 1 : -1) * dir * -0.16 * k;
        const px = v.x - hinge;
        const py = v.y - 0.5;
        const hx = hinge + px * Math.cos(open) - py * Math.sin(open);
        const hy = 0.5 + px * Math.sin(open) + py * Math.cos(open);
        // Then both flutter down like leaves.
        const swing = Math.sin(sec * 7 + (up ? 0 : 2)) * sec;
        const turn = (up ? 1 : -1) * sec * 1.3;
        const cy = up ? 3 : -2;
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const dy = hy - cy;
        dummy.position.set(
          (hx * c - dy * s) * left + swing * 9 + (up ? 1 : -1) * sec * 7,
          cy + (hx * s + dy * c) * left + (up ? 9 : 0) * sec - 17 * sec * sec,
          v.z + (up ? 5 : -3) * sec
        );
        dummy.rotation.z = open + turn;
        dummy.scale.setScalar(left);
      });
      this.place(paper, loser, pose({ spin: 0.35 }));
      if (sec > 0) this.drawExtras(loser, t - doneAt, [0xf8fafc, 0x7fa6dc], 14, 10, { x: 0, y: 0, z: 1 });
    }
    return pose({ x: dir * lerp(-17, -3, k), y: 0.5, z: 0.4, roll: (-dir * Math.PI) / 2, spin: 0.35 });
  }

  private wrap(paper: Actor, rock: Actor, loser: RpsSide, t: number): Pose {
    const close = smooth(span(t, REACH_AT, REACH_AT + 380));
    // Three squeezes.
    const s = span(t, REACH_AT + 380, CRUSHED_AT) * 3;
    const crush = (Math.floor(s) + smooth(clamp01((s % 1) * 1.8))) / 3;
    const open = smooth(span(t, CRUSHED_AT, BACK_AT));
    const wrapped = close * (1 - open);
    if (wrapped === 0) paper.rest();
    else {
      const radius = lerp(7, 3.2, crush);
      const n = paper.voxels.length;
      paper.each((v, i) => {
        // Spread evenly over a ball, ordered from the bottom row of the sheet to the top.
        const y = 1 - (2 * (n - 0.5 - i)) / n;
        const row = noise(i + 5);
        const order = 1 - 2 * ((v.y + 5 + row * 0.98) / 12);
        const h = clamp01((1 - lerp(order, y, 0)) / 2) * 2 - 1;
        const a = i * 2.39996;
        const r = Math.sqrt(Math.max(0, 1 - h * h));
        const lump = radius * (1 + (noise(i + 3) - 0.5) * 0.3 * crush);
        dummy.position.set(
          lerp(v.x, Math.cos(a) * r * lump, wrapped),
          lerp(v.y, h * lump, wrapped),
          lerp(v.z, Math.sin(a) * r * lump, wrapped)
        );
        dummy.rotation.set(noise(i) * wrapped, noise(i + 20) * wrapped, 0);
        dummy.scale.setScalar(lerp(1, lerp(2.3, 1.5, crush), wrapped));
      });
    }
    if (t < CRUSHED_AT) {
      rock.rest();
      const p = this.restPose(loser, t);
      if (t > REACH_AT + 380) p.x += Math.sin(t / 14) * 0.35;
      p.size *= lerp(1, 0.35, crush);
      this.place(rock, loser, p);
    } else {
      this.drawExtras(loser, t - CRUSHED_AT, [0x98a1ae, 0x6b7482, 0x6fae4e], 10, 8, { x: 0, y: -1, z: 2 });
    }
    return pose({
      z: lerp(8, 0, close),
      x: s > 0 && t < CRUSHED_AT ? Math.sin(t / 14) * 0.35 : 0,
      spin: 0.35,
      squash: 1 - 0.12 * Math.sin(clamp01(s % 1) * Math.PI) * (t < CRUSHED_AT ? 1 : 0),
    });
  }

  /** Loose voxels that belong to no model: dust, sparks, pebbles, confetti. */
  private drawExtras(
    side: RpsSide,
    ms: number,
    colors: readonly number[],
    speed: number,
    lift: number,
    at: { x: number; y: number; z: number }
  ): void {
    if (ms < 0 || ms >= DEBRIS_MS) return;
    this.extras.voxels.forEach((_, i) => this.extras.mesh.setColorAt(i, color.setHex(colors[i % colors.length]!)));
    this.extras.mesh.instanceColor!.needsUpdate = true;
    this.extras.shatter(ms / 1000, -DROP - at.y, (_, i) => {
      const a = noise(i + 100) * Math.PI * 2;
      const v = speed * (0.4 + noise(i + 200) * 0.6);
      return [Math.cos(a) * v, lift * (0.3 + noise(i + 300) * 1.2), Math.sin(a) * v];
    });
    this.place(this.extras, side, pose(at));
  }
}
