/** Draws the world map: sea, regions, routes, islands, names. Knows nothing about windows or messages. */
import { boxOf, CELL, CORE_REGION, islandWidth, steady, toScreen, type Camera, type Place, type Route, type Size } from "./atlasLayout.js";
import { rgbToHsv } from "../game/blockStyle.js";
import type { Island } from "./atlasPreviews.js";
import type { AtlasRoom } from "./atlasTypes.js";

export type Shown = {
  room: AtlasRoom;
  place: Place;
  players: number;
  /** Short words for what is going on, "" when nothing is. */
  activity: string;
  live: boolean;
  /** Name of a game anybody can start there, "" when there is none. */
  toPlay: string;
  visited: boolean;
  saved: boolean;
  fresh: boolean;
  /** Left out by the search or the filter: still there, but faint. */
  faint: boolean;
};

export type Scene = {
  /** From back to front. */
  islands: readonly Shown[];
  routes: readonly Route[];
  byId: ReadonlyMap<string, Shown>;
  regionName: (region: number) => string;
  picture: (roomId: string) => Island | null;
  here: string | null;
  focus: string | null;
  hover: string | null;
  words: { fresh: string };
  /** Guests have not been anywhere, which is no reason for fog. */
  fog: boolean;
};

const GOLD = "#ffcf57";
const FONT = `"Mulish", "Muli", system-ui, sans-serif`;
const TAU = Math.PI * 2;

/** How an island lies on the screen: `x`, `y` is the middle of its ground. */
export function islandBox(s: Shown, cam: Camera, view: Size, picture: Island | null) {
  const at = toScreen(s.place, cam, view);
  const w = islandWidth(s.room) * cam.scale;
  const h = w * (picture?.aspect ?? 0.72);
  return { ...at, w, h, left: at.x - w / 2, top: at.y + w * 0.36 - h };
}

const regionHue = (region: number): number => (region === CORE_REGION ? 170 : (190 + region * 47) % 360);

/** Hue and saturation of a room, always as light as asked for, so that a dark room can be seen as well. */
export const roomColor = (room: Pick<AtlasRoom, "hueDeg" | "neutral">, light = 44): string => {
  if (room.neutral?.startsWith("#")) {
    const { h, s } = rgbToHsv(parseInt(room.neutral.slice(1), 16));
    return `hsl(${Math.round(h)} ${Math.round(Math.min(s, 0.6) * 100)}% ${light}%)`;
  }
  if (room.neutral === "white") return `hsl(214 24% ${light + 30}%)`;
  if (room.neutral) return `hsl(217 14% ${light - (room.neutral === "black" ? 18 : 4)}%)`;
  return `hsl(${room.hueDeg ?? 196} 42% ${light}%)`;
};

/** An island for a room without a picture (yet): its real shape and color, and one landmark. */
function plainIsland(ctx: CanvasRenderingContext2D, s: Shown, x: number, y: number, w: number): void {
  const { width, depth } = s.room;
  const total = Math.max(1, width + depth);
  const unit = w / total;
  // Corners of the floor, seen like the rooms are.
  const point = (a: number, b: number): [number, number] => [
    x + (a - b - (width - depth) / 2) * unit,
    y + (a + b - total / 2) * unit * 0.64,
  ];
  const poly = (points: Array<[number, number]>, fill: string): void => {
    ctx.beginPath();
    for (const [px, py] of points) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const down = ([px, py]: [number, number], by: number): [number, number] => [px, py + by];
  const slab = (a0: number, b0: number, a1: number, b1: number, lift: number, thick: number, light: number): void => {
    const [back, right, front, left] = [point(a0, b0), point(a1, b0), point(a1, b1), point(a0, b1)].map((p) => down(p, -lift)) as [
      [number, number], [number, number], [number, number], [number, number],
    ];
    poly([left, front, down(front, thick), down(left, thick)], roomColor(s.room, light - 18));
    poly([right, front, down(front, thick), down(right, thick)], roomColor(s.room, light - 24));
    poly([back, right, front, left], roomColor(s.room, light));
  };
  slab(0, 0, width, depth, 0, w * 0.045, 40);
  if (s.room.kind !== "core" && s.room.preview) return;
  const side = Math.min(width, depth) * 0.2;
  const [a, b] = [width / 2 - side / 2, depth / 2 - side / 2];
  const high = w * 0.13;
  slab(a, b, a + side, b + side, high, high, 60);
}

function pill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  o: { fill: string; color: string; size: number; dot?: string; align?: "left" | "center" }
): number {
  ctx.font = `700 ${o.size}px ${FONT}`;
  const dot = o.dot ? o.size * 0.9 : 0;
  const pad = o.size * 0.55;
  const w = ctx.measureText(text).width + pad * 2 + dot;
  const h = o.size * 1.6;
  const left = o.align === "left" ? x : x - w / 2;
  ctx.fillStyle = o.fill;
  ctx.beginPath();
  ctx.roundRect(left, y - h / 2, w, h, h / 2);
  ctx.fill();
  if (o.dot) {
    ctx.fillStyle = o.dot;
    ctx.beginPath();
    ctx.arc(left + pad + o.size * 0.28, y, o.size * 0.28, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = o.color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + pad + dot, y + o.size * 0.06);
  return w;
}

export const shorten = (text: string, max: number): string => {
  const letters = [...text];
  return letters.length > max ? `${letters.slice(0, max - 1).join("").trimEnd()}…` : text;
};

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
}

