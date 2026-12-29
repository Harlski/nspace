/**
 * The golden hexagon that opens into the world of a game, and closes again over the room.
 * On the way in it grows from a point of the room until nothing of the room is left. On the way out the
 * world draws back into it, and it flies to where it came from.
 */
export type Point = { x: number; y: number };

const SVG = "http://www.w3.org/2000/svg";
/** Half the height for each half of the width. */
const TALL = 0.875;
const CORNER = 0.17;
/** The hexagon stands in the room for this long before it opens. */
export const POP_MS = 150;
export const GROW_MS = 520;
/** Drawing back: long enough to see it, and the first answer to somebody who wants to go. */
export const BACK_MS = 260;
export const FLY_MS = 460;
export const GONE_MS = 150;

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const easeIn = (k: number): number => k * k * k;
const easeOut = (k: number): number => 1 - (1 - k) ** 3;
const easeBoth = (k: number): number => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
/** A little further than it has to, and back. */
const easeBack = (k: number): number => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

/** As path data. `r` is half of its width; the corners are round. */
export function hexPath({ x, y }: Point, r: number): string {
  const h = r * TALL;
  const corners: [number, number][] = [[-r / 2, -h], [r / 2, -h], [r, 0], [r / 2, h], [-r / 2, h], [-r, 0]];
  const at = (from: [number, number], to: [number, number]): string => {
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const k = (r * CORNER) / far;
    return `${(x + from[0] + (to[0] - from[0]) * k).toFixed(1)} ${(y + from[1] + (to[1] - from[1]) * k).toFixed(1)}`;
  };
  return `${corners
    .map((c, i) => {
      const before = corners[(i + 5) % 6]!;
      const after = corners[(i + 1) % 6]!;
      return `${i ? "L" : "M"}${at(c, before)}Q${(x + c[0]).toFixed(1)} ${(y + c[1]).toFixed(1)} ${at(c, after)}`;
    })
    .join("")}Z`;
}

/** So large that the whole window lies inside of it, its round corners too. */
export function coverRadius({ x, y }: Point, width: number, height: number): number {
  const dx = Math.max(x, width - x);
  const dy = Math.max(y, height - y);
  return Math.max(dy / TALL, dx + (dy * 0.5) / TALL) * 1.06;
}

/** Everything is drawn once in this size, and then only made larger, smaller and moved: nothing is painted while it moves. */
const heldRadius = (width: number, height: number): number => Math.max(1, Math.min(width * 0.4, height * 0.42));

/** How the hexagon stands at one moment. `open`: the world can be seen through it. */
type Pose = { at: Point; r: number; gold: number; rim: number; open: boolean };

/** One hexagon as a picture of its own. `r` is what it is drawn with. */
class HexPicture {
  readonly el = document.createElementNS(SVG, "svg");
  private readonly path = document.createElementNS(SVG, "path");
  private r = 1;

  constructor(fill: string, defs = "") {
    this.el.setAttribute("class", "game-world__hex");
    this.el.setAttribute("aria-hidden", "true");
    this.el.innerHTML = defs;
    this.path.setAttribute("fill", fill);
    this.el.append(this.path);
  }

  drawnWith(r: number): void {
    if (this.r === r) return;
    this.r = r;
    this.el.setAttribute("width", String(2 * r));
    this.el.setAttribute("height", String(2 * r * TALL));
    this.path.setAttribute("d", hexPath({ x: r, y: r * TALL }, r));
  }

  /** Unseen it stands there as large as it is drawn, see {@link HexWindow.settle}. */
  show({ x, y }: Point, r: number, opacity: number): void {
    this.el.style.transform = `translate(${x - this.r}px,${y - this.r * TALL}px) scale(${opacity > 0 ? r / this.r : 1})`;
    this.el.style.opacity = String(clamp01(opacity));
  }
}

