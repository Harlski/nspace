/**
 * Between the banner of a game and the game: what is seen through the hexagon until the game is there.
 * The picture of the banner has become blocks, the rings of the splash go on through them, and the player is
 * still the one who jumped: they come from where they went in, and fall onto the floor of the game.
 */
import { el } from "./panel.js";
import type { Point } from "./hexWindow.js";

/** The picture that was on the banner, as it was then. */
export type Seen = { image: CanvasImageSource; x: number; y: number; width: number; height: number };
export type PassageOptions = {
  title: string;
  /** The face of the player. */
  face: Promise<string>;
  seen: Seen | null;
  /** Where they went in. Null: nobody saw that, such as after a reload. */
  from: (() => Point) | null;
  calm: boolean;
};
/** Where somebody stands in the window, and how large they are there. */
export type Spot = Point & { size: number };

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const easeOut = (k: number): number => 1 - (1 - k) ** 3;

/** As in `gameWorld.css`. */
const FACE_PX = 160;
const ARRIVE_MS = 520;
/** They fall for so long. */
export const FALL_MS = 460;
/** Whoever waits longer than usual reads where they are going. */
const TITLE_MS = 900;
const COLS = 24;
const ROWS = 32;
const NIGHT = [20, 24, 58] as const;

type Rgb = readonly [number, number, number];
const css = ([r, g, b]: Rgb, light: number): string => {
  const c = (v: number): number => Math.round(Math.max(0, Math.min(255, v * light)));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
};

export class Passage {
  readonly el = el("div", "game-world__passage");
  private readonly canvas = document.createElement("canvas");
  private readonly face = el("img", "game-world__you");
  private readonly name = el("p", "game-world__where");
  private raf = 0;
  private begun = 0;
  private width = 0;
  private height = 0;
  private colors: Rgb[] | null = null;
  private from: Point = { x: 0, y: 0 };
  private fall: { at: number; from: Spot; to: (() => Spot | null | undefined) | null; done: () => void } | null = null;
  private spot: Spot = { x: 0, y: 0, size: 1 };

  constructor(private readonly o: PassageOptions) {
    this.el.setAttribute("aria-hidden", "true");
    this.face.alt = "";
    this.face.draggable = false;
    void o.face.then((url) => (this.face.src = url), () => {});
    this.name.textContent = o.title;
    this.el.append(this.canvas, this.name, this.face);
    this.colors = this.sample();
  }

  /** The hexagon opens now. */
  start(): void {
    if (this.begun) return;
    this.begun = performance.now();
    this.measure();
    this.from = this.o.from?.() ?? { x: this.width / 2, y: this.height * 0.46 };
    this.frame();
  }

  /** The game is there. They fall onto their place in it, which can still move. Null: into the depth of it. */
  land(to: (() => Spot | null | undefined) | null, done: () => void): void {
    if (this.fall) return;
    if (!this.begun) this.start();
    this.fall = { at: performance.now(), from: { ...this.spot }, to, done };
    this.el.classList.add("is-landing");
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
  }

  private measure(): void {
    const width = this.el.clientWidth;
    const height = this.el.clientHeight;
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    // Matte blocks do not need every pixel of a sharp screen.
    const sharp = Math.min(1.5, devicePixelRatio || 1);
    this.canvas.width = Math.round(width * sharp);
    this.canvas.height = Math.round(height * sharp);
    this.canvas.getContext("2d")?.setTransform(sharp, 0, 0, sharp, 0, 0);
  }

  /** The colors of the picture, coarse as blocks. */
  private sample(): Rgb[] | null {
    const s = this.o.seen;
    if (!s) return null;
    try {
      const small = document.createElement("canvas");
      small.width = COLS;
      small.height = ROWS;
      const g = small.getContext("2d", { willReadFrequently: true })!;
      g.imageSmoothingQuality = "high";
      g.drawImage(s.image, s.x, s.y, s.width, s.height, 0, 0, COLS, ROWS);
      const { data } = g.getImageData(0, 0, COLS, ROWS);
      return Array.from({ length: COLS * ROWS }, (_, i) => [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!] as const);
    } catch {
      return null;
    }
  }

  private colorAt(x: number, y: number): Rgb {
    if (!this.colors) return NIGHT;
    const i = Math.floor(clamp01(x) * (COLS - 1) + 0.5);
    const j = Math.floor(clamp01(y) * (ROWS - 1) + 0.5);
    return this.colors[j * COLS + i]!;
  }

