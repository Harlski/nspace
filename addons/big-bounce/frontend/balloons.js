/**
 * The next level, where there are levels (`level` in a mark): a row of balloons across the sky at its height, and the
 * one over the player has its number. Whoever gets there bursts the ones around them with their head, and the others fly off.
 */
import { noise } from "./rules.js";
import { clamp } from "./world.js";

const COLORS = ["#ff5d8f", "#38b6ff", "#5ddb8a", "#a374ff", "#ff8a3c", "#2bc4c4"];
const GOLD = "#ffc821";
/** So far apart, in meters. */
const APART = 2.3;
/** With their head somebody is this much higher than with their feet, and a little of the balloon is over that. */
const OVER = 2.25;
const LEAVES_MS = 1500;
/** As wide as somebody with their arms out. */
const HITS = 1.6;

const sizeOf = (cam) => clamp(cam.k * 0.66, 15, 40);

function balloon(g, x, y, r, color, text, sway) {
  g.save();
  g.translate(x, y);
  g.rotate(sway);
  g.strokeStyle = "rgba(255,255,255,.75)";
  g.lineWidth = Math.max(1.5, r * 0.07);
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, r * 1.3);
  g.bezierCurveTo(r * 0.35, r * 1.7, -r * 0.35, r * 2, r * 0.05, r * 2.45);
  g.stroke();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-r * 0.18, r * 1.36);
  g.lineTo(0, r * 1.08);
  g.lineTo(r * 0.18, r * 1.36);
  g.fill();
  g.beginPath();
  g.ellipse(0, 0, r * 0.95, r * 1.14, 0, 0, 7);
  g.fill();
  // Darker below, and where the light is, a spot of it.
  g.save();
  g.clip();
  g.fillStyle = "rgba(31,35,72,.13)";
  g.beginPath();
  g.ellipse(r * 0.2, r * 0.28, r * 1.02, r * 1.16, 0, 0, 7);
  g.rect(r * 2, -r * 2, -r * 4, r * 4);
  g.fill("evenodd");
  g.restore();
  g.fillStyle = "rgba(255,255,255,.6)";
  g.beginPath();
  g.ellipse(-r * 0.38, -r * 0.5, r * 0.15, r * 0.27, 0.5, 0, 7);
  g.fill();
  if (text) {
    g.fillStyle = "#1f2348";
    g.font = `900 ${Math.round(r * (text.length > 1 ? 0.95 : 1.15))}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 0, r * 0.06);
  }
  g.restore();
}

export class Balloons {
  /** The level that is next: `{ level, points }`. */
  goal = null;
  high = 0;
  left = [];
  /** The last level that they burst. */
  burst = 0;
  /** The one with the number is over where they stood last. */
  middle = 0;

  take(marks, height) {
    const next = marks.filter((m) => m.level).sort((a, b) => a.points - b.points)[0] ?? null;
    // They begin again.
    if (next && this.goal && next.level < this.goal.level) this.burst = 0;
    this.goal = next;
    this.high = next ? height(next.points) : 0;
  }
  /** So that the camera has them in the picture, when they are not too far away for that. */
  room(top) {
    return this.goal && this.high <= top * 1.75 + 2 ? this.high + 1.1 : 0;
  }
  /** Whether the one with the number is there, in the picture. */
  covers(cam, x, y) {
    const r = sizeOf(cam) * 1.5;
    return !!this.goal && this.burst !== this.goal.level && Math.abs(cam.X(this.middle * APART) - x) < r && Math.abs(cam.Y(this.high + OVER) - y) < r;
  }
  /** They went from `under` to `y`. Says whether that burst something, once for each level. */
  hit(under, y, x) {
    if (!this.goal || this.burst === this.goal.level || under >= this.high || y < this.high) return false;
    this.burst = this.goal.level;
    this.left.push({ high: this.high, middle: this.middle, x, at: performance.now(), level: this.goal.level });
    return true;
  }
  stands(x) {
    this.middle = Math.round(x / APART);
  }

  each(cam, high, middle, draw) {
    const r = sizeOf(cam);
    const from = Math.floor(cam.left / APART) - 1;
    const to = Math.ceil((cam.left + cam.width / cam.k) / APART) + 1;
    for (let i = from; i <= to; i++) {
      const own = i === middle;
      const x = i * APART + (own ? 0 : (noise(i * 31 + 7) - 0.5) * 0.7);
      const y = high + OVER + (own ? 0 : 0.1 + noise(i * 17 + 3) * 0.75);
      draw(i, x, cam.X(x), cam.Y(y), own ? r * 1.18 : r * (0.74 + noise(i * 13) * 0.24), own ? GOLD : COLORS[((i * 5) % 6 + 6) % 6]);
    }
  }

  draw(g, cam, view, seconds, calm, bits) {
    const now = performance.now();
    if (this.goal && this.burst !== this.goal.level) {
      const text = String(this.goal.level);
      const r = sizeOf(cam);
      if (cam.Y(this.high + OVER) < view.top - r * 0.4) this.far(g, cam, view, text, seconds, calm);
      else
        this.each(cam, this.high, this.middle, (i, _, x, y, size, color) => {
          const t = calm ? 0 : seconds * 1.3 + i * 1.9;
          balloon(g, x, y + Math.sin(t) * 4, size, color, color === GOLD ? text : "", Math.sin(t * 0.8) * 0.07);
        });
    }
    this.left = this.left.filter((l) => now - l.at < LEAVES_MS);
    for (const l of this.left) {
      const t = (now - l.at) / 1000;
      this.each(cam, l.high, l.middle, (i, wx, x, y, size, color) => {
        if (i === l.middle || Math.abs(wx - l.x) < HITS) {
          l.done ??= new Set();
          if (l.done.has(i)) return;
          l.done.add(i);
          bits.add(calm ? 4 : 16, (k) => ({ x, y, vx: Math.cos(k * 0.393) * (150 + Math.random() * 260), vy: Math.sin(k * 0.393) * (150 + Math.random() * 260) - 60, g: 700, color, r: 5 + Math.random() * 5, life: 0.75 }));
          return;
        }
        if (calm) return;
        // Let loose: up and away, each a little different.
        const up = (1.6 + noise(i * 7) * 1.4) * t * t * cam.k * 1.6 + 30 * t;
        g.globalAlpha = clamp(3 - t * 2.2, 0, 1);
        balloon(g, x + Math.sin(t * 5 + i) * 9, y - up, size, color, "", Math.sin(t * 6 + i) * 0.25);
        g.globalAlpha = 1;
      });
    }
  }

  /** Too far up to be seen: a small one at the edge says where it is. */
  far(g, cam, view, text, seconds, calm) {
    const x = clamp(cam.X(this.middle * APART), view.left + 40, view.right - 40);
    const y = view.top + 30 + (calm ? 0 : Math.sin(seconds * 3) * 3);
    balloon(g, x, y, 17, GOLD, text, 0);
    g.fillStyle = "#fff";
    g.beginPath();
    for (const [dx, dy] of [[0, -32], [8, -23], [-8, -23]]) g.lineTo(x + dx, y + dy + 3);
    g.fill();
  }
}
