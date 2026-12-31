/**
 * A small moving picture of how a game goes, so that nobody has to read it. Each game gives its scenes
 * (`hallColorCallDemo.ts`); this draws them on the page of the game, in the line, and still on its card.
 */
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { el } from "./coursesDom.js";

export type DemoScene = {
  ms: number;
  /** The moment that tells most, for where it does not move. */
  still: number;
  draw(pen: DemoPen, ms: number): void;
  /** It needs something first. Says when that is there. */
  load?(done: () => void): void;
};
type Paint2d = CanvasRenderingContext2D;

/** How far `ms` is from `a` to `b`, from 0 to 1. */
export const part = (ms: number, a: number, b: number): number => Math.min(1, Math.max(0, (ms - a) / (b - a)));
/** A little too far, and back. */
const pop = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2);

/** The viewer first, then two others that are always the same. */
const OTHERS = ["NQ07 0000 0000 0000 0000 0000 0000 0000 0003", "NQ07 0000 0000 0000 0000 0000 0000 0000 0008"];
/** Height of a tile compared to its width, as the camera of the game sees it. */
export const FLAT = 0.57;
const MAX_FPS = 30;

/** How wide a tile is, and where the middle one lies, for whoever knows that already. */
export type DemoFit = { w: number; cx: number; cy: number };
/** Draws a floor and who is on it, as the game looks. Tiles are counted from the middle. */
export class DemoPen {
  private readonly queue: Array<{ depth: number; draw: () => void }> = [];
  private readonly w: number;
  private readonly cx: number;
  private readonly cy: number;
  /** Where the task is, with the clock below it: beside the floor, as pictures are wide and low. */
  private beside: { x: number; y: number; size: number };

  constructor(readonly g: Paint2d, private readonly width: number, private readonly height: number, side: number, private readonly faces: readonly (HTMLImageElement | null)[], fit?: DemoFit) {
    const size = Math.min(44, height * 0.36);
    const pad = Math.min(14, height * 0.09);
    this.beside = { x: pad, y: pad, size };
    if (fit) {
      ({ w: this.w, cx: this.cx, cy: this.cy } = fit);
      return;
    }
    // Whoever stands at the back needs room as well, and so does the edge of the floor.
    const most = (height - 8) / (side * FLAT + 0.95);
    this.w = Math.min((width - size - pad * 3) / side, most);
    this.cx = Math.max(width / 2, size + pad * 2 + (side * this.w) / 2);
    this.cy = 4 + this.w * 0.7 + (side * this.w * FLAT) / 2;
    if (this.w > most * 0.85) return;
    // Not so wide: the floor leaves a corner free, and there is the task.
    this.w = Math.min((width - 8) / side, most);
    this.cx = Math.max(width / 2, width - 4 - (side * this.w) / 2);
    this.cy = height - 4 - this.w * 0.2 - (side * this.w * FLAT) / 2;
    this.beside = { x: pad * 0.7, y: pad * 0.7, size: Math.min(size, height * 0.27) };
  }

  /** One of the pictures of a sheet: all of it, and more of the same around it. */
  picture(sheet: HTMLImageElement, i: number): void {
    const { g, width, height } = this;
    const [w, h] = [sheet.naturalWidth / SHEET, sheet.naturalHeight / SHEET];
    const put = (k: number): void => g.drawImage(sheet, (i % SHEET) * w, Math.floor(i / SHEET) * h, w, h, (width - w * k) / 2, (height - h * k) / 2, w * k, h * k);
    const [all, full] = [Math.min(width / w, height / h), Math.max(width / w, height / h)];
    // Nearly the same shape: a little of it may be cut off.
    if (full / all < 1.3) return put(full);
    g.globalAlpha = 0.35;
    put(full);
    g.globalAlpha = 1;
    put(all);
  }

  private spot(x: number, z: number): [number, number] {
    return [this.cx + ((x - z) * this.w) / 2, this.cy + ((x + z) * this.w * FLAT) / 2];
  }

  /** `paint` draws the top of a tile that is `size` wide, seen from above, around 0,0. `down` is how far it fell, in tiles. */
  tile(x: number, z: number, color: string, size: number, paint: ((g: Paint2d) => void) | null, down = 0): void {
    if (down > 5) return;
    this.queue.push({
      depth: x + z,
      draw: () => {
        const { g, w } = this;
        const [sx, sy] = this.spot(x, z);
        const [a, b, d] = [w / 2, (w * FLAT) / 2, w * 0.16];
        g.save();
        g.globalAlpha *= Math.max(0, 1 - down / 4);
        g.translate(sx, sy + down * w * 0.8);
        g.fillStyle = color;
        g.fill(new Path2D(`M${-a} 0L0 ${b}V${b + d}L${-a} ${d}ZM0 ${b}L${a} 0V${d}L0 ${b + d}Z`));
        g.fillStyle = "rgba(8, 12, 28, .38)";
        g.fill(new Path2D(`M${-a} 0L0 ${b}V${b + d}L${-a} ${d}Z`));
        g.fillStyle = "rgba(8, 12, 28, .55)";
        g.fill(new Path2D(`M0 ${b}L${a} 0V${d}L0 ${b + d}Z`));
        g.transform(a / size, b / size, -a / size, b / size, 0, 0);
        g.fillStyle = color;
        g.fillRect(-size / 2, -size / 2, size, size);
        g.strokeStyle = "rgba(8, 12, 28, .3)";
        g.lineWidth = size * 0.04;
        g.strokeRect(-size / 2, -size / 2, size, size);
        paint?.(g);
        g.restore();
      },
    });
  }

