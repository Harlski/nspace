/**
 * The place where you fell, large under the Overspace: a real piece of the zone (its own floor,
 * trees and rocks), the enemy that got you, and its attack on you over and over. Tiles light up as
 * they did in the fight.
 */
import * as THREE from "three";
import { makeBag, makeEnemyBody, makeWallDecor, nodeParts } from "../scene.js";
import type { EnemyKind } from "../types.js";
import { boxMesh, clamp01, dice, disposeTree, inView, lerp, shade, smooth, softSprite, Swarm, tileDice, type Box } from "./kit.js";
import type { Tile } from "./layout.js";
import { replayAt, type ReplayPose } from "./replay.js";
import type { FallSpot } from "./spot.js";

/** What flies out of the ground when a blow lands. */
const SPLASH: Record<EnemyKind, number> = {
  slime: 0x86f06a, mushroom: 0xe3a8ff, beetle: 0xe0b878, toad: 0xa6e65c, wisp: 0x8ff5ff, bat: 0xc79bff,
  golem: 0xb9a6ff, imp: 0xff8a2a, brute: 0xff5a1f, wolf: 0xd2f0ff, yeti: 0xeaf8ff, hawk: 0xffe066, titan: 0xffd84d,
};
const DANGER = 0xff3b30;
/** A blow from further away than this is thrown, or runs along the ground. */
const MELEE = 1.6;
/** A little larger than in the fight: it is what you came to see. */
const FOE_SIZE = 1.25;
const FLOATS = new Set<EnemyKind>(["bat", "wisp", "hawk"]);

const RED = new THREE.Color(DANGER);
const GREY = new THREE.Color(0xb3bacb);

export type FallIslandOpts = {
  soil: number;
  /** Daylight here: multiplies every colour. */
  light: number;
  /** Glow behind it, so that it stands out. */
  halo: number;
  face: Promise<THREE.Texture | null>;
  /** Size of an avatar in the game. */
  avatar: number;
  /** Something of yours is still lying there. */
  bag: boolean;
  calm: boolean;
};

type Stage = {
  group: THREE.Group;
  edge: THREE.MeshBasicMaterial;
  fill: THREE.MeshBasicMaterial;
  fills: THREE.Mesh[];
  tiles: Tile[];
  /** How long after the blow each tile bursts: it runs outward from where the blow lands. */
  delay: number[];
  /** Lands on one spot rather than spreading from the enemy. */
  aimed: boolean;
};

export class FallIsland {
  readonly root = new THREE.Group();
  /** Half its width, unscaled. */
  readonly half: number;
  private readonly foe: { group: THREE.Group; body: THREE.Object3D; mats: { mat: THREE.MeshStandardMaterial; base: THREE.Color }[] } | null = null;
  private readonly stages: Stage[] = [];
  private readonly spikes: Swarm | null = null;
  private readonly shot: THREE.Mesh | null = null;
  private readonly bag: THREE.Group | null = null;
  private readonly you: THREE.Sprite;
  private readonly soul: THREE.Sprite;
  /** From the enemy to the player, and how far that is. */
  private readonly dir = new THREE.Vector3(0, 0, 1);
  private readonly gap: number = 0;
  private startMs: number | null = null;

