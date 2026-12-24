import * as THREE from "three";
import { PHASE_IN_DURATION_MS, phaseInDelayMs, type PhaseInTiming } from "./blockPhaseIn.js";

/**
 * Room Warp: changing rooms without a loading screen.
 *
 * When the welcome for the new room lands, the old room's meshes are handed to this class
 * instead of being disposed. It keeps drawing them, shifted so that the player stands on the
 * same spot of the screen, while the new room builds hidden (see BlockPhaseIn). Then one ring
 * spreads out from the player: old blocks shrink and sink away as it reaches them and the new
 * ones grow in right behind.
 */

/** How long one old block takes to go. */
export const WARP_OUT_DURATION_MS = 240;
/** A new block starts this long after the old one at the same distance began to go. */
export const WARP_IN_LEAD_MS = 170;
/** The ring takes this long to cross the view. */
export const WARP_SPREAD_MS = 900;
export const WARP_TOTAL_MS = WARP_IN_LEAD_MS + WARP_SPREAD_MS + PHASE_IN_DURATION_MS;
/** How far an old block sinks while it shrinks (world units). */
export const WARP_OUT_SINK = 0.5;

export type WarpOutPose = { started: boolean; done: boolean; scale: number; yOffset: number };

/** Pose of one old block `elapsedMs` into the warp, given the ring's delay to reach it. */
export function warpOutPose(elapsedMs: number, delayMs: number): WarpOutPose {
  const t = (elapsedMs - delayMs) / WARP_OUT_DURATION_MS;
  if (t <= 0) return { started: false, done: false, scale: 1, yOffset: 0 };
  if (t >= 1) return { started: true, done: true, scale: 0, yOffset: -WARP_OUT_SINK };
  const eased = t * t;
  return { started: true, done: false, scale: 1 - eased, yOffset: -eased * WARP_OUT_SINK };
}

/** Everything about the old view that the new one has to line up with. */
export type WarpView = {
  /** Where the player stood in the old room. */
  self: { x: number; y: number; z: number };
  /** Camera target relative to the player, so the picture does not jump. */
  lookOffset: { x: number; y: number; z: number };
  /** Distance from the player to the farthest corner of the old room. */
  reach: number;
  /** Orthographic edges of the camera. */
  edges: { left: number; right: number; top: number; bottom: number };
};

/** The running ring, for layers that draw their own things over the room (Holiday Dressing). */
export type RoomWarpRing = PhaseInTiming & {
  /** Counts room changes. */
  seq: number;
  /** Since the ring started; negative while the new room is still held. */
  elapsedMs: number;
  /** Where the ring starts, in old-room coordinates. */
  from: { x: number; z: number };
  /** Old-room coordinates + this = new-room coordinates. */
  shift: { x: number; y: number; z: number };
  /** 0 = old view, 1 = new one. */
  mix: number;
};

type Ghost = {
  obj: THREE.Object3D;
  dispose: () => void;
  /** Instance matrices at rest; null for a plain object. */
  base: Float32Array | null;
  dists: Float32Array;
  /** Per instance: already collapsed, nothing left to write. */
  gone: Uint8Array;
  baseScale: THREE.Vector3;
  baseY: number;
};

export class RoomWarp {
  private readonly root = new THREE.Group();
  private ghosts: Ghost[] = [];
  private view: WarpView | null = null;
  private placed = false;
  private seq = 0;
  private startMs: number | null = null;
  private timing: PhaseInTiming | null = null;
  /** What was in the scene before the new room: never masked. */
  private resident = new Set<THREE.Object3D>();
  private readonly masked: THREE.Object3D[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.root.name = "room-warp-ghosts";
  }

  /** The old view while a warp runs, else null. */
  current(): Readonly<WarpView> | null {
    return this.view;
  }

  ring(nowMs: number): RoomWarpRing | null {
    if (!this.view) return null;
    const { x, y, z } = this.root.position;
    return {
      ...(this.timing ?? { maxDist: 0, spreadMs: WARP_SPREAD_MS, leadMs: WARP_IN_LEAD_MS }),
      seq: this.seq,
      elapsedMs: this.startMs === null ? -1 : nowMs - this.startMs,
      from: { x: this.view.self.x, z: this.view.self.z },
      shift: { x, y, z },
      mix: this.viewMix(nowMs),
    };
  }

  /** Call before the old room is torn down; then {@link adopt} what should stay on screen. */
  capture(view: WarpView): void {
    this.finish();
    this.seq++;
    this.view = view;
    this.resident = new Set(this.scene.children);
    this.root.position.set(0, 0, 0);
    this.scene.add(this.root);
  }

