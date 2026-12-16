/**
 * Canvas thumbnails for any cosmetic Look - Wardrobe swatches, shop cards, Shaper catalog.
 * Drawn from the same data the in-world renderer uses, so a new design gets a thumbnail for free.
 */
import {
  auraOrbitDefs,
  getCosmeticPrefabDef,
  isAuraPrefabDef,
  isTrailPrefabDef,
  type AuraPrefabDef,
  type KenneySpriteRef,
  type TrailPrefabDef,
} from "./cosmeticPrefabRegistry.js";
import {
  bubbleLookFor,
  deployableLookFor,
  nameplateLookFor,
  paintBubble,
  paintNameplateOrnaments,
  paintNameplatePill,
} from "./cosmeticLooks.js";
import { drawGlyph, glyphCanvas, hexColor } from "./procGlyphs.js";

const S = 96;
const cache = new Map<string, string | null>();

function makeCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof ctx.createRadialGradient !== "function") return null;
  // glyphCanvas needs a working 2D context too.
  if (!glyphCanvas("soft")) return null;
  return { canvas, ctx };
}

function spriteGlyph(ref: KenneySpriteRef | undefined): ref is KenneySpriteRef & { glyph: NonNullable<KenneySpriteRef["glyph"]> } {
  return Boolean(ref?.glyph);
}

function drawAura(ctx: CanvasRenderingContext2D, def: AuraPrefabDef): void {
  const cx = S / 2;
  const cy = S / 2 + 6;
  const rainbow = Boolean(def.hueCycleHz);
  const glowColor = rainbow ? "#ff6bd6" : hexColor(def.glow.tint);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.62); // floor perspective
  drawGlyph(ctx, "soft", 0, 0, S * 0.98, glowColor, { alpha: 0.85, additive: true });
  if (rainbow) {
    drawGlyph(ctx, "soft", -14, 4, S * 0.6, "#4cc9ff", { alpha: 0.6, additive: true });
    drawGlyph(ctx, "soft", 14, -4, S * 0.6, "#ffd23f", { alpha: 0.6, additive: true });
  }
  for (const layer of [...(def.sigils ?? []).slice().reverse(), ...(def.twirl ? [def.twirl] : [])]) {
    if (!spriteGlyph(layer)) continue;
    const size = (layer.size ?? 1.3) / 2.5 * S;
    drawGlyph(ctx, layer.glyph, 0, 0, size, hexColor(layer.tint ?? 0xffffff), {
      alpha: Math.min(1, (layer.opacity ?? 0.8) + 0.15),
      additive: true,
      rotation: 0.3,
    });
  }
  ctx.restore();
  if (def.beam) {
    const g = ctx.createLinearGradient(0, cy, 0, cy - S * 0.8);
    g.addColorStop(0, `${hexColor(def.beam.tint)}aa`);
    g.addColorStop(1, `${hexColor(def.beam.tint)}00`);
    ctx.fillStyle = g;
    ctx.fillRect(cx - S * 0.13, cy - S * 0.8, S * 0.26, S * 0.8);
  }
  // A few particles from rise / orbit layers.
  const motes = [
    ...(def.rise ?? []).map((r) => r.sprite),
    ...auraOrbitDefs(def).map((o) => o.sprite),
  ].filter(spriteGlyph);
  const spots: Array<[number, number, number]> = [
    [0.28, 0.3, 1],
    [0.72, 0.22, 0.85],
    [0.18, 0.62, 0.75],
    [0.82, 0.55, 1],
    [0.5, 0.12, 0.7],
  ];
  motes.forEach((m, mi) => {
    spots.forEach(([fx, fy, k], i) => {
      if ((i + mi) % (motes.length > 1 ? 2 : 1) !== 0) return;
      drawGlyph(ctx, m.glyph, fx * S, fy * S, 18 * k, hexColor(m.tint ?? 0xffffff), {
        additive: m.additive !== false,
        rotation: i,
      });
    });
  });
}

function trailTint(def: TrailPrefabDef, i: number, fallback: number): string {
  if (def.hueCycle) return `hsl(${(i * 70) % 360} 90% 60%)`;
  if (def.palette?.length) return hexColor(def.palette[i % def.palette.length]!);
  return hexColor(fallback);
}