  private readonly frame = (): void => {
    this.raf = requestAnimationFrame(this.frame);
    this.measure();
    const now = performance.now();
    const ms = now - this.begun;
    const g = this.canvas.getContext("2d");
    if (g) this.blocks(g, ms);
    this.name.classList.toggle("is-on", ms > TITLE_MS && !this.fall);
    this.you(now, ms);
  };

  /** Large in the middle of the way, and as large as in the room at both ends of it. */
  private you(now: number, ms: number): void {
    const middle = { x: this.width / 2, y: this.height * 0.46, size: Math.min(150, Math.max(84, Math.min(this.width, this.height) * 0.24)) };
    const f = this.fall;
    let turn = 0;
    if (f) {
      const k = clamp01((now - f.at) / FALL_MS);
      const to = f.to?.() ?? { ...middle, size: middle.size * 0.2 };
      if (!f.to) this.face.style.opacity = String(1 - k ** 2);
      const e = k * k * (3 - 2 * k);
      this.spot = {
        x: lerp(f.from.x, to.x, e),
        // Up a little first, and then down, faster and faster.
        y: lerp(f.from.y, to.y, k * k) - Math.sin(Math.PI * k) * this.height * 0.05,
        size: lerp(f.from.size, to.size, easeOut(k)),
      };
      turn = this.o.calm ? 0 : 360 * e;
      if (k >= 1) {
        this.destroy();
        if (!f.to) this.el.classList.add("is-over");
        f.done();
      }
    } else {
      const k = easeOut(clamp01(ms / ARRIVE_MS));
      const bob = this.o.calm ? 0 : Math.sin(Math.max(0, ms - ARRIVE_MS) / 300) * 7;
      this.spot = { x: lerp(this.from.x, middle.x, k), y: lerp(this.from.y, middle.y, k) + bob, size: lerp(middle.size * 0.45, middle.size, k) };
      turn = this.o.calm ? 0 : -360 * (1 - k);
    }
    const { x, y, size } = this.spot;
    this.face.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${size / FACE_PX}) rotate(${turn}deg)`;
  }

  private blocks(g: CanvasRenderingContext2D, ms: number): void {
    const { width, height, from } = this;
    const w = Math.max(24, Math.min(width, height) / 13);
    const h = w / 2;
    const tall = w * 0.62;
    const s = ms / 1000;
    const mid = { x: width / 2, y: height * 0.55 };
    g.fillStyle = "#0b0d22";
    g.fillRect(0, 0, width, height);
    const rows = Math.ceil((height + 4 * tall) / h);
    const cols = Math.ceil(width / (2 * w)) + 1;
    for (let r = -1; r <= rows; r++) {
      for (let c = -1; c <= cols; c++) {
        const x = c * 2 * w + (r & 1 ? w : 0);
        const y = r * h;
        // Rings from where they went in, and after that quiet ones from below them.
        const d0 = Math.hypot(x - from.x, (y - from.y) * 2) / w;
        const d1 = Math.hypot(x - mid.x, (y - mid.y) * 2) / w;
        const first = this.o.calm ? 0 : Math.sin(d0 * 0.9 - s * 13) * Math.exp(-s * 2.4) * Math.exp(-d0 * 0.04) * clamp01(s * 16 - d0 + 1);
        const later = this.o.calm ? 0 : Math.sin(d1 * 0.62 - s * 5) * 0.34 * clamp01((s - 0.35) * 2) * Math.exp(-d1 * 0.03);
        const up = first + later;
        const top = y - up * tall;
        const color = this.colorAt(x / width, y / height);
        const light = 0.94 + up * 0.2;
        const deep = tall * 2.4;
        g.fillStyle = css(color, light * 0.58);
        g.beginPath();
        g.moveTo(x - w, top);
        g.lineTo(x, top + h);
        g.lineTo(x, top + h + deep);
        g.lineTo(x - w, top + deep);
        g.fill();
        g.fillStyle = css(color, light * 0.76);
        g.beginPath();
        g.moveTo(x + w, top);
        g.lineTo(x, top + h);
        g.lineTo(x, top + h + deep);
        g.lineTo(x + w, top + deep);
        g.fill();
        g.fillStyle = css(color, light);
        g.beginPath();
        g.moveTo(x, top - h);
        g.lineTo(x + w, top);
        g.lineTo(x, top + h);
        g.lineTo(x - w, top);
        g.fill();
      }
    }
  }
}