  constructor(
    private readonly spot: FallSpot,
    private readonly o: FallIslandOpts
  ) {
    const { root } = this;
    const light = new THREE.Color(o.light);
    this.half = spot.radius + 0.6;

    const rnd = dice(61);
    const boxes: Box[] = [];
    for (const { x, z, color } of spot.tiles) {
      const r = Math.hypot(x, z) / spot.radius;
      const long = 0.35 + (1 - r) * 1.5 + rnd() * 0.45;
      boxes.push({ at: [x, -0.2, z], size: [1, 0.2, 1], color: shade(color, 1.08 + tileDice(x, z) * 0.1) });
      boxes.push({ at: [x, -0.2 - long, z], size: [1, long, 1], color: shade(o.soil, 0.8 + rnd() * 0.35) });
    }
    const ground = boxMesh(boxes);
    ground.material.color.copy(light);
    const halo = softSprite(o.halo, this.half * 4.6, this.half * 3.4, 0.6);
    halo.position.copy(inView(0, -0.4, 14));
    root.add(ground, halo);

    for (const t of spot.things) {
      const thing = t.kind === "wall" ? makeWallDecor(t.style, t.x, t.z) : nodeParts(t.node).full;
      if (!thing) continue;
      thing.position.set(t.x, 0, t.z);
      dim(thing, light);
      root.add(thing);
    }

    const { victim, foe } = spot;
    if (foe) {
      const { body, mats } = makeEnemyBody(foe.kind, foe.id);
      dim(body, light);
      const group = new THREE.Group();
      group.position.set(foe.x, 0, foe.z);
      this.dir.set(victim.x - foe.x, 0, victim.z - foe.z);
      this.gap = this.dir.length();
      if (this.gap > 0) this.dir.normalize();
      else this.dir.set(1, 0, 1).normalize();
      body.rotation.y = Math.atan2(this.dir.x, this.dir.z);
      group.add(body);
      root.add(group);
      this.foe = { group, body, mats: mats.map((mat) => ({ mat, base: mat.color.clone() })) };
      this.stages = spot.strikes.map((s) => this.makeStage(s.tiles, foe, victim));
      for (const s of this.stages) root.add(s.group);

      const splash = new THREE.MeshBasicMaterial({ color: SPLASH[foe.kind] ?? 0xffffff });
      this.spikes = new Swarm(new THREE.BoxGeometry(1, 1, 1), splash, Math.max(1, ...this.stages.map((s) => s.tiles.length * 3)));
      root.add(this.spikes.mesh);
      if (this.gap > MELEE && this.stages.some((s) => s.aimed)) {
        this.shot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ color: SPLASH[foe.kind] ?? 0xffffff }));
        this.shot.visible = false;
        root.add(this.shot);
      }
    }

    if (o.bag) {
      this.bag = makeBag("grave");
      this.bag.position.set(victim.x, 0, victim.z);
      this.bag.rotation.y = Math.PI / 4;
      this.bag.visible = false;
      root.add(this.bag);
    }

    const sprite = (order: number): THREE.Sprite => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, visible: false }));
      s.renderOrder = order;
      root.add(s);
      return s;
    };
    this.you = sprite(1);
    this.soul = sprite(2);
    void o.face.then((map) => {
      if (!map) return;
      for (const s of [this.you, this.soul]) {
        s.material.map = map;
        s.material.visible = true;
        s.material.needsUpdate = true;
      }
    });
  }

  private makeStage(tiles: Tile[], foe: Tile, victim: Tile): Stage {
    const n = Math.max(1, tiles.length);
    const mid = { x: tiles.reduce((s, t) => s + t.x, 0) / n, z: tiles.reduce((s, t) => s + t.z, 0) / n };
    const aimed = Math.hypot(mid.x - victim.x, mid.z - victim.z) < 0.8 && Math.hypot(mid.x - foe.x, mid.z - foe.z) > 0.8;
    const from = aimed ? victim : foe;
    const group = new THREE.Group();
    const look = { color: DANGER, transparent: true, depthWrite: false };
    const edge = new THREE.MeshBasicMaterial(look);
    const fill = new THREE.MeshBasicMaterial(look);
    const plane = new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2);
    const fills = tiles.map((t) => {
      const outer = new THREE.Mesh(plane, edge);
      outer.position.set(t.x, 0.025, t.z);
      const inner = new THREE.Mesh(plane, fill);
      inner.position.set(t.x, 0.03, t.z);
      group.add(outer, inner);
      return inner;
    });
    group.visible = false;
    return { group, edge, fill, fills, tiles, aimed, delay: tiles.map((t) => Math.hypot(t.x - from.x, t.z - from.z) * 75) };
  }

  update(nowMs: number): void {
    this.startMs ??= nowMs;
    const { spot, o } = this;
    const { strikes } = spot;
    // Reduced motion: one still picture, just before the blow.
    const pose: ReplayPose = o.calm
      ? { stage: strikes.length > 0 ? 0 : -1, windup: 0.9, sinceHit: strikes.map(() => -1), down: -1, there: 1 }
      : replayAt(nowMs - this.startMs, strikes);
    const last = pose.sinceHit.reduce((a, s, i) => (s >= 0 ? i : a), -1);
    this.moveFoe(nowMs, pose, last);
    this.drawStages(pose, nowMs);
    this.drawSpikes(pose, last);
    this.movePlayer(nowMs, pose);
  }

  private moveFoe(nowMs: number, pose: ReplayPose, last: number): void {
    const { foe, dir } = this;
    if (!foe || !this.spot.foe) return;
    const { kind } = this.spot.foe;
    const pace = this.o.calm ? 0.3 : 1;
    const w = pose.stage >= 0 ? pose.windup : 0;
    const since = last >= 0 ? pose.sinceHit[last]! : Infinity;
    const melee = this.gap <= MELEE;
    let forward = -0.16 * w;
    let y = FLOATS.has(kind) ? 0.1 + 0.08 * Math.sin(nowMs * 0.003 * pace) : 0;
    let squash = 1 + 0.03 * Math.sin(nowMs * 0.004 * pace);
    if (melee) {
      // At you and back.
      if (since < 340) forward += 0.62 * this.gap * Math.sin((since / 340) * Math.PI);
    } else {
      // Up at the end of the wind-up, and down with the blow.
      y += 0.65 * smooth((w - 0.72) / 0.28);
      if (since < 90) y += 0.65 * (1 - since / 90);
      else if (since < 360) squash *= 1 - 0.28 * Math.sin(((since - 90) / 270) * Math.PI);
    }
    const swell = 1 + (w > 0 ? 0.05 * w + 0.09 * w * (0.5 + 0.5 * Math.sin(nowMs / 60)) * pace : 0);
    foe.group.position.set(this.spot.foe.x + dir.x * forward, y, this.spot.foe.z + dir.z * forward);
    foe.body.scale.set(swell / Math.sqrt(squash), swell * squash, swell / Math.sqrt(squash)).multiplyScalar(FOE_SIZE);
    for (const { mat, base } of foe.mats) mat.color.copy(base).lerp(RED, 0.45 * smooth(w * 3));
    for (const c of foe.body.children) {
      if (c.userData.wing) c.rotation.z = (c.userData.wing as number) * Math.sin(nowMs * (kind === "hawk" ? 0.009 : 0.018) * pace) * 0.5;
    }
  }

  private drawStages(pose: ReplayPose, nowMs: number): void {
    this.stages.forEach((s, i) => {
      const since = pose.sinceHit[i]!;
      const flash = since >= 0 ? 1 - since / 320 : 0;
      s.group.visible = pose.stage === i || flash > 0;
      if (!s.group.visible) return;
      const winding = pose.stage === i;
      for (const f of s.fills) f.scale.setScalar(winding ? Math.max(0.01, pose.windup) : 1);
      // The last moment before the blow blinks, as a warning does.
      const blink = winding && pose.windup > 0.8 && !this.o.calm ? 0.2 * Math.sin(nowMs / 28) : 0;
      s.edge.opacity = winding ? 0.34 : 0.3 * flash;
      s.fill.opacity = winding ? 0.62 + blink : 0.85 * flash;
      s.fill.color.setHex(winding ? DANGER : 0xffffff);
    });
    if (this.shot) {
      const s = this.stages[pose.stage];
      const t = s?.aimed ? (pose.windup - 0.68) / 0.32 : -1;
      this.shot.visible = t > 0 && !this.o.calm;
      if (this.shot.visible) {
        const { foe, victim } = this.spot;
        this.shot.position.set(lerp(foe!.x, victim.x, t), 0.6 + 1.5 * Math.sin(t * Math.PI) - 0.4 * t, lerp(foe!.z, victim.z, t));
        this.shot.rotation.set(nowMs * 0.01, nowMs * 0.013, 0);
        this.shot.scale.setScalar(1 + 0.3 * Math.sin(nowMs * 0.03));
      }
    }
  }

  /** Every tile of the attack bursts as the blow gets there. */
  private drawSpikes(pose: ReplayPose, last: number): void {
    const { spikes } = this;
    if (!spikes) return;
    const s = last >= 0 ? this.stages[last]! : null;
    const since = last >= 0 ? pose.sinceHit[last]! : 0;
    for (let i = 0; i < spikes.mesh.count; i++) {
      spikes.put(i, (o) => {
        const t = s?.tiles[Math.floor(i / 3)];
        const k = t && s ? (since - s.delay[Math.floor(i / 3)]!) / 460 : -1;
        if (!t || k <= 0 || k >= 1) return void o.scale.setScalar(0);
        const roll = dice(i * 31 + last * 7 + 3);
        const h = (0.45 + roll() * 0.75) * Math.sin(Math.sqrt(k) * Math.PI);
        o.position.set(t.x + (roll() - 0.5) * 0.7, h / 2, t.z + (roll() - 0.5) * 0.7);
        o.rotation.set((roll() - 0.5) * 0.5, roll() * 3, (roll() - 0.5) * 0.5);
        const wide = 0.12 + roll() * 0.12;
        o.scale.set(wide, Math.max(0.01, h), wide);
      });
    }
    spikes.done();
  }

  private movePlayer(nowMs: number, pose: ReplayPose): void {
    const { you, soul, spot, o, dir } = this;
    const d = o.avatar;
    const { x, z } = spot.victim;
    const down = pose.down;
    const fall = down >= 0 ? clamp01(down / 360) : 0;
    const w = pose.stage === spot.strikes.length - 1 ? pose.windup : 0;
    // Shaking in your boots, then off your feet, away from the blow.
    const shiver = o.calm ? 0 : 0.03 * w * Math.sin(nowMs * 0.09);
    const away = 0.4 * (1 - (1 - fall) ** 2);
    const side = Math.sign(dir.x - dir.z) || 1;
    you.position.set(x + dir.x * away + shiver, lerp(d * 0.52, d * 0.34, smooth(fall)) + 0.3 * Math.sin(fall * Math.PI), z + dir.z * away - shiver);
    you.material.rotation = -side * smooth(fall) * 1.45;
    you.scale.set(d, d * lerp(1, 0.86, fall), 1);
    // Hit by an earlier stage: still standing, but it hurt.
    const hurt = pose.sinceHit.reduce((n, s) => Math.max(n, s >= 0 ? 1 - s / 380 : 0), 0);
    you.material.color.setHex(o.light).lerp(GREY, smooth((down - 300) / 600)).lerp(RED, 0.75 * hurt);
    you.material.opacity = pose.there;

    // And up you go, to where you are standing now.
    const rise = o.calm ? 0 : clamp01((down - 520) / 2100);
    soul.position.set(x + dir.x * 0.4 + 0.12 * Math.sin(rise * 9), d * 0.5 + rise * 4.4, z + dir.z * 0.4 - 0.12 * Math.sin(rise * 9));
    soul.scale.setScalar(rise > 0 ? d * lerp(0.7, 1, smooth(rise * 4)) : 0.001);
    soul.material.opacity = 0.75 * smooth(rise * 6) * (1 - smooth((rise - 0.45) / 0.55));

    if (this.bag) {
      const pop = clamp01((down - 620) / 260);
      this.bag.visible = pop > 0 && pose.there > 0.02;
      this.bag.scale.setScalar(1.35 * (pop + 0.25 * Math.sin(pop * Math.PI)) * pose.there);
      this.bag.position.set(x - dir.x * 0.12, 0, z - dir.z * 0.12);
    }
  }

  dispose(keep: ReadonlySet<THREE.Texture>): void {
    disposeTree(this.root, keep);
  }
}

/** The light of this place on models that bring their own colours. */
function dim(root: THREE.Object3D, light: THREE.Color): void {
  const done = new Set<THREE.Material>();
  root.traverse((o: THREE.Object3D) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!m?.color || done.has(m)) return;
    done.add(m);
    m.color.multiply(light);
  });
}
