/**
 * Procedural glyph textures for cosmetic Looks.
 *
 * Every glyph is drawn white-on-transparent into a canvas at runtime, so materials tint it with
 * `color` exactly like the old Kenney PNGs - but no texture pack ships with the client, every
 * glyph is resolution independent, and adding a design is a few lines of canvas path code.
 */
import * as THREE from "three";

export const GLYPH_IDS = [
  "soft",
  "ember",
  "sparkle",
  "star5",
  "heart",
  "petal",
  "snowflake",
  "hexRing",
  "hexDot",
  "flame",
  "footprint",
  "drop",
  "bubble",
  "confetti",
  "note",
  "ring",
  "sigilEmber",
  "sigilFrost",
  "sigilHex",
  "sigilVoid",
  "sigilBloom",
  "sigilStorm",
  "sigilWave",
  "sigilStar",
  "lantern",
  "bulb",
  "holly",
  "sigilWreath",
  "beam",
] as const;

export type GlyphId = (typeof GLYPH_IDS)[number];

const SIZE = 128;
const TAU = Math.PI * 2;

type Ctx = CanvasRenderingContext2D;

function softDot(ctx: Ctx, cx: number, cy: number, r: number, core = 0.25): void {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(core, "rgba(255,255,255,0.8)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
}

function polygon(ctx: Ctx, cx: number, cy: number, r: number, sides: number, rot = 0): void {
  ctx.beginPath();
  for (let i = 0; i <= sides; i++) {
    const a = rot + (i / sides) * TAU;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function starPath(ctx: Ctx, cx: number, cy: number, outer: number, inner: number, points: number, rot = -Math.PI / 2): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i / (points * 2)) * TAU;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function petalPath(ctx: Ctx, cx: number, cy: number, len: number, wid: number, rot: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(wid, -len * 0.3, wid * 0.8, -len * 0.85, 0, -len);
  ctx.bezierCurveTo(-wid * 0.8, -len * 0.85, -wid, -len * 0.3, 0, 0);
  ctx.closePath();
  ctx.restore();
}

function flamePath(ctx: Ctx, cx: number, cy: number, h: number, w: number, rot = 0): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.bezierCurveTo(w * 0.35, -h * 0.55, w, -h * 0.2, w * 0.55, h * 0.15);
  ctx.bezierCurveTo(w * 0.35, h * 0.38, -w * 0.35, h * 0.38, -w * 0.55, h * 0.15);
  ctx.bezierCurveTo(-w, -h * 0.2, -w * 0.35, -h * 0.55, 0, -h);
  ctx.closePath();
  ctx.restore();
}

function snowArm(ctx: Ctx, cx: number, cy: number, len: number, rot: number, lw: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -len);
  for (const f of [0.45, 0.72]) {
    const b = len * (f === 0.45 ? 0.26 : 0.18);
    ctx.moveTo(0, -len * f);
    ctx.lineTo(b, -len * f - b);
    ctx.moveTo(0, -len * f);
    ctx.lineTo(-b, -len * f - b);
  }
  ctx.stroke();
  ctx.restore();
}

