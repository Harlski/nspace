/**
 * The games as small posters, and in the middle of each of them is whoever looks: with their own face, and with arms
 * and legs as in Big Bounce, in the middle of what the game is about. Drawn once, in two layers, and the one in
 * front moves a little (`firstGame.css`). The moving pictures of the games themselves are on the large tile.
 */
import { el } from "../connected/coursesDom.js";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { drawHat, wears } from "./hats.js";
import type { FirstGameId } from "./table.js";

const WIDE = 320;
const HIGH = 240;
/** Sharp on every screen, and still small. */
const SCALE = 1.5;
const INK = "#232a47";

type Pen = CanvasRenderingContext2D;
type Point = readonly [number, number];
/** A limb: over `bend` to `end`, from the middle of the body, in its own size. */
type Limb = readonly [bend: Point, end: Point];
type Pose = { x: number; y: number; r: number; /** Degrees. */ turn?: number; arms: readonly [Limb, Limb]; legs: readonly [Limb, Limb] };
type Poster = { back: (g: Pen) => void; pose: Pose; /** In their hands, or before them. */ front?: (g: Pen) => void };

/* ---------------- what the posters are made of ---------------- */

function air(g: Pen, top: string, low: string): void {
  const c = g.createLinearGradient(0, 0, 0, HIGH);
  c.addColorStop(0, top);
  c.addColorStop(1, low);
  g.fillStyle = c;
  g.fillRect(0, 0, WIDE, HIGH);
}
function shape(g: Pen, color: string, ...points: Point[]): void {
  g.fillStyle = color;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
  g.fill();
}
function round(g: Pen, color: string, x: number, y: number, rx: number, ry = rx, turn = 0): void {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, 2 * Math.PI);
  g.fill();
}
/** Light from behind, in rays. */
function rays(g: Pen, x: number, y: number, color: string, n = 9, from = 0.15): void {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * 2 * Math.PI;
    shape(g, color, [x, y], [x + Math.cos(a) * 420, y + Math.sin(a) * 420], [x + Math.cos(a + 0.3) * 420, y + Math.sin(a + 0.3) * 420]);
  }
}
function fir(g: Pen, x: number, y: number, s: number): void {
  for (const [up, w] of [[0, 1], [0.55, 0.78], [1.05, 0.54]] as const) {
    shape(g, "#1f8f6c", [x - 20 * w * s, y - up * 26 * s], [x + 20 * w * s, y - up * 26 * s], [x, y - (up + 1.1) * 26 * s]);
    shape(g, "#fff", [x - 8 * w * s, y - (up + 0.66) * 26 * s], [x + 8 * w * s, y - (up + 0.66) * 26 * s], [x, y - (up + 1.12) * 26 * s]);
  }
}
function gem(g: Pen, x: number, y: number, s: number, color: string, light: string): void {
  shape(g, color, [x - s, y - s * 0.25], [x - s * 0.55, y - s * 0.8], [x + s * 0.55, y - s * 0.8], [x + s, y - s * 0.25], [x, y + s]);
  shape(g, light, [x - s * 0.4, y - s * 0.25], [x - s * 0.2, y - s * 0.8], [x + s * 0.3, y - s * 0.8], [x + s * 0.4, y - s * 0.25], [x, y + s]);
  shape(g, "rgba(255,255,255,.65)", [x - s, y - s * 0.25], [x - s * 0.55, y - s * 0.8], [x - s * 0.2, y - s * 0.8], [x - s * 0.4, y - s * 0.25]);
}
function star(g: Pen, x: number, y: number, r: number, turn = 0): void {
  for (const [k, color] of [[1.24, "#fff"], [1, "#ffc21a"], [0.62, "#ffe678"]] as const)
    shape(g, color, ...Array.from({ length: 10 }, (_, i): Point => {
      const a = turn + (i * Math.PI) / 5;
      const far = r * k * (i % 2 ? 0.52 : 1);
      return [x + Math.sin(a) * far, y - Math.cos(a) * far];
    }));
}
/** In the air, with all its legs out. */
function crab(g: Pen, x: number, y: number, r: number, turn: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.lineCap = "round";
  g.strokeStyle = "#c93a26";
  g.lineWidth = r * 0.17;
  for (const s of [-1, 1]) {
    for (const [bx, by, ex, ey] of [[1.25, 0.25, 1.5, 0.75], [1.05, 0.6, 1.15, 1.15], [0.7, 0.75, 0.65, 1.3], [1.25, -0.35, 1.35, -0.85]] as const) {
      g.beginPath();
      g.moveTo(s * 0.7 * r, 0.1 * r);
      g.quadraticCurveTo(s * bx * r, by * r, s * ex * r, ey * r);
      g.stroke();
    }
    round(g, "#ff5a3c", s * 1.4 * r, -1.05 * r, r * 0.42, r * 0.36, s * 0.5);
    shape(g, "#c93a26", [s * 1.4 * r, -1.05 * r], [s * 1.2 * r, -1.5 * r], [s * 1.62 * r, -1.46 * r]);
  }
  round(g, "#ff5a3c", 0, 0, r, r * 0.74);
  round(g, "#ff8a6a", 0, -r * 0.28, r * 0.62, r * 0.24);
  for (const s of [-1, 1]) {
    round(g, "#fff", s * r * 0.36, -r * 0.62, r * 0.29);
    round(g, INK, s * r * 0.36, -r * 0.6, r * 0.13);
  }
  round(g, "#8c1f12", 0, r * 0.2, r * 0.22, r * 0.25);
  g.restore();
}
function splat(g: Pen, color: string, x: number, y: number, s: number, seed: number): void {
  round(g, color, x, y, s, s * 0.72);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 2 * Math.PI + seed;
    const far = s * (1.05 + 0.5 * Math.abs(Math.sin(i * 2.7 + seed)));
    round(g, color, x + Math.cos(a) * far, y + Math.sin(a) * far * 0.7, s * (0.14 + 0.16 * Math.abs(Math.cos(i * 1.9 + seed))));
  }
}
function beam(g: Pen, [x0, y0]: Point, [x1, y1]: Point, wide: number, glow: string): void {
  g.lineCap = "butt";
  for (const [k, color] of [[2.1, glow], [1.3, "#ffe36e"], [0.62, "#fff"]] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide * k;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
}
/** One of many who all look alike. */
function walker(g: Pen, x: number, y: number, r: number, color: string): void {
  g.lineCap = "round";
  g.strokeStyle = INK;
  g.lineWidth = r * 0.2;
  for (const [a, b, c, d] of [[-0.3, 0.7, -0.5, 1.4], [0.3, 0.7, 0.35, 1.4], [-0.8, 0, -1.2, 0.5], [0.8, 0, 1.2, 0.5]] as const) {
    g.beginPath();
    g.moveTo(x + a * r, y + b * r);
    g.lineTo(x + c * r, y + d * r);
    g.stroke();
  }
  hexagon(g, x, y, r);
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = "#fff";
  g.lineWidth = r * 0.09;
  g.stroke();
  for (const s of [-1, 1]) round(g, INK, x + s * r * 0.3, y - r * 0.1, r * 0.11, r * 0.15);
  g.strokeStyle = INK;
  g.lineWidth = r * 0.08;
  g.beginPath();
  g.moveTo(x - r * 0.22, y + r * 0.34);
  g.lineTo(x + r * 0.22, y + r * 0.34);
  g.stroke();
}
function hexagon(g: Pen, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r);
  g.closePath();
}

