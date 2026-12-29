/** Everything that is drawn. Lengths are in cells of the cave, unless something is on the rim around it. */
import { calm } from "/addons/sdk/1/space.js";
import { DX, DY, H } from "./rules.js";

export const TAU = Math.PI * 2;
export const COLORS = ["246, 174, 45", "80, 190, 255", "255, 122, 168", "125, 223, 100"];
export const RED = "255, 70, 60";
/** Every cave has a color of its own, the deeper the warmer. The first is the one to warm up in. */
const ROCKS = ["128, 140, 175", "110, 140, 225", "70, 175, 185", "160, 125, 235", "105, 185, 120", "215, 125, 175", "225, 150, 85"];
export const rock = (depth) => ROCKS[depth === 0 ? 0 : 1 + ((depth - 1) % (ROCKS.length - 1))];
/** What is equally bright is drawn in one go. */
const LEVELS = 7;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The known cells, each with the sides that are closed. */
export function cellsOf(map, n) {
  const open = (x, y) => x >= 0 && y >= 0 && x < n && y < n && map[y * n + x] !== "#";
  const out = [];
  for (let c = 0; c < map.length; c++) {
    if (map[c] !== ".") continue;
    const [x, y] = [c % n, Math.floor(c / n)];
    out.push({ c, x, y, walls: [1, 2, 3, 4].filter((k) => !open(x + DX[k], y + DY[k])) });
  }
  return out;
}

function outline(g, list, cell) {
  g.beginPath();
  for (const { x, y, walls } of list) {
    for (const k of walls) {
      const [cx, cy] = [(x + 0.5 + DX[k] * 0.5) * cell, (y + 0.5 + DY[k] * 0.5) * cell];
      const [hx, hy] = [Math.abs(DY[k]) * 0.5 * cell, Math.abs(DX[k]) * 0.5 * cell];
      g.moveTo(cx - hx, cy - hy);
      g.lineTo(cx + hx, cy + hy);
    }
  }
  g.stroke();
}

export function lit(g, list, rgb, strength, cell) {
  if (list.length === 0) return;
  g.fillStyle = `rgba(${rgb}, ${strength * 0.17})`;
  for (const { x, y } of list) g.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
  g.strokeStyle = `rgba(${rgb}, ${strength * 0.24})`;
  g.lineWidth = cell * 0.26;
  outline(g, list, cell);
  g.strokeStyle = `rgba(${rgb}, ${strength})`;
  g.lineWidth = Math.max(1.6, cell * 0.06);
  outline(g, list, cell);
}

/** Cells with a brightness of their own, from 0 to 1. */
export function glowing(g, cells, bright, rgb, cell) {
  const levels = Array.from({ length: LEVELS }, () => []);
  for (const c of cells) {
    const k = bright(c);
    if (k > 0.02) levels[Math.min(LEVELS - 1, Math.floor(k * LEVELS))].push(c);
  }
  levels.forEach((list, i) => lit(g, list, rgb, (i + 0.6) / LEVELS, cell));
}

export function halo(g, x, y, r, rgb, strength) {
  const glow = g.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, `rgba(${rgb}, ${strength})`);
  glow.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = glow;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

function flames(g, x, base, size, now) {
  for (const [i, [color, k]] of [["#ff7a2a", 1], ["#ffb23e", 0.68], ["#fff0b8", 0.36]].entries()) {
    const sway = calm ? 0 : Math.sin(now / (130 + i * 40) + i) * size * 0.09;
    const [h, w] = [size * k, size * 0.42 * k];
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x + sway, base - h);
    g.bezierCurveTo(x + w * 0.4, base - h * 0.6, x + w * 1.3, base - h * 0.35, x + w * 0.8, base);
    g.quadraticCurveTo(x, base + h * 0.16, x - w * 0.8, base);
    g.bezierCurveTo(x - w * 1.3, base - h * 0.35, x - w * 0.4, base - h * 0.6, x + sway, base - h);
    g.fill();
  }
}

