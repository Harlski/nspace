/**
 * Looks for the canvas-drawn Slots (nameplate, chat bubble) and the deployable (usable item)
 * Slot. Each Look is data; `paint*` helpers draw it so the in-world sprite, the Wardrobe swatch
 * and the Shaper thumbnails all render the exact same design with no per-preset branches.
 */
import { drawGlyph, type GlyphId } from "./procGlyphs.js";

// ------------------------------------------------------------------ Nameplates

export type NameplateOrnament = "gild" | "circuit" | "frost" | "flame" | "hex";

export type NameplateLook = {
  presetId: string;
  /** Pill fill, top → bottom. Omit to keep the default translucent black pill. */
  fill?: [string, string];
  /** Border gradient, left → right (a single colour repeats). */
  border: [string, string];
  borderWidth: number;
  text?: string;
  /** Soft glow painted just inside the border. */
  innerGlow?: string;
  ornament?: NameplateOrnament;
  ornamentColor?: string;
};

const NAMEPLATE_LOOKS: readonly NameplateLook[] = [
  // Achievement reference frames (border only - unchanged look).
  { presetId: "nameplate-frame-simple", border: ["#c8d4e4", "#c8d4e4"], borderWidth: 2 },
  { presetId: "nameplate-frame-neon", border: ["#00ffcc", "#00ffcc"], borderWidth: 2 },
  // The Shaper collection.
  {
    presetId: "nameplate-shaper-gilded",
    fill: ["rgba(26,32,64,0.92)", "rgba(10,14,32,0.92)"],
    border: ["#fff1b8", "#c8901a"],
    borderWidth: 2.5,
    text: "#ffefc4",
    innerGlow: "rgba(255,215,120,0.35)",
    ornament: "gild",
    ornamentColor: "#ffd978",
  },
  {
    presetId: "nameplate-shaper-neon-circuit",
    fill: ["rgba(14,6,30,0.9)", "rgba(6,2,16,0.9)"],
    border: ["#ff2fd6", "#2ff3ff"],
    borderWidth: 2.5,
    text: "#ffffff",
    innerGlow: "rgba(255,47,214,0.45)",
    ornament: "circuit",
    ornamentColor: "#2ff3ff",
  },
  {
    presetId: "nameplate-shaper-frostbite",
    fill: ["rgba(226,248,255,0.95)", "rgba(150,212,240,0.95)"],
    border: ["#ffffff", "#5cc4ff"],
    borderWidth: 2,
    text: "#0b2a3d",
    innerGlow: "rgba(255,255,255,0.7)",
    ornament: "frost",
    ornamentColor: "#ffffff",
  },
  {
    presetId: "nameplate-shaper-inferno",
    fill: ["rgba(80,14,0,0.94)", "rgba(26,4,0,0.94)"],
    border: ["#ffd23a", "#ff3d00"],
    borderWidth: 2.5,
    text: "#fff1d6",
    innerGlow: "rgba(255,90,0,0.5)",
    ornament: "flame",
    ornamentColor: "#ff8a1f",
  },
  {
    presetId: "nameplate-shaper-hexcore",
    fill: ["rgba(36,24,0,0.94)", "rgba(12,8,0,0.94)"],
    border: ["#ffe28a", "#ffad0f"],
    borderWidth: 3,
    text: "#ffd36b",
    innerGlow: "rgba(255,178,26,0.4)",
    ornament: "hex",
    ornamentColor: "#ffc23a",
  },
];

const NAMEPLATE_BY_ID = new Map(NAMEPLATE_LOOKS.map((l) => [l.presetId, l]));

export function nameplateLookFor(presetId: string | null | undefined): NameplateLook | null {
  if (!presetId) return null;
  return NAMEPLATE_BY_ID.get(presetId) ?? null;
}

export function listNameplateLooks(): readonly NameplateLook[] {
  return NAMEPLATE_LOOKS;
}

/** Horizontal room (logical px) a Look reserves at each end of the pill for its ornament. */
export function nameplateOrnamentPad(look: NameplateLook | null): number {
  return look?.ornament ? 12 : 0;
}

function horizontalGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  w: number,
  [a, b]: [string, string]
): CanvasGradient {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, a);
  g.addColorStop(0.5, b);
  g.addColorStop(1, a);
  return g;
}

/** Fill, inner glow and border of a nameplate pill. Path must not be open on entry. */
export function paintNameplatePill(
  ctx: CanvasRenderingContext2D,
  look: NameplateLook,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  defaultFill: string
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  if (look.fill) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, look.fill[0]);
    g.addColorStop(1, look.fill[1]);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = defaultFill;
  }
  ctx.fill();
  if (look.ornament === "hex") paintHexPattern(ctx, x, y, w, h, radius);
  if (look.innerGlow) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.clip();
    ctx.shadowColor = look.innerGlow;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = look.innerGlow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - 1.5, y - 1.5, w + 3, h + 3, radius + 1);
    ctx.stroke();
    ctx.restore();
  }
  const bw = look.borderWidth;
  ctx.beginPath();
  ctx.roundRect(x + bw / 2, y + bw / 2, w - bw, h - bw, Math.max(1, radius - bw / 2));
  ctx.strokeStyle = horizontalGradient(ctx, x, w, look.border);
  ctx.lineWidth = bw;
  ctx.stroke();
  ctx.restore();
}

function paintHexPattern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  ctx.strokeStyle = "rgba(255,190,60,0.07)";
  ctx.lineWidth = 1;
  const r = 5;
  const dx = r * Math.sqrt(3);
  for (let row = 0, cy = y; cy < y + h + r; row++, cy += r * 1.5) {
    for (let cx = x + (row % 2 ? dx / 2 : 0); cx < x + w + dx; cx += dx) {
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

const ORNAMENT_GLYPH: Record<NameplateOrnament, GlyphId> = {
  gild: "sparkle",
  circuit: "ember",
  frost: "snowflake",
  flame: "flame",
  hex: "hexRing",
};

/** End-cap ornaments, drawn inside the pill after the text. */
export function paintNameplateOrnaments(
  ctx: CanvasRenderingContext2D,
  look: NameplateLook,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  if (!look.ornament) return;
  const color = look.ornamentColor ?? look.border[1];
  const cy = y + h / 2;
  const size = look.ornament === "flame" ? 16 : look.ornament === "circuit" ? 10 : 13;
  const inset = 9;
  if (look.ornament === "circuit") {
    // Little trace lines running into the pill from both ends.
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1.25;
    for (const [sx, dir] of [
      [x + 3, 1],
      [x + w - 3, -1],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(sx, cy - 6);
      ctx.lineTo(sx + dir * 4, cy - 6);
      ctx.lineTo(sx + dir * 7, cy - 2);
      ctx.moveTo(sx, cy + 6);
      ctx.lineTo(sx + dir * 4, cy + 6);
      ctx.lineTo(sx + dir * 7, cy + 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  drawGlyph(ctx, ORNAMENT_GLYPH[look.ornament], x + inset, cy, size, color);
  drawGlyph(ctx, ORNAMENT_GLYPH[look.ornament], x + w - inset, cy, size, color);
}

// ------------------------------------------------------------------ Chat bubbles

export type BubbleDeco = "halftone" | "scanlines" | "scroll" | "shine" | "stars";

export type BubbleLook = {
  presetId: string;
  /** Short key for the HUD chat-log class (`chat-bubble--cosmetic-<key>`). */
  key: string;
  fill: [string, string];
  stroke: string;
  strokeWidth?: number;
  radius: number;
  text: string;
  /** Same pixel size as the default bubble font so wrapping metrics stay comparable. */
  font?: string;
  deco?: BubbleDeco;
  shadow?: string;
};

const BUBBLE_LOOKS: readonly BubbleLook[] = [
  {
    presetId: "bubble-rounded-pastel",
    key: "pastel",
    fill: ["rgba(255, 235, 245, 0.98)", "rgba(255, 210, 230, 0.98)"],
    stroke: "rgba(244, 114, 182, 0.55)",
    radius: 14,
    text: "#1e293b",
  },
  {
    presetId: "bubble-sharp-dark",
    key: "dark",
    fill: ["rgba(30, 36, 50, 0.96)", "rgba(15, 18, 28, 0.98)"],
    stroke: "rgba(71, 85, 105, 0.9)",
    radius: 4,
    text: "#e2e8f0",
  },
  {
    presetId: "bubble-shaper-comic",
    key: "comic",
    fill: ["#fff36b", "#ffd21f"],
    stroke: "#111111",
    strokeWidth: 2.5,
    radius: 6,
    text: "#111111",
    font: '800 17px "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif',
    deco: "halftone",
    shadow: "rgba(0,0,0,0.85)",
  },
  {
    presetId: "bubble-shaper-terminal",
    key: "terminal",
    fill: ["rgba(4, 12, 6, 0.97)", "rgba(8, 22, 10, 0.97)"],
    stroke: "#2bff6a",
    strokeWidth: 1.5,
    radius: 3,
    text: "#5bff8a",
    font: '600 16px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
    deco: "scanlines",
  },
  {
    presetId: "bubble-shaper-royal-scroll",
    key: "scroll",
    fill: ["#fdf3d6", "#ead39c"],
    stroke: "#b8862b",
    strokeWidth: 2,
    radius: 5,
    text: "#4a2c05",
    font: 'italic 600 17px Georgia, "Times New Roman", serif',
    deco: "scroll",
  },
  {
    presetId: "bubble-shaper-bubblegum",
    key: "bubblegum",
    fill: ["#ffb0dc", "#ff6fb8"],
    stroke: "#ffe0f1",
    strokeWidth: 2,
    radius: 16,
    text: "#ffffff",
    deco: "shine",
  },
  {
    presetId: "bubble-shaper-starlit",
    key: "starlit",
    fill: ["#252a78", "#0a0c2e"],
    stroke: "#8a9bff",
    strokeWidth: 1.5,
    radius: 10,
    text: "#eef1ff",
    deco: "stars",
  },
];

const BUBBLE_BY_ID = new Map(BUBBLE_LOOKS.map((l) => [l.presetId, l]));

export function bubbleLookFor(presetId: string | null | undefined): BubbleLook | null {
  if (!presetId) return null;
  return BUBBLE_BY_ID.get(presetId) ?? null;
}

export function listBubbleLooks(): readonly BubbleLook[] {
  return BUBBLE_LOOKS;
}

/** Deterministic pseudo random for decoration placement (stable per bubble size). */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/** Background, decoration and outline of a chat bubble occupying (0,0)-(w,h). */
export function paintBubble(
  ctx: CanvasRenderingContext2D,
  look: BubbleLook,
  w: number,
  h: number,
  hairline: number
): void {
  ctx.save();
  if (look.shadow) {
    ctx.fillStyle = look.shadow;
    ctx.beginPath();
    ctx.roundRect(2.5, 2.5, w - 1, h - 1, look.radius);
    ctx.fill();
  }
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, look.fill[0]);
  g.addColorStop(1, look.fill[1]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(0, 0, look.shadow ? w - 1 : w, look.shadow ? h - 1 : h, look.radius);
  ctx.fill();

  ctx.save();
  ctx.clip();
  const rand = seeded(Math.round(w * 31 + h * 7));
  switch (look.deco) {
    case "halftone": {
      ctx.fillStyle = "rgba(255,140,0,0.28)";
      for (let y = 3; y < h; y += 5) {
        for (let x = (y / 5) % 2 ? 2.5 : 0; x < w; x += 5) {
          const r = 1.1 * (1 - y / h) + 0.3;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case "scanlines": {
      ctx.fillStyle = "rgba(43,255,106,0.07)";
      for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
      break;
    }
    case "shine": {
      // Glossy top band + corner glint, kept clear of the text.
      const gl = ctx.createLinearGradient(0, 0, 0, h * 0.45);
      gl.addColorStop(0, "rgba(255,255,255,0.38)");
      gl.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gl;
      ctx.fillRect(0, 0, w, h * 0.45);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.ellipse(Math.min(14, w * 0.12), 5, 5, 2, -0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "stars": {
      const n = Math.max(4, Math.round((w * h) / 260));
      for (let i = 0; i < n; i++) {
        const sx = rand() * w;
        const sy = rand() * h;
        const big = rand() > 0.85;
        ctx.fillStyle = `rgba(220,228,255,${big ? 0.9 : 0.35 + rand() * 0.3})`;
        ctx.beginPath();
        ctx.arc(sx, sy, big ? 1.3 : 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "scroll": {
      // Rolled paper ends.
      for (const x of [0, w]) {
        const g2 = ctx.createLinearGradient(x === 0 ? 0 : w - 6, 0, x === 0 ? 6 : w, 0);
        g2.addColorStop(x === 0 ? 0 : 1, "rgba(150,100,30,0.45)");
        g2.addColorStop(x === 0 ? 1 : 0, "rgba(150,100,30,0)");
        ctx.fillStyle = g2;
        ctx.fillRect(x === 0 ? 0 : w - 6, 0, 6, h);
      }
      break;
    }
    default:
      break;
  }
  ctx.restore();

  ctx.strokeStyle = look.stroke;
  ctx.lineWidth = look.strokeWidth ?? hairline;
  ctx.beginPath();
  const sw = (look.strokeWidth ?? 0) / 2;
  ctx.roundRect(sw, sw, (look.shadow ? w - 1 : w) - sw * 2, (look.shadow ? h - 1 : h) - sw * 2, look.radius);
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ Deployables (usable items)

export type DeployableKind = "confetti" | "firework" | "bubbles" | "raincloud" | "disco" | "hearts";

export type DeployableLook = {
  presetId: string;
  kind: DeployableKind;
  /** Items Wheel glyph. */
  emoji: string;
  palette: number[];
};

const DEPLOYABLE_LOOKS: readonly DeployableLook[] = [
  {
    presetId: "usable-shaper-confetti",
    kind: "confetti",
    emoji: "🎉",
    palette: [0xff4d6d, 0xffd23f, 0x3ddc97, 0x4cc9f0, 0xb388ff, 0xffffff],
  },
  {
    presetId: "usable-shaper-firework",
    kind: "firework",
    emoji: "🎆",
    palette: [0xffd23f, 0xff4d6d, 0x4cc9f0, 0xb388ff],
  },
  { presetId: "usable-shaper-bubbles", kind: "bubbles", emoji: "🫧", palette: [0xbfefff, 0xffd6f5, 0xd9ffe8] },
  { presetId: "usable-shaper-raincloud", kind: "raincloud", emoji: "🌧️", palette: [0x9fb4c8, 0x7fc8ff] },
  {
    presetId: "usable-shaper-disco",
    kind: "disco",
    emoji: "🪩",
    palette: [0xff2fd6, 0x2ff3ff, 0xffe600, 0x7cff4f, 0xff7a1f, 0x8a5cff],
  },
  { presetId: "usable-shaper-hearts", kind: "hearts", emoji: "💖", palette: [0xff4d8d, 0xff8fb8, 0xff2a5f, 0xffc2d6] },
];

const DEPLOYABLE_BY_ID = new Map(DEPLOYABLE_LOOKS.map((l) => [l.presetId, l]));

export function deployableLookFor(presetId: string | null | undefined): DeployableLook | null {
  if (!presetId) return null;
  return DEPLOYABLE_BY_ID.get(presetId) ?? null;
}

export function listDeployableLooks(): readonly DeployableLook[] {
  return DEPLOYABLE_LOOKS;
}

/** Items Wheel glyph for an owned deployable (generic sparkle when the Look is unknown). */
export function deployableEmoji(presetId: string | null | undefined): string {
  return deployableLookFor(presetId)?.emoji ?? "✨";
}
