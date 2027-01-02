/** Everything there is to see. Heights and widths are in meters; `cam` turns them into pixels. */
import { airAt as farAirAt, heavens, hueOf, orb } from "./cosmos.js";
import { starry } from "./places.js";
import { noise, swellAt, B } from "./rules.js";

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mix = (a, b, k) => a + (b - a) * k;
/** How much of the way to go in this frame, the same at every frame rate. */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/** `ground`: the pixel at which the cloth is, which can be far below the window. */
export function camera() {
  const cam = { x: 0, view: 11, k: 40, ground: 500, width: 0, height: 0, left: 0, tall: 40, gap: 14, base: 0 };
  cam.X = (x) => (x - cam.left) * cam.k;
  cam.Y = (y) => cam.ground - y * cam.k;
  cam.heightAt = (py) => (cam.ground - py) / cam.k;
  /** Four rows of people on the cloth, the first one in front. You are in the second. */
  cam.row = (r) => cam.ground + (1 - r) * cam.gap;
  return cam;
}

const PATCHES = ["#f2b632", "#f58b3d", "#ef6f5e", "#fff0cf", "#3fb0c4", "#7a63c9", "#f7cf6b", "#f9a26c"];
/** What color the air has at which height. */
const AIR = [
  [0, [255, 226, 190]],
  [7, [150, 214, 244]],
  [24, [82, 158, 226]],
  [55, [48, 86, 182]],
  [95, [36, 38, 112]],
  [150, [14, 12, 44]],
];

function airAt(h, air) {
  let i = 0;
  while (i < air.length - 2 && h > air[i + 1][0]) i++;
  const [a, b] = [air[i], air[i + 1]];
  const k = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
  return `rgb(${a[1].map((v, j) => Math.round(mix(v, b[1][j], k))).join()})`;
}

