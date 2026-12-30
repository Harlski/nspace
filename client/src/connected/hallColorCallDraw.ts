/** The tiles of Color Call, as they are on the floor, in the bar, and in the picture of how it goes. */
import { el } from "./coursesDom.js";

/** The same as in `server/src/hall/colorCall.ts`. */
export const COLORS = [0xc2262b, 0x60a5fa, 0x2f9e63, 0xf5c518, 0x6d2fd6, 0xf1f5f9] as const;
const HOLDS = 0x4ade80;
const PLAIN = 0x55638f;
const CRACKED = 0x241a22;

export const CELL_PX = 72;
/** Between two tiles, so each can be told from the next. */
const EDGE_PX = 3;

type Glyph = "circle" | "square" | "triangle" | "star" | "diamond" | "cross";
/** One for each color, for everybody who cannot tell them apart. */
const GLYPHS: readonly Glyph[] = ["circle", "square", "triangle", "star", "diamond", "cross"];
const ink = (color: number): string => (color === 1 || color === 3 || color === 5 ? "rgba(15, 23, 42, .62)" : "rgba(255, 255, 255, .85)");
export const css = (rgb: number): string => `#${rgb.toString(16).padStart(6, "0")}`;

/** Points of a symbol around 0,0 that fits into a circle with radius 1. */
function outline(glyph: Glyph): ReadonlyArray<readonly [number, number]> {
  const ring = (n: number, turn: number, r: (i: number) => number): Array<[number, number]> =>
    Array.from({ length: n }, (_, i) => {
      const a = turn + (i * 2 * Math.PI) / n;
      return [Math.cos(a) * r(i), Math.sin(a) * r(i)];
    });
  switch (glyph) {
    case "circle": return ring(28, 0, () => 0.86);
    case "square": return ring(4, Math.PI / 4, () => 1.05);
    case "diamond": return ring(4, 0, () => 1);
    case "triangle": return ring(3, -Math.PI / 2, () => 1.05).map(([x, y]) => [x, y + 0.2]);
    case "star": return ring(10, -Math.PI / 2, (i) => (i % 2 ? 0.45 : 1.08));
    case "cross": {
      const [a, b] = [0.3, 0.95];
      return [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]];
    }
  }
}

function trace(g: CanvasRenderingContext2D, glyph: Glyph, r: number): void {
  g.beginPath();
  outline(glyph).forEach(([x, y], i) => (i ? g.lineTo(x * r, y * r) : g.moveTo(x * r, y * r)));
  g.closePath();
}

export const colorOf = (cell: string): number =>
  cell === "s" ? HOLDS : cell === "x" ? CRACKED : /[n?*]/.test(cell) ? PLAIN : (COLORS[Number(cell)] ?? PLAIN);

function tick(g: CanvasRenderingContext2D, color: string): void {
  g.strokeStyle = color;
  g.lineWidth = CELL_PX * 0.08;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  g.moveTo(-CELL_PX * 0.18, 0);
  g.lineTo(-CELL_PX * 0.05, CELL_PX * 0.13);
  g.lineTo(CELL_PX * 0.19, -CELL_PX * 0.14);
  g.stroke();
}

function symbol(g: CanvasRenderingContext2D, cell: string, i: number): void {
  if (cell === "x") return crack(g, i);
  if (cell === "s") return tick(g, "rgba(6, 60, 30, .75)");
  g.fillStyle = ink(Number(cell));
  trace(g, GLYPHS[Number(cell)] ?? "circle", CELL_PX * 0.22);
  g.fill();
}

/** Tile `i` seen from above, around 0,0. Not for "." and "n", which have nothing on them. */
export function drawCell(g: CanvasRenderingContext2D, cell: string, i: number): void {
  if (cell !== "x") {
    g.fillStyle = css(colorOf(cell));
    g.fillRect((EDGE_PX - CELL_PX) / 2, (EDGE_PX - CELL_PX) / 2, CELL_PX - EDGE_PX, CELL_PX - EDGE_PX);
  }
  // Upright, and not flat, for whoever looks at the room from where the camera starts.
  g.rotate(-Math.PI / 4);
  g.scale(1, 1.5);
  symbol(g, cell, i);
}

/**
 * What to look for, around 0,0. Besides what a tile can be: "*" is any color, "?" a tile that was
 * green, and "n" one that nobody knows anything about.
 */
export function drawMark(g: CanvasRenderingContext2D, cell: string): void {
  const r = CELL_PX / 2;
  const box = new Path2D(`M${14 - r} ${-r}H${r - 14}Q${r} ${-r} ${r} ${14 - r}V${r - 14}Q${r} ${r} ${r - 14} ${r}H${14 - r}Q${-r} ${r} ${-r} ${r - 14}V${14 - r}Q${-r} ${-r} ${14 - r} ${-r}Z`);
  g.save();
  g.fillStyle = css(colorOf(cell));
  g.fill(box);
  if (cell === "*") {
    g.clip(box);
    [0, 1, 3, 2].forEach((color, i) => {
      g.fillStyle = css(COLORS[color]!);
      g.fillRect(i & 1 ? 0 : -r, i & 2 ? 0 : -r, r, r);
    });
  }
  g.lineWidth = 4;
  g.strokeStyle = cell === "?" ? css(HOLDS) : "rgba(255, 255, 255, .3)";
  if (cell === "?") g.setLineDash([9, 7]);
  g.stroke(box);
  if (cell === "?" || cell === "n") {
    g.fillStyle = cell === "?" ? css(HOLDS) : "#fff";
    g.font = `800 ${CELL_PX * 0.62}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", 0, CELL_PX * 0.04);
  } else if (cell !== "*") {
    g.clip(box);
    g.scale(1.35, 1.35);
    symbol(g, cell, 5);
  }
  g.restore();
}

/** One tile with nothing on it: only its edge. */
export function gridTile(): HTMLCanvasElement {
  const tile = document.createElement("canvas");
  tile.width = tile.height = CELL_PX;
  const g = tile.getContext("2d");
  if (g) {
    g.strokeStyle = "rgba(200, 212, 255, .3)";
    g.lineWidth = EDGE_PX;
    g.strokeRect(0, 0, CELL_PX, CELL_PX);
  }
  return tile;
}

/** The mark for the bar of a run. */
export function markOf(cell: string): HTMLElement {
  const box = el("canvas", "cwx-swatch");
  box.width = box.height = CELL_PX + 8;
  const g = box.getContext("2d");
  if (g) {
    g.translate(box.width / 2, box.height / 2);
    drawMark(g, cell);
  }
  return box;
}

/** Three jagged lines, never the same on two tiles next to each other. */
function crack(g: CanvasRenderingContext2D, i: number): void {
  g.strokeStyle = "rgba(255, 196, 150, .8)";
  g.lineWidth = CELL_PX * 0.045;
  g.lineJoin = "round";
  for (let k = 0; k < 3; k++) {
    const a = ((i * 37 + k * 131) % 360) * (Math.PI / 180);
    const [x, y] = [Math.cos(a), Math.sin(a)];
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo((x * 0.2 - y * 0.08) * CELL_PX, (y * 0.2 + x * 0.08) * CELL_PX);
    g.lineTo((x * 0.3 + y * 0.05) * CELL_PX, (y * 0.3 - x * 0.05) * CELL_PX);
    g.lineTo(x * 0.46 * CELL_PX, y * 0.46 * CELL_PX);
    g.stroke();
  }
}
