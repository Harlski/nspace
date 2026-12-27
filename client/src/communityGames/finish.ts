/**
 * Who won, above the heads of both players and for everyone in the room. Five endings, drawn for
 * every game that has none of its own. The server picks one, so that all see the same.
 *
 * Like the rock paper scissors show it only draws, and every pose follows from the time since the
 * game ended.
 */
import * as THREE from "three";
import { Actor, clamp01, createLook, DEBRIS_MS, DROP, dummy, FAR, lerp, pop, smooth, span, UNIT } from "../rps/voxelActor.js";
import { noise, type Voxel } from "../rps/voxelModels.js";
import { balloon, bits, cloud, crown, flag, handle, rocket, thread, trophy } from "./finishModels.js";
import type { Finish } from "./types.js";

type Side = 0 | 1;

export type FinishHost = {
  parent: THREE.Object3D;
  /** World point over the head of a player where the middle of a model goes; false when they are not in view. */
  anchor(side: Side, out: THREE.Vector3): boolean;
  /** Turn of the camera around the y axis. */
  cameraYaw(): number;
  /** Color of each player's pieces. */
  colors: readonly [number, number];
  reducedMotion?: boolean;
};

export const FINISH_MS = 5000;
const OUT_AT = 4650;
/** The moment that stands still for somebody who wants no motion. */
const STILL_AT = 2600;
/** Players closer than this many voxels, such as on one square, get their halves moved apart. */
const ROOM = 18;
/** Top of the head, seen from the anchor, in voxels. */
const HEAD = -9.5;
const GOLD = 0xf5b70a;
const PARTY = [GOLD, 0xffffff, 0x21bca5, 0x0582ca];

type Pose = { x?: number; y?: number; z?: number; roll?: number; spin?: number; size?: number; squash?: number };

function put(actor: Actor, p: Pose): void {
  const size = p.size ?? 1;
  actor.mesh.visible = size > 0.002;
  if (!actor.mesh.visible) return;
  const squash = p.squash ?? 1;
  actor.mesh.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0);
  actor.mesh.rotation.set(0, p.spin ?? 0, p.roll ?? 0, "ZYX");
  actor.mesh.scale.set(size / Math.sqrt(squash), size * squash, size / Math.sqrt(squash));
}

/** Loose voxels thrown up from a point, which fall and shrink. */
function toss(actor: Actor, ms: number, speed: number, lift: number, from: Pose): void {
  if (ms < 0 || ms >= DEBRIS_MS) return;
  put(actor, from);
  actor.shatter(ms / 1000, -DROP - (from.y ?? 0), (_, i) => {
    const a = noise(i + 100) * Math.PI * 2;
    const v = speed * (0.4 + noise(i + 200) * 0.6);
    return [Math.cos(a) * v, lift * (0.3 + noise(i + 300) * 1.2), Math.sin(a) * v];
  });
}

/** A ball of sparks that opens and sinks. */
function burst(actor: Actor, ms: number, life: number, speed: number, from: Pose): void {
  if (ms < 0 || ms >= life) return;
  put(actor, from);
  const sec = ms / 1000;
  const reach = (1 - Math.exp(-sec * 4)) / 4;
  const size = Math.max(1e-4, 1 - span(ms, life * 0.45, life));
  actor.each((_, i) => {
    const up = noise(i + 9) * 2 - 1;
    const round = Math.sqrt(1 - up * up);
    const a = noise(i + 100) * Math.PI * 2;
    const v = speed * (0.85 + noise(i) * 0.2) * reach;
    dummy.position.set(Math.cos(a) * round * v, up * v - 4.5 * sec * sec, Math.sin(a) * round * v);
    dummy.scale.setScalar(size);
  });
}

/** Where the loser is, seen from the winner, in voxels as the camera sees them. */
type Way = { x: number; y: number; z: number; /** Not both in view, or too far apart to act between them. */ apart: boolean };
/** Draws one moment. `dir` is 1 when the loser is on the winner's right. */
type Act = (t: number, way: Way, dir: 1 | -1) => void;
type Make = (voxels: readonly Voxel[], on: "winner" | "loser") => Actor;