function somebody(g: Pen, face: CanvasImageSource, { x, y, r, turn = 0, arms, legs }: Pose): void {
  g.save();
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.lineCap = "round";
  const limb = ([x0, y0]: Point, [bend, end]: Limb, wide: number): void => {
    g.strokeStyle = INK;
    g.lineWidth = r * wide;
    g.beginPath();
    g.moveTo(x0 * r, y0 * r);
    g.quadraticCurveTo(bend[0] * r, bend[1] * r, end[0] * r, end[1] * r);
    g.stroke();
  };
  for (const [i, s] of [-1, 1].entries()) {
    limb([s * 0.72, 0.1], arms[i]!, 0.19);
    limb([s * 0.32, 0.68], legs[i]!, 0.22);
  }
  g.strokeStyle = INK;
  for (const [i, s] of [-1, 1].entries()) {
    const [hx, hy] = arms[i]![1];
    const [fx, fy] = legs[i]![1];
    g.lineWidth = r * 0.08;
    round(g, "#fff", hx * r, hy * r, r * 0.21);
    g.stroke();
    round(g, "#ffc21a", (fx + s * 0.09) * r, fy * r, r * 0.3, r * 0.19);
    g.stroke();
  }
  hexagon(g, 0, 0, r * 1.06);
  g.fillStyle = "#fff";
  g.fill();
  g.drawImage(face, -r, -r, 2 * r, 2 * r);
  const hat = wears();
  if (hat) drawHat(g, hat, r);
  g.restore();
}

