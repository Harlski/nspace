/**
 * Where the trampoline stands. Everybody who plays together is on the meadow. Whoever plays alone from level to level
 * (`balloons.js`) gets to another place every second level: it opens out of the balloons that they burst.
 */
import { noise } from "./rules.js";
import { clamp, hexagon } from "./world.js";

/** How high things are drawn that stand on the horizon, in pixels for a meter. They do not get smaller than can be seen. */
const sizeOf = (cam) => clamp(cam.k, 17, 46);
/** Something at `x` meters, so far away that it hardly moves. */
const atX = (cam, x, far = 0.25) => cam.width / 2 + (x - cam.x * far) * sizeOf(cam);
const poly = (g, color, ...p) => {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.fill();
};
const disc = (g, color, x, y, rx, ry = rx) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, 7);
  g.fill();
};
function hills(g, cam, y, color, high, wide, seed) {
  const s = sizeOf(cam);
  g.fillStyle = color;
  const from = Math.floor((cam.x * 0.25 - cam.width / 2 / s) / wide) - 1;
  for (let i = from; (i - from - 2) * wide * s < cam.width; i++) {
    const h = high * (0.7 + noise(i * 11 + seed) * 0.6) * s;
    g.beginPath();
    g.ellipse(atX(cam, (i + 0.5) * wide), y, wide * 0.75 * s, h, 0, Math.PI, 0);
    g.fill();
  }
}

function windmill(g, x, y, s, turn) {
  poly(g, "#fff6e6", x - 0.55 * s, y, x - 0.34 * s, y - 2.4 * s, x + 0.34 * s, y - 2.4 * s, x + 0.55 * s, y);
  poly(g, "#e2574c", x - 0.46 * s, y - 2.35 * s, x, y - 3.05 * s, x + 0.46 * s, y - 2.35 * s);
  poly(g, "#8a5a3c", x - 0.15 * s, y, x - 0.15 * s, y - 0.6 * s, x + 0.15 * s, y - 0.6 * s, x + 0.15 * s, y);
  g.save();
  g.translate(x, y - 2.3 * s);
  g.rotate(turn);
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    poly(g, "#fff", 0, 0, 0.1 * s, -1.6 * s, 0.5 * s, -1.6 * s, 0.34 * s, -0.25 * s);
  }
  disc(g, "#8a5a3c", 0, 0, 0.13 * s);
  g.restore();
}
function palm(g, x, y, s, lean) {
  g.strokeStyle = "#8a5a3c";
  g.lineWidth = 0.24 * s;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + lean * 0.2 * s, y - 1.6 * s, x + lean * s, y - 2.7 * s);
  g.stroke();
  const [tx, ty] = [x + lean * s, y - 2.7 * s];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * (0.02 + i * 0.19);
    const [ex, ey] = [tx + Math.cos(a) * 1.5 * s, ty + Math.sin(a) * 0.7 * s + 0.5 * s];
    g.fillStyle = i % 2 ? "#1f9e6e" : "#2fb37f";
    g.beginPath();
    g.moveTo(tx, ty);
    g.quadraticCurveTo((tx + ex) / 2, Math.min(ty, ey) - 0.7 * s, ex, ey);
    g.quadraticCurveTo((tx + ex) / 2, Math.min(ty, ey) - 0.15 * s, tx, ty);
    g.fill();
  }
}
function lolly(g, x, y, s, high, a, b, turn) {
  g.strokeStyle = "#fff";
  g.lineWidth = 0.18 * s;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - high * s);
  g.stroke();
  const r = 0.95 * s;
  disc(g, a, x, y - high * s, r);
  g.save();
  g.translate(x, y - high * s);
  g.rotate(turn);
  g.fillStyle = b;
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(Math.cos(t) * r * 0.7, Math.sin(t) * r * 0.7, Math.cos(t + 0.55) * r, Math.sin(t + 0.55) * r);
    g.arc(0, 0, r, t + 0.55, t + 1.05);
    g.quadraticCurveTo(Math.cos(t + 0.55) * r * 0.62, Math.sin(t + 0.55) * r * 0.62, 0, 0);
    g.fill();
  }
  g.restore();
  disc(g, "rgba(255,255,255,.55)", x - r * 0.4, y - high * s - r * 0.45, r * 0.16, r * 0.24);
}
function cane(g, x, y, s, high) {
  const way = new Path2D();
  way.moveTo(x, y);
  way.lineTo(x, y - high * s);
  way.arc(x + 0.5 * s, y - high * s, 0.5 * s, Math.PI, 0);
  g.lineCap = "round";
  g.strokeStyle = "#fff";
  g.lineWidth = 0.34 * s;
  g.stroke(way);
  g.lineCap = "butt";
  g.strokeStyle = "#f0476f";
  g.setLineDash([0.26 * s, 0.3 * s]);
  g.stroke(way);
  g.setLineDash([]);
}
function planet(g, x, y, r, color, dark, ring) {
  if (ring) {
    g.strokeStyle = ring;
    g.lineWidth = r * 0.24;
    g.beginPath();
    g.ellipse(x, y, r * 1.75, r * 0.5, -0.35, Math.PI, 2 * Math.PI);
    g.stroke();
  }
  disc(g, color, x, y, r);
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.clip();
  disc(g, dark, x + r * 0.5, y + r * 0.45, r * 0.95);
  disc(g, color, x - r * 0.12, y - r * 0.12, r * 0.92);
  disc(g, dark, x - r * 0.35, y - r * 0.2, r * 0.17);
  disc(g, dark, x + r * 0.15, y + r * 0.3, r * 0.12);
  g.restore();
  if (ring) {
    g.beginPath();
    g.ellipse(x, y, r * 1.75, r * 0.5, -0.35, 0, Math.PI);
    g.stroke();
  }
}