const out = (t: number): number => 1 - smooth(span(t, OUT_AT, FINISH_MS));

function crownAct(make: Make): Act {
  const top = make(crown(), "winner");
  const party = make(bits(30, PARTY), "winner");
  const grey = make(cloud(), "loser");
  const rain = make(bits(16, [0x38a3e8, 0x7cc7f5]), "loser");
  const LAND = 600;
  const RAIN = 1650;
  return (t, _way, dir) => {
    const since = Math.max(0, t - LAND) / 1000;
    const hop = Math.abs(Math.sin(since * 9)) * 3 * Math.exp(-since * 5);
    put(top, {
      y: lerp(16, HEAD + 2, span(t, 100, LAND) ** 2) + hop,
      size: t > 100 ? out(t) : 0,
      spin: lerp(3, 0.2, smooth(span(t, 100, LAND + 300))),
      roll: 0.12 * span(t, LAND, LAND + 200),
      squash: t > LAND ? 1 - 0.3 * Math.exp(-since * 9) : 1,
    });
    toss(party, t - LAND, 24, 26, { y: HEAD + 2 });
    put(grey, { x: dir * lerp(16, 0, smooth(span(t, 800, 1700))), y: 2 + Math.sin(t / 420) * 0.6, size: out(t) * pop(span(t, 800, 1200)) * 0.92 });
    if (t < RAIN) return;
    put(rain, { size: out(t) });
    rain.each((_, i) => {
      const fallen = (t - RAIN) / 650 + noise(i) - 1;
      dummy.position.set((noise(i + 40) - 0.5) * 13, -(((fallen % 1) + 1) % 1) * 12, (noise(i + 70) - 0.5) * 4);
      dummy.scale.set(0.55, fallen >= 0 ? 1.3 : 1e-4, 0.55);
    });
  };
}

function trophyAct(make: Make): Act {
  const cup = make([...trophy(), ...handle(-1)], "winner");
  // The handle that comes off, while it is still on, and then over the other player.
  const on = make(handle(1), "winner");
  const off = make(handle(1).map((v) => ({ ...v, x: v.x - 6.5, y: v.y - 7 })), "loser");
  const party = make(bits(36, PARTY), "winner");
  const RIP = 1800;
  const HOME = RIP + 380;
  return (t, way, dir) => {
    const go = smooth(span(t, RIP, HOME));
    // Halfway between them. Too far apart, both pull at it over the winner.
    const mid = way.apart ? { x: 0, y: 0, z: 0 } : { x: way.x / 2, y: way.y / 2, z: way.z / 2 };
    const pulling = t > 350 && t < RIP;
    const pull = pulling ? Math.sin((t - 350) / 210) * lerp(1, 6, span(t, 450, RIP)) : 0;
    const since = Math.max(0, t - HOME) / 1000;
    const hop = since < 1 ? Math.abs(Math.sin(since * Math.PI * 2)) * 5 * (1 - since * 0.4) : 0;
    // The side without a handle points to the other player.
    const facing = dir === 1 ? 0 : Math.PI;
    const pose: Pose = {
      x: mid.x * (1 - go) + pull * (way.apart ? 0.4 : 1) + (pulling ? Math.sin(t / 17) * 0.35 : 0),
      y: lerp(mid.y - 5, -8, go) + Math.sin(go * Math.PI) * 8 + hop,
      z: mid.z * (1 - go),
      size: pop(span(t, 100, 370)) * out(t) * lerp(0.85, 1.05, go),
      roll: -pull * 0.035,
      spin: facing + Math.PI * 2 * smooth(span(t, RIP, RIP + 900)),
    };
    put(cup, pose);
    if (t < RIP) return put(on, pose);
    toss(party, t - HOME, 28, 32, { y: 2 });
    const back = smooth(span(t, RIP, RIP + 350));
    const drop = span(t, RIP + 1500, RIP + 1950) ** 2;
    const held = (t - RIP) / 1000;
    put(off, {
      x: (mid.x - way.x + dir * 5) * (1 - back) * (way.apart ? 0 : 1),
      y: lerp(way.apart ? 0 : mid.y - way.y, -3, back) + Math.sin(back * Math.PI) * 6 + lerp(0, 5 - DROP, drop),
      z: (way.apart ? 0 : mid.z - way.z) * (1 - back) + 1,
      size: 1.05 * out(t) * (way.apart ? pop(back) : 1),
      spin: facing,
      roll: lerp(Math.sin(held * 9) * 0.3 * Math.exp(-held * 2), 1.5, drop),
    });
  };
}