/* ---------------- one for each game ---------------- */

const UP: Limb = [[-1.35, -0.3], [-1.25, -1.05]];
const mirror = ([[a, b], [c, d]]: Limb): Limb => [[-a, b], [-c, d]];

const POSTERS: Partial<Record<FirstGameId, Poster>> = {
  /** On the belly over the ice. */
  slide: {
    back(g) {
      air(g, "#9be9ff", "#dff8ff");
      round(g, "#fff", 60, 118, 120, 42);
      round(g, "#f2fbff", 250, 122, 140, 50);
      for (const [x, y, s] of [[34, 92, 1.5], [82, 84, 1.05], [268, 86, 1.6], [306, 96, 1.2]] as const) fir(g, x, y, s);
      shape(g, "#4cc4ea", [0, 112], [WIDE, 98], [WIDE, HIGH], [0, HIGH]);
      for (let i = 0; i < 5; i++) shape(g, "#6fd6f4", [i * 90 - 40, 110], [i * 90 + 5, 108], [i * 130 - 80, HIGH], [i * 130 - 160, HIGH]);
      g.lineCap = "round";
      g.strokeStyle = "rgba(255,255,255,.9)";
      for (const [x, y, l, w] of [[2, 124, 66, 7], [-4, 148, 52, 5], [14, 170, 60, 7], [4, 100, 40, 5]] as const) {
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + l, y - 3);
        g.stroke();
      }
      round(g, "rgba(14,70,110,.28)", 170, 186, 96, 13);
    },
    pose: { x: 172, y: 124, r: 50, turn: 78, arms: [[[-1.2, -0.8], [-0.62, -1.62]], [[1.2, -0.8], [0.5, -1.7]]], legs: [[[-0.5, 1.2], [-0.72, 1.65]], [[0.5, 1.3], [0.3, 1.75]]] },
    front(g) {
      for (const [x, y, r] of [[262, 172, 13], [282, 156, 9], [244, 182, 10], [296, 178, 11], [274, 188, 9], [304, 150, 5]] as const) round(g, "#fff", x, y, r);
    },
  },
  /** On one leg, and nearly there. */
  skid: {
    back(g) {
      air(g, "#1f1b63", "#5a4fd0");
      for (const [x, y] of [[24, 30], [70, 62], [126, 22], [186, 50], [300, 88], [16, 96], [150, 84]] as const) round(g, "rgba(255,255,255,.75)", x, y, 2);
      shape(g, "#7fa8ff", [0, 150], [WIDE, 126], [WIDE, HIGH], [0, HIGH]);
      for (let i = 0; i < 5; i++) shape(g, "#93b8ff", [i * 92 - 30, 148 - i * 5], [i * 92 + 14, 145 - i * 5], [i * 128 - 84, HIGH], [i * 128 - 160, HIGH]);
      for (let i = 0; i < 9; i++) {
        round(g, "#dfe4ff", 8 + i * 39, 152 - i * 3.1, 25, 20);
        round(g, ["#ff6f91", "#ffc21a", "#5fd7ff"][i % 3]!, 8 + i * 39, 146 - i * 3.1, 5);
      }
      round(g, "rgba(255,214,90,.28)", 252, 76, 72);
      round(g, "rgba(255,226,130,.4)", 252, 76, 52);
      // The way they came, with the corner in it.
      g.lineCap = g.lineJoin = "round";
      g.strokeStyle = "#fff";
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(-10, 176);
      g.lineTo(34, 216);
      g.lineTo(150, 202);
      g.stroke();
    },
    pose: { x: 140, y: 112, r: 46, turn: 20, arms: [[[-1.35, 0.1], [-1.5, 0.55]], [[1.2, -0.5], [1.55, -0.95]]], legs: [[[-0.9, 1], [-1.5, 1.25]], [[0.5, 1.2], [0.62, 1.66]]] },
    front(g) {
      star(g, 252, 74, 42, 0.2);
      for (const [x, y, r] of [[176, 206, 9], [192, 196, 6], [166, 216, 7], [206, 210, 5]] as const) round(g, "#fff", x, y, r);
    },
  },
  /** Dry on the raft, and whoever was on it is not. */
  overboard: {
    back(g) {
      air(g, "#ffe08c", "#ffb27a");
      round(g, "#fff3bf", 66, 60, 34);
      // It comes from behind, and turns over at the top.
      shape(g, "#1579c9", [150, 118], [214, 74], [284, 34], [WIDE, 24], [WIDE, HIGH], [0, HIGH], [0, 150], [70, 142]);
      shape(g, "#2f9ae6", [0, 176], [96, 158], [190, 118], [264, 72], [WIDE, 56], [WIDE, HIGH], [0, HIGH]);
      for (const [x, y, r] of [[318, 28, 22], [290, 32, 18], [264, 46, 17], [238, 62, 15], [214, 78, 13], [192, 94, 11], [172, 108, 10], [152, 120, 8]] as const) round(g, "#fff", x, y, r);
      g.strokeStyle = "rgba(255,255,255,.5)";
      g.lineCap = "round";
      g.lineWidth = 5;
      for (const [x, y, l] of [[18, 186, 46], [6, 222, 36], [262, 176, 44], [282, 214, 30]] as const) {
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + l / 2, y - 8, x + l, y);
        g.stroke();
      }
      g.save();
      g.translate(128, 200);
      g.rotate(-0.09);
      round(g, "rgba(10,60,110,.35)", 0, 24, 92, 12);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i & 1 ? "#a9683a" : "#c17d48";
        g.beginPath();
        g.roundRect(-80, -12 + i * 9, 160, 11, 5);
        g.fill();
      }
      g.fillStyle = "#ffe9c4";
      for (const x of [-56, 46]) g.fillRect(x, -13, 9, 38);
      g.restore();
    },
    pose: { x: 122, y: 112, r: 45, turn: -9, arms: [UP, [[1.3, 0], [1.62, -0.35]]], legs: [[[-0.7, 1.1], [-0.72, 1.62]], [[0.7, 1.1], [0.62, 1.66]]] },
    front(g) {
      crab(g, 252, 128, 29, 0.55);
      for (const [x, y, r] of [[214, 182, 8], [232, 196, 11], [256, 190, 7], [276, 200, 9], [200, 196, 6]] as const) round(g, "#fff", x, y, r);
    },
  },
  /** Right between two strikes. */
  crossfire: {
    back(g) {
      air(g, "#ff3f86", "#6b22d6");
      rays(g, 160, 104, "rgba(255,255,255,.1)");
      beam(g, [-20, 210], [130, -30], 24, "rgba(255,120,220,.65)");
      beam(g, [200, 270], [346, 30], 24, "rgba(255,120,220,.65)");
      for (const [x, y, s] of [[40, 60, 9], [292, 168, 7], [262, 34, 11], [70, 196, 6]] as const) shape(g, "#ffe36e", [x, y - s], [x + s * 0.3, y - s * 0.3], [x + s, y], [x + s * 0.3, y + s * 0.3], [x, y + s], [x - s * 0.3, y + s * 0.3], [x - s, y], [x - s * 0.3, y - s * 0.3]);
    },
    pose: { x: 164, y: 104, r: 46, turn: 10, arms: [[[-1.3, -0.2], [-1.45, -1]], [[1.3, -0.2], [1.5, -0.85]]], legs: [[[-0.8, 1.1], [-1.25, 1.35]], [[0.8, 1.1], [1.1, 1.5]]] },
  },
  /** With a brush, and a trail behind them. */
  "paint-rush": {
    back(g) {
      air(g, "#fff1b8", "#ffd34d");
      splat(g, "#19b5d8", 40, 44, 34, 1);
      splat(g, "#8b5cf6", 286, 52, 28, 2.4);
      g.strokeStyle = "#ff3d81";
      g.lineCap = "round";
      g.lineWidth = 58;
      g.beginPath();
      g.moveTo(-30, 214);
      g.bezierCurveTo(60, 236, 90, 168, 200, 198);
      g.stroke();
      splat(g, "#ff3d81", 216, 196, 46, 0.4);
      g.strokeStyle = "rgba(255,255,255,.45)";
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(-20, 200);
      g.bezierCurveTo(60, 220, 96, 154, 186, 182);
      g.stroke();
      // The handle of the brush, behind the hand.
      g.strokeStyle = "#b5651d";
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(176, 88);
      g.lineTo(256, 146);
      g.stroke();
    },
    pose: { x: 142, y: 102, r: 46, turn: 12, arms: [[[-1.3, 0.1], [-1.45, -0.6]], [[1.2, -0.2], [1.55, 0.02]]], legs: [[[-0.9, 1], [-1.35, 0.9]], [[0.9, 1], [0.55, 1.5]]] },
    front(g) {
      g.save();
      g.translate(262, 148);
      g.rotate(-0.6);
      g.fillStyle = "#c9d2e6";
      g.fillRect(-17, -12, 34, 14);
      shape(g, "#ff3d81", [-18, 2], [18, 2], [22, 34], [8, 46], [-6, 40], [-20, 30]);
      g.restore();
    },
  },
  /** On tiptoe, with what they came for. */
  vault: {
    back(g) {
      air(g, "#ffb63d", "#e8571f");
      round(g, "#c74a1a", 78, 104, 92);
      round(g, "#f2913a", 78, 104, 80);
      round(g, "#c74a1a", 78, 104, 60);
      round(g, "#ffc766", 78, 104, 52);
      for (let i = 0; i < 8; i++) round(g, "#8c3212", 78 + Math.cos((i * Math.PI) / 4) * 70, 104 + Math.sin((i * Math.PI) / 4) * 70, 6);
      g.strokeStyle = "#8c3212";
      g.lineWidth = 9;
      for (let i = 0; i < 3; i++) {
        const a = 0.5 + (i * Math.PI) / 3;
        g.beginPath();
        g.moveTo(78 - Math.cos(a) * 38, 104 - Math.sin(a) * 38);
        g.lineTo(78 + Math.cos(a) * 38, 104 + Math.sin(a) * 38);
        g.stroke();
      }
      round(g, "#8c3212", 78, 104, 17);
      round(g, "#ffc766", 78, 104, 8);
      shape(g, "rgba(255,250,205,.55)", [306, -6], [330, 10], [292, HIGH], [120, HIGH]);
      shape(g, "#7a2a10", [0, 200], [WIDE, 190], [WIDE, HIGH], [0, HIGH]);
      for (const [x, y] of [[268, 196], [290, 200], [279, 186], [300, 190], [252, 202]] as const) {
        round(g, "#b56a00", x, y + 3, 13, 7);
        round(g, "#ffd94d", x, y, 13, 7);
      }
    },
    pose: { x: 192, y: 122, r: 43, turn: -6, arms: [[[-1.4, -0.4], [-0.66, -1.34]], [[1.4, -0.4], [0.72, -1.34]]], legs: [[[-0.7, 1], [-0.5, 1.5]], [[1, 0.9], [1, 1.5]]] },
    front(g) {
      gem(g, 192, 42, 31, "#12b5e8", "#7fe7ff");
    },
  },
  /** Everybody walks alike, except one. */
  "blend-in": {
    back(g) {
      air(g, "#b6f5c8", "#35b57e");
      shape(g, "#2a9c6b", [0, 150], [WIDE, 150], [WIDE, HIGH], [0, HIGH]);
      for (let i = 0; i < 6; i++) walker(g, 14 + i * 58, 74, 22, "#7ec8a4");
      for (const x of [44, 276]) walker(g, x, 124, 34, "#5f9fd8");
      round(g, "rgba(10,60,40,.3)", 160, 194, 44, 9);
    },
    pose: { x: 160, y: 112, r: 46, turn: -8, arms: [UP, [[1.3, -0.5], [0.95, -1.42]]], legs: [[[-0.7, 1.1], [-0.95, 1.32]], [[0.7, 1.1], [0.9, 1.4]]] },
    front(g) {
      // They lift their hat.
      g.save();
      g.translate(212, 38);
      g.rotate(0.35);
      g.fillStyle = "#1f2348";
      g.fillRect(-21, -24, 42, 30);
      g.fillStyle = "#ffc21a";
      g.fillRect(-21, -3, 42, 8);
      g.fillStyle = "#1f2348";
      g.beginPath();
      g.roundRect(-34, 4, 68, 9, 4);
      g.fill();
      g.restore();
    },
  },
  /** On one leg, and only some of the stones hold. */
  "hidden-path": {
    back(g) {
      air(g, "#22d3c5", "#0a5fa8");
      for (const [x, y, l] of [[20, 60, 60], [230, 40, 70], [250, 120, 60], [10, 130, 50], [40, 210, 60]] as const) {
        g.strokeStyle = "rgba(255,255,255,.28)";
        g.lineWidth = 5;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + l / 2, y - 9, x + l, y);
        g.stroke();
      }
      for (const [x, y, s, on] of [[252, 64, 0.55, 1], [206, 84, 0.7, 1], [262, 104, 0.8, 0], [66, 98, 0.75, 0], [156, 196, 1.3, 1], [44, 176, 1.1, 0], [268, 182, 1.15, 1]] as const) {
        if (on) round(g, "rgba(255,240,140,.38)", x, y + 2, 46 * s, 25 * s);
        round(g, on ? "#c98a00" : "#0c4a78", x, y + 8 * s, 34 * s, 17 * s);
        round(g, on ? "#ffe04d" : "#2f86b8", x, y, 34 * s, 17 * s);
      }
    },
    pose: { x: 150, y: 104, r: 45, turn: -10, arms: [[[-1.3, -0.3], [-1.66, -0.5]], [[1.3, 0.2], [1.7, -0.2]]], legs: [[[-0.4, 1.3], [0.1, 1.76]], [[1.2, 0.9], [1.3, 1.35]]] },
  },
  /** The road falls behind them. */
  "long-run": {
    back(g) {
      air(g, "#ffb07a", "#ff4f79");
      round(g, "#ffe7a3", 244, 84, 46);
      for (const [i, drop] of [64, 26, 4, 0, 0, 0].entries()) {
        const x = i * 62 - 26;
        const y = 176 + drop;
        shape(g, "#7c2a6b", [x, y], [x + 52, y], [x + 52, y + 40], [x, y + 40]);
        shape(g, i & 1 ? "#ffd27a" : "#fff0c9", [x, y], [x + 14, y - 16], [x + 66, y - 16], [x + 52, y]);
      }
    },
    pose: { x: 176, y: 100, r: 45, turn: 14, arms: [[[-1.3, 0.4], [-1.2, -0.45]], [[1.3, 0.5], [1.45, -0.25]]], legs: [[[-1, 0.9], [-1.55, 0.8]], [[1.1, 0.8], [0.9, 1.45]]] },
  },
  /** Up to the balloons. */
  "big-bounce": {
    back(g) {
      air(g, "#52aef0", "#ffe6c4");
      for (const [x, y, c] of [[40, 54, "#ff5d8f"], [96, 34, "#5ddb8a"], [232, 36, "#a374ff"], [288, 58, "#ff8a3c"]] as const) {
        g.strokeStyle = "#fff";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x, y + 26);
        g.quadraticCurveTo(x + 8, y + 44, x, y + 58);
        g.stroke();
        round(g, c, x, y, 22, 27);
        round(g, "rgba(255,255,255,.6)", x - 8, y - 10, 4, 7, 0.5);
      }
      for (let i = 0; i < 7; i++) {
        const dip = (k: number): number => 190 + 30 * Math.exp(-(((k - 3.5) / 1.5) ** 2));
        shape(g, ["#ef6f5e", "#f2b632", "#3fb0c4", "#7a63c9"][i % 4]!, [i * 46, dip(i)], [i * 46 + 46, dip(i + 1)], [i * 46 + 46, dip(i + 1) + 26], [i * 46, dip(i) + 26]);
      }
    },
    pose: { x: 162, y: 108, r: 46, turn: -6, arms: [UP, mirror(UP)], legs: [[[-0.7, 1.1], [-0.85, 1.5]], [[0.7, 1.1], [0.95, 1.4]]] },
  },
};