export class HexWindow {
  /** From the back to the front: the rim, what is seen through it, and the gold. */
  readonly parts: readonly Element[];
  private readonly cut = document.createElement("div");
  private readonly glow = new HexPicture("#f6ae2d");
  private readonly ring = new HexPicture("#f6ae2d");
  private readonly gold = new HexPicture(
    "url(#game-world-gold)",
    `<defs><radialGradient id="game-world-gold" cx=".75" cy=".9" r=".95"><stop offset="0" stop-color="#ec991c"/><stop offset="1" stop-color="#e9b213"/></radialGradient></defs>`
  );
  private raf = 0;
  private at: Point = { x: 0, y: 0 };
  private r = 0;
  /** What the hexagon is drawn with. 0: the world is not cut, and covers all of the window. */
  private drawn = 0;
  private line = 0;
  /** It is cut to the whole window for a moment, see {@link settle}. */
  private whole = false;

  /** `view` is what is seen through it. */
  constructor(
    private readonly view: HTMLElement,
    private readonly size: () => { width: number; height: number },
    private readonly calm: boolean
  ) {
    this.cut.className = "game-world__cut";
    this.cut.append(view);
    this.parts = [this.glow.el, this.ring.el, this.cut, this.gold.el];
  }

  /** So large that something of it can be seen in any window, and small enough for the room around it. */
  private small(): number {
    const { width, height } = this.size();
    return Math.max(34, Math.min(76, Math.min(width, height) * 0.1));
  }

  /** The world is seen through the hexagon from now on, or not at all. */
  private begin(): void {
    const { width, height } = this.size();
    this.drawn = heldRadius(width, height);
    this.line = Math.max(5, Math.min(14, Math.min(width, height) * 0.015));
    this.shape();
    this.cut.style.visibility = "";
    this.cut.classList.add("is-cut");
    this.glow.drawnWith(this.drawn);
    this.ring.drawnWith(this.drawn);
    this.gold.drawnWith(this.small());
  }

  private shape(): void {
    this.cut.style.clipPath = `path("${hexPath({ x: 0, y: 0 }, this.drawn)}")`;
    this.whole = false;
  }

  private draw({ at, r, gold, rim, open }: Pose): void {
    if (this.whole) this.shape();
    this.at = at;
    this.r = r;
    // The rim lies half inside and half outside. It is as wide in a large hexagon as in a small one.
    this.glow.show(at, r + this.line * 1.5, open ? rim * 0.28 : 0);
    this.ring.show(at, r + this.line / 2, open ? rim : 0);
    this.gold.show(at, r, gold);
    const s = Math.max(1, r - this.line / 2) / this.drawn;
    this.cut.style.transform = `translate(${at.x}px,${at.y}px) scale(${s})`;
    this.cut.style.opacity = open ? "1" : "0";
    // The world itself stays where it is, and as large as it is.
    this.view.style.transform = `scale(${1 / s}) translate(${-at.x}px,${-at.y}px)`;
  }

  /**
   * The browser draws the rim and the shape of the cut in the size that they have at first, and keeps that.
   * On the way back that would be three times the window. So they are there for one frame before they move,
   * as large as they are drawn, while the world still covers all of the window.
   */
  private settle(): void {
    const { width, height } = this.size();
    const { at, r } = this;
    this.draw({ at: { x: width / 2, y: height / 2 }, r: this.drawn, gold: 0, rim: 0.01, open: true });
    this.cut.style.clipPath = `path("M0 0H${width}V${height}H0Z")`;
    this.cut.style.transform = this.view.style.transform = "scale(1)";
    this.whole = true;
    [this.at, this.r] = [at, r];
  }

  /** `step` gets the time since now, and says whether it goes on. The first one is at once, or in the next frame but one. */
  private run(step: (ms: number) => boolean, waits = false): void {
    cancelAnimationFrame(this.raf);
    const start = performance.now();
    const frame = (): void => {
      if (step(performance.now() - start)) this.raf = requestAnimationFrame(frame);
    };
    if (waits) this.raf = requestAnimationFrame(() => (this.raf = requestAnimationFrame(frame)));
    else frame();
  }