function flagsAct(make: Make, color: number): Act {
  const mine = make(flag(color, 9, 5, 15), "winner");
  const white = make(flag(0xffffff, 6, 4, 9), "loser");
  const chips = make(bits(22, [0xffffff, GOLD, color]), "winner");
  const LAND = 520;
  return (t) => {
    const since = Math.max(0, t - LAND) / 1000;
    put(mine, {
      x: -3,
      y: lerp(14, HEAD, span(t, 100, LAND) ** 2),
      size: t > 100 ? out(t) : 0,
      squash: t > LAND ? 1 - 0.3 * Math.exp(-since * 9) : 1,
      roll: Math.sin(since * 20) * 0.12 * Math.exp(-since * 4),
      spin: 0.25,
    });
    mine.each((v) => {
      const loose = v.part === 1 ? v.x / 9 : 0;
      const wave = t / 130 - v.x * 0.75;
      dummy.position.set(v.x, v.y + Math.sin(wave + 1) * 0.5 * loose, v.z + Math.sin(wave) * 1.9 * loose);
    });
    toss(chips, t - LAND, 20, 14, { x: -3, y: HEAD + 1 });
    const waving = span(t, 1300, 1500) * (1 - span(t, 4000, 4300));
    put(white, {
      x: -1,
      y: lerp(HEAD - 6, HEAD, pop(span(t, 900, 1400))),
      z: 1,
      size: smooth(span(t, 900, 1100)) * out(t),
      roll: Math.sin((t - 1300) / 230) * 0.3 * waving,
      spin: 0.25,
    });
    white.each((v) => {
      const loose = v.part === 1 ? v.x : 0;
      dummy.position.set(v.x, v.y - loose * (0.28 + Math.sin(t / 260 + v.x) * 0.045), v.z + Math.sin(t / 240 - v.x * 0.6) * 0.13 * loose);
    });
  };
}

