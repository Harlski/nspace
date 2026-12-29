/** Clouds, tiles, faces and stars for the end of a run (`hallOver.ts`). Everything here is drawn flat, on a canvas. */
import { css } from "./hallColorCallDraw.js";

export type Paint2d = CanvasRenderingContext2D;

/** How far `t` is from `a` to `b`, from 0 to 1. */
export const part = (t: number, a: number, b: number): number => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const mix = (a: number, b: number, p: number): number => a + (b - a) * p;
export const easeOut = (p: number): number => 1 - (1 - p) ** 3;
export const easeIn = (p: number): number => p ** 3;
export const easeBoth = (p: number): number => p * p * (3 - 2 * p);
/** Swings around 0 and comes to rest. `t` in ms since it was pushed. */
export const spring = (t: number, calm: number, fast: number): number => (t < 0 ? 0 : Math.exp((-calm * t) / 1000) * Math.sin((fast * t) / 1000));
/** Always the same for the same number, so nothing jumps from one picture to the next. */
export const chance = (n: number): number => {
  const x = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Height of a tile compared to its width, as the camera of the game sees it. */
const FLAT = 0.57;
const GOLD = 0xffd367;
/** What flies past and what is thrown when somebody wins. */
const CHIPS = [0xe5484d, 0x3b82f6, 0x30a46c, 0xf5c518, 0x9b5de5, 0xf1f5f9, GOLD];

type Rgb = readonly [number, number, number];
const rgb = (c: number): Rgb => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const between = (a: number, b: number, p: number): string => {
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(mix(v, y[i]!, p))).join(" ")})`;
};

/** From the dark sky of a game to the bright one. `sunk`: how far everything went past, `up`: how far it is below by now. */
export function sky(g: Paint2d, w: number, h: number, t: number, p: number, sunk: number, up: number): void {
  const all = g.createLinearGradient(0, 0, 0, h);
  all.addColorStop(0, between(0x0d0e20, 0x26164f, p));
  all.addColorStop(0.55, between(0x181433, 0x7345cf, p));
  all.addColorStop(1, between(0x211a42, 0xff9fd6, p));
  g.fillStyle = all;
  g.fillRect(0, 0, w, h);
  const span = h * 1.3;
  for (let i = 0; i < 34; i++) {
    const y = (((chance(i + 40) * span - sunk * 0.12 + up * 0.3) % span) + span) % span;
    g.globalAlpha = Math.max(0, (0.25 + 0.6 * chance(i)) * (1 - y / h) * (0.6 + 0.4 * Math.sin(t / 700 + i)));
    star(g, chance(i + 80) * w, y, 1.2 + chance(i + 7) * 2, 0, "#fff");
  }
  g.globalAlpha = 1;
}

/** Pale clouds far away. `down`: how far below their place they still are. */
export function farClouds(g: Paint2d, w: number, h: number, t: number, down: number, alpha: number): void {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= 0.28 * alpha;
  for (let i = 0; i < 7; i++) {
    const s = 26 + chance(i + 2) * 40;
    const span = w + s * 4;
    const x = (((chance(i + 11) * span + t * (0.005 + 0.004 * chance(i))) % span) + span) % span;
    cloud(g, x - s * 2, h * (0.42 + chance(i + 20) * 0.5) + down, s, "#ffd9f2", "#b98cff");
  }
  g.restore();
}

const PUFFS = [[-1, 0.12, 0.42], [-0.62, -0.12, 0.52], [-0.12, -0.3, 0.62], [0.42, -0.18, 0.56], [0.9, 0.08, 0.44], [0, 0.2, 0.7], [-0.5, 0.24, 0.5], [0.55, 0.24, 0.52]] as const;
/** `squash`: somebody stands on it. */
export function cloud(g: Paint2d, x: number, y: number, s: number, top = "#fff", low = "#d3bdff", squash = 0): void {
  g.save();
  g.translate(x, y);
  g.scale(1 + squash * 0.35, 1 - squash * 0.5);
  const fill = g.createLinearGradient(0, -s * 0.9, 0, s * 0.75);
  fill.addColorStop(0, top);
  fill.addColorStop(1, low);
  g.fillStyle = fill;
  g.beginPath();
  for (const [a, b, r] of PUFFS) {
    g.moveTo((a + r) * s, b * s);
    g.arc(a * s, b * s, r * s, 0, 2 * Math.PI);
  }
  g.fill();
  g.restore();
}

/** A tile as the game shows it. x, y is the middle of its top, `h` how thick it is compared to its width. */
export function tile(g: Paint2d, x: number, y: number, w: number, color: number, h = 0.16, turn = 0): void {
  const [a, b, d] = [w / 2, (w * FLAT) / 2, w * h];
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = css(color);
  g.fill(new Path2D(`M${-a} 0L0 ${-b}L${a} 0V${d}L0 ${b + d}L${-a} ${d}Z`));
  g.fillStyle = "rgba(8, 12, 28, .34)";
  g.fill(new Path2D(`M${-a} 0L0 ${b}V${b + d}L${-a} ${d}Z`));
  g.fillStyle = "rgba(8, 12, 28, .52)";
  g.fill(new Path2D(`M0 ${b}L${a} 0V${d}L0 ${b + d}Z`));
  g.strokeStyle = "rgba(8, 12, 28, .28)";
  g.lineWidth = Math.max(1, w * 0.03);
  g.stroke(new Path2D(`M${-a} 0L0 ${-b}L${a} 0L0 ${b}Z`));
  g.restore();
}

/** `d` is how large it is. Without a picture yet, a plain disc. */
export function face(g: Paint2d, picture: HTMLImageElement | null | undefined, x: number, y: number, d: number, o: { turn?: number; wide?: number; high?: number } = {}): void {
  g.save();
  g.translate(x, y);
  g.rotate(o.turn ?? 0);
  g.scale(o.wide ?? 1, o.high ?? 1);
  if (picture) g.drawImage(picture, -d / 2, -d / 2, d, d);
  else {
    g.fillStyle = "#f5b82e";
    g.beginPath();
    g.arc(0, 0, d * 0.42, 0, 2 * Math.PI);
    g.fill();
  }
  g.restore();
}

export function star(g: Paint2d, x: number, y: number, r: number, turn = 0, color = css(GOLD)): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(Math.cos(a) * (i % 2 ? r * 0.46 : r), Math.sin(a) * (i % 2 ? r * 0.46 : r));
  }
  g.closePath();
  g.fill();
  g.restore();
}

/** Three stars go around the head of somebody who fell. Called before the face for those behind it, and after it for the others. */
export function dizzy(g: Paint2d, x: number, y: number, d: number, t: number, behind: boolean, alpha: number): void {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  for (let i = 0; i < 3; i++) {
    const a = t / 420 + (i * 2 * Math.PI) / 3;
    const near = Math.sin(a);
    if (near < 0 === behind) star(g, x + Math.cos(a) * d * 0.5, y - d * 0.5 + near * d * 0.13, d * 0.105 * (1 + near * 0.2), a);
  }
  g.restore();
}

const CROWN = "M-1.15 .7L-1.4 -.65L-.62 -.05L0 -1.05L.62 -.05L1.4 -.65L1.15 .7Z";
export function crown(g: Paint2d, x: number, y: number, s: number, turn = 0): void {
  const shape = new Path2D(CROWN);
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(s, s);
  g.lineJoin = "round";
  g.strokeStyle = "#7a4b00";
  g.lineWidth = 0.22;
  g.stroke(shape);
  g.fillStyle = css(GOLD);
  g.fill(shape);
  for (const [at, y, r, color] of [[-0.62, 0.34, 0.13, "#3b82f6"], [0, 0.28, 0.17, "#e5484d"], [0.62, 0.34, 0.13, "#3b82f6"]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(at, y, r, 0, 2 * Math.PI);
    g.fill();
  }
  g.restore();
}

/** Something flat that tumbles through the air. */
function chip(g: Paint2d, x: number, y: number, s: number, color: number, turn: number, flip: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(1, Math.max(0.12, Math.abs(Math.cos(flip))));
  g.fillStyle = css(color);
  g.fillRect(-s / 2, -s / 2, s, s);
  g.fillStyle = Math.cos(flip) > 0 ? "rgba(255, 255, 255, .18)" : "rgba(8, 12, 28, .25)";
  g.fillRect(-s / 2, -s / 2, s, s * 0.45);
  g.restore();
}

/** Tiles that fall as well, and the air that rushes by. `sunk`: how far everything went past. */
export function rush(g: Paint2d, w: number, h: number, t: number, sunk: number, alpha: number): void {
  if (alpha <= 0) return;
  const span = h * 1.6;
  g.save();
  g.globalAlpha *= alpha;
  for (let i = 0; i < 18; i++) {
    const near = 0.55 + chance(i + 60) * 0.8;
    const y = ((((chance(i + 70) * span - sunk * (1.1 - near * 0.55) * 0.9) % span) + span) % span) - h * 0.3;
    chip(g, chance(i + 50) * w, y, 24 * near, CHIPS[i % 6]!, i + t / 500, t / 170 + i * 2);
  }
  g.fillStyle = "rgba(255, 255, 255, .28)";
  for (let i = 0; i < 9; i++) {
    const y = ((((chance(i + 90) * h * 1.4 - t * 1.7 * (1 + chance(i))) % (h * 1.4)) + h * 1.4) % (h * 1.4)) - h * 0.2;
    g.fillRect(chance(i + 33) * w, y, 2, 30 + chance(i) * 50);
  }
  g.restore();
}

export function confetti(g: Paint2d, w: number, h: number, t: number): void {
  if (t < 0) return;
  for (let i = 0; i < 46; i++) {
    const y = -20 + t * (0.07 + 0.07 * chance(i + 3)) - chance(i + 9) * h * 0.7;
    if (y > -20 && y < h + 20) chip(g, chance(i) * w + Math.sin(t / 500 + i) * 14, y, 5 + chance(i + 5) * 6, CHIPS[i % 7]!, t / 600 + i, t / (160 + chance(i) * 140) + i);
  }
}

/** Light that turns slowly behind whoever won. */
export function rays(g: Paint2d, x: number, y: number, r: number, t: number, alpha: number): void {
  if (alpha <= 0) return;
  const light = g.createRadialGradient(x, y, r * 0.1, x, y, r);
  light.addColorStop(0, "rgba(255, 232, 160, .5)");
  light.addColorStop(1, "rgba(255, 232, 160, 0)");
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = light;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = t / 6000 + (i * Math.PI) / 5;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a - 0.14) * r, y + Math.sin(a - 0.14) * r);
    g.lineTo(x + Math.cos(a + 0.14) * r, y + Math.sin(a + 0.14) * r);
  }
  g.fill();
  g.restore();
}

/** As much of a name as there is room for. */
export function shorten(g: Paint2d, text: string, room: number): string {
  if (g.measureText(text).width <= room) return text;
  const letters = [...text];
  while (letters.length > 1 && g.measureText(`${letters.join("")}…`).width > room) letters.pop();
  return `${letters.join("").trimEnd()}…`;
}
