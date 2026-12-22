/** 5x7 voxel font, and the layout of a text into boxes ready to draw. */
import { GLYPH_H, GLYPH_W, LINE_GAP } from "./spec.js";

/** Rows top to bottom, five columns each, most significant bit on the left. */
const FONT: Record<string, string> = {
  A: "01110 10001 10001 11111 10001 10001 10001",
  B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111",
  F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01110",
  H: "10001 10001 10001 11111 10001 10001 10001",
  I: "01110 00100 00100 00100 00100 00100 01110",
  J: "00001 00001 00001 00001 10001 10001 01110",
  K: "10001 10010 10100 11000 10100 10010 10001",
  L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001",
  N: "10001 10001 11001 10101 10011 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101",
  R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110",
  T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 11011 10001",
  X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100",
  Z: "11111 00001 00010 00100 01000 10000 11111",
  "0": "01110 10001 10011 10101 11001 10001 01110",
  "1": "00100 01100 00100 00100 00100 00100 01110",
  "2": "01110 10001 00001 00010 00100 01000 11111",
  "3": "11110 00001 00001 01110 00001 00001 11110",
  "4": "00010 00110 01010 10010 11111 00010 00010",
  "5": "11111 10000 10000 11110 00001 00001 11110",
  "6": "01110 10000 10000 11110 10001 10001 01110",
  "7": "11111 00001 00010 00100 01000 01000 01000",
  "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00001 01110",
  "!": "00100 00100 00100 00100 00100 00000 00100",
  "?": "01110 10001 00001 00010 00100 00000 00100",
  ".": "00000 00000 00000 00000 00000 01100 01100",
  ",": "00000 00000 00000 00000 01100 00100 01000",
  "'": "00100 00100 01000 00000 00000 00000 00000",
  '"': "01010 01010 01010 00000 00000 00000 00000",
  "-": "00000 00000 00000 11111 00000 00000 00000",
  "+": "00000 00100 00100 11111 00100 00100 00000",
  ":": "00000 01100 01100 00000 01100 01100 00000",
  ";": "00000 01100 01100 00000 01100 00100 01000",
  "/": "00001 00001 00010 00100 01000 10000 10000",
  "&": "01100 10010 10100 01000 10101 10010 01101",
  "#": "01010 01010 11111 01010 11111 01010 01010",
  "@": "01110 10001 10111 10101 10111 10000 01110",
  "(": "00010 00100 01000 01000 01000 00100 00010",
  ")": "01000 00100 00010 00010 00010 00100 01000",
  "*": "00000 00100 10101 01110 10101 00100 00000",
  "<": "00010 00100 01000 10000 01000 00100 00010",
  ">": "01000 00100 00010 00001 00010 00100 01000",
  "=": "00000 00000 11111 00000 11111 00000 00000",
  "%": "11000 11001 00010 00100 01000 10011 00011",
  $: "00100 01111 10100 01110 00101 11110 00100",
  _: "00000 00000 00000 00000 00000 00000 11111",
  "~": "00000 00000 01000 10101 00010 00000 00000",
  "♥": "00000 01010 11111 11111 01110 00100 00000",
  "★": "00100 00100 11111 01110 01110 11011 10001",
  "←": "00000 00100 01000 11111 01000 00100 00000",
  "→": "00000 00100 00010 11111 00010 00100 00000",
  "↑": "00100 01110 10101 00100 00100 00100 00100",
  "↓": "00100 00100 00100 00100 10101 01110 00100",
};

/** A rectangle of voxels: column and row (from the bottom) of its corner, and its size. */
export type GlyphBox = readonly [col: number, row: number, w: number, h: number];

const boxCache = new Map<string, readonly GlyphBox[]>();

function glyphCells(ch: string): boolean[][] {
  const rows = (FONT[ch] ?? "").split(" ");
  // Bottom row first.
  return Array.from({ length: GLYPH_H }, (_, r) =>
    Array.from({ length: GLYPH_W }, (_, c) => rows[GLYPH_H - 1 - r]?.[c] === "1")
  );
}

/** The glyph as few, non-overlapping rectangles (greedy: widest-area first). Empty for a space. */
export function glyphBoxes(ch: string): readonly GlyphBox[] {
  const cached = boxCache.get(ch);
  if (cached) return cached;
  const cells = glyphCells(ch);
  const free = (c: number, r: number) => cells[r]?.[c] === true;
  const boxes: GlyphBox[] = [];
  for (;;) {
    let best: GlyphBox | null = null;
    for (let r = 0; r < GLYPH_H; r++) {
      for (let c = 0; c < GLYPH_W; c++) {
        let maxW = GLYPH_W;
        for (let h = 1; free(c, r + h - 1); h++) {
          let w = 0;
          while (w < maxW && free(c + w, r + h - 1)) w++;
          maxW = w;
          if (!best || w * h > best[2] * best[3]) best = [c, r, w, h];
        }
      }
    }
    if (!best) break;
    const [c0, r0, w, h] = best;
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) cells[r]![c] = false;
    boxes.push(best);
  }
  boxCache.set(ch, boxes);
  return boxes;
}

export function hasGlyph(ch: string): boolean {
  return ch === " " || ch in FONT;
}

/**
 * Boxes of a whole text in voxel units: x from the text's center, y from the bottom of its
 * lowest row. Lines are centered. Calls back per box with its letter's index.
 */
export function layoutVoxelText(
  text: string,
  letterSpacing: number,
  emit: (x: number, y: number, w: number, h: number, letter: number) => void
): void {
  const lines = text.split("\n");
  let letter = 0;
  lines.forEach((line, li) => {
    const chars = [...line];
    const cols = chars.length * GLYPH_W + Math.max(0, chars.length - 1) * letterSpacing;
    const y0 = (lines.length - 1 - li) * (GLYPH_H + LINE_GAP);
    chars.forEach((ch, i) => {
      const x0 = i * (GLYPH_W + letterSpacing) - cols / 2;
      for (const [c, r, w, h] of glyphBoxes(ch)) emit(x0 + c, y0 + r, w, h, letter);
      letter++;
    });
  });
}