function drawTrail(ctx: CanvasRenderingContext2D, def: TrailPrefabDef): void {
  const steps = def.footprints ? 4 : 6;
  for (let i = 0; i < steps; i++) {
    const f = i / (steps - 1);
    let x = S * (0.16 + f * 0.68);
    let y = S * (0.82 - f * 0.6);
    if (def.footprints) {
      const side = i % 2 ? 1 : -1;
      x += side * 7;
      y += side * 7;
    }
    const alpha = 0.35 + 0.65 * f;
    const splat = def.ground.splat;
    const sprite = def.ground.sprite;
    if (def.ground.glow && spriteGlyph(def.ground.glow)) {
      drawGlyph(ctx, def.ground.glow.glyph, x, y, 34, hexColor(def.ground.glow.tint ?? 0xffffff), {
        alpha: alpha * 0.8,
        additive: true,
      });
    }
    if (splat) {
      drawGlyph(ctx, "soft", x, y, 40, trailTint(def, i, splat.tint), { alpha });
    } else if (spriteGlyph(sprite)) {
      drawGlyph(ctx, sprite.glyph, x, y, def.footprints ? 22 : 26, trailTint(def, i, sprite.tint ?? 0xffffff), {
        alpha,
        rotation: def.ground.orientToMotion ? Math.PI / 4 : i * 1.3,
        additive: sprite.additive,
      });
    }
  }
  if (def.rise && spriteGlyph(def.rise.sprite)) {
    for (const [fx, fy] of [
      [0.62, 0.18],
      [0.38, 0.38],
      [0.86, 0.38],
    ] as const) {
      drawGlyph(ctx, def.rise.sprite.glyph, fx * S, fy * S, 16, hexColor(def.rise.sprite.tint ?? 0xffffff), {
        additive: def.rise.sprite.additive !== false,
      });
    }
  }
}

function drawNameplate(ctx: CanvasRenderingContext2D, presetId: string): boolean {
  const look = nameplateLookFor(presetId);
  if (!look) return false;
  const w = 88;
  const h = 30;
  const x = (S - w) / 2;
  const y = (S - h) / 2;
  paintNameplatePill(ctx, look, x, y, w, h, 9, "rgba(0,0,0,0.6)");
  ctx.font = '700 15px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = look.text ?? "#e8edf2";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Name", S / 2, S / 2 + 1);
  paintNameplateOrnaments(ctx, look, x, y, w, h);
  return true;
}

function drawBubble(ctx: CanvasRenderingContext2D, presetId: string): boolean {
  const look = bubbleLookFor(presetId);
  if (!look) return false;
  const w = 80;
  const h = 42;
  ctx.save();
  ctx.translate((S - w) / 2, (S - h) / 2 - 4);
  paintBubble(ctx, look, w, h, 1);
  // Tail.
  ctx.fillStyle = look.fill[1];
  ctx.strokeStyle = look.stroke;
  ctx.lineWidth = look.strokeWidth ?? 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.3, h - 1);
  ctx.lineTo(w * 0.24, h + 11);
  ctx.lineTo(w * 0.44, h - 1);
  ctx.fill();
  ctx.stroke();
  ctx.font = look.font ?? '600 17px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = look.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Hi!", w / 2, h / 2 + 1);
  ctx.restore();
  return true;
}

function drawDeployable(ctx: CanvasRenderingContext2D, presetId: string): boolean {
  const look = deployableLookFor(presetId);
  if (!look) return false;
  look.palette.slice(0, 3).forEach((c, i) => {
    const a = (i / 3) * Math.PI * 2;
    drawGlyph(ctx, "soft", S / 2 + Math.cos(a) * 14, S / 2 + Math.sin(a) * 14, S * 0.7, hexColor(c), {
      alpha: 0.55,
      additive: true,
    });
  });
  ctx.font = `${Math.round(S * 0.5)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(look.emoji, S / 2, S / 2 + 3);
  return true;
}

/**
 * PNG data URL thumbnail for a glyph-based Look (Shaper collection); null for legacy Kenney
 * presets (they keep their tinted sprite swatch) and when canvas is unavailable.
 */
export function cosmeticThumbnailDataUrl(presetId: string | null | undefined): string | null {
  if (!presetId) return null;
  if (cache.has(presetId)) return cache.get(presetId) ?? null;
  let url: string | null = null;
  const surface = makeCanvas();
  if (surface) {
    const { canvas, ctx } = surface;
    let drawn = false;
    const def = getCosmeticPrefabDef(presetId);
    if (def && isAuraPrefabDef(def) && spriteGlyph(def.twirl)) {
      drawAura(ctx, def);
      drawn = true;
    } else if (def && isTrailPrefabDef(def) && !def.ground.sprite?.file && !def.ground.glow?.file) {
      drawTrail(ctx, def);
      drawn = true;
    } else if (!def) {
      drawn =
        drawNameplate(ctx, presetId) || drawBubble(ctx, presetId) || drawDeployable(ctx, presetId);
    }
    if (drawn) {
      try {
        url = canvas.toDataURL("image/png");
      } catch {
        url = null;
      }
    }
  }
  cache.set(presetId, url);
  return url;
}

export function resetCosmeticThumbnailCacheForTests(): void {
  cache.clear();
}