/** `k`: how much of it is left, from 0 to 1. */
export function fire(g, x, y, cell, now, k) {
  const flicker = calm ? 1 : 1 + Math.sin(now / 90) * 0.05 + Math.sin(now / 37) * 0.03;
  if (k > 0) halo(g, x, y, cell * (1.6 + 2.6 * Math.sqrt(k)) * flicker, "255, 160, 60", 0.25 + 0.4 * k);
  g.strokeStyle = k > 0 ? "#7a4a28" : "#3a3338";
  g.lineWidth = cell * 0.13;
  g.lineCap = "round";
  for (const a of [0.4, -0.4]) {
    const [dx, dy] = [Math.cos(a) * cell * 0.34, Math.sin(a) * cell * 0.14];
    g.beginPath();
    g.moveTo(x - dx, y + cell * 0.24 - dy);
    g.lineTo(x + dx, y + cell * 0.24 + dy);
    g.stroke();
  }
  if (k > 0) flames(g, x, y + cell * 0.2, cell * (0.34 + 0.62 * Math.sqrt(k)) * flicker, now);
}

/** What somebody brings is worth more the more it is. So the string of them turns from blue to gold. */
const GEMS = [["#d9fbff", "#38c6e6"], ["#d9fbff", "#38c6e6"], ["#e2ecff", "#5f8cff"], ["#f3e2ff", "#a35cf0"], ["#ffe0f2", "#ee5cb4"], ["#fff7d8", "#f5b62e"]];
export function gem(g, x, y, r, i = 0) {
  const [light, dark] = GEMS[Math.min(GEMS.length - 1, i)];
  const fill = g.createLinearGradient(x - r, y - r, x + r, y + r);
  fill.addColorStop(0, light);
  fill.addColorStop(1, dark);
  for (const [k, style] of [[1, fill], [0.42, "rgba(255, 255, 255, 0.6)"]]) {
    g.fillStyle = style;
    g.beginPath();
    g.moveTo(x, y - r * 1.15 * k);
    g.lineTo(x + r * 0.8 * k, y);
    g.lineTo(x, y + r * 1.15 * k);
    g.lineTo(x - r * 0.8 * k, y);
    g.fill();
  }
}

export function crystal(g, k, cell, now, shown) {
  const [x, y] = [(k.x + 0.5) * cell, (k.y + 0.5) * cell];
  const twinkle = calm ? 0.7 : 0.7 + Math.sin(now / 320 + k.x * 2 + k.y) * 0.3;
  g.globalAlpha = shown;
  halo(g, x, y, cell * 0.85, "70, 210, 240", 0.55 * twinkle);
  gem(g, x, y, cell * 0.23 * (0.4 + 0.6 * shown));
  g.globalAlpha = 1;
}

export function ember(g, e, cell, now, shown) {
  const [x, y] = [(e.x + 0.5) * cell, (e.y + 0.5) * cell];
  const k = calm ? 1 : 1 + Math.sin(now / 160) * 0.12;
  g.globalAlpha = shown;
  halo(g, x, y, cell * 1.7 * k, "255, 170, 40", 0.75);
  flames(g, x, y + cell * 0.28, cell * 0.72, now);
  g.globalAlpha = 1;
}