/** `air`: which color it has at which height. Colors of blocks and patches have six digits, as they are made lighter and darker. `field`: the blocks in front, and what grows there. `far`: on the horizon. `up`: between the clouds. */
export const PLACES = [
  {
    id: "meadow",
    clouds: ["#fff", "#e8f3fb", "#dcebf8"],
    islands: true,
    field: ["#5fb37c", "#69bd85", "#57aa74"],
    grows: ["#f2b632", "#ff9be0"],
    beyond: "#4c9468",
    far(g, cam, y, seconds) {
      const s = sizeOf(cam);
      hills(g, cam, y, "#a5d9b0", 1.5, 8, 3);
      for (const x of [-9.5, 6.8, 18]) windmill(g, atX(cam, x), y - 0.5 * s, s, seconds * 0.9 + x);
      hills(g, cam, y, "#7fc894", 0.8, 5.5, 9);
    },
  },
  {
    id: "beach",
    air: [[0, [255, 226, 158]], [5, [255, 173, 120]], [14, [250, 122, 133]], [34, [158, 84, 170]], [80, [52, 40, 118]]],
    clouds: ["#fff1e0", "#ffd9c7", "#ffc2b8"],
    field: ["#f4d48e", "#f8dc9c", "#ecc97f"],
    grows: ["#ff7d6b", "#ffffff"],
    beyond: "#e3bd74",
    patches: ["#ff7d6b", "#fff6e0", "#2bb5d8", "#fff6e0", "#ffc94d", "#2bb5d8", "#ff7d6b", "#ffe9b8"],
    far(g, cam, y, seconds) {
      const s = sizeOf(cam);
      disc(g, "rgba(255,246,200,.35)", atX(cam, -3.5, 0.1), y - 2 * s, 3.1 * s);
      disc(g, "#fff3c2", atX(cam, -3.5, 0.1), y - 2 * s, 2.2 * s);
      g.fillStyle = "#1fa3c9";
      g.fillRect(0, y - 1.5 * s, cam.width, 1.6 * s);
      g.fillStyle = "rgba(255,255,255,.5)";
      for (let i = 0; i < 16; i++) g.fillRect(atX(cam, noise(i * 5) * 44 - 22 + Math.sin(seconds + i) * 0.3), y - (0.15 + noise(i * 5 + 1) * 1.2) * s, (0.5 + noise(i * 5 + 2)) * s, 0.07 * s);
      for (const [x, c] of [[4.5, "#fff"], [-12, "#ffd75e"], [15, "#ff7d6b"]]) {
        const [px, py] = [atX(cam, x + Math.sin(seconds * 0.25 + x) * 1.2), y - 0.95 * s + Math.sin(seconds * 1.6 + x) * 0.05 * s];
        poly(g, "#7a3b2e", px - 0.9 * s, py - 0.3 * s, px + 0.9 * s, py - 0.3 * s, px + 0.6 * s, py + 0.05 * s, px - 0.6 * s, py + 0.05 * s);
        poly(g, c, px - 0.05 * s, py - 0.4 * s, px - 0.05 * s, py - 2.2 * s, px + 0.95 * s, py - 0.4 * s);
        poly(g, "#ffe9c9", px - 0.15 * s, py - 0.4 * s, px - 0.15 * s, py - 1.8 * s, px - 0.75 * s, py - 0.4 * s);
      }
      for (const [x, lean] of [[-7, 0.7], [-8.4, -0.5], [8.6, -0.7], [20, 0.5]]) palm(g, atX(cam, x, 0.5), y + 0.3 * s, s * 1.15, lean);
    },
  },
  {
    id: "candy",
    air: [[0, [255, 244, 224]], [5, [255, 205, 226]], [14, [240, 158, 222]], [34, [160, 112, 226]], [80, [74, 52, 158]]],
    clouds: ["#fff", "#ffe3f2", "#ffcfe8"],
    field: ["#8fe3cf", "#9debd8", "#82d8c3"],
    grows: ["#ff5d8f", "#ffd75e"],
    beyond: "#6fcab5",
    patches: ["#ff8fc1", "#fff3fa", "#ffd75e", "#a374ff", "#fff3fa", "#7fe0d0", "#ff8fc1", "#ffc2dc"],
    far(g, cam, y, seconds) {
      const s = sizeOf(cam);
      hills(g, cam, y, "#ffb3d9", 1.7, 7, 21);
      const kinds = [["#ff5d8f", "#fff"], ["#7a63ff", "#ffe36e"], ["#22c3d6", "#fff"], ["#ff9d2e", "#fff6d6"]];
      for (const [i, x] of [-11, -5.2, 4.6, 9.8, 17].entries()) lolly(g, atX(cam, x), y, s * (1 + 0.25 * (i % 2)), 2.7 + (i % 3) * 0.5, ...kinds[i % 4], seconds * (i % 2 ? 0.5 : -0.5));
      hills(g, cam, y, "#ff93c8", 0.7, 5, 27);
      for (const x of [-7.6, 2.4, 7.4, 13.5]) cane(g, atX(cam, x, 0.4), y + 0.2 * s, s, 1.6);
    },
  },
  {
    id: "city",
    air: [[0, [255, 150, 118]], [3.5, [214, 88, 148]], [9, [102, 58, 158]], [24, [40, 34, 104]], [60, [16, 14, 52]]],
    clouds: ["#8d7ccf", "#7868ba", "#6a5bab"],
    stars: 0.9,
    field: ["#3d4490", "#464e9f", "#353b80"],
    grows: ["#ffd75e", "#4be3ff"],
    beyond: "#2c3270",
    patches: ["#4be3ff", "#ff5fb0", "#ffd75e", "#7a63ff", "#5bf0b5", "#ff5fb0", "#4be3ff", "#8f7bff"],
    far(g, cam, y, seconds) {
      const s = sizeOf(cam);
      const moon = [atX(cam, 4.2, 0.1), y - 7.6 * s];
      disc(g, "rgba(255,244,214,.16)", ...moon, 2.3 * s);
      disc(g, "#fff1cc", ...moon, 1.5 * s);
      disc(g, "#ecd7a4", moon[0] + 0.5 * s, moon[1] + 0.3 * s, 0.3 * s);
      disc(g, "#ecd7a4", moon[0] - 0.5 * s, moon[1] - 0.4 * s, 0.2 * s);
      for (const [row, color, high] of [[0, "#5b3f9a", 4.6], [1, "#2f2a72", 3]]) {
        const half = Math.ceil(cam.width / s / 2 / 1.7) + 2;
        const mid = Math.round((cam.x * 0.25) / 1.7);
        for (let i = mid - half; i <= mid + half; i++) {
          const r = noise(i * 37 + row * 501);
          const h = high * (0.5 + r * 0.75) * s;
          const x = atX(cam, i * 1.7 + row * 0.8);
          const w = (1.25 + noise(i * 3 + row) * 0.4) * s;
          g.fillStyle = color;
          g.fillRect(x, y - h, w, h + 2);
          if (r > 0.72) g.fillRect(x + w * 0.46, y - h - 0.9 * s, 0.1 * s, s);
          for (let a = 0; a < 3; a++)
            for (let b = 0; (b + 1.3) * 0.62 * s < h; b++) {
              const lit = noise(i * 91 + a * 7 + b * 13 + row * 77 + (noise(i + b) > 0.9 ? Math.floor(seconds / 2) : 0));
              if (lit < 0.45) continue;
              g.fillStyle = lit > 0.9 ? "#4be3ff" : row ? "#ffd75e" : "#ffb36b";
              g.fillRect(x + (0.2 + a * 0.3) * w, y - h + (0.3 + b * 0.62) * s, 0.17 * w, 0.3 * s);
            }
        }
      }
    },
  },
  {
    id: "space",
    air: [[0, [138, 74, 190]], [6, [72, 42, 150]], [18, [32, 22, 92]], [50, [12, 10, 44]]],
    clouds: null,
    stars: 1,
    field: ["#a9a3cf", "#b5afda", "#9d97c4"],
    grows: ["#7f78ad", "#8dffd0"],
    beyond: "#8a84b5",
    patches: ["#8dffd0", "#6f5bff", "#ff7ad1", "#4be3ff", "#ffffff", "#6f5bff", "#ffd75e", "#b79bff"],
    far(g, cam, y, seconds) {
      const s = sizeOf(cam);
      planet(g, atX(cam, -5.4, 0.1), y - 5.4 * s, 1.7 * s, "#ff9a5c", "#e06a4a", "#ffe0a8");
      planet(g, atX(cam, 5.6, 0.1), y - 8.6 * s, 1.05 * s, "#5fe0d2", "#2fa9b8", null);
      planet(g, atX(cam, 12, 0.1), y - 4 * s, 1.35 * s, "#ff8fd0", "#cf5bb0", "#fff");
      planet(g, atX(cam, -14, 0.1), y - 8 * s, 1.2 * s, "#8fa4ff", "#5f6fe0", "#c9d4ff");
      hills(g, cam, y, "#7d75b2", 0.9, 6, 41);
      const [x, up] = [atX(cam, ((seconds * 1.6) % 50) - 25, 0.1), y - (6.4 + Math.sin(seconds * 0.5)) * s];
      g.save();
      g.translate(x, up);
      g.rotate(0.15 * Math.cos(seconds * 0.5));
      poly(g, "#ffb03a", -1.1 * s, -0.16 * s, -(1.9 + 0.25 * Math.sin(seconds * 30)) * s, 0, -1.1 * s, 0.16 * s);
      disc(g, "#fff", 0, 0, 1.15 * s, 0.42 * s);
      poly(g, "#ff5d6e", 0.62 * s, -0.36 * s, 1.35 * s, 0, 0.62 * s, 0.36 * s);
      poly(g, "#ff5d6e", -0.9 * s, -0.2 * s, -1.35 * s, -0.72 * s, -0.35 * s, -0.36 * s);
      poly(g, "#ff5d6e", -0.9 * s, 0.2 * s, -1.35 * s, 0.72 * s, -0.35 * s, 0.36 * s);
      disc(g, "#38b6ff", 0.2 * s, 0, 0.2 * s);
      g.restore();
    },
  },
];
const LEVELS_EACH = 2;
/** The place of whoever has `level` before them. Without one everybody is on the meadow, and from space there is no way further. */
export const placeOf = (level) => PLACES[Math.min(PLACES.length - 1, Math.floor(((level ?? 1) - 1) / LEVELS_EACH))];

