/**
 * Into the banner of a game and out of it again. The server says who jumps; how they fly is drawn here,
 * with the avatar that stands in the room anyway.
 */
import * as THREE from "three";
import type { Game } from "../game/Game.js";

/** They bend their knees, and that is the first answer to the press. */
const CROUCH_MS = 130;
const ARC_MS = 470;
/** From the press until they are in the picture. */
export const LEAP_MS = CROUCH_MS + ARC_MS;
const OUT_MS = 560;
const LAND_MS = 190;
const ARC_HIGH = 1.25;
const OUT_HIGH = 1.5;
/** Somebody who is in the picture for so long never left the room: something went wrong, and out they come. */
const LOST_MS = 4000;

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));

type Way = "in" | "inside" | "out" | "land";
type Leap = { way: Way; /** Null: they are not in the room yet, or not again. */ since: number | null; from: THREE.Vector3; to: () => THREE.Vector3 | null; /** In the picture, or on the way out of it. */ done: () => void; veiled: Map<THREE.Object3D, number>; /** `done` is still to be called, as soon as they can be seen. */ fresh?: boolean };

export type Leaps = {
  /** `to`: where they go into the picture. `done`: they are in it. */
  into(address: string, to: () => THREE.Vector3 | null, done: () => void): void;
  /** They cannot be seen until they come out. `lost`: also not when that never happens. */
  hide(address: string, to: () => THREE.Vector3 | null, forGood?: boolean): void;
  /** Out of the picture, or back from where they are in the air. */
  out(address: string, from: () => THREE.Vector3 | null, begun: () => void): void;
  /** They have just come down where they stand. */
  land(address: string): void;
  busy(address: string): boolean;
  /** Everybody as they are: another room. */
  clear(): void;
  dispose(): void;
};

/** Where they are on the way from one point to another, `k` from 0 to 1. */
export function arc(from: THREE.Vector3, to: THREE.Vector3, k: number, high: number, at = new THREE.Vector3()): THREE.Vector3 {
  at.lerpVectors(from, to, k);
  at.y += 4 * high * k * (1 - k);
  return at;
}

