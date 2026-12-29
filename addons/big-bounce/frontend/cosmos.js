/** What is above the clouds when there is no end: the planets, the stars, the galaxies, and what comes after that. */
import { levelOf } from "./endless.js";
import { noise } from "./rules.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Another color for each number, and never one like the last ones. */
export const hueOf = (n) => (n * 137.508) % 360;

/** What color the air has at which height, as the world is drawn. */
const AIR = [
  [0, [255, 226, 190]],
  [7, [150, 214, 244]],
  [30, [96, 172, 232]],
  [70, [58, 120, 206]],
  [88, [38, 66, 160]],
  [104, [20, 24, 82]],
  [122, [9, 9, 34]],
  [190, [14, 9, 36]],
  [200, [44, 22, 40]],
  [212, [10, 10, 36]],
  [288, [9, 7, 26]],
  [331, [58, 18, 74]],
  [350, [16, 8, 34]],
  [386, [12, 14, 50]],
  [440, [22, 10, 44]],
  [456, [120, 62, 26]],
  [468, [10, 14, 34]],
];

export function airAt(h) {
  if (h > 468) {
    // Nobody has been there. It is another place every time.
    const a = (hueOf(Math.floor(h / 60)) * Math.PI) / 180;
    return `rgb(${[0, 2.1, 4.2].map((o) => Math.round(18 + 15 * Math.sin(a + o + h / 90))).join()})`;
  }
  let i = 0;
  while (i < AIR.length - 2 && h > AIR[i + 1][0]) i++;
  const [a, b] = [AIR[i], AIR[i + 1]];
  const k = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
  return `rgb(${a[1].map((v, j) => Math.round(v + (b[1][j] - v) * k)).join()})`;
}

function hexagon(g, x, y, r, squash = 1) {
  g.beginPath();
  for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r * squash);
  g.closePath();
}
const hex = (g, x, y, r, color, squash) => {
  g.fillStyle = color;
  hexagon(g, x, y, r, squash);
  g.fill();
};
function glow(g, x, y, r, color, k = 1) {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, "rgba(0,0,0,0)");
  const alpha = g.globalAlpha;
  g.globalAlpha = alpha * k;
  g.fillStyle = light;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.globalAlpha = alpha;
}

/** `stripes`: from, to (-1 to 1), color. `spots`: x, y, size. */
function planet(g, x, y, r, color, { stripes = [], spots = [], spot = "rgba(0,0,0,.18)", ring = null, air = null } = {}) {
  if (air) glow(g, x, y, r * 1.5, air, 0.5);
  const half = (front) => {
    if (!ring) return;
    g.save();
    g.beginPath();
    g.rect(x - r * 3, front ? y : y - r * 3, r * 6, r * 3);
    g.clip();
    g.lineWidth = r * 0.24;
    for (const [far, c] of [[2, ring], [1.6, "rgba(255,255,255,.35)"]]) {
      g.strokeStyle = c;
      hexagon(g, x, y, r * far, 0.26);
      g.stroke();
    }
    g.restore();
  };
  half(false);
  g.save();
  hexagon(g, x, y, r);
  g.clip();
  g.fillStyle = color;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  for (const [a, b, c] of stripes) {
    g.fillStyle = c;
    g.fillRect(x - r, y + a * r, 2 * r, (b - a) * r);
  }
  for (const [dx, dy, s] of spots) hex(g, x + dx * r, y + dy * r, s * r, spot);
  // Its night side.
  g.fillStyle = "rgba(6,6,30,.34)";
  g.beginPath();
  for (const [px, py] of [[0.5, -1], [1.1, -1], [1.1, 1], [-0.1, 1], [0.45, 0.2]]) g.lineTo(x + px * r, y + py * r);
  g.fill();
  g.restore();
  half(true);
}

const pictures = new Map();
/** Some of them take a few milliseconds. In one picture there is time for this many, and the others come later. */
const NEW_ONES = 2;
let made = 0;
/** Drawn once. Null when there is no time for it now. */
function sprite(key, size, draw) {
  let c = pictures.get(key);
  // The ones that were not needed for the longest time go first.
  if (c) pictures.delete(key);
  else {
    if (made >= NEW_ONES) return null;
    made++;
    c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.translate(size / 2, size / 2);
    draw(g, size / 2);
    if (pictures.size > 110) pictures.delete(pictures.keys().next().value);
  }
  pictures.set(key, c);
  return c;
}
const put = (g, c, x, y, r) => c && g.drawImage(c, x - r, y - r, 2 * r, 2 * r);