/** Small waves that move with the map, so that dragging feels like sailing. */
function sea(ctx: CanvasRenderingContext2D, cam: Camera, view: Size): void {
  if (cam.scale < 0.3) return;
  const step = 120;
  const [w, h] = [view.width / cam.scale / 2, view.height / cam.scale / 2];
  ctx.strokeStyle = "rgba(150,190,235,.09)";
  ctx.lineWidth = Math.max(1, 1.4 * cam.scale);
  ctx.beginPath();
  for (let gx = Math.floor((cam.x - w) / step); gx <= (cam.x + w) / step; gx++) {
    for (let gy = Math.floor((cam.y - h) / step); gy <= (cam.y + h) / step; gy++) {
      const s = steady(`${gx},${gy}`);
      if (s < 0.45) continue;
      const p = toScreen({ x: (gx + s) * step, y: (gy + ((s * 7) % 1)) * step }, cam, view);
      const r = 7 * cam.scale;
      ctx.moveTo(p.x - r * 2, p.y);
      ctx.quadraticCurveTo(p.x - r, p.y - r * 0.8, p.x, p.y);
      ctx.quadraticCurveTo(p.x + r, p.y + r * 0.8, p.x + r * 2, p.y);
    }
  }
  ctx.stroke();
}

/** Shallow water around the islands of one region, so that they read as one group. */
function regions(ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, view: Size): void {
  const groups = new Map<number, Shown[]>();
  for (const s of scene.islands) {
    const g = groups.get(s.place.region);
    if (g) g.push(s);
    else groups.set(s.place.region, [s]);
  }
  for (const [region, group] of groups) {
    const hue = regionHue(region);
    for (const [grow, alpha] of [[0.86, 0.1], [0.68, 0.16]] as const) {
      ctx.beginPath();
      for (const s of group) {
        const p = toScreen(s.place, cam, view);
        const r = CELL * grow * cam.scale;
        ctx.moveTo(p.x + r, p.y);
        ctx.ellipse(p.x, p.y, r, r * 0.72, 0, 0, TAU);
      }
      ctx.fillStyle = `hsl(${hue} 60% 62% / ${alpha})`;
      ctx.fill();
    }
    const box = boxOf(group.map((s) => s.place));
    const top = toScreen({ x: (box.minX + box.maxX) / 2, y: box.minY - CELL * 0.6 }, cam, view);
    const size = Math.min(17, Math.max(9.5, 15 * Math.sqrt(cam.scale)));
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = `hsl(${hue} 70% 80% / .75)`;
    const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
    spaced.letterSpacing = `${size * 0.14}px`;
    ctx.fillText(scene.regionName(region).toLocaleUpperCase(), top.x, top.y);
    spaced.letterSpacing = "0px";
  }
}