  /** Somebody on the floor. 0 is the viewer. `over` is drawn above them. */
  face(who: number, x: number, z: number, o: { down?: number; over?: "tick" | "crown" | null; since?: number } = {}): void {
    const down = o.down ?? 0;
    if (down > 5) return;
    this.queue.push({
      depth: x + z + 0.6,
      draw: () => {
        const { g, w } = this;
        const [sx, sy] = this.spot(x, z);
        const r = w * 0.42 * Math.max(0, 1 - down / 5);
        const y = sy - w * 0.3 + down * w * 0.8;
        if (!down) {
          g.fillStyle = "rgba(8, 12, 28, .35)";
          g.beginPath();
          g.ellipse(sx, sy, w * 0.28, w * 0.14, 0, 0, 2 * Math.PI);
          g.fill();
        }
        if (who === 0 && !down) {
          g.strokeStyle = "#fff";
          g.lineWidth = Math.max(1.5, w * 0.05);
          g.beginPath();
          g.ellipse(sx, sy, w * 0.4, w * 0.4 * FLAT, 0, 0, 2 * Math.PI);
          g.stroke();
        }
        const face = this.faces[who];
        if (face) g.drawImage(face, sx - r, y - r, r * 2, r * 2);
        else {
          g.fillStyle = ["#f5b82e", "#21bca5", "#fc8702"][who % 3]!;
          g.beginPath();
          g.arc(sx, y, r * 0.85, 0, 2 * Math.PI);
          g.fill();
        }
        if (o.over) this.above(o.over, sx, y - r, pop(o.since ?? 1));
      },
    });
  }

  private above(what: "tick" | "crown", x: number, y: number, p: number): void {
    const { g, w } = this;
    g.save();
    g.translate(x, y - w * (what === "crown" ? 0.16 : 0.2));
    g.scale(p * w * 0.24, p * w * 0.24);
    if (what === "crown") {
      g.fillStyle = "#ffd367";
      g.strokeStyle = "#7a4b00";
      g.lineWidth = 0.14;
      const crown = new Path2D("M-1.2 .7L-1.4 -.7L-.6 -.1L0 -1.1L.6 -.1L1.4 -.7L1.2 .7Z");
      g.fill(crown);
      g.stroke(crown);
    } else {
      g.fillStyle = "#22c55e";
      g.beginPath();
      g.arc(0, 0, 1, 0, 2 * Math.PI);
      g.fill();
      g.strokeStyle = "#fff";
      g.lineWidth = 0.34;
      g.lineCap = g.lineJoin = "round";
      g.stroke(new Path2D("M-.45 .05L-.1 .4L.5 -.35"));
    }
    g.restore();
  }

  /** A finger on a tile. `p` goes from 0 to 1. */
  tap(x: number, z: number, p: number): void {
    if (p <= 0 || p >= 1) return;
    this.queue.push({
      depth: 99,
      draw: () => {
        const { g, w } = this;
        const [sx, sy] = this.spot(x, z);
        g.lineWidth = Math.max(1.5, w * 0.07);
        g.strokeStyle = `rgba(255, 255, 255, ${1 - p})`;
        g.beginPath();
        g.ellipse(sx, sy, w * 0.7 * p, w * 0.7 * p * FLAT, 0, 0, 2 * Math.PI);
        g.stroke();
        g.fillStyle = `rgba(255, 255, 255, ${0.75 * (1 - p)})`;
        g.beginPath();
        g.arc(sx, sy, w * (0.24 - 0.08 * Math.sin(p * Math.PI)), 0, 2 * Math.PI);
        g.fill();
      },
    });
  }

  /** What the bar of the game says: a mark that is `size` wide around 0,0, and the time that is left. */
  task(size: number, mark: (g: Paint2d) => void, p: number, left: number | null): void {
    const { g } = this;
    const { x, y, size: wide } = this.beside;
    g.save();
    g.translate(x + wide / 2, y + wide / 2);
    g.scale((pop(p) * wide) / size, (pop(p) * wide) / size);
    mark(g);
    g.restore();
    if (left === null) return;
    const h = Math.max(4, wide * 0.16);
    const bar = (width: number, color: string): void => {
      g.strokeStyle = color;
      g.lineWidth = h;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(x + h / 2, y + wide + h * 1.6);
      g.lineTo(x + h / 2 + Math.max(0, width - h), y + wide + h * 1.6);
      g.stroke();
    };
    bar(wide, "rgba(148, 163, 184, .25)");
    if (left > 0) bar(wide * left, left < 0.3 ? "#fb7185" : "#ffd367");
  }