const spiral = (seed, hue) =>
  sprite(`g${seed}-${hue}`, 230, (g, r) => {
    glow(g, 0, 0, r * 0.62, `hsl(${hue} 80% 74%)`, 0.8);
    for (let i = 0; i < 360; i++) {
      const far = noise(seed + i * 3) ** 0.7;
      const a = (i % 2) * Math.PI + far * 5.4 + (noise(seed + i * 3 + 1) - 0.5) * 1.1;
      g.globalAlpha = 0.9 - far * 0.6;
      hex(g, Math.cos(a) * far * r * 0.94, Math.sin(a) * far * r * 0.94, 1.2 + noise(seed + i * 3 + 2) * 2.8, i % 5 ? `hsl(${hue + far * 70} 85% ${84 - far * 22}%)` : "#fff");
    }
  });
function galaxy(g, x, y, r, seed, hue, t) {
  g.save();
  g.translate(x, y);
  g.rotate(noise(seed + 9) * 3);
  g.scale(1, 0.45 + noise(seed + 8) * 0.4);
  g.rotate(t * 0.12);
  put(g, spiral(seed, (Math.round(hue / 40) * 40) % 360), 0, 0, r);
  g.restore();
}

const puffs = (seed, hue) =>
  sprite(`n${seed}-${hue}`, 260, (g, r) => {
    for (let i = 0; i < 34; i++) {
      const [a, far] = [noise(seed + i * 5) * 7, noise(seed + i * 5 + 1) * 0.62];
      glow(g, Math.cos(a) * far * r, Math.sin(a) * far * r * 0.8, r * (0.2 + noise(seed + i * 5 + 2) * 0.2), `hsl(${hue + (noise(seed + i * 5 + 3) - 0.5) * 110} 85% 62%)`, 0.42);
    }
  });

/** A whole universe, seen from outside. */
const universe = (n) =>
  sprite(`u${n}`, 280, (g, half) => {
    const hue = hueOf(n);
    const r = half * 0.66;
    glow(g, 0, 0, half, `hsl(${hue} 90% 60%)`, 0.8);
    g.save();
    hexagon(g, 0, 0, r);
    g.clip();
    hex(g, 0, 0, r, `hsl(${hue + 200} 60% 12%)`);
    for (let i = 0; i < 26 + (n % 30); i++) {
      const [dx, dy, s] = [noise(n * 31 + i) * 2 - 1, noise(n * 37 + i) * 2 - 1, noise(n * 41 + i)];
      hex(g, dx * r, dy * r, r * (0.012 + s * 0.03), `hsl(${hue + s * 220} 90% 82%)`);
    }
    for (let i = 0; i < 2 + (n % 4); i++) {
      const [dx, dy] = [noise(n * 53 + i) - 0.5, noise(n * 59 + i) - 0.5];
      glow(g, dx * r * 1.4, dy * r * 1.4, r * (0.25 + noise(n * 61 + i) * 0.4), `hsl(${hue + 60 + i * 97} 95% 66%)`, 0.9);
    }
    g.restore();
    g.lineWidth = r * 0.07;
    g.strokeStyle = `hsl(${hue} 95% 78%)`;
    hexagon(g, 0, 0, r);
    g.stroke();
  });

function machine(g, x, y, u, wide) {
  g.fillStyle = "#3d62c4";
  for (const s of [-1, 1])
    for (let i = 0; i < wide; i++) {
      g.fillRect(x + s * u * (0.34 + i * 0.36) - u * 0.15, y - u * 0.34, u * 0.3, u * 0.68);
    }
  g.fillStyle = "#d9deea";
  g.fillRect(x - u * (0.3 + wide * 0.36), y - u * 0.03, u * (0.6 + wide * 0.72), u * 0.06);
  hex(g, x, y, u * 0.26, "#f2f4fa");
  hex(g, x, y, u * 0.12, "#f2b632");
}
function comet(g, x, y, u, hue) {
  const tail = g.createLinearGradient(x, y, x + u * 3.4, y - u * 1.9);
  tail.addColorStop(0, `hsl(${hue} 95% 82%)`);
  tail.addColorStop(1, "rgba(120,180,255,0)");
  g.fillStyle = tail;
  g.beginPath();
  for (const [dx, dy] of [[-0.12, 0.22], [3.4, -1.9], [0.1, -0.24]]) g.lineTo(x + dx * u, y + dy * u);
  g.fill();
  glow(g, x, y, u * 0.7, `hsl(${hue} 95% 80%)`);
  hex(g, x, y, u * 0.24, "#fff");
}
function rocks(g, x, y, u, seed, t, color = "#8d8794") {
  for (let i = 0; i < 12; i++) {
    const [dx, dy, s] = [noise(seed + i * 4) - 0.5, noise(seed + i * 4 + 1) - 0.5, 0.08 + noise(seed + i * 4 + 2) ** 2 * 0.36];
    const [px, py] = [x + dx * u * 7 + Math.sin(t * 0.3 + i) * 4, y + dy * u * 3.4];
    hex(g, px, py, s * u, color, 0.86);
    hex(g, px - s * u * 0.2, py - s * u * 0.2, s * u * 0.5, "rgba(255,255,255,.16)", 0.86);
  }
}
const sun = (g, x, y, r, color, core = "#fff") => {
  glow(g, x, y, r * 3, color, 0.85);
  hex(g, x, y, r, color);
  hex(g, x, y, r * 0.72, core);
};