function routes(ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, view: Size): void {
  ctx.lineCap = "round";
  for (const kind of ["sea", "way"] as const) {
    for (const r of scene.routes) {
      if (r.kind !== kind) continue;
      const [a, b] = [scene.byId.get(r.a), scene.byId.get(r.b)];
      if (!a || !b) continue;
      const [p, q] = [toScreen(a.place, cam, view), toScreen(b.place, cam, view)];
      const chosen = scene.focus === r.a || scene.focus === r.b;
      const bend = (steady(`${r.a}${r.b}`) - 0.5) * 0.28;
      const mid = { x: (p.x + q.x) / 2 - (q.y - p.y) * bend, y: (p.y + q.y) / 2 + (q.x - p.x) * bend * 0.6 };
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(mid.x, mid.y, q.x, q.y);
      ctx.globalAlpha = a.faint || b.faint ? 0.3 : 1;
      if (kind === "sea") {
        ctx.setLineDash([1, 8 * Math.max(0.6, cam.scale)]);
        ctx.lineWidth = Math.max(1.4, 2.6 * cam.scale);
        ctx.strokeStyle = "rgba(170,200,235,.34)";
      } else {
        ctx.setLineDash([]);
        ctx.lineWidth = Math.min(9, Math.max(2.5, 7 * cam.scale));
        ctx.strokeStyle = "rgba(8,16,32,.4)";
        ctx.stroke();
        ctx.lineWidth = Math.min(4, Math.max(1.2, 3 * cam.scale));
        ctx.strokeStyle = chosen ? "rgba(255,207,87,.85)" : "rgba(140,200,240,.42)";
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

function island(ctx: CanvasRenderingContext2D, scene: Scene, s: Shown, cam: Camera, view: Size, beat: number): void {
  const picture = scene.picture(s.room.id);
  const b = islandBox(s, cam, view, picture);
  if (b.x + b.w < 0 || b.x - b.w > view.width || b.y + b.w < 0 || b.y - b.w > view.height) return;
  const foggy = scene.fog && !s.visited;
  const chosen = scene.focus === s.room.id;
  const hover = scene.hover === s.room.id;
  ctx.globalAlpha = s.faint ? 0.22 : 1;

  // Shallow water, so that also a dark room stands out from the sea.
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + b.w * 0.09, b.w * 0.56, b.w * 0.36, 0, 0, TAU);
  ctx.fillStyle = foggy ? "rgba(150,195,230,.13)" : "rgba(160,215,245,.26)";
  ctx.fill();
  if (chosen || hover) {
    ctx.lineWidth = Math.max(1.5, (chosen ? 3 : 2) * Math.min(1.2, cam.scale));
    ctx.strokeStyle = chosen ? GOLD : "rgba(200,225,255,.7)";
    ctx.stroke();
  }
  if ((s.live || s.players > 0) && !s.faint) {
    const grow = 1 + beat * 0.22;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + b.w * 0.09, b.w * 0.56 * grow, b.w * 0.36 * grow, 0, 0, TAU);
    ctx.lineWidth = 2;
    ctx.strokeStyle = s.live ? `rgba(255,207,87,${0.8 * (1 - beat)})` : `rgba(80,222,160,${0.6 * (1 - beat)})`;
    ctx.stroke();
  }

  if (foggy) ctx.globalAlpha *= 0.72;
  if (picture) ctx.drawImage(picture.image, b.left, b.top, b.w, b.h);
  else plainIsland(ctx, s, b.x, b.y, b.w * 0.94);
  if (!foggy) return void (ctx.globalAlpha = 1);

  // Nobody told you about this one yet: a few banks of mist over its shore.
  ctx.globalAlpha = s.faint ? 0.16 : 1;
  const drift = steady(s.room.id);
  for (let i = 0; i < 3; i++) {
    const x = b.x + (i - 1) * b.w * 0.32;
    const y = b.y + b.w * (0.24 - Math.abs(i - 1) * 0.1 + 0.05 * Math.sin(i * 2.1 + drift * 6));
    const r = b.w * (0.3 + 0.05 * Math.sin(i * 1.7 + drift * 9));
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, "rgba(176,203,236,.5)");
    g.addColorStop(0.45, "rgba(176,203,236,.24)");
    g.addColorStop(1, "rgba(176,203,236,0)");
    // Mist lies flat on the water.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.42);
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

type Rect = [number, number, number, number];
const overlaps = (a: Rect, b: Rect): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Names and badges. The important ones first; a name that would lie on another one is left out. */
function names(ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, view: Size, beat: number): void {
  const weight = (s: Shown): number =>
    (s.room.id === scene.focus || s.room.id === scene.hover ? 1000 : 0) +
    (s.room.id === scene.here ? 500 : 0) +
    (s.live ? 200 : 0) +
    Math.min(100, s.players * 10) +
    (s.room.kind === "core" ? 60 : 0) +
    (s.saved ? 40 : 0);
  const taken: Rect[] = [];
  const size = Math.min(14, Math.max(10.5, 12.5 * Math.sqrt(cam.scale)));
  for (const s of [...scene.islands].sort((a, b) => weight(b) - weight(a))) {
    const b = islandBox(s, cam, view, scene.picture(s.room.id));
    if (b.x < -80 || b.x > view.width + 80 || b.y < -80 || b.y > view.height + 80) continue;
    const important = weight(s) >= 200 || s.players > 0;
    ctx.globalAlpha = s.faint ? 0.25 : 1;

    if (s.players > 0 && !s.faint) {
      pill(ctx, String(s.players), b.x + b.w * 0.36, b.top + b.h * 0.1, {
        fill: "rgba(9,34,34,.92)", color: "#c9ffe6", size: Math.max(10, size * 0.92), dot: "#4ce0a0",
      });
    }
    if (s.room.id === scene.here) {
      const y = b.y - b.w * 0.06 - Math.abs(Math.sin(beat * Math.PI)) * 5;
      ctx.fillStyle = GOLD;
      ctx.strokeStyle = "#3b2a05";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x, y - 13, 8, Math.PI * 0.85, Math.PI * 0.15);
      ctx.lineTo(b.x, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#3b2a05";
      ctx.beginPath();
      ctx.arc(b.x, y - 14, 3, 0, TAU);
      ctx.fill();
    }

    if (cam.scale < 0.42 && !important && s.room.kind !== "core") continue;
    const text = shorten(s.room.name, cam.scale > 1.1 ? 30 : 20);
    ctx.font = `700 ${size}px ${FONT}`;
    const w = ctx.measureText(text).width + (s.saved ? size * 1.3 : 0);
    const y = b.y + b.w * 0.42 + size;
    const lines = 1 + (s.activity ? 1 : 0);
    const rect: Rect = [b.x - w / 2 - 3, y - size, b.x + w / 2 + 3, y + size * (lines * 1.6 - 0.8)];
    if (taken.some((r) => overlaps(r, rect))) continue;
    taken.push(rect);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgba(6,13,28,.88)";
    const left = b.x - w / 2;
    ctx.strokeText(text, left, y);
    ctx.fillStyle = s.room.id === scene.focus ? GOLD : scene.fog && !s.visited ? "#b9c8de" : "#f4f8ff";
    ctx.fillText(text, left, y);
    if (s.saved) {
      ctx.fillStyle = GOLD;
      star(ctx, left + w - size * 0.45, y, size * 0.5);
    }
    if (s.faint) continue;
    if (s.activity) {
      pill(ctx, shorten(s.activity, 26), b.x, y + size * 1.6, { fill: GOLD, color: "#2c2005", size: size * 0.86 });
    } else if (s.fresh && cam.scale > 0.6) {
      pill(ctx, scene.words.fresh, b.x - b.w * 0.36, b.top + b.h * 0.1, { fill: "rgba(37,99,156,.92)", color: "#dff1ff", size: size * 0.8 });
    }
  }
  ctx.globalAlpha = 1;
}

/** `beat` runs from 0 to 1 again and again; keep it at 0 for people who want no motion. */
export function drawAtlas(ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, view: Size, beat: number): void {
  ctx.clearRect(0, 0, view.width, view.height);
  sea(ctx, cam, view);
  regions(ctx, scene, cam, view);
  routes(ctx, scene, cam, view);
  for (const s of scene.islands) island(ctx, scene, s, cam, view, beat);
  names(ctx, scene, cam, view, beat);
}

/** The island under a screen point, the frontmost first. */
export function islandAt(scene: Scene, x: number, y: number, cam: Camera, view: Size): string | null {
  for (let i = scene.islands.length - 1; i >= 0; i--) {
    const s = scene.islands[i]!;
    const b = islandBox(s, cam, view, null);
    // At least a fingertip wide, however small the island is drawn.
    const rx = Math.max(16, b.w * 0.54);
    const ry = Math.max(16, b.w * 0.4);
    if (((x - b.x) / rx) ** 2 + ((y - b.y) / ry) ** 2 <= 1) return s.room.id;
  }
  return null;
}
