import type { PlayerState } from "../types.js";

type Level = NonNullable<PlayerState["membership"]>;

const RIM: Record<Level, readonly string[]> = {
  supporter: ["#f0b27a", "#a8622c"],
  member: ["#ffe27a", "#e0a100"],
  patron: ["#ff8ad4", "#a78bfa", "#5eead4", "#fde047"],
};

export const memberBadgeColors = (level: Level): readonly string[] => RIM[level];

/** How far from a point its rounding starts, as a part of the side. */
const SOFT = 0.235;

/** The hexagon behind a member's level number: dark inside, with a rim in the colour of the level. */
export function paintMemberBadge(ctx: CanvasRenderingContext2D, level: Level, cx: number, cy: number, r: number): void {
  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  const colors = RIM[level];
  colors.forEach((c, i) => rim.addColorStop(i / (colors.length - 1), c));
  const inner = r - 1.75;
  ctx.beginPath();
  const corner = (i: number): [number, number] => {
    const a = (Math.PI / 3) * i;
    return [cx + Math.cos(a) * inner, cy + Math.sin(a) * inner];
  };
  for (let i = 0; i < 6; i++) {
    const [x, y] = corner(i);
    const [px, py] = corner(i - 1);
    const [nx, ny] = corner(i + 1);
    ctx.lineTo(x + (px - x) * SOFT, y + (py - y) * SOFT);
    ctx.quadraticCurveTo(x, y, x + (nx - x) * SOFT, y + (ny - y) * SOFT);
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(15, 23, 42, 0.95)";
  ctx.fill();
  ctx.lineJoin = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = rim;
  ctx.stroke();
}

/** The same badge as an element, for windows; with a number in it or empty. `zoom`: how much larger it will be shown. */
export function memberBadgeElement(level: Level, size: number, playerLevel?: number, zoom = 1): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const px = Math.ceil(size * zoom * Math.max(2, window.devicePixelRatio || 1));
  canvas.width = canvas.height = px;
  canvas.style.width = canvas.style.height = `${size}px`;
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(px / size, px / size);
  paintMemberBadge(ctx, level, size / 2, size / 2, size / 2);
  if (playerLevel) {
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${Math.round(size * (playerLevel > 99 ? 0.34 : 0.42))}px "Mulish", "Muli", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(playerLevel), size / 2, size / 2 + 0.5);
  }
  return canvas;
}
