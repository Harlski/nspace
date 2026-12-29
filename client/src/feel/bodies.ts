import type { Game } from "../game/Game.js";
import { Vector3 } from "three";
import { BEAT_MS } from "../sound/rules.js";

export type Toward = { dx: number; dz: number };

type Move = {
  /** Bent toward what they work on. */
  bent: Toward | null;
  lean: number;
  push: (Toward & { fromMs: number }) | null;
  hopUntilMs: number;
  waveFromMs: number;
};

/** From the start of a push until it touches. */
export const HIT_MS = 90;
const PUSH_MS = 260;
const PUSH_FAR = 0.27;
const BEND = 0.11;
const HOP_BEATS = 1.5;
const HOP_HIGH = 0.2;
const WAVE_MS = 1100;
const WAVE_SWINGS = 3;
const WAVE_LEAN = 0.2;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Small movements of an identicon on its own spot. The avatar itself stays where the server has
 * it, so nobody seems to be on another tile.
 */
export class Bodies {
  private readonly moves = new Map<string, Move>();
  private readonly right = new Vector3();
  private readonly up = new Vector3();

  constructor(private readonly game: Game) {}

  /** Goes at something and touches it `HIT_MS` later. */
  push(address: string, to: Toward): void {
    this.move(address).push = { ...to, fromMs: performance.now() };
  }

  bend(address: string, to: Toward | null): void {
    if (to || this.moves.has(address)) this.move(address).bent = to;
  }

  /** Rocks from side to side. */
  wave(address: string): void {
    this.move(address).waveFromMs = performance.now();
  }

  /** Hops for a beat and a half, on the beat of the music. */
  hop(address: string): void {
    this.move(address).hopUntilMs = performance.now() + HOP_BEATS * BEAT_MS;
  }

  /** `beatAtMs`: time on the clock of the music. @returns true while anybody moves. */
  update(dtSec: number, nowMs: number, beatAtMs: number): boolean {
    if (!this.moves.size) return false;
    const cam = this.game.overlayView().camera;
    this.right.setFromMatrixColumn(cam.matrixWorld, 0);
    this.up.setFromMatrixColumn(cam.matrixWorld, 1);
    for (const [address, m] of this.moves) {
      if (!this.pose(address, m, dtSec, nowMs, beatAtMs)) {
        this.rest(address);
        this.moves.delete(address);
      }
    }
    return true;
  }

  clear(): void {
    for (const address of this.moves.keys()) this.rest(address);
    this.moves.clear();
  }

  private move(address: string): Move {
    let m = this.moves.get(address);
    if (!m) this.moves.set(address, (m = { bent: null, lean: 0, push: null, hopUntilMs: 0, waveFromMs: -Infinity }));
    return m;
  }

  /** @returns false when there is nothing left to do. */
  private pose(address: string, m: Move, dtSec: number, nowMs: number, beatAtMs: number): boolean {
    const body = this.game.getAvatarIdenticonSprite(address);
    if (!body) return false;
    const d = this.game.avatarIdenticonDiameter();

    const goal = m.bent ? -BEND * Math.sign(m.bent.dx * this.right.x + m.bent.dz * this.right.z) : 0;
    m.lean += (goal - m.lean) * (1 - Math.exp(-dtSec / 0.06));

    // One hop takes three quarters of half a beat, then a moment on the ground.
    const half = BEAT_MS / 2;
    const arc = Math.sin(Math.PI * clamp01((((beatAtMs % half) + half) % half) / (half * 0.74)));
    const hopping = m.hopUntilMs > 0 && (nowMs < m.hopUntilMs || arc > 0.1);
    if (!hopping) m.hopUntilMs = 0;
    const hop = hopping ? HOP_HIGH * d * arc : 0;

    let far = 0;
    let squash = 0;
    if (m.push) {
      const t = nowMs - m.push.fromMs;
      far =
        t < HIT_MS
          ? PUSH_FAR * (t / HIT_MS) ** 2 - 0.07 * Math.sin((Math.PI * t) / HIT_MS)
          : PUSH_FAR * (1 - clamp01((t - HIT_MS) / (PUSH_MS - HIT_MS))) ** 2;
      if (t >= HIT_MS) squash = 0.09 * (1 - clamp01((t - HIT_MS) / 110));
    }

    const waved = clamp01((nowMs - m.waveFromMs) / WAVE_MS);
    const lean = m.lean + WAVE_LEAN * Math.sin(waved * WAVE_SWINGS * 2 * Math.PI) * (1 - waved ** 2);

    const tall = 1 - squash;
    body.material.rotation = lean;
    body.scale.set(d * (1 + squash * 0.8), d * tall, 1);
    // Turned and squashed about the foot, not the middle.
    const alongUp = (d / 2) * (tall * Math.cos(lean) - 1);
    const alongRight = -(d / 2) * tall * Math.sin(lean);
    body.position.set(
      this.up.x * alongUp + this.right.x * alongRight + (m.push?.dx ?? 0) * far,
      d / 2 + this.up.y * alongUp + this.right.y * alongRight + hop,
      this.up.z * alongUp + this.right.z * alongRight + (m.push?.dz ?? 0) * far
    );
    if (m.push && nowMs - m.push.fromMs > PUSH_MS) m.push = null;
    return hopping || waved < 1 || m.push !== null || m.bent !== null || Math.abs(m.lean) > 0.002;
  }

  private rest(address: string): void {
    const body = this.game.getAvatarIdenticonSprite(address);
    if (!body) return;
    const d = this.game.avatarIdenticonDiameter();
    body.material.rotation = 0;
    body.scale.set(d, d, 1);
    body.position.set(0, d / 2, 0);
  }
}
