import * as THREE from "three";

/**
 * Room-entry Phase-in.
 *
 * On a room welcome the block meshes are built over several frames (see the mesh
 * build queue in Game). Instead of letting them pop in patch by patch, every block
 * and floor-tile object created while the phase-in is "holding" is kept invisible.
 * Once the queue has drained and the loading veil is gone, floor and blocks grow and
 * rise into place together, in a ring that spreads out from the player.
 */

/** Per-block grow/rise duration. */
export const PHASE_IN_DURATION_MS = 380;
/** Delay given to the farthest block; nearer blocks start proportionally sooner. */
export const PHASE_IN_SPREAD_MS = 650;
/** How far below its resting place a block starts (world units). */
export const PHASE_IN_RISE = 0.45;
/** Scale a block starts at. */
export const PHASE_IN_START_SCALE = 0.2;
/** After release, reveal anyway once this long has passed with the queue still busy. */
export const PHASE_IN_RELEASE_TIMEOUT_MS = 3_000;
/** Reveal no matter what once blocks have been held this long (lost release, error). */
export const PHASE_IN_HOLD_TIMEOUT_MS = 12_000;

export type PhaseInPose = {
  started: boolean;
  done: boolean;
  scale: number;
  yOffset: number;
};

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

function easeOutBack(t: number): number {
  const c1 = 1.4;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

/** Pose of one block `elapsedMs` after the phase-in started, given its start delay. */
export function phaseInPose(elapsedMs: number, delayMs: number): PhaseInPose {
  const local = elapsedMs - delayMs;
  if (local < 0) {
    return { started: false, done: false, scale: 0, yOffset: -PHASE_IN_RISE };
  }
  if (local >= PHASE_IN_DURATION_MS) {
    return { started: true, done: true, scale: 1, yOffset: 0 };
  }
  const t = local / PHASE_IN_DURATION_MS;
  return {
    started: true,
    done: false,
    scale: PHASE_IN_START_SCALE + (1 - PHASE_IN_START_SCALE) * easeOutBack(t),
    yOffset: -(1 - easeOutCubic(t)) * PHASE_IN_RISE,
  };
}

/** Start delay for a block `dist` tiles from the player when the farthest is `maxDist`. */
export function phaseInDelayMs(dist: number, maxDist: number): number {
  if (!(maxDist > 0) || !(dist > 0)) return 0;
  return PHASE_IN_SPREAD_MS * Math.min(1, dist / maxDist);
}

/** Whether the held blocks should start revealing now. */
export function shouldStartPhaseIn(opts: {
  nowMs: number;
  holdingSinceMs: number;
  releasedAtMs: number | null;
  buildQueueEmpty: boolean;
}): boolean {
  if (opts.nowMs - opts.holdingSinceMs >= PHASE_IN_HOLD_TIMEOUT_MS) return true;
  if (opts.releasedAtMs === null) return false;
  if (opts.buildQueueEmpty) return true;
  return opts.nowMs - opts.releasedAtMs >= PHASE_IN_RELEASE_TIMEOUT_MS;
}

type GroupItem = {
  kind: "group";
  obj: THREE.Object3D;
  delay: number;
  baseScale: THREE.Vector3;
  appliedY: number;
};

type BatchItem = {
  kind: "batch";
  obj: THREE.InstancedMesh;
  base: Float32Array;
  delays: Float32Array;
};

type Item = GroupItem | BatchItem;

export type PhaseInStep = "idle" | "holding" | "animating" | "finished";

/** Scene sky fades from the loading-veil black to the room colour over this long. */
export const PHASE_IN_SKY_FADE_MS = 700;

/** 0 = veil black, 1 = room sky, smoothstepped over {@link PHASE_IN_SKY_FADE_MS}. */
export function phaseInSkyMix(elapsedMs: number): number {
  const t = Math.min(1, Math.max(0, elapsedMs / PHASE_IN_SKY_FADE_MS));
  return t * t * (3 - 2 * t);
}

export class BlockPhaseIn {
  private state: "idle" | "holding" | "animating" = "idle";
  private held = new Set<THREE.Object3D>();
  private holdingSinceMs = 0;
  private releasedAtMs: number | null = null;
  private items: Item[] = [];
  private animStartMs = 0;
  private animEndMs = 0;

  isIdle(): boolean {
    return this.state === "idle";
  }

  isHolding(): boolean {
    return this.state === "holding";
  }

  /**
   * How far the scene sky has faded from veil black to the room colour:
   * null when no phase-in runs, 0 while holding.
   */
  skyMix(nowMs: number): number | null {
    if (this.state === "idle") return null;
    if (this.state === "holding") return 0;
    return phaseInSkyMix(nowMs - this.animStartMs);
  }

  /** True while `obj` is a held (not yet revealed) block. */
  isHeld(obj: THREE.Object3D): boolean {
    return this.state === "holding" && this.held.has(obj);
  }

  /** Start holding newly built blocks invisible. Snaps any running phase-in to its end. */
  begin(nowMs: number): void {
    this.finish();
    this.state = "holding";
    this.holdingSinceMs = nowMs;
    this.releasedAtMs = null;
  }

  /** The loading veil is gone: reveal once the build queue is empty. */
  release(nowMs: number): void {
    if (this.state !== "holding" || this.releasedAtMs !== null) return;
    this.releasedAtMs = nowMs;
  }

  /** Call for every block object added to the scene. */
  track(obj: THREE.Object3D): void {
    if (this.state !== "holding") return;
    obj.visible = false;
    this.held.add(obj);
  }

  /**
   * Advance one frame. `keepHidden` names held objects that must stay invisible
   * when revealed (e.g. Sale Display feet outside Build).
   */
  step(opts: {
    nowMs: number;
    buildQueueEmpty: boolean;
    origin: { x: number; z: number };
    reducedMotion: boolean;
    keepHidden: (obj: THREE.Object3D) => boolean;
  }): PhaseInStep {
    if (this.state === "idle") return "idle";
    if (this.state === "holding") {
      if (
        !shouldStartPhaseIn({
          nowMs: opts.nowMs,
          holdingSinceMs: this.holdingSinceMs,
          releasedAtMs: this.releasedAtMs,
          buildQueueEmpty: opts.buildQueueEmpty,
        })
      ) {
        return "holding";
      }
      this.start(opts);
      if (opts.reducedMotion) {
        this.finish();
        return "finished";
      }
    }
    const elapsed = opts.nowMs - this.animStartMs;
    for (const item of this.items) this.applyItem(item, elapsed);
    if (opts.nowMs >= this.animEndMs) {
      this.finish();
      return "finished";
    }
    return "animating";
  }

  private start(opts: {
    nowMs: number;
    origin: { x: number; z: number };
    keepHidden: (obj: THREE.Object3D) => boolean;
  }): void {
    const { x: ox, z: oz } = opts.origin;
    const groups: { obj: THREE.Object3D; dist: number }[] = [];
    const batches: { obj: THREE.InstancedMesh; dists: Float32Array }[] = [];
    let maxDist = 0;
    for (const obj of this.held) {
      if (!obj.parent) continue; // disposed while held
      if (opts.keepHidden(obj)) continue;
      obj.visible = true;
      if (obj instanceof THREE.InstancedMesh) {
        const arr = obj.instanceMatrix.array as Float32Array;
        const dists = new Float32Array(obj.count);
        for (let i = 0; i < obj.count; i++) {
          const dx = arr[i * 16 + 12]! - ox;
          const dz = arr[i * 16 + 14]! - oz;
          const d = Math.sqrt(dx * dx + dz * dz);
          dists[i] = d;
          if (d > maxDist) maxDist = d;
        }
        batches.push({ obj, dists });
      } else {
        const dx = obj.position.x - ox;
        const dz = obj.position.z - oz;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > maxDist) maxDist = d;
        groups.push({ obj, dist: d });
      }
    }
    this.held.clear();
    this.items = [];
    for (const g of groups) {
      this.items.push({
        kind: "group",
        obj: g.obj,
        delay: phaseInDelayMs(g.dist, maxDist),
        baseScale: g.obj.scale.clone(),
        appliedY: 0,
      });
    }
    for (const b of batches) {
      const delays = new Float32Array(b.dists.length);
      for (let i = 0; i < delays.length; i++) {
        delays[i] = phaseInDelayMs(b.dists[i]!, maxDist);
      }
      this.items.push({
        kind: "batch",
        obj: b.obj,
        base: (b.obj.instanceMatrix.array as Float32Array).slice(
          0,
          b.obj.count * 16
        ),
        delays,
      });
    }
    this.state = "animating";
    this.animStartMs = opts.nowMs;
    this.animEndMs = opts.nowMs + PHASE_IN_SPREAD_MS + PHASE_IN_DURATION_MS;
  }

  private applyItem(item: Item, elapsed: number): void {
    if (!item.obj.parent) return;
    if (item.kind === "group") {
      const pose = phaseInPose(elapsed, item.delay);
      const g = item.obj;
      g.visible = pose.started;
      g.scale.copy(item.baseScale).multiplyScalar(Math.max(0.0001, pose.scale));
      g.position.y += pose.yOffset - item.appliedY;
      item.appliedY = pose.yOffset;
      return;
    }
    const mesh = item.obj;
    const arr = mesh.instanceMatrix.array as Float32Array;
    const base = item.base;
    if (arr.length < base.length) return;
    for (let i = 0; i < item.delays.length; i++) {
      const o = i * 16;
      const pose = phaseInPose(elapsed, item.delays[i]!);
      if (pose.done) {
        for (let j = 0; j < 16; j++) arr[o + j] = base[o + j]!;
        continue;
      }
      if (!pose.started) {
        for (let j = 0; j < 16; j++) arr[o + j] = 0;
        continue;
      }
      const s = pose.scale;
      // Column-major: columns 0..2 are the basis (scale them), 12..14 translation.
      for (let j = 0; j < 12; j++) {
        arr[o + j] = (j % 4 === 3 ? 1 : s) * base[o + j]!;
      }
      arr[o + 12] = base[o + 12]!;
      arr[o + 13] = base[o + 13]! + pose.yOffset;
      arr[o + 14] = base[o + 14]!;
      arr[o + 15] = base[o + 15]!;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Snap a running animation to its end (no-op while holding or idle). */
  finishIfAnimating(): void {
    if (this.state === "animating") this.finish();
  }

  /** Snap everything to its final pose and go idle. */
  finish(): void {
    if (this.state === "holding") {
      for (const obj of this.held) obj.visible = true;
      this.held.clear();
    }
    for (const item of this.items) {
      if (item.kind === "group") {
        item.obj.visible = true;
        item.obj.scale.copy(item.baseScale);
        item.obj.position.y -= item.appliedY;
        item.appliedY = 0;
      } else if (item.obj.parent) {
        const arr = item.obj.instanceMatrix.array as Float32Array;
        if (arr.length >= item.base.length) {
          arr.set(item.base);
          item.obj.instanceMatrix.needsUpdate = true;
        }
      }
    }
    this.items = [];
    this.state = "idle";
  }
}
