/**
 * A present on two balloons, at the height where it can be got (`gift` in a mark). It hangs a little beside them, and
 * once it is gone it has flown to them and opens.
 */
import { clamp, mix } from "./world.js";

const COLORS = ["#ff5d8f", "#ffe36e", "#5ddb8a", "#38b6ff", "#a374ff", "#ffffff"];
const COMES_MS = 260;
const GROWS_MS = 320;

function box(g, x, y, s, turn) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.lineJoin = "round";
  g.strokeStyle = "#232a47";
  g.lineWidth = Math.max(1.5, s * 0.09);
  const part = (color, x0, y0, w, h) => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x0 * s, y0 * s, w * s, h * s, s * 0.12);
    g.fill();
    g.stroke();
  };
  part("#ff5d8f", -0.72, -0.35, 1.44, 1.2);
  part("#ffe36e", -0.18, -0.35, 0.36, 1.2);
  part("#ff7fa6", -0.86, -0.62, 1.72, 0.42);
  part("#ffe36e", -0.2, -0.62, 0.4, 0.42);
  g.fillStyle = "#ffe36e";
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(side * 0.32 * s, -0.84 * s, 0.34 * s, 0.2 * s, side * -0.5, 0, 7);
    g.fill();
    g.stroke();
  }
  g.restore();
}

export class Gifts {
  hangs = null;
  /** Where it was when they got it. */
  from = null;
  side = 1;
  x = 0;

  /** `x`: where they stand. */
  take(marks, height, x) {
    const m = marks.find((k) => k.gift);
    if (m && m.points !== this.hangs?.points) {
      this.hangs = { points: m.points, high: height(m.points), at: performance.now() };
      this.side = -this.side;
      this.x = x;
    } else if (!m && this.hangs) {
      this.from = { ...this.hangs, x: this.x, got: performance.now() };
      this.hangs = null;
    }
  }

  /** `R`: how large they are, `head`: where their head is now. */
  draw(g, cam, view, seconds, calm, R, head, bits) {
    const at = (high) => [clamp(cam.X(this.x) + this.side * R * 2.5, view.left + R * 1.2, view.right - R * 1.2), cam.Y(high) - R * 2.1];
    const s = clamp(R * 0.72, 15, 34);
    if (this.hangs) {
      const [x, y0] = at(this.hangs.high);
      const grown = calm ? 1 : clamp((performance.now() - this.hangs.at) / GROWS_MS, 0, 1);
      const y = y0 + (calm ? 0 : Math.sin(seconds * 2.2) * 4);
      const sway = calm ? 0 : Math.sin(seconds * 1.7) * 0.09;
      const big = s * grown * (1 + 0.5 * Math.sin(grown * Math.PI));
      for (const [dx, color] of [[-0.62, "#38b6ff"], [0.66, "#5ddb8a"]]) {
        const [bx, by] = [x + (dx + sway * 2) * big, y - 2.5 * big - Math.abs(dx - 0.62) * 0.2 * big];
        g.strokeStyle = "rgba(255,255,255,.8)";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, y - 0.8 * big);
        g.lineTo(bx, by + big * 0.7);
        g.stroke();
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(bx, by, big * 0.62, big * 0.76, sway, 0, 7);
        g.fill();
        g.fillStyle = "rgba(255,255,255,.55)";
        g.beginPath();
        g.ellipse(bx - big * 0.22, by - big * 0.3, big * 0.1, big * 0.19, 0.5, 0, 7);
        g.fill();
      }
      box(g, x, y, big, sway);
    }
    if (!this.from) return;
    const k = clamp((performance.now() - this.from.got) / COMES_MS, 0, 1);
    const [x0, y0] = at(this.from.high);
    const [x, y] = [mix(x0, head[0], k * k), mix(y0, head[1], k * k)];
    if (k < 1 && !calm) return box(g, x, y, s * (1 + 0.3 * k), k * 5);
    this.from = null;
    bits.add(calm ? 6 : 34, (i) => ({ x, y, vx: Math.cos(i * 0.55) * (90 + Math.random() * 330), vy: Math.sin(i * 0.55) * (90 + Math.random() * 300) - 130, g: 620, color: COLORS[i % COLORS.length], r: 4 + Math.random() * 5, life: 0.95 }));
  }
}
