/**
 * What the Membership window shows while a payment is on its way: the badge being built out of cubes,
 * and, once it is paid, the finished badge bursting out of them.
 */
import { memberBadgeColors, memberBadgeElement } from "../game/memberBadge.js";
import { paintCube } from "../game/voxelCube.js";
import type { MembershipLevel } from "./api.js";

/** `ready`: waiting for the player. `working`: paid, waiting for the network. */
export type PayStageMode = "ready" | "working" | "done";

/** As wide as the window. Taller than the room it takes up: cubes fly up beside the title and fall over the text. */
const WIDTH = 400;
const HEIGHT = 300;
const CX = WIDTH / 2;
const CY = 128;
const CUBE = 9;
const RADIUS = 6.6;
const BADGE = 132;
const DIM = "#343a6e";
const COIN = "#f6ae2d";

const FLY_SECONDS = 0.9;
const COINS_PER_SECOND = 7;
const LIT_SECONDS = 1.6;
/** The cubes draw together, then the badge is there. */
const GATHER_SECONDS = 0.38;
const CONFETTI = 70;

type Cell = { x: number; y: number };

/** The rim of a flat-topped hexagon, clockwise. */
export function hexRim(): Cell[] {
  const cells: (Cell & { turn: number })[] = [];
  const reach = Math.ceil(RADIUS);
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const h = Math.sqrt(3) / 2;
      const out = Math.max(Math.abs(y), Math.abs(x) * h + Math.abs(y) / 2) - RADIUS * h;
      if (Math.abs(out) <= 0.5) cells.push({ x, y, turn: Math.atan2(y, x) });
    }
  }
  return cells.sort((a, b) => a.turn - b.turn).map(({ x, y }) => ({ x, y }));
}

const RIM = hexRim();

/** Between the colours of a level, `at` from 0 to 1. */
function blend(colors: readonly string[], at: number): string {
  const place = Math.max(0, Math.min(1, at)) * (colors.length - 1);
  const i = Math.min(colors.length - 2, Math.floor(place));
  const part = (hex: string, k: number): number => parseInt(hex.slice(1 + k * 2, 3 + k * 2), 16);
  const mix = [0, 1, 2].map((k) =>
    Math.round(part(colors[i]!, k) + (part(colors[i + 1]!, k) - part(colors[i]!, k)) * (place - i))
  );
  return `rgb(${mix.join(",")})`;
}

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
/** Goes a little too far and comes back. */
const pop = (v: number): number => 1 + 2.4 * (v - 1) ** 3 + 1.4 * (v - 1) ** 2;

export class PayStage {
  readonly element = document.createElement("div");
  private readonly canvas = document.createElement("canvas");
  private readonly ctx = this.canvas.getContext("2d");
  private readonly badge: HTMLCanvasElement;
  private readonly colors: readonly string[];
  private readonly still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  private readonly litAt = RIM.map(() => -Infinity);
  private coins: { from: Cell; bend: number; to: number; born: number }[] = [];
  private confetti: { x: number; y: number; vx: number; vy: number; size: number; color: string }[] = [];
  private mode: PayStageMode = "ready";
  private since = 0;
  private now = 0;
  private nextCoin = 0;
  private started = 0;
  private raf = 0;

  constructor(level: MembershipLevel, playerLevel: number) {
    const scale = Math.max(2, window.devicePixelRatio || 1);
    this.element.className = "membership__stage";
    this.canvas.width = WIDTH * scale;
    this.canvas.height = HEIGHT * scale;
    this.element.setAttribute("aria-hidden", "true");
    this.element.append(this.canvas);
    this.ctx?.scale(scale, scale);
    this.colors = memberBadgeColors(level);
    // Drawn small and blown up, so its rim is as thick as by a name.
    this.badge = memberBadgeElement(level, 40, playerLevel, BADGE / 40);
    this.raf = requestAnimationFrame(this.frame);
  }

  show(mode: PayStageMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.element.classList.toggle("is-done", mode === "done");
    this.since = this.now;
    this.nextCoin = this.now;
    if (mode === "done") this.coins = [];
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
  }

  private readonly frame = (ms: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    this.started ||= ms;
    const next = (ms - this.started) / 1000;
    const step = Math.min(0.05, next - this.now);
    this.now = next;
    const { ctx } = this;
    if (!ctx) return;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    if (this.mode === "done") this.drawDone(ctx, this.now - this.since, step);
    else this.drawBuilding(ctx);
  };

  private colorOf(cell: Cell): string {
    return blend(this.colors, (cell.x + cell.y + 2 * RADIUS) / (4 * RADIUS));
  }

  private rim(ctx: CanvasRenderingContext2D, spread: number, lit: (i: number) => number): void {
    RIM.forEach((cell, i) => {
      const x = CX + (cell.x * spread - 0.5) * CUBE;
      const y = CY + (cell.y * spread - 0.5) * CUBE;
      const light = clamp(lit(i));
      paintCube(ctx, x, y, CUBE, DIM);
      if (!light) return;
      ctx.globalAlpha = light;
      paintCube(ctx, x, y, CUBE, this.colorOf(cell));
      ctx.globalAlpha = 1;
    });
  }