function rocketsAct(make: Make, color: number): Act {
  const good = make(rocket(0xe5484d), "winner");
  const flame = make(bits(14, [0xfde047, 0xf59e0b]), "winner");
  const big = make(bits(130, [color, GOLD, 0xffffff, 0xfde68a]), "winner");
  const small = make(bits(70, [0x21bca5, 0xffffff, 0x0582ca]), "winner");
  const last = make(bits(70, [color, 0xffffff]), "winner");
  const dud = make(rocket(0x64748b), "loser");
  const smoke = make(bits(18, [0x94a3b8, 0xcbd5e1, 0x64748b]), "loser");
  const dust = make(bits(14, [0xcbd5e1, 0x94a3b8]), "loser");
  const GO = 900;
  const BANG = 1400;
  const DUD = 1600;
  return (t, _way, dir) => {
    const grown = pop(span(t, 100, 400));
    if (t < BANG) {
      const y = lerp(-6, 15, span(t, GO, BANG) ** 1.6);
      put(good, { x: t < GO ? Math.sin(t / 14) * 0.3 : 0, y, size: grown });
      if (t > 400) {
        put(flame, { y: y - 1 });
        flame.each((_, i) => {
          const p = (t / 220 + noise(i)) % 1;
          dummy.position.set((noise(i + 3) - 0.5) * 4 * p, -p * 8, (noise(i + 8) - 0.5) * 4 * p);
          dummy.scale.setScalar(1 - p * 0.8);
        });
      }
    }
    burst(big, t - BANG, 2100, 62, { y: 18 });
    burst(small, t - BANG - 650, 1700, 40, { x: -6, y: 11 });
    burst(last, t - BANG - 1400, 1900, 46, { x: 5, y: 15 });

    const q = t - DUD;
    const tip = smooth(span(q, 450, 900));
    const fall = span(q, 850, 1250) ** 2;
    const x = q < 0 ? Math.sin(t / 22) * 0.25 : dir * (tip * 3 + fall * 6);
    const y = lerp(-6 + Math.sin((span(q, 0, 500) * Math.PI) / 2) * 4, 2.4 - DROP, fall);
    put(dud, { x, y, z: 1, size: grown * out(t), roll: (-dir * tip * Math.PI) / 2 });
    if (t > 450 && t < 2700) {
      put(smoke, { x, y: y - 1, z: 1 });
      smoke.each((_, i) => {
        const p = (t / 900 + noise(i)) % 1;
        dummy.position.set((noise(i + 3) - 0.5) * 7 * p, p * 9 - 1, (noise(i + 8) - 0.5) * 5 * p);
        dummy.scale.setScalar(Math.sin(t / 90 + i) > -0.4 ? 1.4 * Math.sin(p * Math.PI) + 0.01 : 0.01);
      });
    }
    toss(dust, q - 1250, 14, 10, { x: dir * 9, y: 1 - DROP, z: 1 });
  };
}

function balloonsAct(make: Make, color: number, other: number): Act {
  const mine = make(balloon(color, true), "winner");
  const line = make(thread(), "winner");
  const party = make(bits(30, PARTY), "winner");
  const theirs = make(balloon(other, false), "loser");
  const theirLine = make(thread(), "loser");
  const air = make(bits(12, [0xffffff, 0xdbeafe]), "loser");
  const FULL = 1250;
  const LOOSE = 1500;
  return (t, _way, dir) => {
    if (t < 100) return;
    // Three breaths.
    const breaths = span(t, 100, FULL) * 3;
    const full = Math.min(1, (Math.floor(breaths) + smooth(clamp01((breaths % 1) * 1.6))) / 3);
    const size = lerp(0.12, 0.85, full);
    const bob = Math.sin(t / 420) * 0.8;
    const win = pop(span(t, LOOSE, LOOSE + 300));
    const mySize = lerp(size, 1.12, win);
    const x = Math.sin(t / 700) * 0.7;
    const y = lerp(-6, 1, full) + win * 2 + bob;
    put(mine, { x, y, size: mySize * out(t), roll: Math.sin(t / 600) * 0.06, spin: 0.12 });
    put(line, { x, y: y - 8 * mySize, size: out(t) });
    toss(party, t - LOOSE, 26, 30, { y: 4 });

    const q = (t - LOOSE) / 1000;
    if (q < 0) {
      const at = lerp(-6, 1, full) - bob;
      put(theirs, { y: at, size });
      return put(theirLine, { y: at - 8 * size });
    }
    const empty = span(q, 0, 1.5);
    const fall = span(q, 1.5, 2.1) ** 2;
    const turn = Math.min(q, 1.5) * 9;
    const wide = 9 * Math.sin(Math.min(1, empty * 1.4) * Math.PI);
    const fx = dir * (Math.sin(turn) * wide + empty * 3);
    const fy = 1 + 6 * Math.sin(empty * Math.PI) + (Math.cos(turn * 1.3) - 1) * wide * 0.35;
    const fz = 2 + Math.sin(turn * 0.8) * 3;
    put(theirs, {
      x: fx,
      y: lerp(fy, 1.2 - DROP, fall),
      z: fz,
      size: lerp(0.85, 0.34, empty) * out(t),
      roll: -dir * turn * 1.2,
      squash: lerp(1, 0.55, fall),
    });
    if (empty === 1) return;
    put(air, { x: fx, y: fy, z: fz });
    air.each((_, i) => {
      const p = (q * 2.4 + noise(i)) % 1;
      dummy.position.set(-dir * Math.cos(turn) * p * 9 + (noise(i + 4) - 0.5) * 3, -p * 4, (noise(i + 7) - 0.5) * 3);
      dummy.scale.setScalar(1.2 * (1 - p));
    });
  };
}