  /** Nothing of the world can be seen yet. */
  shut(): void {
    cancelAnimationFrame(this.raf);
    if (this.calm) return void (this.view.style.opacity = "0");
    this.begin();
    this.draw({ at: { x: 0, y: 0 }, r: 0, gold: 0, rim: 0, open: false });
    this.cut.style.visibility = "hidden";
  }

  /** The world covers all of the window. */
  full(): void {
    cancelAnimationFrame(this.raf);
    this.drawn = 0;
    this.cut.classList.remove("is-cut");
    for (const el of [...this.parts, this.view]) el.removeAttribute("style");
  }

  /** Grows from here. It covers the window after {@link POP_MS} and {@link GROW_MS}. */
  open(at: Point): void {
    if (this.calm) return this.fade(0, 1, POP_MS + GROW_MS);
    const small = this.small();
    const { width, height } = this.size();
    const most = coverRadius(at, width, height);
    // A moment before it is seen, so that the browser has it ready.
    this.cut.style.visibility = "";
    this.run((ms) => {
      const k = clamp01((ms - POP_MS) / GROW_MS);
      this.draw(
        ms < POP_MS
          ? { at, r: small * easeBack(ms / POP_MS), gold: 1, rim: 0, open: false }
          : { at, r: lerp(small, most, easeIn(k) * 0.6 + k * k * 0.4), gold: 1 - k * 3.2, rim: 1 - easeIn(k), open: true }
      );
      return k < 1;
    });
  }

  /** Draws back a little, and stays there until {@link flyTo}. */
  drawBack(): void {
    if (this.calm) return;
    const { width, height } = this.size();
    const middle = { x: width / 2, y: height / 2 };
    const cut = this.drawn > 0 && this.r > 0;
    if (!cut) [this.at, this.r] = [middle, coverRadius(middle, width, height)];
    const { at: from, r } = this;
    const held = heldRadius(width, height);
    this.begin();
    if (!cut) this.settle();
    this.run((ms) => {
      const k = easeOut(clamp01(ms / BACK_MS));
      // It breathes while the room is on its way.
      const breath = ms > BACK_MS ? 1 + Math.sin((ms - BACK_MS) / 180) * 0.012 : 1;
      this.draw({ at: { x: lerp(from.x, middle.x, k), y: lerp(from.y, middle.y, k) }, r: lerp(r, held, k) * breath, gold: 0, rim: 1, open: true });
      return true;
    }, !cut);
  }

  /** Becomes a golden hexagon on the way to `to`, and is gone after {@link FLY_MS} and {@link GONE_MS}. */
  flyTo(to: () => Point): void {
    if (this.calm) return this.fade(1, 0, FLY_MS);
    const from = this.at;
    const r = this.r;
    const small = this.small();
    let goal = to();
    this.run((ms) => {
      const k = clamp01(ms / FLY_MS);
      const e = easeBoth(k);
      // The room can still move under it. Once it is there, it stays.
      if (k < 1) goal = to();
      const at = { x: lerp(from.x, goal.x, e), y: lerp(from.y, goal.y, e) };
      if (k < 1) {
        this.draw({ at, r: lerp(r, small, e), gold: easeIn(clamp01(k * 1.6 - 0.6)), rim: 1, open: true });
        return true;
      }
      const out = clamp01((ms - FLY_MS) / GONE_MS);
      this.draw({ at, r: small * (1 + 0.5 * easeOut(out)), gold: 1 - out, rim: 0, open: false });
      return out < 1;
    });
  }

  private fade(from: number, to: number, ms: number): void {
    this.run((now) => {
      const k = clamp01(now / ms);
      this.view.style.opacity = String(lerp(from, to, k));
      return k < 1;
    });
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
  }
}