const DRAW: Record<GlyphId, (ctx: Ctx) => void> = {
  soft: (ctx) => softDot(ctx, 64, 64, 62, 0.1),
  ember: (ctx) => {
    softDot(ctx, 64, 64, 60, 0.05);
    softDot(ctx, 64, 64, 18, 0.5);
  },
  sparkle: (ctx) => {
    softDot(ctx, 64, 64, 44, 0.05);
    ctx.fillStyle = "#fff";
    starPath(ctx, 64, 64, 60, 9, 4);
    ctx.fill();
  },
  star5: (ctx) => {
    softDot(ctx, 64, 64, 60, 0.02);
    ctx.fillStyle = "#fff";
    starPath(ctx, 64, 66, 52, 22, 5);
    ctx.fill();
  },
  heart: (ctx) => {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(64, 108);
    ctx.bezierCurveTo(10, 72, 14, 22, 46, 22);
    ctx.bezierCurveTo(56, 22, 62, 30, 64, 38);
    ctx.bezierCurveTo(66, 30, 72, 22, 82, 22);
    ctx.bezierCurveTo(114, 22, 118, 72, 64, 108);
    ctx.fill();
  },
  petal: (ctx) => {
    const g = ctx.createLinearGradient(64, 120, 64, 8);
    g.addColorStop(0, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,1)");
    ctx.fillStyle = g;
    petalPath(ctx, 64, 118, 108, 44, 0);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 112);
    ctx.lineTo(64, 40);
    ctx.stroke();
  },
  snowflake: (ctx) => {
    ctx.strokeStyle = "#fff";
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) snowArm(ctx, 64, 64, 56, (i / 6) * TAU, 7);
    softDot(ctx, 64, 64, 16, 0.4);
  },
  hexRing: (ctx) => {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 12;
    ctx.lineJoin = "round";
    polygon(ctx, 64, 64, 50, 6, Math.PI / 6);
    ctx.stroke();
  },
  hexDot: (ctx) => {
    softDot(ctx, 64, 64, 62, 0.05);
    ctx.fillStyle = "#fff";
    polygon(ctx, 64, 64, 30, 6, Math.PI / 6);
    ctx.fill();
  },
  flame: (ctx) => {
    const g = ctx.createLinearGradient(64, 120, 64, 6);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0.5)");
    ctx.fillStyle = g;
    flamePath(ctx, 64, 84, 76, 34);
    ctx.fill();
  },
  footprint: (ctx) => {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(64, 78, 20, 32, 0, 0, TAU);
    ctx.fill();
    const toes: Array<[number, number, number]> = [
      [44, 36, 8],
      [56, 28, 8],
      [69, 27, 8],
      [81, 33, 7],
    ];
    for (const [x, y, r] of toes) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  },
  drop: (ctx) => {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(64, 8);
    ctx.bezierCurveTo(80, 44, 96, 64, 96, 84);
    ctx.arc(64, 84, 32, 0, Math.PI);
    ctx.bezierCurveTo(32, 64, 48, 44, 64, 8);
    ctx.fill();
  },
  bubble: (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 30, 64, 64, 60);
    g.addColorStop(0, "rgba(255,255,255,0.08)");
    g.addColorStop(0.82, "rgba(255,255,255,0.35)");
    g.addColorStop(0.95, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath();
    ctx.ellipse(44, 42, 13, 8, -0.7, 0, TAU);
    ctx.fill();
  },
  confetti: (ctx) => {
    ctx.fillStyle = "#fff";
    ctx.fillRect(40, 20, 48, 88);
  },
  note: (ctx) => {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(44, 96, 22, 16, -0.4, 0, TAU);
    ctx.fill();
    ctx.fillRect(58, 16, 10, 82);
    ctx.beginPath();
    ctx.moveTo(68, 16);
    ctx.bezierCurveTo(96, 28, 104, 44, 92, 64);
    ctx.bezierCurveTo(96, 46, 84, 38, 68, 40);
    ctx.fill();
  },
  ring: (ctx) => {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, TAU);
    ctx.stroke();
  },
  sigilEmber: (ctx) => {
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      flamePath(ctx, 64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40, 15, 8, a + Math.PI / 2);
      ctx.fill();
    }
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(64, 64, 24, 0, TAU);
    ctx.stroke();
    softDot(ctx, 64, 64, 22, 0.2);
  },
  sigilFrost: (ctx) => {
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 2;
    polygon(ctx, 64, 64, 60, 6, 0);
    ctx.stroke();
    polygon(ctx, 64, 64, 46, 6, Math.PI / 6);
    ctx.stroke();
    ctx.strokeStyle = "#fff";
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) snowArm(ctx, 64, 64, 40, (i / 6) * TAU, 4);
  },
  sigilHex: (ctx) => {
    ctx.strokeStyle = "#fff";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    polygon(ctx, 64, 64, 58, 6, Math.PI / 6);
    ctx.stroke();
    ctx.lineWidth = 2;
    polygon(ctx, 64, 64, 44, 6, 0);
    ctx.stroke();
    polygon(ctx, 64, 64, 28, 6, Math.PI / 6);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i / 6) * TAU;
      polygon(ctx, 64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58, 5, 6, Math.PI / 6);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 28, 64 + Math.sin(a) * 28);
      ctx.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
      ctx.stroke();
    }
    polygon(ctx, 64, 64, 10, 6, Math.PI / 6);
    ctx.fill();
  },
  sigilVoid: (ctx) => {
    ctx.strokeStyle = "#fff";
    ctx.lineCap = "round";
    for (let arm = 0; arm < 3; arm++) {
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const f = i / 60;
        const a = arm * (TAU / 3) + f * Math.PI * 1.6;
        const r = 6 + f * 54;
        const x = 64 + Math.cos(a) * r;
        const y = 64 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.globalAlpha = 0.9;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, TAU);
    ctx.stroke();
  },
  sigilBloom: (ctx) => {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 10; i++) {
      petalPath(ctx, 64, 64, 60, 18, (i / 10) * TAU);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    for (let i = 0; i < 5; i++) {
      petalPath(ctx, 64, 64, 34, 14, (i / 5) * TAU + 0.3);
      ctx.fill();
    }
    softDot(ctx, 64, 64, 12, 0.5);
  },
  sigilStorm: (ctx) => {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.lineJoin = "miter";
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(64, 64);
      ctx.rotate((i / 4) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(8, -28);
      ctx.lineTo(-4, -34);
      ctx.lineTo(6, -54);
      ctx.stroke();
      ctx.restore();
    }
    softDot(ctx, 64, 64, 16, 0.3);
  },
  sigilWave: (ctx) => {
    // Rolling wave crests around a calm centre.
    ctx.strokeStyle = "#fff";
    ctx.lineCap = "round";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(64, 64);
      ctx.rotate((i / 6) * TAU);
      ctx.beginPath();
      // One crest: a curl swept clockwise along the ring.
      ctx.moveTo(-14, -46);
      ctx.quadraticCurveTo(0, -58, 14, -46);
      ctx.quadraticCurveTo(18, -38, 10, -36);
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(64, 64, 26, 0, TAU);
    ctx.stroke();
    softDot(ctx, 64, 64, 14, 0.3);
  },
  sigilStar: (ctx) => {
    // Constellation ring: a five-point star joined to a ring of small stars.
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, TAU);
    ctx.stroke();
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#fff";
    starPath(ctx, 64, 64, 46, 19, 5);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      starPath(ctx, 64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58, i % 2 ? 4 : 7, i % 2 ? 1.6 : 2.8, 4);
      ctx.fill();
    }
    softDot(ctx, 64, 64, 12, 0.3);
  },
  lantern: (ctx) => {
    // Paper sky lantern: glowing body, darker frame ribs, flame at the base.
    softDot(ctx, 64, 66, 62, 0.05);
    const body = ctx.createLinearGradient(0, 26, 0, 104);
    body.addColorStop(0, "rgba(255,255,255,0.75)");
    body.addColorStop(1, "rgba(255,255,255,1)");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(46, 28);
    ctx.lineTo(82, 28);
    ctx.quadraticCurveTo(92, 66, 80, 100);
    ctx.lineTo(48, 100);
    ctx.quadraticCurveTo(36, 66, 46, 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 2;
    for (const x of [56, 72]) {
      ctx.beginPath();
      ctx.moveTo(x, 30);
      ctx.lineTo(x + (x < 64 ? -2 : 2), 98);
      ctx.stroke();
    }
    softDot(ctx, 64, 96, 10, 0.5);
  },
  bulb: (ctx) => {
    // Christmas light bulb: glow, a rounded teardrop body pointing down, a small socket on top.
    softDot(ctx, 64, 72, 58, 0.08);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(52, 44);
    ctx.bezierCurveTo(34, 64, 44, 104, 64, 108);
    ctx.bezierCurveTo(84, 104, 94, 64, 76, 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillRect(52, 26, 24, 18);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(52, 32, 24, 3);
    ctx.fillRect(52, 38, 24, 3);
  },
  holly: (ctx) => {
    // Holly sprig: two spiky leaves fanning out, three berries where they meet.
    const leaf = (rot: number) => {
      ctx.save();
      ctx.translate(64, 70);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      const pts = 4;
      for (let i = 1; i <= pts; i++) {
        const x = (i / pts) * 54;
        ctx.quadraticCurveTo(x - 7, -7, x, -15 + (i === pts ? 13 : 0));
      }
      for (let i = pts - 1; i >= 0; i--) {
        const x = (i / pts) * 54;
        ctx.quadraticCurveTo(x + 7, 7, x, i === 0 ? 0 : 15);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    leaf(-Math.PI * 0.82);
    leaf(-Math.PI * 0.18);
    ctx.fillStyle = "#fff";
    for (const [x, y] of [
      [56, 72],
      [72, 72],
      [64, 84],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, TAU);
      ctx.fill();
    }
  },
  sigilWreath: (ctx) => {
    // Wreath: a ring of overlapping leaves, berry clusters at the quarters, a bow at the bottom.
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      ctx.save();
      ctx.translate(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46);
      ctx.rotate(a + (i % 2 ? 0.7 : -0.7));
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#fff";
    for (let q = 0; q < 4; q++) {
      const a = (q / 4) * TAU - Math.PI / 4;
      for (let k = 0; k < 3; k++) {
        const b = a + (k - 1) * 0.09;
        ctx.beginPath();
        ctx.arc(64 + Math.cos(b) * (46 + (k === 1 ? 4 : 0)), 64 + Math.sin(b) * (46 + (k === 1 ? 4 : 0)), 4, 0, TAU);
        ctx.fill();
      }
    }
    softDot(ctx, 64, 64, 14, 0.3);
  },
  beam: (ctx) => {
    // Vertical light column: bright at the base, fading upwards and to the sides.
    const v = ctx.createLinearGradient(0, 128, 0, 0);
    v.addColorStop(0, "rgba(255,255,255,1)");
    v.addColorStop(0.6, "rgba(255,255,255,0.35)");
    v.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalCompositeOperation = "destination-in";
    const h = ctx.createLinearGradient(0, 0, 128, 0);
    h.addColorStop(0, "rgba(255,255,255,0)");
    h.addColorStop(0.5, "rgba(255,255,255,1)");
    h.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = h;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalCompositeOperation = "source-over";
  },
};

export function isGlyphId(v: unknown): v is GlyphId {
  return typeof v === "string" && (GLYPH_IDS as readonly string[]).includes(v);
}

const canvasCache = new Map<GlyphId, HTMLCanvasElement | null>();
const textureCache = new Map<GlyphId, THREE.Texture>();

/** White-on-transparent canvas for `id`; null when canvas 2D is unavailable (tests / SSR). */
export function glyphCanvas(id: GlyphId): HTMLCanvasElement | null {
  if (canvasCache.has(id)) return canvasCache.get(id) ?? null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    if (typeof document !== "undefined") {
      const c = document.createElement("canvas");
      c.width = SIZE;
      c.height = SIZE;
      const ctx = c.getContext("2d");
      if (ctx && typeof ctx.createRadialGradient === "function") {
        DRAW[id](ctx);
        canvas = c;
      }
    }
  } catch {
    canvas = null;
  }
  canvasCache.set(id, canvas);
  return canvas;
}

/** Shared (cached) texture for a glyph. Never dispose it from a material. */
export function glyphTexture(id: GlyphId): THREE.Texture {
  const hit = textureCache.get(id);
  if (hit) return hit;
  const canvas = glyphCanvas(id);
  let tex: THREE.Texture;
  if (canvas) {
    tex = new THREE.CanvasTexture(canvas);
  } else {
    tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.userData.sharedGlyph = true;
  textureCache.set(id, tex);
  return tex;
}

/** Test seam. */
export function resetGlyphCachesForTests(): void {
  for (const tex of textureCache.values()) tex.dispose();
  textureCache.clear();
  canvasCache.clear();
}

/** Draw a tinted glyph onto another 2D context (thumbnails, nameplate ornaments). */
export function drawGlyph(
  ctx: CanvasRenderingContext2D,
  id: GlyphId,
  x: number,
  y: number,
  size: number,
  color: string,
  opts?: { rotation?: number; alpha?: number; additive?: boolean }
): void {
  const src = glyphCanvas(id);
  if (!src) return;
  const tinted = tintedGlyph(id, color);
  if (!tinted) return;
  ctx.save();
  ctx.globalAlpha = opts?.alpha ?? 1;
  if (opts?.additive) ctx.globalCompositeOperation = "lighter";
  ctx.translate(x, y);
  if (opts?.rotation) ctx.rotate(opts.rotation);
  ctx.drawImage(tinted, -size / 2, -size / 2, size, size);
  ctx.restore();
}

const tintedCache = new Map<string, HTMLCanvasElement>();

function tintedGlyph(id: GlyphId, color: string): HTMLCanvasElement | null {
  const key = `${id}#${color}`;
  const hit = tintedCache.get(key);
  if (hit) return hit;
  const src = glyphCanvas(id);
  if (!src) return null;
  const c = document.createElement("canvas");
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, SIZE);
  tintedCache.set(key, c);
  return c;
}

export function hexColor(n: number): string {
  return `#${(n >>> 0).toString(16).padStart(6, "0").slice(-6)}`;
}

const sizeScratch = new THREE.Vector2();

/**
 * Make a `THREE.Points` cloud size its sprites in world units under any camera.
 *
 * With an orthographic camera three.js treats `PointsMaterial.size` as screen pixels
 * (size attenuation only applies to perspective), so a 0.3 "world" spark renders sub-pixel.
 * This rescales `size` before each draw from the camera's world height on screen.
 */
export function makePointsWorldSized(points: THREE.Points, worldSize: number): void {
  const mat = points.material as THREE.PointsMaterial;
  points.userData.worldPointSize = worldSize;
  points.onBeforeRender = (renderer: THREE.WebGLRenderer, _scene: THREE.Scene, camera: THREE.Camera) => {
    const cam = camera as THREE.OrthographicCamera;
    if (!cam.isOrthographicCamera) {
      mat.size = worldSize;
      return;
    }
    renderer.getSize(sizeScratch);
    const worldH = (cam.top - cam.bottom) / (cam.zoom || 1);
    if (worldH <= 0) return;
    mat.size = (worldSize * sizeScratch.y) / worldH;
  };
}
