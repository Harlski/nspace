import { CLIP } from "./encode.js";

const SIZE = 84;
const LINE = 100;
/** Below what a phone app puts over the top of an upright video. */
const TOP = 250;
/** A game of the Experience Hall counts at the top and is played in the middle. Its title goes below that, and not down to the buttons of the app. */
const BELOW = 1660;
const LOWEST = 1740;
const MAX_WIDTH = CLIP.width - 140;
const MAX_LINES = 4;

function wrap(g: CanvasRenderingContext2D, text: string): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= MAX_WIDTH) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.slice(0, MAX_LINES);
}

/** The words over a Clip. */
export function drawTitle(g: CanvasRenderingContext2D, text: string, below = false): void {
  if (!text.trim()) return;
  g.save();
  g.font = `800 ${SIZE}px "Muli", "Mulish", system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.lineJoin = "round";
  g.lineWidth = 20;
  g.strokeStyle = "rgba(11, 17, 25, 0.92)";
  g.fillStyle = "#ffffff";
  const lines = wrap(g, text);
  const top = below ? Math.min(BELOW, LOWEST - (lines.length - 1) * LINE) : TOP;
  lines.forEach((line, i) => {
    const y = top + i * LINE;
    g.strokeText(line, CLIP.width / 2, y, MAX_WIDTH + 80);
    g.fillText(line, CLIP.width / 2, y, MAX_WIDTH + 80);
  });
  g.restore();
}