export function hexagon(g, x, y, r, squash = 1) {
  g.beginPath();
  for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r * squash);
  g.closePath();
}

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(clamp(v * k, 0, 255))).join()})`;
};

/** One block, as they are in Space. `x`, `y`: the middle of its top. */
function block(g, x, y, s, h, color) {
  const [w, d] = [s, s * 0.5];
  const face = (c, ...p) => {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.fill();
  };
  face(shade(color, 0.62), x - w, y, x, y + d, x, y + d + h, x - w, y + h);
  face(shade(color, 0.8), x + w, y, x, y + d, x, y + d + h, x + w, y + h);
  face(color, x, y - d, x + w, y, x, y + d, x - w, y);
}

/** A little island that floats by, drawn once. */
function island(seed) {
  const n = 2 + Math.floor(noise(seed) * 2);
  const s = 14;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 240;
  const g = canvas.getContext("2d");
  const at = (x, z, y) => [120 + (x - z) * s, 120 + (x + z) * s * 0.5 - y * s];
  const ground = ["#7fc58a", "#8ec7e8", "#e7c98b", "#b7a6e6"][Math.floor(noise(seed + 1) * 4)];
  for (let x = -n; x <= n; x++)
    for (let z = -n; z <= n; z++) {
      const r = noise(seed + x * 13 + z * 57);
      if (Math.abs(x) + Math.abs(z) > n + 1 && r < 0.6) continue;
      const deep = 1 + Math.floor((n + 1 - Math.max(Math.abs(x), Math.abs(z))) * (0.6 + r));
      const [px, py] = at(x, z, 0);
      block(g, px, py, s, deep * s * 0.8, ground);
      if (r > 0.86) {
        const c = ["#d94f70", "#5f4bb6", "#f2b632", "#2ba6b8"][Math.floor(r * 977) % 4];
        const high = 1 + (Math.floor(r * 311) % 3);
        for (let y = 1; y <= high; y++) block(g, ...at(x, z, y), s, s, c);
      } else if (r > 0.7) {
        block(g, ...at(x, z, 1), s * 0.4, s, "#8a5a3c");
        for (const [y, k] of [[1.7, 0.9], [2.4, 0.65], [3, 0.38]]) block(g, ...at(x, z, y), s * k, s * 0.7, "#3f9d6b");
      }
    }
  return canvas;
}

const islands = Array.from({ length: 9 }, (_, i) => ({
  x: (i % 2 ? 1 : -1) * (9 + noise(i * 7 + 3) * 30),
  y: 7 + i * 6.5 + noise(i * 7 + 1) * 4,
  size: 5 + noise(i * 7 + 2) * 5,
  far: 0.45 + noise(i * 7 + 4) * 0.35,
  seed: i * 131 + 5,
  picture: null,
}));
const clouds = Array.from({ length: 22 }, (_, i) => ({ x: (noise(i * 5 + 900) - 0.5) * 90, y: 10 + i * 3.2 + noise(i * 5 + 901) * 4, s: 0.9 + noise(i * 5 + 902) * 1.4, far: 0.35 + noise(i * 5 + 903) * 0.6 }));
/** Without an end above them, the clouds close to a sea far up. */
const sea = Array.from({ length: 34 }, (_, i) => ({ x: (noise(i * 5 + 700) - 0.5) * 90, y: 65 + noise(i * 5 + 701) * 7, s: 1.6 + noise(i * 5 + 702) * 2.6, far: 0.4 + noise(i * 5 + 703) * 0.6 }));
const stars = Array.from({ length: 130 }, (_, i) => ({ x: noise(i * 3 + 40), y: 62 + noise(i * 3 + 41) ** 1.4 * 190, s: 0.8 + noise(i * 3 + 42) * 1.6 }));

/** `place`: see `places.js`. `endless`: there is something above it all. `fast`: pixels that the world went by since the last picture. */
export function sky(g, cam, ms, calm, place, endless = false, fast = 0) {
  const { width: W, height: H } = cam;
  const ground = Math.min(cam.ground, H);
  const air = g.createLinearGradient(0, 0, 0, ground);
  const colorAt = endless ? farAirAt : (h) => airAt(h, place.air ?? AIR);
  for (let i = 0; i <= 8; i++) air.addColorStop(i / 8, colorAt(cam.heightAt((ground * i) / 8)));
  g.fillStyle = air;
  g.fillRect(0, 0, W, H);
  const seconds = calm ? 0 : ms / 1000;

  if (endless) heavens(g, cam, seconds, calm ? 0 : fast);
  if (place.stars && !endless) starry(g, cam, seconds, place.stars);
  g.fillStyle = "#fff";
  for (const s of endless ? [] : stars) {
    const y = cam.Y(s.y);
    if (y < 0 || y > ground) continue;
    g.globalAlpha = clamp((s.y - 60) / 40, 0, 1) * (0.55 + 0.45 * Math.sin(seconds * 1.3 + s.x * 90));
    g.fillRect(((((s.x * W * 1.3 - cam.x * 2) % W) + W) % W), y, s.s, s.s);
  }
  g.globalAlpha = 1;

  // The sun low over the edge, and the moon far up.
  const sun = [W * 0.76 - cam.x * 1.5, cam.Y(6.5)];
  const wide = Math.max(60, cam.k * 3.6);
  if (!place.air && sun[1] < H + wide) {
    const glow = g.createRadialGradient(...sun, 0, ...sun, wide);
    glow.addColorStop(0, "rgba(255,244,214,.95)");
    glow.addColorStop(0.16, "rgba(255,232,180,.5)");
    glow.addColorStop(1, "rgba(255,226,170,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, W, ground);
  }
  const moon = cam.Y(118);
  if (moon > -80 && !endless && !place.air) {
    const r = clamp(cam.k * 7, 26, 70);
    g.fillStyle = "#f4efdf";
    hexagon(g, W * 0.24 - cam.x * 1.2, moon, r);
    g.fill();
    g.fillStyle = "rgba(170,160,190,.45)";
    for (const [dx, dy, s] of [[-0.35, -0.2, 0.22], [0.25, 0.25, 0.3], [0.3, -0.4, 0.14]]) {
      hexagon(g, W * 0.24 - cam.x * 1.2 + dx * r, moon + dy * r, r * s);
      g.fill();
    }
  }

  for (const c of place.islands ? islands : []) {
    const y = cam.Y(c.y) + Math.sin(seconds * 0.5 + c.seed) * 4;
    const w = clamp(cam.k * c.size, 60, 260) * 1.5;
    const x = W / 2 + (c.x - cam.x) * Math.max(cam.k, 9) * c.far;
    if (y < -w || y > ground + w || x < -w || x > W + w) continue;
    c.picture ??= island(c.seed);
    g.globalAlpha = 0.92;
    g.drawImage(c.picture, x - w / 2, y - w / 2, w, w);
    g.globalAlpha = 1;
  }

  const [light, mid, dark] = place.clouds ?? [];
  for (const c of !light ? [] : endless ? [...clouds.slice(0, 13), ...sea] : clouds) {
    const y = cam.Y(c.y);
    const s = clamp(cam.k * c.s, 8, 46);
    const span = 100 * Math.max(cam.k, 8) * c.far;
    const x = W / 2 + ((((c.x - cam.x + seconds * 0.35 * c.far + 50) * Math.max(cam.k, 8) * c.far) % span) + span) % span - span / 2;
    if (y < -60 || y > ground + 20 || x < -90 || x > W + 90) continue;
    g.globalAlpha = 0.9;
    for (const [dx, dy, r, color] of [[-1.1, 0.12, 0.72, dark], [1.15, 0.1, 0.66, dark], [0, 0.2, 0.95, mid], [-0.45, -0.3, 0.75, light], [0.5, -0.38, 0.88, light]]) {
      g.fillStyle = color;
      hexagon(g, x + dx * s, y + dy * s, r * s, 0.82);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  const horizon = cam.row(3.4);
  if (!endless && horizon < H + 10) place.far(g, cam, horizon, seconds);
}

/** Something great swims through the sky, the same for everybody, about every four minutes. */
export function visitor(g, cam, ms) {
  const every = 233_000;
  const time = Math.floor(ms / every);
  const gone = (ms - time * every - 60_000) / 26_000;
  if (gone < 0 || gone > 1) return;
  const back = time % 2 ? -1 : 1;
  const x = back * mix(-42, 42, gone);
  const y = 21 + noise(time) * 14 + Math.sin(gone * 9) * 1.6;
  const s = clamp(cam.k * 1.05, 7, 30);
  const [px, py] = [cam.X(x), cam.Y(y)];
  if (px < -400 || px > cam.width + 400) return;
  for (let i = 0; i < 9; i++) {
    const w = Math.sin(((i + 1.2) / 10) * Math.PI) * 1.5 + 0.3;
    const wave = Math.sin(ms / 420 - i * 0.7) * i * 0.13;
    block(g, px - back * i * s * 1.15, py + wave * s, s * w, s * w * 0.95, i === 0 ? "#8fb7ff" : i % 2 ? "#6f97ee" : "#7ea6f7");
  }
  g.fillStyle = "#10131c";
  g.fillRect(px + back * s * 0.55, py + s * 0.15, s * 0.3, s * 0.4);
}

export class Cloth {
  rings = [];
  constructor(width) {
    this.width = width;
  }
  ring(x, power, by) {
    this.rings.push({ x, power, by, at: performance.now() });
    if (this.rings.length > 30) this.rings.shift();
  }
  /** Up or down at `x`, about -1 to 1. */
  at(x, ms, now) {
    let y = 0;
    for (const r of this.rings) {
      const t = (now - r.at) / 1000;
      const d = Math.abs(x - r.x);
      if (t < 0.5) y -= r.power * 0.95 * Math.exp(-t * 7) * Math.exp(-d * d * 0.55);
      const f = d - t * B.waveSpeed;
      if (Math.abs(f) < 3) y += r.power * 0.6 * Math.exp(-t * 0.9) * Math.exp(-f * f * 1.1);
    }
    const s = swellAt(ms, this.width);
    if (s !== null) y += 1.15 * Math.exp(-((x - s) ** 2) * 0.42);
    // Tied at both ends.
    return y * clamp((this.width / 2 - Math.abs(x)) / 2.5, 0, 1);
  }
  draw(g, cam, ms, place) {
    const patches = place.patches ?? PATCHES;
    const now = performance.now();
    while (this.rings[0] && now - this.rings[0].at > 5000) this.rings.shift();
    const { width: W, height: H, ground } = cam;
    // Far below.
    if (cam.row(3) - cam.tall * 2 > H) return;
    const half = this.width / 2;
    const size = 1.5;
    const tall = cam.tall;
    const rows = 4;
    const from = Math.max(-half, Math.floor((cam.left - 1) / size) * size);
    const to = Math.min(half, cam.left + W / cam.k + 2);
    // What it hangs over.
    const deep = cam.row(0) + tall * 0.35;
    const pit = g.createLinearGradient(0, deep, 0, H);
    pit.addColorStop(0, "#35476b");
    pit.addColorStop(1, "#151b2d");
    g.fillStyle = pit;
    g.fillRect(0, cam.row(3), W, H);
    // Beyond it the meadow goes on.
    g.fillStyle = place.beyond;
    const [a, b] = [cam.X(-half) - 6, cam.X(half) + 6];
    if (a > 0) g.fillRect(0, cam.row(3), a, H);
    if (b < W) g.fillRect(b, cam.row(3), W - b, H);
    this.field(g, cam, deep, place);
    const seen = [];
    // Fine enough for a round wave, and not finer than can be seen.
    const parts = cam.k > 26 ? 4 : 2;
    for (let x = from; x <= to + size; x += size / parts) seen.push([cam.X(Math.min(half, x)), Math.min(half, x), this.at(Math.min(half, x), ms, now)]);
    for (let r = rows - 1; r >= 0; r--) {
      const [y0, y1] = [cam.row(r + 0.5), cam.row(r - 0.5)];
      for (let i = 0; i + parts < seen.length; i += parts) {
        const piece = seen.slice(i, i + parts + 1);
        if (piece[parts][0] <= piece[0][0]) continue;
        const col = Math.round(piece[0][1] / size);
        const color = patches[Math.floor(noise(col * 17 + r * 71 + 4) * patches.length)];
        // Lit where it rises, dark where it sinks.
        g.fillStyle = shade(color, 0.92 + clamp(piece[parts / 2][2], -0.5, 0.9) * 0.34);
        g.beginPath();
        for (const [px, , y] of piece) g.lineTo(px + 0.4, y0 - y * tall);
        for (const [px, , y] of piece.reverse()) g.lineTo(px + 0.4, y1 - y * tall + 0.6);
        g.fill();
      }
    }
    // Its front edge.
    g.lineWidth = clamp(cam.k * 0.12, 3, 7);
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#fff6e0";
    g.beginPath();
    for (const [px, , y] of seen) g.lineTo(px, cam.row(-0.5) - y * tall);
    g.stroke();
    for (const side of [-1, 1]) {
      const px = cam.X(side * half);
      if (px < -60 || px > W + 60) continue;
      const w = clamp(cam.k * 0.35, 5, 16);
      const high = clamp(cam.k * 1.6, 26, 80);
      for (const r of [3.4, -0.5]) {
        block(g, px + side * w, cam.row(r) - high * 0.45, w, high, "#8a5a3c");
        block(g, px + side * w, cam.row(r) - high * 0.45 - w * 0.7, w * 1.25, w * 0.7, "#f2b632");
      }
    }
  }
  /** The meadow in front of it: blocks, row after row. */
  field(g, cam, top, { field, grows }) {
    const s = clamp(cam.k * 0.75, 21, 40);
    const y = top + s * 0.95;
    const start = Math.floor((cam.left * cam.k) / (2 * s));
    for (let row = 0; y + (row - 1) * s * 0.5 < cam.height; row++)
      for (let i = start - 1; (i - start) * 2 * s < cam.width + 4 * s; i++) {
        const r = noise(i * 7 + row * 1001 + 77);
        const x = (i + (row % 2 ? 0.5 : 0)) * 2 * s - cam.left * cam.k + s;
        block(g, x, y + row * s * 0.5 - (r > 0.86 ? s * 0.35 : 0), s, s * 0.9, field[Math.floor(r * 3)]);
        if (r > 0.6 && r < 0.63) block(g, x, y + row * s * 0.5 - s * 0.35, s * 0.22, s * 0.3, grows[r > 0.615 ? 0 : 1]);
      }
  }
}

const SKIN = ["#e8743b", "#3f8efc", "#e9b213", "#8a63d2", "#d94f70", "#2ba6b8", "#a0724a", "#7d8bb0"];

const SLEEVE = "#232a47";
/** From the body to a hand or a foot, with a bend, as if it were made of rubber. Everything in radii. */
function limb(g, r, [x, y], [bx, by], [ex, ey], wide) {
  g.lineWidth = r * wide;
  g.beginPath();
  g.moveTo(x * r, y * r);
  g.quadraticCurveTo(bx * r, by * r, ex * r, ey * r);
  g.stroke();
}

/**
 * Arms and legs, behind the picture. They say what somebody feels: stretched on the way up, all over the
 * place on the way down, pulled in while they turn, and kicking when they stand on their head.
 * `rise`: 1 up, -1 down. `kick`: 0 to 1, they landed on their head. `t`: seconds.
 */
function limbs(g, r, { tuck, rise, kick, t, ghost }) {
  const open = 1 - tuck;
  const fall = clamp(-rise, 0, 1) * open;
  const up = clamp(rise, 0, 1) * open;
  const skin = ghost ? "rgba(255,255,255,.55)" : SLEEVE;
  g.lineCap = "round";
  g.strokeStyle = skin;
  const ends = [];
  for (const s of [-1, 1]) {
    const flap = Math.sin(t * 19 + s * 1.1);
    const run = Math.sin(t * 15 + (s > 0 ? Math.PI : 0));
    // At rest the arms hang a little away from the body.
    const hand = [
      s * mix(mix(mix(1.42, 1.3, up), 1.5 + 0.1 * flap, fall), 0.62, tuck),
      mix(mix(mix(0.42, 0.86, up), -0.78 + 0.34 * flap, fall), 0.62, tuck) + kick * (0.1 + 0.05 * flap),
    ];
    limb(g, r, [s * 0.72, 0.12], [s * mix(1.34, 1.02, tuck), mix(0.3, 0.5, tuck) - fall * 0.1], hand, 0.17);
    const foot = [
      s * mix(0.36 + fall * 0.26 + kick * 0.16, 0.34, tuck) + (fall * 0.14 + kick * 0.34) * run,
      mix(1.36 + up * 0.2 - fall * (0.08 + 0.12 * run) + kick * (0.3 - 0.2 * Math.abs(run)), 0.98, tuck),
    ];
    limb(g, r, [s * 0.3, 0.7], [s * (0.34 + fall * 0.24) + kick * 0.2 * run, 1.05], foot, 0.2);
    ends.push([hand, foot, s]);
  }
  for (const [[hx, hy], [fx, fy], s] of ends) {
    g.fillStyle = ghost ? skin : "#fff";
    g.strokeStyle = ghost ? skin : SLEEVE;
    g.lineWidth = Math.max(1, r * 0.07);
    g.beginPath();
    g.arc(hx * r, hy * r, r * 0.18, 0, 7);
    g.fill();
    if (!ghost) g.stroke();
    g.fillStyle = ghost ? skin : "#f2b632";
    g.beginPath();
    g.ellipse((fx + s * 0.08) * r, (fy + 0.02) * r, r * 0.27, r * 0.17, 0, 0, 7);
    g.fill();
    if (!ghost) g.stroke();
  }
}

/** Little stars that go round over somebody who landed badly. */
export function dizzy(g, x, y, r, t) {
  for (let i = 0; i < 4; i++) {
    const a = t * 5 + (i * Math.PI) / 2;
    const [px, py] = [x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 0.34];
    const s = r * (0.2 + 0.07 * Math.sin(a));
    g.beginPath();
    for (let j = 0; j < 10; j++) {
      const b = (j * Math.PI) / 5 - Math.PI / 2 + t * 2;
      g.lineTo(px + Math.cos(b) * s * (j % 2 ? 0.46 : 1), py + Math.sin(b) * s * (j % 2 ? 0.46 : 1));
    }
    g.closePath();
    g.lineWidth = Math.max(2, r * 0.07);
    g.lineJoin = "round";
    g.strokeStyle = "rgba(35,42,71,.7)";
    g.stroke();
    g.fillStyle = "#ffd75e";
    g.fill();
  }
}

/**
 * Somebody. Their picture is a hexagon with a face, so it says which way is up, and the feet say it again.
 * `o`: `sx`, `sy`, `rim`, `ghost` (a run from earlier), `tuck` (0 to 1), `blur` (degrees they turned lately),
 * `spun` (0 to 1: they turn so fast that nobody can see how they lie), `still` (and then nothing moves),
 * `rise` and `kick` (see `limbs`), `hat` (a picture) and `hatSize`, `bare` (only the picture, for a face at the edge).
 */
export function figure(g, picture, key, x, y, r, angle, o = {}) {
  const a = (angle * Math.PI) / 180;
  const alpha = g.globalAlpha;
  if (o.blur > 9 && !o.ghost) {
    for (const [back, k] of [[0.75, 0.16], [0.4, 0.26]]) {
      g.globalAlpha = alpha * k;
      g.save();
      g.translate(x, y);
      g.rotate(a - (o.blur * back * Math.PI) / 180);
      body(g, picture, key, r, {});
      g.restore();
    }
    g.globalAlpha = alpha;
  }
  const spun = o.ghost ? 0 : (o.spun ?? 0);
  if (spun > 0.02) whirl(g, picture, key, x, y, r, o.still ? 0 : a, spun);
  if (spun > 0.98) return;
  g.save();
  g.globalAlpha = alpha * (1 - spun);
  g.translate(x, y);
  g.rotate(a);
  g.scale(o.sx ?? 1, o.sy ?? 1);
  const tuck = o.tuck ?? 0;
  if (!o.bare) limbs(g, r, { tuck, rise: o.rise ?? 0, kick: o.kick ?? 0, t: o.still ? 0 : performance.now() / 1000 + (key % 7), ghost: o.ghost });
  body(g, picture, key, r * (1 - tuck * 0.1), o);
  if (o.hat) hat(g, o.hat, r * (1 - tuck * 0.1), o.hatSize ?? 1);
  g.restore();
}

/** The picture of it is a little wider than a head, and the middle of the head is nearly at its lower edge. */
function hat(g, picture, r, size) {
  const side = 2.2 * r * size;
  g.drawImage(picture, -side / 2, -r * 0.8 * (1 - size) - side * 0.92, side, side);
}

const discs = new WeakMap();
const plain = new Map();
/** Somebody in every position at once, drawn once. */
function disc(picture, key) {
  const store = picture ? discs : plain;
  let c = store.get(picture ?? key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = 192;
  const g = c.getContext("2d");
  g.translate(96, 96);
  for (let i = 0; i < 30; i++) {
    // Each one weighs the same in the end.
    g.globalAlpha = 1 / (i + 1);
    g.save();
    g.rotate((i * 67 * Math.PI) / 180);
    body(g, picture, key, 88, {});
    g.restore();
  }
  store.set(picture ?? key, c);
  return c;
}

function whirl(g, picture, key, x, y, r, a, k) {
  const alpha = g.globalAlpha;
  g.globalAlpha = alpha * k;
  g.save();
  g.translate(x, y);
  g.rotate(a * 0.23);
  g.drawImage(disc(picture, key), -r * 1.06, -r * 1.06, r * 2.12, r * 2.12);
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    g.globalAlpha = alpha * k * (0.75 - i * 0.1);
    g.strokeStyle = "#fff";
    g.lineWidth = Math.max(1.5, r * (0.1 - i * 0.01));
    const from = i * 2.2 + a * (0.3 + i * 0.07);
    g.beginPath();
    g.arc(0, 0, r * (1.02 + (i % 3) * 0.13), from, from + 1.5 - i * 0.12);
    g.stroke();
  }
  g.restore();
  g.globalAlpha = alpha;
}

function body(g, picture, key, r, o) {
  if (o.ghost) g.globalAlpha *= 0.42;
  if (picture) g.drawImage(picture, -r, -r, 2 * r, 2 * r);
  else {
    g.fillStyle = SKIN[Math.abs(Math.floor(noise(key) * 997)) % SKIN.length];
    hexagon(g, 0, 0, r * 0.96);
    g.fill();
    g.fillStyle = "#fff";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(s * r * 0.32, -r * 0.08, r * 0.19, 0, 7);
      g.fill();
    }
    g.fillStyle = "#10131c";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(s * r * 0.32, -r * 0.05, r * 0.1, 0, 7);
      g.fill();
    }
    g.beginPath();
    g.arc(0, r * 0.28, r * 0.24, 0.3, Math.PI - 0.3);
    g.lineWidth = r * 0.08;
    g.strokeStyle = "#10131c";
    g.stroke();
  }
  if (o.ghost) {
    g.globalAlpha /= 0.42;
    g.setLineDash([r * 0.28, r * 0.2]);
    g.strokeStyle = "#fff";
    g.lineWidth = 2;
    hexagon(g, 0, 0, r);
    g.stroke();
    g.setLineDash([]);
  } else if (o.rim) {
    g.strokeStyle = o.rim;
    g.lineWidth = Math.max(2, r * 0.09);
    hexagon(g, 0, 0, r * 1.02, 0.98);
    g.stroke();
  }
}

export function words(g, text, x, y, size, { color = "#fff", align = "center", weight = 700, dark = 0.5 } = {}) {
  g.font = `${weight} ${size}px system-ui, sans-serif`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = Math.max(2.5, size * 0.2);
  g.strokeStyle = `rgba(12,18,40,${dark})`;
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}

/** What somebody says who has just landed on their head. It is the same in every language. */
export function swears(g, x, y, size) {
  g.font = `900 ${size}px system-ui, sans-serif`;
  const text = "#@%!";
  const w = g.measureText(text).width + size * 1.1;
  const h = size * 1.75;
  g.fillStyle = "#fff";
  g.beginPath();
  g.roundRect(x, y - h / 2, w, h, h / 2);
  g.moveTo(x + size * 0.7, y + h * 0.3);
  g.lineTo(x - size * 0.2, y + h * 0.95);
  g.lineTo(x + size * 1.5, y + h * 0.45);
  g.fill();
  g.fillStyle = "#232a47";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, x + w / 2, y + size * 0.06);
}

/** The name of somebody whose run is from an earlier day, with an arrow that goes round. */
export function replayed(g, name, x, y) {
  words(g, name, x + 7, y, 11, { color: "rgba(255,255,255,.85)", weight: 600 });
  const left = x + 7 - g.measureText(name).width / 2 - 10;
  g.lineWidth = 1.8;
  g.strokeStyle = g.fillStyle = "rgba(255,255,255,.85)";
  g.beginPath();
  g.arc(left, y, 4, 0.6, 5.4);
  g.stroke();
  g.beginPath();
  g.moveTo(left + 5.5, y - 5.5);
  g.lineTo(left + 5.5, y + 0.4);
  g.lineTo(left + 0.2, y - 2.6);
  g.fill();
}

export const LIGHTS = [null, "#ffd75e", "#7df3ff", "#ff9be0"];

export const colorOf = (worth) => LIGHTS[worth] ?? `hsl(${hueOf(worth)} 95% 68%)`;

export function light(g, x, y, r, worth, k, seconds) {
  if (worth > 3) {
    const picture = orb(worth);
    if (!picture) return;
    const s = r * 2.7;
    g.save();
    g.globalAlpha = k;
    g.translate(x, y);
    g.rotate(seconds * (worth % 2 ? 0.7 : -0.7) + x * 0.01);
    g.drawImage(picture, -s, -s, 2 * s, 2 * s);
    g.restore();
    return;
  }
  const color = LIGHTS[worth];
  g.globalAlpha = 0.3 * k;
  g.fillStyle = color;
  hexagon(g, x, y, r * (2 + 0.18 * Math.sin(seconds * 3 + x)));
  g.fill();
  g.globalAlpha = k;
  hexagon(g, x, y, r);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.85)";
  hexagon(g, x - r * 0.1, y - r * 0.12, r * 0.5);
  g.fill();
  g.globalAlpha = 1;
}

const DOWN = Math.PI / 2;
/**
 * While time nearly stands still: a ring around somebody, with the piece at the bottom in which their feet
 * have to be. `angle`: how they lie. `limit`: from there on they fall over. `k`: how much of it is there.
 */
export function gauge(g, x, y, r, angle, limit, k, seconds) {
  if (k <= 0) return;
  const off = ((((angle % 360) + 540) % 360) - 180);
  const how = Math.abs(off) <= B.perfect ? 2 : Math.abs(off) <= Math.min(limit, B.good) ? 1 : 0;
  const alpha = g.globalAlpha;
  const wide = Math.max(4, r * 0.13);
  const arc = (from, to, color, w = wide) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.arc(x, y, r, DOWN + (from * Math.PI) / 180, DOWN + (to * Math.PI) / 180);
    g.stroke();
  };
  g.lineCap = "butt";
  g.globalAlpha = alpha * k;
  arc(0, 360, "rgba(10,12,34,.5)", wide * 1.5);
  arc(0, 360, "rgba(255,255,255,.2)");
  arc(-limit, limit, "rgba(255,255,255,.55)");
  arc(-B.good, B.good, "#fff");
  arc(-B.perfect, B.perfect, "#ffc21a", wide * (how === 2 ? 2.1 : 1.6));
  // Where their feet are.
  const a = DOWN + (off * Math.PI) / 180;
  g.save();
  g.translate(x + Math.cos(a) * r, y + Math.sin(a) * r);
  g.rotate(a);
  g.fillStyle = how === 2 ? "#ffd75e" : how === 1 ? "#fff" : "#ff7d6b";
  g.strokeStyle = "rgba(10,12,34,.8)";
  g.lineWidth = Math.max(2, wide * 0.3);
  g.beginPath();
  for (const [dx, dy] of [[-1.5, 0], [1.4, -1.35], [1.4, 1.35]]) g.lineTo(dx * wide, dy * wide);
  g.closePath();
  g.stroke();
  g.fill();
  g.restore();
  if (how === 2) {
    g.globalAlpha = alpha * k * (0.35 + 0.2 * Math.sin(seconds * 30));
    arc(0, 360, "#ffd75e", wide * 0.8);
  }
  g.globalAlpha = alpha;
}

/** How many turns, with an arrow that goes round. */
export function counter(g, text, x, y, size, color = "#fff", turned = 0) {
  g.font = `800 ${size}px system-ui, sans-serif`;
  const wide = g.measureText(text).width;
  const r = size * 0.32;
  const left = x - (wide + r * 2 + size * 0.24) / 2;
  words(g, text, left + r * 2 + size * 0.24, y, size, { color, align: "left", weight: 800, dark: 0.6 });
  g.save();
  g.translate(left + r, y - size * 0.03);
  g.rotate(turned);
  g.lineCap = "round";
  for (const [c, w] of [["rgba(12,18,40,.6)", 0.3], [color, 0.15]]) {
    g.strokeStyle = g.fillStyle = c;
    g.lineWidth = size * w;
    g.beginPath();
    g.arc(0, 0, r, 0.7, 5.5);
    g.stroke();
    const [ax, ay, s] = [Math.cos(5.5) * r, Math.sin(5.5) * r, size * (0.13 + w * 0.35)];
    g.beginPath();
    g.moveTo(ax + s * 0.9, ay - s);
    g.lineTo(ax + s * 0.9, ay + s * 0.9);
    g.lineTo(ax - s, ay + s * 0.6);
    g.fill();
  }
  g.restore();
}

/** Little six-sided pieces that fly. */
export class Bits {
  list = [];
  add(n, make) {
    for (let i = 0; i < n && this.list.length < 180; i++) this.list.push({ t: 0, life: 0.6, x: 0, y: 0, vx: 0, vy: 0, g: 900, r: 5, color: "#fff", ...make(i) });
  }
  draw(g, dt) {
    this.list = this.list.filter((p) => (p.t += dt) < p.life);
    for (const p of this.list) {
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.to) {
        const [x, y] = p.to();
        const k = (p.t / p.life) ** 2;
        p.x = mix(p.x, x, k * 0.35);
        p.y = mix(p.y, y, k * 0.35);
      }
      g.globalAlpha = 1 - (p.t / p.life) ** 2;
      g.fillStyle = p.color;
      hexagon(g, p.x, p.y, p.r * (1 - (p.t / p.life) * 0.6));
      g.fill();
    }
    g.globalAlpha = 1;
  }
}

/** A finger, or a key, that shows when to hold and when to let go. */
export function hint(g, x, y, { down, touch, text, arrows }) {
  g.save();
  g.translate(x, y);
  if (arrows && touch) {
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * 62, 0);
      g.lineTo(s * 46, -11);
      g.lineTo(s * 46, 11);
      g.closePath();
      g.fillStyle = "#fff";
      g.fill();
    }
  }
  if (touch) {
    if (down) {
      g.beginPath();
      g.arc(0, 0, 30, 0, 7);
      g.fillStyle = "rgba(255,215,94,.35)";
      g.fill();
    }
    g.beginPath();
    g.arc(0, 0, down ? 17 : 21, 0, 7);
    g.fillStyle = down ? "#ffd75e" : "rgba(255,255,255,.9)";
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = "rgba(12,18,40,.55)";
    g.stroke();
  } else {
    const key = (kx, w, pressed, draw) => {
      const dy = pressed ? 4 : 0;
      g.fillStyle = "rgba(12,18,40,.6)";
      g.beginPath();
      g.roundRect(kx - w / 2, -13, w, 34, 8);
      g.fill();
      g.fillStyle = pressed ? "#ffd75e" : "#fff";
      g.beginPath();
      g.roundRect(kx - w / 2, -17 + dy, w, 32, 8);
      g.fill();
      g.strokeStyle = g.fillStyle = "#1f2348";
      g.lineWidth = 3;
      g.lineCap = "round";
      g.beginPath();
      draw(dy);
    };
    if (arrows)
      for (const s of [-1, 1])
        key(s * 24, 38, down === s > 0, (dy) => {
          g.moveTo(s * 32, dy - 1);
          g.lineTo(s * 19, dy - 9);
          g.lineTo(s * 19, dy + 7);
          g.fill();
        });
    else
      key(0, 92, down, (dy) => {
        g.moveTo(-14, dy - 1);
        g.lineTo(-14, 5 + dy);
        g.lineTo(14, 5 + dy);
        g.lineTo(14, dy - 1);
        g.stroke();
      });
  }
  g.restore();
  if (text) words(g, text, x, y + 42, 17, { color: down ? "#ffd75e" : "#fff" });
}