/** Each with its height in meters, and how it is drawn: middle, unit of size, seconds. */
const THINGS = [
  [330, (g, x, y, u) => {
    for (const [i, c] of ["#ef6f5e", "#fff0cf", "#ef6f5e"].entries()) hex(g, x, y, u * (0.9 - i * 0.28), c, 1.15);
    g.fillStyle = "#8a5a3c";
    g.fillRect(x - u * 0.16, y + u * 1.24, u * 0.32, u * 0.26);
  }],
  [10_600, (g, x, y, u) => {
    g.fillStyle = "rgba(255,255,255,.4)";
    g.fillRect(x + u * 0.8, y - u * 0.05, u * 5, u * 0.07);
    g.fillStyle = "#f6f8fd";
    g.beginPath();
    for (const [dx, dy] of [[-1.1, 0.02], [-0.8, -0.17], [0.6, -0.17], [1, -0.62], [1.2, -0.62], [1.05, 0.1], [-0.9, 0.14]]) g.lineTo(x + dx * u, y + dy * u);
    g.fill();
    g.fillStyle = "#38b6ff";
    g.beginPath();
    for (const [dx, dy] of [[-0.2, 0], [0.35, 0], [0.9, 0.5], [0.6, 0.5]]) g.lineTo(x + dx * u, y + dy * u);
    g.fill();
  }],
  [110_000, (g, x, y, u, t, W) => {
    for (let i = 0; i < 16; i++) {
      const px = (W * (i + 0.5)) / 16;
      const high = u * (2.2 + Math.sin(i * 0.9 + t * 0.5) * 0.9);
      const at = y + Math.sin(i * 0.55 + t * 0.35) * u * 0.7;
      const c = g.createLinearGradient(0, at - high, 0, at + high * 0.4);
      c.addColorStop(0, "rgba(150,90,255,0)");
      c.addColorStop(0.55, "rgba(90,220,190,.34)");
      c.addColorStop(1, "rgba(120,255,170,0)");
      g.fillStyle = c;
      g.fillRect(px - W / 32, at - high, W / 15.6, high * 1.4);
    }
  }],
  [408_000, (g, x, y, u) => machine(g, x, y, u * 1.25, 4)],
  [2e6, (g, x, y, u) => machine(g, x, y, u * 0.7, 2)],
  [2.02e7, (g, x, y, u) => machine(g, x, y, u * 0.6, 1)],
  [3.844e8, (g, x, y, u) => planet(g, x, y, u * 2.5, "#e9e4d6", { spots: [[-0.4, -0.3, 0.2], [0.2, 0.3, 0.28], [0.25, -0.45, 0.13], [-0.35, 0.45, 0.12], [-0.05, -0.05, 0.1]], spot: "rgba(150,144,166,.5)", air: "#cfd6ff" })],
  [5.6e10, (g, x, y, u) => planet(g, x, y, u * 1.9, "#d9663d", { stripes: [[-1, -0.72, "#fff1e2"], [0.1, 0.28, "#b84f2e"]], spots: [[-0.35, -0.2, 0.22], [0.1, 0.5, 0.16]], air: "#ff9e6b" })],
  [1.496e11, (g, x, y, u, t) => sun(g, x, y, u * (2.8 + 0.08 * Math.sin(t * 2)), "#ffc83d", "#fff6cf")],
  [6.3e11, (g, x, y, u) => planet(g, x, y, u * 2.9, "#e0b48a", { stripes: [[-0.75, -0.5, "#c98b5f"], [-0.28, -0.08, "#f3dcc0"], [0.08, 0.34, "#c27f55"], [0.55, 0.75, "#d3a077"]], spots: [[0.12, 0.22, 0.2]], spot: "#d9573d", air: "#ffd9ad" })],
  [1.28e12, (g, x, y, u) => planet(g, x, y, u * 1.8, "#ecd08c", { stripes: [[-0.4, -0.15, "#d8b46b"], [0.2, 0.4, "#f6e3b4"]], ring: "#cdb588" })],
  [2.7e12, (g, x, y, u) => planet(g, x, y, u * 1.6, "#9fe3e6", { stripes: [[-0.2, 0.1, "#b9eff0"]], ring: "rgba(190,240,250,.35)" })],
  [4.35e12, (g, x, y, u) => planet(g, x, y, u * 1.7, "#4169e1", { stripes: [[-0.5, -0.36, "#7f9ff5"], [0.2, 0.32, "#2f51c4"]], spots: [[-0.2, -0.05, 0.18]], air: "#6f8dff" })],
  [4e16, (g, x, y, u) => sun(g, x, y, u * 0.9, "#ff6a4d", "#ffd7c2")],
  [8.1e16, (g, x, y, u) => (sun(g, x, y, u * 1.4, "#7db4ff"), sun(g, x + u * 2.3, y + u * 1.1, u * 0.3, "#dfe9ff"))],
  [6e18, (g, x, y, u) => sun(g, x, y, u * 3.4, "#ff4d2e", "#ff8a4f")],
  [1.27e19, (g, x, y, u) => put(g, puffs(5, 320), x, y, u * 6)],
  [2.5e20, (g, x, y, u, t) => {
    glow(g, x, y, u * 4, "#ffb35c", 0.8);
    g.save();
    g.translate(x, y);
    g.rotate(-0.3);
    for (const [far, c] of [[2.9, "rgba(255,150,70,.55)"], [2.3, "#ffd9a0"]]) {
      g.lineWidth = u * 0.34;
      g.strokeStyle = c;
      hexagon(g, 0, 0, u * far, 0.3 + 0.02 * Math.sin(t * 3 + far));
      g.stroke();
    }
    hex(g, 0, 0, u * 1.35, "#000");
    g.lineWidth = u * 0.1;
    g.strokeStyle = "#fff2d8";
    hexagon(g, 0, 0, u * 1.42);
    g.stroke();
    g.restore();
  }],
  [1.05e21, (g, x, y, u, t) => galaxy(g, x, y, u * 4.2, 11, 210, t)],
  [2.4e22, (g, x, y, u, t) => galaxy(g, x, y, u * 3.6, 17, 280, t)],
  [4.4e26, (g, x, y, u, t, W) => {
    // The oldest light there is.
    const s = u * 0.8;
    for (let row = -3; row <= 3; row++)
      for (let i = -1; i < W / (s * 1.5) + 1; i++) {
        const n = noise(i * 13 + row * 101);
        g.globalAlpha *= 0.9;
        g.globalAlpha = (1 - Math.abs(row) / 4) * (0.5 + 0.3 * Math.sin(t + n * 9));
        hex(g, i * s * 1.5, y + row * s * 1.73 + (i % 2 ? s * 0.87 : 0), s * 0.94, `hsl(${18 + n * 34} 95% ${42 + n * 34}%)`);
      }
    g.globalAlpha = 1;
  }],
].map(([meters, draw], i) => ({ at: levelOf(meters), draw, seed: i }));