/** Their picture, with the ears of somebody who lives by them. `trail`: where they came along, for what they carry. */
export function person(g, p, at, trail, face, cell, now) {
  const rgb = COLORS[p.color];
  const bright = p.bright > now;
  const out = p.out > now;
  trail.forEach((q, i) => {
    const [x, y] = [(q.x + 0.5) * cell, (q.y + 0.5) * cell];
    halo(g, x, y, cell * 0.42, "150, 200, 255", 0.4);
    gem(g, x, y + (calm ? 0 : Math.sin(now / 130 + i) * cell * 0.03), cell * 0.15, i);
  });
  const x = (at.x + 0.5) * cell;
  const y = (at.y + 0.5) * cell - (calm ? 0 : Math.abs(Math.sin(at.walked * Math.PI)) * cell * 0.08);
  const r = cell * 0.34;
  if (bright) {
    // It runs out.
    const left = (p.bright - now) / H.brightMs;
    const k = left > 0.25 || calm ? 1 : 0.6 + 0.4 * Math.cos(now / 60);
    halo(g, x, y, cell * 3.6 * k, "255, 200, 90", 0.7 * k);
  } else halo(g, x, y, cell * 1.05, rgb, 0.45);
  g.globalAlpha = out ? 0.55 : 1;
  g.fillStyle = bright ? "#ffe9a8" : `rgb(${rgb})`;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(x + side * r * 0.62, y - r * 0.86, r * 0.27, r * 0.62, side * 0.34, 0, TAU);
    g.fill();
  }
  g.beginPath();
  g.arc(x, y, r * 1.1, 0, TAU);
  g.fill();
  if (face) g.drawImage(face, x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}

/** No eyes. It listens. `afraid`: somebody bright is there. */
export function hunter(g, at, { hunts, afraid, light }, cell, now) {
  const x = (at.x + 0.5) * cell + (afraid && !calm ? Math.sin(now / 22) * cell * 0.03 : 0);
  const y = (at.y + 0.5) * cell;
  const r = cell * (afraid ? 0.34 : 0.42);
  const rgb = afraid ? "110, 130, 255" : RED;
  g.globalAlpha = light;
  halo(g, x, y, r * 3, rgb, hunts ? 0.65 : 0.4);
  g.fillStyle = afraid ? "#10143a" : "#160b12";
  g.strokeStyle = afraid ? "#8fa0ff" : hunts ? "#ff8a78" : "#d8504a";
  g.lineWidth = Math.max(1.6, cell * 0.05);
  g.beginPath();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const d = r * (i % 2 ? 0.8 : 1.02 + (calm ? 0 : Math.sin(now / 80 + i * 1.7) * 0.07));
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
  g.fill();
  g.stroke();
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(x + side * r * 0.62, y - r * 0.75, r * 0.3, r * 0.66, side * 0.55, 0, TAU);
    g.fill();
    g.stroke();
  }
  g.beginPath();
  const jaw = afraid ? 0.05 : hunts ? 0.32 : 0.12;
  for (let i = 0; i <= 6; i++) g.lineTo(x + (i / 6 - 0.5) * r * 1.1, y + r * (0.3 + (i % 2 ? jaw : 0)));
  g.stroke();
  g.globalAlpha = 1;
}

/**
 * The edge of what can be seen. It is the fire: it burns down, in the direction of the clock. At the
 * bottom are the crystals that this cave still needs.
 */
export function rim(g, c, { fuel, low, need, got, depth, now, beat, rgb }) {
  const r = c.r + 5;
  g.lineCap = "round";
  g.lineWidth = 6;
  g.strokeStyle = "rgba(120, 135, 180, 0.16)";
  g.beginPath();
  g.arc(c.x, c.y, r, 0, TAU);
  g.stroke();
  if (depth === 0) return;
  if (beat > 0) {
    const red = g.createRadialGradient(c.x, c.y, c.r * 0.62, c.x, c.y, c.r);
    red.addColorStop(0, "rgba(255, 40, 40, 0)");
    red.addColorStop(1, `rgba(255, 40, 40, ${beat * 0.62})`);
    g.fillStyle = red;
    g.beginPath();
    g.arc(c.x, c.y, c.r, 0, TAU);
    g.fill();
  }
  if (fuel > 0) {
    const end = -Math.PI / 2 + fuel * TAU;
    const pulse = low && !calm ? 0.65 + 0.35 * Math.sin(now / 90) : 1;
    g.strokeStyle = low ? `rgba(255, 80, 50, ${pulse})` : "#ffa63d";
    g.lineWidth = low ? 8 : 6;
    g.beginPath();
    g.arc(c.x, c.y, r, -Math.PI / 2, end);
    g.stroke();
    halo(g, c.x + Math.cos(end) * r, c.y + Math.sin(end) * r, 16, "255, 220, 130", 0.9);
  }
  const gap = Math.min(0.13, 1.5 / need);
  for (let i = 0; i < need; i++) {
    const a = Math.PI / 2 + (need / 2 - 0.5 - i) * gap;
    const [x, y] = [c.x + Math.cos(a) * (r - 15), c.y + Math.sin(a) * (r - 15)];
    if (i < got) gem(g, x, y, 7);
    else {
      g.strokeStyle = "rgba(160, 190, 235, 0.55)";
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x, y - 7);
      g.lineTo(x + 5, y);
      g.lineTo(x, y + 7);
      g.lineTo(x - 5, y);
      g.closePath();
      g.stroke();
    }
  }
  g.fillStyle = "#080a16";
  g.strokeStyle = `rgb(${rgb})`;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(c.x, c.y - r, 13, 0, TAU);
  g.fill();
  g.stroke();
  text(g, String(depth), c.x, c.y - r + 1, 14, "#fff");
}