export function createLeaps(game: Game, landed: (address: string) => void): Leaps {
  const all = new Map<string, Leap>();
  const at = new THREE.Vector3();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let stop: (() => void) | null = null;

  const bodyOf = (address: string): THREE.Sprite | null => game.getAvatarIdenticonSprite(address);
  const now = (): number => performance.now();

  function start(address: string, leap: Leap): void {
    const before = all.get(address);
    if (before && before.veiled !== leap.veiled) unveil(before);
    all.set(address, leap);
    stop ??= game.addFrameHook(() => update(), { afterCamera: true });
    game.requestRenderFor(1200);
  }

  function place(address: string, world: THREE.Vector3, size: number, turn: number, tall = 1): void {
    const body = bodyOf(address);
    const group = body?.parent;
    if (!body || !group) return;
    const d = game.avatarIdenticonDiameter() * size;
    body.position.set(world.x - group.position.x, world.y - group.position.y, world.z - group.position.z);
    body.scale.set(d * (2 - tall), d * tall, 1);
    body.material.rotation = turn;
  }

  /** Only the picture of them flies: not the name, nor what they wear. */
  function alone(address: string, l: Leap): void {
    const body = bodyOf(address);
    if (!body?.parent) return;
    body.parent.visible = true;
    // By layer: the room shows a name tag again each time that the view changes.
    for (const other of body.parent.children)
      if (other !== body)
        other.traverse((o: THREE.Object3D) => {
          if (o.layers.mask === 0) return;
          l.veiled.set(o, o.layers.mask);
          o.layers.mask = 0;
        });
  }

  function unveil(l: Leap | undefined): void {
    for (const [o, mask] of l?.veiled ?? []) o.layers.mask = mask;
    l?.veiled.clear();
  }

  function hidden(address: string): void {
    const group = bodyOf(address)?.parent;
    if (group) group.visible = false;
  }

  function rest(address: string): void {
    unveil(all.get(address));
    all.delete(address);
    const body = bodyOf(address);
    if (!body) return;
    const d = game.avatarIdenticonDiameter();
    body.position.set(0, d / 2, 0);
    body.scale.set(d, d, 1);
    body.material.rotation = 0;
    if (body.parent) body.parent.visible = true;
  }

  /** The middle of them when they stand where the room has them. */
  function stands(address: string): THREE.Vector3 | null {
    const p = game.getAvatarWorldPosition(address);
    return p ? new THREE.Vector3(p.x, p.y + game.avatarIdenticonDiameter() / 2, p.z) : null;
  }

  function step(address: string, l: Leap): void {
    const body = bodyOf(address);
    if (!body) {
      l.since ??= now();
      if (now() - l.since > LOST_MS) all.delete(address);
      return;
    }
    if (l.fresh) {
      l.fresh = false;
      l.since = now();
      l.from = l.to() ?? l.from;
      l.done();
    }
    const ms = l.since === null ? 0 : now() - l.since;
    const d = game.avatarIdenticonDiameter();
    if (l.way === "in") {
      const to = l.to();
      if (!to) return rest(address);
      if (ms < CROUCH_MS) {
        const k = Math.sin((Math.PI / 2) * (ms / CROUCH_MS));
        at.copy(l.from).setY(l.from.y - 0.14 * d * k);
        return place(address, at, 1, 0, 1 - 0.28 * k);
      }
      const k = clamp01((ms - CROUCH_MS) / ARC_MS);
      if (k >= 1) {
        hidden(address);
        Object.assign(l, { way: "inside", since: now() });
        return l.done();
      }
      alone(address, l);
      arc(l.from, to, k, calm ? 0.4 : ARC_HIGH, at);
      // Into the depth of the picture at the end, long first and then small.
      return place(address, at, 1 - 0.35 * k ** 4, calm ? 0 : -Math.PI * 2 * k, 1 + 0.16 * Math.sin(Math.PI * Math.min(1, k * 2)));
    }
    if (l.way === "inside") {
      hidden(address);
      if (ms > LOST_MS) out(address, l.to, () => {});
      return;
    }
    const home = stands(address);
    if (!home) return rest(address);
    if (l.way === "out") {
      const k = clamp01(ms / OUT_MS);
      if (k >= 1) {
        Object.assign(l, { way: "land", since: now() });
        landed(address);
        unveil(l);
        return place(address, home, 1, 0);
      }
      alone(address, l);
      arc(l.from, home, k, calm ? 0.4 : OUT_HIGH, at);
      return place(address, at, 0.65 + 0.35 * clamp01(k * 3), calm ? 0 : Math.PI * 2 * (1 - k), 1);
    }
    const k = clamp01(ms / LAND_MS);
    if (k >= 1) return rest(address);
    const flat = 0.3 * Math.sin(Math.PI * k) * (1 - k * 0.4);
    at.copy(home).setY(home.y - (d / 2) * flat);
    place(address, at, 1, 0, 1 - flat);
  }

  function update(): boolean {
    for (const [address, l] of all) step(address, l);
    if (all.size === 0) {
      stop?.();
      stop = null;
    }
    return all.size > 0;
  }

  function out(address: string, from: () => THREE.Vector3 | null, begun: () => void): void {
    const l = all.get(address);
    const body = bodyOf(address);
    // Still in the air: they turn around there.
    const flies = l?.way === "in" && body?.parent;
    const start0 = flies ? body.position.clone().add(body.parent!.position) : from();
    if (!start0) return void (l && rest(address));
    start(address, { way: "out", since: flies ? now() : null, from: start0, to: from, done: flies ? () => {} : begun, veiled: l?.veiled ?? new Map(), fresh: !flies });
  }

  return {
    into(address, to, done) {
      const from = stands(address);
      if (!from || !bodyOf(address)) return done();
      start(address, { way: "in", since: now(), from, to, done, veiled: new Map() });
    },
    hide(address, to, forGood = false) {
      start(address, { way: "inside", since: forGood ? null : now(), from: new THREE.Vector3(), to, done: () => {}, veiled: new Map() });
      hidden(address);
    },
    out,
    land(address) {
      const l = all.get(address);
      if (l) unveil(l);
      landed(address);
      if (!stands(address)) return void all.delete(address);
      bodyOf(address)!.parent!.visible = true;
      start(address, { way: "land", since: now(), from: new THREE.Vector3(), to: () => null, done: () => {}, veiled: new Map() });
    },
    busy: (address) => all.has(address),
    clear() {
      for (const address of [...all.keys()]) rest(address);
    },
    dispose() {
      this.clear();
      stop?.();
      stop = null;
    },
  };
}