export class GameFinish {
  private readonly look = createLook();
  private readonly root = new THREE.Group();
  private readonly sides = { winner: new THREE.Group(), loser: new THREE.Group() };
  private readonly actors: Actor[] = [];
  private readonly act: Act;
  private readonly points = [new THREE.Vector3(), new THREE.Vector3()] as const;

  /** `startMs` may lie in the past for a viewer who arrives late. */
  constructor(
    private readonly host: FinishHost,
    finish: Finish,
    private readonly winner: Side,
    private readonly startMs: number
  ) {
    this.root.name = "gameFinish";
    this.root.add(this.sides.winner, this.sides.loser);
    const make: Make = (voxels, on) => {
      const actor = new Actor(voxels, this.look);
      this.sides[on].add(actor.mesh);
      this.actors.push(actor);
      return actor;
    };
    const color = host.colors[winner];
    const other = host.colors[winner === 0 ? 1 : 0];
    this.act = {
      crown: () => crownAct(make),
      trophy: () => trophyAct(make),
      flags: () => flagsAct(make, color),
      rockets: () => rocketsAct(make, color),
      balloons: () => balloonsAct(make, color, other),
    }[finish]();
    host.parent.add(this.root);
  }

  /** Call once a frame. False once it has played to its end. */
  update(nowMs: number): boolean {
    const t = Math.max(0, nowMs - this.startMs);
    const playing = t < FINISH_MS;
    this.root.visible = playing;
    if (!playing) return false;
    const [won, lost] = this.points;
    const loser: Side = this.winner === 0 ? 1 : 0;
    const { winner: a, loser: b } = this.sides;
    a.visible = this.host.anchor(this.winner, won);
    b.visible = this.host.anchor(loser, lost);
    const yaw = this.host.cameraYaw();
    for (const [group, point] of [[a, won], [b, lost]] as const) {
      group.position.copy(point);
      group.rotation.y = yaw;
      group.scale.setScalar(UNIT);
    }
    const both = a.visible && b.visible;
    const dx = both ? lost.x - won.x : 0;
    const dz = both ? lost.z - won.z : 0;
    const way: Way = {
      x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / UNIT,
      y: both ? (lost.y - won.y) / UNIT : 0,
      z: (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / UNIT,
      apart: !both || won.distanceTo(lost) > FAR,
    };
    const short = both ? ROOM - Math.hypot(way.x, way.y, way.z) : 0;
    if (short > 0) {
      // On the same spot the first player goes left, as on the card.
      const dir = Math.abs(way.x) > 1 ? Math.sign(way.x) : this.winner === 0 ? 1 : -1;
      way.x += dir * short;
      for (const [group, side] of [[a, -dir], [b, dir]] as const) {
        group.position.x += (Math.cos(yaw) * side * short * UNIT) / 2;
        group.position.z -= (Math.sin(yaw) * side * short * UNIT) / 2;
      }
    }
    for (const actor of this.actors) actor.mesh.visible = false;
    this.act(this.host.reducedMotion ? STILL_AT : t, way, way.x < 0 ? -1 : 1);
    return true;
  }

  dispose(): void {
    for (const actor of this.actors) actor.dispose();
    this.look.geometry.dispose();
    this.look.material.dispose();
    this.root.removeFromParent();
  }
}