/** Between those: something small, never the same. */
const EVERY = 8;
function between(n) {
  const at = (n + 0.5) * EVERY + (noise(n * 11) - 0.5) * 3;
  if (at < 112 || THINGS.some((x) => Math.abs(x.at - at) < 4.2)) return null;
  const [a, hue] = [noise(n * 11 + 1), hueOf(n)];
  const free = (g, x, y, u) =>
    planet(g, x, y, u * (0.6 + noise(n * 11 + 2)), `hsl(${hue} 55% 58%)`, {
      stripes: [[-0.5, -0.2, `hsl(${hue + 30} 60% 68%)`], [0.2 + a * 0.3, 0.6, `hsl(${hue - 25} 55% 45%)`]],
      ring: a > 0.6 ? `hsl(${hue + 60} 60% 74%)` : null,
      air: `hsl(${hue} 90% 60%)`,
    });
  let draw;
  if (at < 150) draw = (g, x, y, u) => machine(g, x, y, u * 0.5, 1 + (n % 2));
  else if (at < 288) draw = [(g, x, y, u, t) => rocks(g, x, y, u, n * 50, t, at > 225 ? "#a9cfe4" : undefined), (g, x, y, u) => comet(g, x, y, u, hue), free][n % 3];
  else if (at < 350) draw = [(g, x, y, u) => sun(g, x, y, u * (0.4 + a), `hsl(${hue} 95% 66%)`), free, (g, x, y, u) => put(g, puffs(20 + (n % 4), Math.round(hue)), x, y, u * 4)][n % 3];
  else if (at < 456) draw = (g, x, y, u, t) => galaxy(g, x, y, u * (1.2 + a * 1.4), 40 + (n % 4), hue, t);
  else draw = (g, x, y, u) => put(g, universe(n), x, y, u * (1.9 + a * 2));
  return { at, draw, seed: n * 3 + 1 };
}
const cache = new Map();