  private drawBuilding(ctx: CanvasRenderingContext2D): void {
    const { now } = this;
    if (this.still) return this.rim(ctx, 1, () => (this.mode === "working" ? 0.75 : 0.3));
    if (this.mode === "ready") return this.rim(ctx, 1, () => 0.25 + 0.2 * Math.sin(now * 2.4));

    while (this.nextCoin <= now) {
      const left = Math.random() < 0.5;
      this.coins.push({
        from: { x: left ? -CUBE : WIDTH + CUBE, y: CY + (Math.random() - 0.5) * 140 },
        bend: (Math.random() - 0.5) * 90,
        to: Math.floor(Math.random() * RIM.length),
        born: this.nextCoin,
      });
      this.nextCoin += 1 / COINS_PER_SECOND;
    }
    // Two lights chase each other around, and every coin that lands lights its cube.
    this.rim(ctx, 1, (i) => {
      const behind = (((now * 0.55 - i / RIM.length) * 2) % 1 + 1) % 1;
      return Math.max(0.12, 1 - behind * 2.2, 1 - (now - this.litAt[i]!) / LIT_SECONDS);
    });
    this.coins = this.coins.filter((coin) => {
      const f = (now - coin.born) / FLY_SECONDS;
      const cell = RIM[coin.to]!;
      if (f >= 1) {
        this.litAt[coin.to] = now;
        return false;
      }
      const e = f * f;
      const x = coin.from.x + (CX + cell.x * CUBE - coin.from.x) * e;
      const y = coin.from.y + (CY + cell.y * CUBE - coin.from.y) * e + Math.sin(f * Math.PI) * coin.bend;
      ctx.globalAlpha = Math.min(1, f * 5);
      paintCube(ctx, x - CUBE / 2, y - CUBE / 2, CUBE, COIN);
      ctx.globalAlpha = 1;
      return true;
    });
  }

  private drawBadge(ctx: CanvasRenderingContext2D, size: number): void {
    ctx.drawImage(this.badge, CX - size / 2, CY - size / 2, size, size);
  }

  private drawDone(ctx: CanvasRenderingContext2D, t: number, step: number): void {
    if (this.still) return this.drawBadge(ctx, BADGE);
    if (t < GATHER_SECONDS) {
      const f = t / GATHER_SECONDS;
      return this.rim(ctx, 1 - 0.45 * f * f, () => 1);
    }
    const u = t - GATHER_SECONDS;
    if (!this.confetti.length) {
      this.confetti = Array.from({ length: CONFETTI }, (_, i) => {
        const turn = Math.random() * Math.PI * 2;
        const speed = 90 + Math.random() * 230;
        return {
          x: CX + Math.cos(turn) * 34,
          y: CY + Math.sin(turn) * 34,
          vx: Math.cos(turn) * speed,
          vy: Math.sin(turn) * speed - 90,
          size: 4 + Math.random() * 5,
          color: i % 3 ? blend(this.colors, Math.random()) : COIN,
        };
      });
    }

    // Beams of light that keep turning slowly behind the badge.
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(u * 0.25);
    const glow = ctx.createRadialGradient(0, 0, 30, 0, 0, 125);
    glow.addColorStop(0, blend(this.colors, 0.3));
    glow.addColorStop(1, "rgba(31, 35, 72, 0)");
    ctx.fillStyle = glow;
    ctx.globalAlpha = 0.34 * clamp(u * 3);
    for (let i = 0; i < 10; i++) {
      ctx.rotate(Math.PI / 5);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(125, -15);
      ctx.lineTo(125, 15);
      ctx.fill();
    }
    ctx.restore();

    // A ring of cubes runs outwards.
    if (u < 0.5) {
      ctx.globalAlpha = 1 - u * 2;
      for (const cell of RIM) {
        const far = 1 + u * 3.2;
        paintCube(ctx, CX + cell.x * CUBE * far - 3, CY + cell.y * CUBE * far - 3, 6, this.colorOf(cell));
      }
      ctx.globalAlpha = 1;
    }
    this.drawBadge(ctx, BADGE * Math.max(0.3, pop(clamp(u / 0.45))));

    for (const c of this.confetti) {
      c.vy += 330 * step;
      c.vx *= 1 - 1.3 * step;
      c.x += c.vx * step;
      c.y += c.vy * step;
      ctx.globalAlpha = clamp((HEIGHT - c.y) / 70);
      if (ctx.globalAlpha > 0) paintCube(ctx, c.x, c.y, c.size, c.color);
    }
    if (u < 0.22) {
      ctx.globalAlpha = 0.85 * (1 - u / 0.22);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(CX, CY, 40 + u * 260, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