export function text(g, words, x, y, px, color, edge = 0) {
  g.font = `800 ${Math.round(px)}px system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (edge) {
    g.lineJoin = "round";
    g.lineWidth = edge;
    g.strokeStyle = "rgba(4, 5, 11, 0.85)";
    g.strokeText(words, x, y);
  }
  g.fillStyle = color;
  g.fillText(words, x, y);
}

/** On the rim: where the fire or somebody else is, when they are farther away than one can see. */
export function pointer(g, c, dx, dy, face, now) {
  const a = Math.atan2(dy, dx);
  const [x, y] = [c.x + Math.cos(a) * (c.r - 20), c.y + Math.sin(a) * (c.r - 20)];
  g.save();
  g.translate(x, y);
  g.fillStyle = face ? "rgba(8, 10, 22, 0.8)" : "rgba(30, 16, 8, 0.85)";
  g.strokeStyle = face ? "rgba(200, 215, 255, 0.5)" : "#ffb23e";
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(0, 0, 14, 0, TAU);
  g.fill();
  g.stroke();
  if (face) g.drawImage(face, -11, -11, 22, 22);
  else flames(g, 0, 8, 17, now);
  g.rotate(a);
  g.fillStyle = g.strokeStyle;
  g.beginPath();
  g.moveTo(23, 0);
  g.lineTo(16, -5);
  g.lineTo(16, 5);
  g.fill();
  g.restore();
}

/** Everything outside of the circle is dark, with a soft edge. */
export function dark(g, c, width, height, r = c.r) {
  const edge = g.createRadialGradient(c.x, c.y, r * 0.86, c.x, c.y, r);
  edge.addColorStop(0, "rgba(4, 5, 11, 0)");
  edge.addColorStop(1, "rgba(4, 5, 11, 1)");
  g.fillStyle = edge;
  g.beginPath();
  g.arc(c.x, c.y, r + 1, 0, TAU);
  g.fill();
  g.fillStyle = "#04050b";
  g.beginPath();
  g.rect(0, 0, width, height);
  g.arc(c.x, c.y, r, 0, TAU, true);
  g.fill();
}

/** The fire is out. Around what is left of it, they come. */
export function eyes(g, c, now, k) {
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.5;
    const d = c.r * (0.88 - 0.36 * k * ((i * 37) % 10) / 10);
    const [x, y] = [c.x + Math.cos(a) * d, c.y + Math.sin(a) * d];
    const open = calm ? 1 : clamp(Math.sin(now / 700 + i * 1.9) * 6 + 5, 0, 1);
    g.fillStyle = `rgba(${RED}, ${clamp(k * 1.6 - i * 0.07, 0, 0.9)})`;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(x + side * 6, y, 4, 4.6 * open, side * 0.3, 0, TAU);
      g.fill();
    }
  }
}