/** Stars that stay where they are, from the top of the window down. */
export function starry(g, cam, seconds, k) {
  g.fillStyle = "#fff";
  const ground = Math.min(cam.ground, cam.height);
  for (let i = 0; i < 90; i++) {
    const y = noise(i * 3 + 41) * ground;
    g.globalAlpha = k * clamp(1.15 - y / ground, 0, 1) * (0.55 + 0.45 * Math.sin(seconds * 1.3 + i));
    const r = 1 + noise(i * 3 + 42) * 1.8;
    hexagon(g, (((noise(i * 3 + 40) * cam.width * 1.3 - cam.x * 2) % cam.width) + cam.width) % cam.width, y, r);
    g.fill();
  }
  g.globalAlpha = 1;
}

const OPENS_MS = 750;
/** From one place to the next: it opens out of the spot where the balloons burst. */
export class Places {
  now = PLACES[0];
  before = null;
  at = 0;
  from = [0, 0];

  go(level, x, y, calm) {
    const next = placeOf(level);
    if (next === this.now) return;
    this.before = calm ? null : this.now;
    this.now = next;
    this.at = performance.now();
    this.from = [x, y];
  }
  /** `draw(place)` for what there is to see. While one opens, both of them. */
  draw(g, cam, draw) {
    const p = this.before ? (performance.now() - this.at) / OPENS_MS : 1;
    if (p >= 1) {
      this.before = null;
      return draw(this.now);
    }
    draw(this.before);
    const r = (1 - (1 - p) ** 2) * Math.hypot(cam.width, cam.height) * 1.05 + 2;
    g.save();
    g.beginPath();
    g.arc(...this.from, r, 0, 7);
    g.clip();
    draw(this.now);
    g.restore();
    g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - p)})`;
    g.lineWidth = 10;
    g.beginPath();
    g.arc(...this.from, r, 0, 7);
    g.stroke();
  }
}