  /**
   * Take over an old room object instead of disposing it. `dispose` runs when the warp ends.
   * @returns false when no warp is waiting: the caller disposes it as usual.
   */
  adopt(obj: THREE.Object3D, dispose: () => void): boolean {
    if (!this.view || this.startMs !== null) return false;
    const { x, z } = this.view.self;
    const batch = obj instanceof THREE.InstancedMesh ? obj : null;
    const base = batch
      ? (batch.instanceMatrix.array as Float32Array).slice(0, batch.count * 16)
      : null;
    const n = batch ? batch.count : 1;
    const dists = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const ox = base ? base[i * 16 + 12]! : obj.position.x;
      const oz = base ? base[i * 16 + 14]! : obj.position.z;
      dists[i] = Math.hypot(ox - x, oz - z);
    }
    this.root.add(obj);
    this.ghosts.push({
      obj,
      dispose,
      base,
      dists,
      gone: new Uint8Array(n),
      baseScale: obj.scale.clone(),
      baseY: obj.position.y,
    });
    return true;
  }

  /**
   * The player's place in the new room is known: shift the old room under them.
   * @returns the camera target that keeps the picture still, or null if there is nothing to do.
   */
  place(self: { x: number; y: number; z: number }): THREE.Vector3 | null {
    if (!this.view || this.placed) return null;
    this.placed = true;
    const from = this.view.self;
    this.root.position.set(self.x - from.x, self.y - from.y, self.z - from.z);
    const o = this.view.lookOffset;
    return new THREE.Vector3(self.x + o.x, self.y + o.y, self.z + o.z);
  }

  /** The new room has started to grow in. */
  start(nowMs: number, timing: PhaseInTiming): void {
    if (!this.view) return;
    this.startMs = nowMs;
    this.timing = timing;
  }

  step(nowMs: number): void {
    if (this.startMs === null || !this.timing) return;
    const elapsed = nowMs - this.startMs;
    for (const g of this.ghosts) this.applyGhost(g, elapsed, this.timing);
  }

  /** 0 = old camera framing, 1 = new one. */
  viewMix(nowMs: number): number {
    if (this.startMs === null) return 0;
    const t = Math.min(1, Math.max(0, (nowMs - this.startMs) / WARP_TOTAL_MS));
    return t * t * (3 - 2 * t);
  }

  /** True until the ring has covered most of the view (for things without a single place). */
  isEarly(nowMs: number): boolean {
    return this.view !== null && this.viewMix(nowMs) < 0.6;
  }

  /**
   * Hide what the new room already added but the ring has not reached (players, signs,
   * portals…). Only for the render call: pair with {@link unmask}.
   */
  mask(
    nowMs: number,
    origin: { x: number; z: number },
    isPhasingIn: (obj: THREE.Object3D) => boolean
  ): void {
    if (!this.view) return;
    const elapsed = this.startMs === null ? -1 : nowMs - this.startMs;
    for (const obj of this.scene.children) {
      if (!obj.visible || obj === this.root || this.resident.has(obj) || isPhasingIn(obj)) {
        continue;
      }
      const delay =
        obj instanceof THREE.InstancedMesh
          ? 0 // its own position says nothing about where its instances are
          : phaseInDelayMs(
              Math.hypot(obj.position.x - origin.x, obj.position.z - origin.z),
              this.timing?.maxDist ?? 0,
              this.timing?.spreadMs
            );
      if (elapsed >= delay + WARP_IN_LEAD_MS) continue;
      obj.visible = false;
      this.masked.push(obj);
    }
  }

  unmask(): void {
    for (const obj of this.masked) obj.visible = true;
    this.masked.length = 0;
  }

  /** Drop what is left of the old room. */
  finish(): void {
    this.unmask();
    for (const g of this.ghosts) {
      this.root.remove(g.obj);
      g.dispose();
    }
    this.ghosts = [];
    this.scene.remove(this.root);
    this.resident.clear();
    this.view = null;
    this.timing = null;
    this.startMs = null;
    this.placed = false;
  }

  private applyGhost(g: Ghost, elapsed: number, timing: PhaseInTiming): void {
    if (!g.base) {
      if (g.gone[0]) return;
      const pose = warpOutPose(elapsed, phaseInDelayMs(g.dists[0]!, timing.maxDist, timing.spreadMs));
      if (!pose.started) return;
      g.obj.scale.copy(g.baseScale).multiplyScalar(Math.max(0.0001, pose.scale));
      g.obj.position.y = g.baseY + pose.yOffset;
      if (pose.done) {
        g.obj.visible = false;
        g.gone[0] = 1;
      }
      return;
    }
    const mesh = g.obj as THREE.InstancedMesh;
    const arr = mesh.instanceMatrix.array as Float32Array;
    let changed = false;
    for (let i = 0; i < g.dists.length; i++) {
      if (g.gone[i]) continue;
      const pose = warpOutPose(elapsed, phaseInDelayMs(g.dists[i]!, timing.maxDist, timing.spreadMs));
      if (!pose.started) continue;
      changed = true;
      const o = i * 16;
      if (pose.done) {
        arr.fill(0, o, o + 16);
        g.gone[i] = 1;
        continue;
      }
      for (let j = 0; j < 12; j++) {
        arr[o + j] = (j % 4 === 3 ? 1 : pose.scale) * g.base[o + j]!;
      }
      arr[o + 13] = g.base[o + 13]! + pose.yOffset;
    }
    if (changed) mesh.instanceMatrix.needsUpdate = true;
  }
}