  /** What is further back is drawn first. */
  done(): void {
    this.queue.sort((a, b) => a.depth - b.depth);
    for (const { draw } of this.queue) draw();
  }
}

/** Pictures in a row of a sheet, and rows. */
const SHEET = 4;
const SHEET_FPS = 6;
/** Pictures that were taken in the game itself (`worlds/pictures.ts`), one after the other. */
export function sheetScenes(url: string): readonly DemoScene[] {
  let sheet: HTMLImageElement | null = null;
  const waits: Array<() => void> = [];
  return [{
    ms: (SHEET * SHEET * 1000) / SHEET_FPS,
    still: 9000 / SHEET_FPS,
    draw(pen, ms) {
      if (sheet?.complete && sheet.naturalWidth) pen.picture(sheet, Math.floor((ms / 1000) * SHEET_FPS) % (SHEET * SHEET));
    },
    load(done) {
      if (!url || sheet?.complete) return done();
      waits.push(done);
      if (sheet) return;
      sheet = new Image();
      sheet.onload = () => waits.splice(0).forEach((w) => w());
      sheet.src = url;
    },
  }];
}

export type DemoOptions = {
  side: number;
  /** Whose face is in it. */
  me: string;
  /** For everybody who does not see the picture. */
  label: string;
  /** `page`: a tap goes to the next scene. `way`: on a button that says the rest. `card`: does not move. */
  as: "page" | "way" | "card";
  /** The scene to begin with. */
  first?: number;
};

export class Demo {
  readonly root: HTMLElement;
  private readonly canvas = document.createElement("canvas");
  private readonly dots: HTMLElement[] = [];
  private readonly faces: (HTMLImageElement | null)[] = [null, null, null];
  private scene = 0;
  private startedAt = -1;
  private drawnAt = -1;
  private width = 0;
  private height = 0;
  private asked = 0;
  private readonly sizes: ResizeObserver | null;

  constructor(private readonly scenes: readonly DemoScene[], private readonly o: DemoOptions) {
    if (o.as === "page") {
      this.dots = scenes.map(() => el("i"));
      const button = el("button", "cwx-demo", this.canvas, scenes.length > 1 && el("span", "cwx-demo__dots", ...this.dots));
      button.type = "button";
      button.dataset.id = "demo";
      button.addEventListener("click", () => this.go(this.scene + 1));
      this.root = button;
    } else {
      this.root = el("span", `cwx-demo cwx-demo--${o.as}`, this.canvas);
      this.root.setAttribute("aria-hidden", "true");
    }
    this.root.setAttribute("aria-label", o.label);
    this.sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(([e]) => {
      this.width = e?.contentRect.width ?? 0;
      this.height = e?.contentRect.height ?? 0;
      this.play();
    });
    this.sizes?.observe(this.canvas);
    [o.me, ...OTHERS].forEach((address, i) => {
      void identiconDataUrl(address).then((url) => {
        if (!url) return;
        const face = new Image();
        face.onload = () => {
          this.faces[i] = face;
          this.play();
        };
        face.src = url;
      }, () => {});
    });
    for (const s of scenes) s.load?.(() => this.play());
    this.go(o.first ?? 0);
  }

  /** Goes on from where it was. It stops by itself when it is no longer on the page. */
  play(): void {
    this.asked ||= requestAnimationFrame(this.frame);
  }

  dispose(): void {
    this.sizes?.disconnect();
    cancelAnimationFrame(this.asked);
    this.asked = 0;
  }

  private go(scene: number): void {
    this.scene = scene % this.scenes.length;
    this.startedAt = this.drawnAt = -1;
    this.dots.forEach((d, i) => d.classList.toggle("is-on", i === this.scene));
    this.play();
  }

  private readonly frame = (now: number): void => {
    this.asked = 0;
    if (!this.root.isConnected || !this.width) return;
    const moves = this.o.as !== "card" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (moves) this.play();
    if (moves && now - this.drawnAt < 900 / MAX_FPS) return;
    if (this.startedAt < 0) this.startedAt = now;
    this.drawnAt = now;
    const scene = this.scenes[this.scene]!;
    const ms = moves ? now - this.startedAt : scene.still;
    if (moves && ms >= scene.ms) return this.go(this.scene + 1);
    this.draw(scene, ms);
  };

  private draw(scene: DemoScene, ms: number): void {
    const { canvas, width, height } = this;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const g = canvas.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, height);
    const pen = new DemoPen(g, width, height, this.o.side, this.faces);
    scene.draw(pen, ms);
    pen.done();
  }
}