const dust = Array.from({ length: 90 }, (_, i) => ({ x: noise(i * 3 + 40), y: noise(i * 3 + 41), s: 0.8 + noise(i * 3 + 42) * 1.7, far: 0.1 + noise(i * 3 + 43) * 0.3 }));

/** `fast`: pixels that the world went down by since the last picture. */
export function heavens(g, cam, t, fast) {
  const { width: W, height: H, k } = cam;
  const middle = cam.heightAt(H / 2);
  made = 0;
  if (middle < 40) return;
  const many = clamp((middle - 80) / 40, 0, 1);
  g.fillStyle = "#fff";
  if (many > 0)
    for (const s of dust) {
      const y = (((s.y * H * 1.4 + middle * k * s.far) % (H * 1.4)) + H * 1.4) % (H * 1.4) - H * 0.2;
      const long = clamp(Math.abs(fast) * s.far * 1.6, 0, H * 0.3);
      g.globalAlpha = many * (0.5 + 0.4 * Math.sin(t * 1.3 + s.x * 90));
      g.fillRect((((s.x * W * 1.2 - cam.x * 6 * s.far) % W) + W) % W, y - long, s.s, s.s + long);
    }
  g.globalAlpha = 1;
  const u = clamp(Math.min(W, H) / 11, 30, 70);
  // Far away, so it goes by more slowly than the clouds.
  const far = 0.55;
  const reach = (H / 2 + u * 7) / (k * far);
  const seen = THINGS.filter((x) => Math.abs(x.at - middle) < reach);
  for (let n = Math.floor((middle - reach) / EVERY); n <= (middle + reach) / EVERY; n++) {
    if (cache.size > 400) cache.clear();
    if (!cache.has(n)) cache.set(n, between(n));
    const x = cache.get(n);
    if (x) seen.push(x);
  }
  for (const x of seen.sort((a, b) => a.at - b.at)) {
    const side = x.seed % 2 ? 0.74 + noise(x.seed * 5) * 0.16 : 0.1 + noise(x.seed * 5) * 0.16;
    x.draw(g, W * side - cam.x * 2.4, H / 2 + (middle - x.at) * k * far, u, t, W);
  }
  g.globalAlpha = 1;
}

/** A light above the third kind, or null when there is no time to draw it now. Shape, rings and little moons go through all that there are. */
export function orb(tier) {
  return sprite(`o${tier}`, 112, (g, r) => {
    const hue = hueOf(tier);
    const [bright, other] = [`hsl(${hue} 95% 68%)`, `hsl(${hue + 150 + (tier % 4) * 30} 95% 74%)`];
    const [shape, rings, moons] = [tier % 7, Math.floor(tier / 7) % 4, Math.floor(tier / 28) % 6];
    glow(g, 0, 0, r, bright, 0.75);
    const points = [6, 10, 4, 12, 3, 16, 8][shape];
    const deep = [1, 0.5, 1, 0.62, 1, 0.78, 1][shape];
    const form = (size) => {
      g.beginPath();
      for (let i = 0; i < points; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / points;
        const far = size * (i % 2 ? deep : 1);
        g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
      }
      g.closePath();
    };
    g.lineJoin = "round";
    g.fillStyle = bright;
    form(r * 0.46);
    g.fill();
    g.fillStyle = other;
    form(r * 0.28);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.9)";
    form(r * 0.13);
    g.fill();
    g.lineWidth = r * 0.05;
    for (let i = 0; i < rings; i++) {
      g.strokeStyle = i % 2 ? other : bright;
      hexagon(g, 0, 0, r * (0.56 + i * 0.13));
      g.stroke();
    }
    for (let i = 0; i < moons; i++) {
      const a = (i * 2 * Math.PI) / moons;
      hex(g, Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, r * 0.08, "#fff");
    }
  });
}
