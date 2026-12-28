/** Draws a home's little pictures: starter looks, furniture and photos. Seen from the same side as the game. */
import type { HomeScene } from "./homesTypes.js";

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const LEVEL = 0.82;
const TOP = 1.06;
const LEFT = 0.88;
const RIGHT = 0.72;
type Point = readonly [number, number];

function shade(rgb: number, by: number): string {
  const c = (shift: number): number => Math.min(255, Math.round(((rgb >> shift) & 255) * by));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

/** Corners of a block's footprint, going round. */
function footprint(sides: number, radius: number, turn: number): Point[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = turn + (i * 2 * Math.PI) / sides;
    return [Math.cos(a) * radius, Math.sin(a) * radius] as const;
  });
}

const SQUARE = footprint(4, Math.SQRT1_2, Math.PI / 4);
const HEX = footprint(6, 0.5, 0);

/** On-screen place of a spot in the scene, in tiles. */
const project = (x: number, y: number, z: number): Point => [(x - z) * COS, (x + z) * SIN - y];

/** `me`: a picture to show where the photographer stood. */
export function drawScene(
  canvas: HTMLCanvasElement,
  scene: HomeScene,
  o: { width: number; height: number; pixelRatio?: number; background?: string; me?: CanvasImageSource | null }
): void {
  const dpr = o.pixelRatio ?? Math.min(2, globalThis.devicePixelRatio || 1);
  canvas.width = Math.round(o.width * dpr);
  canvas.height = Math.round(o.height * dpr);
  const g = canvas.getContext("2d");
  if (!g) return;
  if (o.background) {
    g.fillStyle = o.background;
    g.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Everything has to fit in.
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  const reach = (x: number, y: number, z: number): void => {
    const [u, v] = project(x, y, z);
    x0 = Math.min(x0, u - COS);
    x1 = Math.max(x1, u + COS);
    y0 = Math.min(y0, v - SIN);
    y1 = Math.max(y1, v + SIN);
  };
  scene.floor.forEach((color, i) => {
    if (color >= 0) reach(i % scene.w, 0, Math.floor(i / scene.w));
  });
  for (const [x, z, y] of scene.blocks) {
    reach(x!, y! * LEVEL, z!);
    reach(x!, (y! + 1) * LEVEL, z!);
  }
  if (!Number.isFinite(x0)) return;
  const pad = 8 * dpr;
  const scale = Math.min((canvas.width - 2 * pad) / (x1 - x0), (canvas.height - 2 * pad) / (y1 - y0), 60 * dpr);
  const ox = canvas.width / 2 - ((x0 + x1) / 2) * scale;
  const oy = canvas.height / 2 - ((y0 + y1) / 2) * scale;
  const at = (x: number, y: number, z: number): Point => {
    const [u, v] = project(x, y, z);
    return [ox + u * scale, oy + v * scale];
  };
  const fill = (points: readonly Point[], style: string): void => {
    g.beginPath();
    points.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v)));
    g.closePath();
    g.fillStyle = style;
    g.fill();
    // Closes the hairline between two neighbours.
    g.strokeStyle = style;
    g.lineWidth = 0.6 * dpr;
    g.stroke();
  };

  scene.floor.forEach((color, i) => {
    if (color < 0) return;
    const x = i % scene.w;
    const z = Math.floor(i / scene.w);
    fill(SQUARE.map(([dx, dz]) => at(x + dx, 0, z + dz)), shade(color, 1));
  });

  type Item = { x: number; z: number; y: number; draw: () => void };
  const items: Item[] = scene.blocks.map((b) => {
    const [x = 0, z = 0, y = 0, shape = 0, quarters = 4, color = 0, percent = 100, dir = 0] = b;
    const size = percent / 100;
    const low = y * LEVEL;
    const draw = (): void => {
      if (shape === 3) {
        const [u, v] = at(x, low + LEVEL / 2, z);
        const r = 0.46 * size * scale;
        const light = g.createRadialGradient(u - r * 0.3, v - r * 0.4, r * 0.1, u, v, r);
        light.addColorStop(0, shade(color, 1.25));
        light.addColorStop(1, shade(color, 0.75));
        g.beginPath();
        g.arc(u, v, r, 0, Math.PI * 2);
        g.fillStyle = light;
        g.fill();
        return;
      }
      const base = (shape === 1 ? HEX : SQUARE).map(([dx, dz]): Point => [x + dx * size, z + dz * size]);
      const height = (quarters / 4) * LEVEL;
      const [rx, rz] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[dir & 3]!;
      const top = (px: number, pz: number): Point =>
        shape === 2
          ? at(x, low + LEVEL, z)
          : at(px, low + (shape === 4 ? height * (0.5 + (px - x) * rx + (pz - z) * rz) : height), pz);
      const sides = base
        .map((a, i) => {
          const c = base[(i + 1) % base.length]!;
          return { a, c, nx: (a[0] + c[0]) / 2 - x, nz: (a[1] + c[1]) / 2 - z };
        })
        .filter((s) => s.nx + s.nz > 0.01)
        .sort((s, t) => s.nx + s.nz - (t.nx + t.nz));
      for (const s of sides) {
        const right = Math.max(0, s.nx) / (Math.max(0, s.nx) + Math.max(0, s.nz) || 1);
        fill(
          [at(s.a[0], low, s.a[1]), at(s.c[0], low, s.c[1]), top(...s.c), top(...s.a)],
          shade(color, LEFT + (RIGHT - LEFT) * right)
        );
      }
      if (shape !== 2) fill(base.map(([px, pz]) => top(px, pz)), shade(color, TOP));
    };
    return { x, z, y, draw };
  });
  items.sort((a, b) => a.x + a.z - (b.x + b.z) || a.y - b.y);
  for (const i of items) i.draw();

  if (scene.me && o.me) {
    // On top of everything and never tiny: a photo is about who took it.
    const [x, z, y] = scene.me;
    const [u, v] = at(x, y, z);
    const d = Math.max(1.2 * scale, 0.11 * canvas.width);
    g.fillStyle = "rgba(0,0,0,.28)";
    g.beginPath();
    g.ellipse(u, v, d * 0.36, d * 0.16, 0, 0, Math.PI * 2);
    g.fill();
    g.drawImage(o.me, u - d / 2, v - d * 0.95, d, d);
  }
}