const faces = new Map<string, Promise<HTMLImageElement>>();
function faceOf(address: string): Promise<HTMLImageElement> {
  let face = faces.get(address);
  if (!face) {
    face = identiconDataUrl(address).then(async (src) => {
      const img = new Image(256, 256);
      img.src = src;
      await img.decode();
      return img;
    });
    face.catch(() => faces.delete(address));
    faces.set(address, face);
  }
  return face;
}

function layer(cls: string): [HTMLCanvasElement, Pen | null] {
  const canvas = el("canvas", cls);
  canvas.width = WIDE * SCALE;
  canvas.height = HIGH * SCALE;
  const g = canvas.getContext("2d");
  g?.scale(SCALE, SCALE);
  return [canvas, g];
}

const painted = new Set<() => boolean>();
/** They have another hat on. */
export function dressPosters(): void {
  for (const paint of painted) if (!paint()) painted.delete(paint);
}

/** Null for a game without one. `me`: who is in it. */
export function posterOf(id: FirstGameId, me: string): HTMLElement | null {
  const poster = POSTERS[id];
  if (!poster) return null;
  const [back, b] = layer("game-poster__back");
  const [front, f] = layer("game-poster__front");
  if (b) poster.back(b);
  void faceOf(me).then((face) => {
    if (!f) return;
    const paint = (): boolean => {
      f.clearRect(0, 0, WIDE, HIGH);
      somebody(f, face, poster.pose);
      poster.front?.(f);
      return front.isConnected;
    };
    paint();
    painted.add(paint);
  }, () => {});
  return el("span", "game-poster", back, front);
}
