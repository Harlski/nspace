import type { Game } from "../game/Game.js";

/** Short: the sound waits for the touch-down, and a late sound feels like a slow game. */
export const FALL_MS = 60;
const FALL_FROM = 0.13;
const SQUASH_MS = 95;
const GROW_MS = 150;
const LEAVE_MS = 150;

type Pose = { lift?: number; tall?: number; wide?: number };
type Leaving = { fromMs: number; bottom: number; copy: NonNullable<ReturnType<Game["copyOfBlock"]>> };

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const easeOut = (k: number): number => 1 - (1 - clamp01(k)) ** 3;

/** Your own block drops the last bit and stands. Anybody else's grows on its spot. */
export function arrivalPose(ms: number, own: boolean): Pose | null {
  if (!own) return ms < GROW_MS ? { tall: 0.8 + 0.2 * easeOut(ms / GROW_MS) } : null;
  if (ms < FALL_MS) return { lift: FALL_FROM * (1 - (ms / FALL_MS) ** 2) };
  const k = 1 - easeOut((ms - FALL_MS) / SQUASH_MS);
  return k > 0 ? { tall: 1 - 0.07 * k, wide: 1 + 0.035 * k } : null;
}

/** Blocks that arrive and leave. The world has already changed; this only shows how. */
export class BlockMotion {
  private readonly arriving = new Map<string, { fromMs: number; own: boolean }>();
  private readonly leaving = new Set<Leaving>();

  constructor(private readonly game: Game) {}

  /** Call once the block is in the world. */
  arrive(key: string, own: boolean): void {
    this.arriving.set(key, { fromMs: performance.now(), own });
    this.game.poseBlock(key, arrivalPose(0, own));
    this.game.requestRenderFor(250);
  }

  /** Call while the block is still in the world: a copy of it sinks into the floor. */
  leave(key: string): void {
    const copy = this.game.copyOfBlock(key);
    if (!copy) return;
    this.arriving.delete(key);
    this.game.poseBlock(key, null);
    this.game.overlayView().scene.add(copy.object);
    this.leaving.add({ fromMs: performance.now(), bottom: copy.object.position.y, copy });
    this.game.requestRenderFor(250);
  }

  /** @returns true while anything moves. */
  update(nowMs: number): boolean {
    if (!this.arriving.size && !this.leaving.size) return false;
    for (const [key, a] of this.arriving) {
      const pose = arrivalPose(nowMs - a.fromMs, a.own);
      this.game.poseBlock(key, pose);
      if (!pose) this.arriving.delete(key);
    }
    for (const l of this.leaving) {
      const k = clamp01((nowMs - l.fromMs) / LEAVE_MS);
      const s = 1 - k * k;
      l.copy.object.scale.set(0.35 + 0.65 * s, Math.max(0.001, s), 0.35 + 0.65 * s);
      l.copy.object.position.y = l.bottom * s;
      if (k >= 1) {
        l.copy.drop();
        this.leaving.delete(l);
      }
    }
    return true;
  }

  clear(): void {
    for (const l of this.leaving) l.copy.drop();
    this.leaving.clear();
    for (const key of this.arriving.keys()) this.game.poseBlock(key, null);
    this.arriving.clear();
  }
}
