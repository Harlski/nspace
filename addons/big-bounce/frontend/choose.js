/**
 * Where they choose how to play: one big picture for each way, which plays itself, with who is in it now
 * and the mark to beat. What happens in a picture follows from its time alone, except for what flies.
 */
import { calm, space, touch } from "/addons/sdk/1/space.js";
import { countText, WAYS } from "./ways.js";
import { PLACES } from "./places.js";
import { Bits, camera, clamp, Cloth, counter, figure, gauge, mix, sky, words } from "./world.js";

/** In a picture this small nothing stands on the horizon. */
const MEADOW = { ...PLACES[0], far() {} };

const GOLD = "#ffd75e";
const DARK = "8,10,24";
const MOST_FACES = 5;
/** Whoever still taps from before does not choose with it. */
const DEAF_MS = 300;
const FADE_MS = 200;

/** Where on the cloth both pictures are taken: the patches are colorful there. */
const SPOT = -34.5;

const smooth = (k) => k * k * (3 - 2 * k);
/** From 0 to 1 while `t` goes from `a` to `b`. */
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const keyOf = (text = "") => [...text].reduce((n, c) => (n * 31 + c.codePointAt(0)) | 0, 7);

/** The cloth can also be pushed down, before it throws. */
class Drum extends Cloth {
  push = 0;
  at(x, ms, now) {
    return super.at(x, ms, now) - this.push * Math.exp(-((x - SPOT) ** 2) * 0.32);
  }
}

// ---- standard: from one side to the other, two turns each time ------------------------------------

const JUMP = { rest: 0.16, air: 1.72 };
const JUMP_S = JUMP.rest + JUMP.air;
const jumper = (t) => {
  const n = Math.floor(t / JUMP_S);
  const s = t - n * JUMP_S;
  const u = clamp((s - JUMP.rest) / JUMP.air, 0, 1);
  const turned = part(u, 0.05, 0.72);
  const side = n % 2 ? 1 : -1;
  return {
    x: side * mix(1, -1, u),
    y: 4 * u * (1 - u),
    angle: 720 * mix(turned, smooth(turned), 0.4),
    tuck: Math.min(part(u, 0.05, 0.1), 1 - part(u, 0.7, 0.75)),
    blur: turned > 0 && turned < 1 ? 11 : 0,
    squash: Math.max(0, 1 - s * 5.5),
  };
};

const standard = {
  loop: JUMP_S * 2,
  still: JUMP.rest + JUMP.air * 0.63,
  beats: [0, JUMP_S],
  size(w) {
    w.side = clamp((w.W * 0.17) / w.cam.k, 1.6, 4);
    w.high = (w.foot - w.r * 2.3 - 8) / w.cam.k - w.r / w.cam.k;
  },
  beat(w, t) {
    const x = SPOT + w.side * jumper(t + 0.001).x;
    w.cloth.ring(x, 0.85, "me");
    // Beside them, as they come up again on the inside.
    w.landed = { t: 0, x: x + (Math.sign(x - SPOT) * w.r * 1.9) / w.cam.k, high: 0.9, text: "×2" };
    burst(w, w.cam.X(x), 14, 1);
  },
  draw(g, w, t, dt) {
    const { cam, cloth, r } = w;
    const slow = w.now / 1000;
    w.air.x = calm ? 0 : Math.sin(slow * 0.21) * 2.4;
    cam.x = SPOT + w.air.x * 0.5;
    cam.left = cam.x - w.W / 2 / cam.k;
    // More blue above than this little height has.
    sky(g, w.air, w.now, calm, MEADOW);
    cloth.draw(g, cam, w.now, MEADOW);
    // Others play it too.
    for (const [i, side, row, beat, high] of [[0, -0.33, 3, 1.31, 0.42], [1, 0.34, 2, 1.62, 0.56]]) {
      const x = SPOT + (side * w.W) / cam.k;
      const u = calm ? 0.3 + i * 0.35 : (slow / beat + i * 0.4) % 1;
      const n = Math.floor(slow / beat + i * 0.4);
      if (!calm && w.hops[i] !== n) (w.hops[i] = n) && cloth.ring(x, 0.3, "other");
      const turned = smooth(part(u, 0.12, 0.8)) * 360;
      person(g, w, w.guests[i]?.picture, w.guests[i]?.key ?? i + 3, cam.X(x), cam.row(row), 4 * u * (1 - u) * high * w.high * cam.k, r * 0.7, turned, { tuck: turned > 0 && turned < 360 ? 1 : 0 }, x);
    }
    const at = jumper(t);
    const place = (p) => [cam.X(SPOT + p.x * w.side), cam.row(1) - r * 0.92 - p.y * w.high * cam.k];
    trail(g, r, (back) => t - back > JUMP.rest * 0.5 && place(jumper((t - back + standard.loop) % standard.loop)), at.y > 0.03 ? 1 : 0);
    const q = calm ? 0 : at.squash;
    person(g, w, w.me, 1, cam.X(SPOT + at.x * w.side), cam.row(1), at.y * w.high * cam.k, r, at.angle, { rim: "#fff", tuck: at.tuck, blur: calm ? 0 : at.blur, sx: 1 + q * 0.26, sy: 1 - q * 0.3 }, SPOT + at.x * w.side);
    w.bits.draw(g, dt);
    number(g, w, dt);
  },
};

// ---- infinite: past everything there is, and then time stands still -------------------------------

const FLY = { throws: 0.62, slow: 4.15, upright: 5.42, lands: 5.8 };
const TURNS = 48_216;
/** When they are how high. The heights are those of `cosmos.js`: the moon, a planet with a ring, a galaxy. */
const HIGH = [[FLY.throws, 127], [1.25, 155.5], [1.6, 158], [2.15, 212], [2.5, 216], [3.0, 361], [3.45, 365], [FLY.slow, 127]];
const levelAt = (t) => {
  if (t <= HIGH[0][0]) return HIGH[0][1];
  const i = HIGH.findIndex(([until]) => t < until);
  if (i < 0) return HIGH.at(-1)[1];
  return mix(HIGH[i - 1][1], HIGH[i][1], smooth(part(t, HIGH[i - 1][0], HIGH[i][0])));
};

const infinite = {
  loop: FLY.lands,
  still: 2.32,
  beats: [0, FLY.throws],
  size(w) {
    w.space.k = clamp(w.H * 0.1, 26, 56);
  },
  beat(w, t) {
    if (t > 0) return w.cloth.ring(SPOT, 0.9, "me");
    w.cloth.ring(SPOT, 1.3, "me");
    w.landed = { t: 0, x: SPOT, high: 2.6, text: `×${countText(TURNS)}` };
    burst(w, w.W / 2, 34, 1.5);
  },
  draw(g, w, t, dt) {
    const { cam, cloth, space: far, r, W, H } = w;
    const level = levelAt(t);
    const speed = (level - levelAt(t - 1 / 60)) * far.k * 0.55;
    far.ground = H / 2 + level * far.k;
    sky(g, far, w.now, calm, MEADOW, true, speed * 1.6);

    // The cloth falls away below them, and is there again when time slows down.
    const gone = t < 2.4 ? Math.max(0, t - FLY.throws) : Math.max(0, FLY.slow + 0.1 - t);
    const drop = gone * gone * H * 9;
    cam.left = SPOT - W / 2 / cam.k;
    cam.ground = w.foot + drop;
    cloth.push = 1.5 * smooth(part(t, 0.16, FLY.throws - 0.06)) * (t < FLY.throws ? 1 : 0);
    if (drop < H) {
      horizon(g, w, drop);
      cloth.draw(g, cam, 8000, MEADOW);
      const edge = w.foot + drop + cam.gap * 1.5;
      const night = g.createLinearGradient(0, edge, 0, edge + cam.gap * 2);
      night.addColorStop(0, "rgba(12,8,52,0)");
      night.addColorStop(1, "rgba(12,8,52,.62)");
      g.fillStyle = night;
      g.fillRect(0, edge, W, H);
    }

    const stands = w.foot - r * 0.92;
    // Below the mark to beat, with the number of turns in between.
    const middle = Math.max(w.foot * 0.46, w.pad + w.pill + 5 + w.letters + r * 1.35);
    const slow = part(t, FLY.slow, FLY.lands);
    const off = t > FLY.slow ? 1 - 0.8 * slow - 0.2 * slow ** 6 : smooth(part(t, FLY.throws, FLY.throws + 0.34));
    const y = t < FLY.throws ? 0 : (stands - middle) * off;
    const spun = Math.min(part(t, FLY.throws + 0.05, FLY.throws + 0.3), 1 - part(t, FLY.slow - 0.05, FLY.slow + 0.16));
    // The last bit of a turn, as slow as it is.
    const angle = t < FLY.throws ? 0 : t < FLY.slow ? t * 1500 : -238 * (1 - part(t, FLY.slow, FLY.upright));
    const free = part(t, FLY.upright, FLY.upright + 0.08);
    const x = W / 2;
    const cy = stands - y;

    beam(g, w, x, cy, speed);
    const hush = calm ? 0 : Math.min(part(t, FLY.slow - 0.1, FLY.slow + 0.25), 1 - part(t, FLY.lands - 0.2, FLY.lands));
    if (hush > 0) {
      const veil = g.createRadialGradient(x, cy, r * 1.6, x, cy, Math.max(W, H) * 0.62);
      veil.addColorStop(0, "rgba(6,6,30,0)");
      veil.addColorStop(1, `rgba(6,6,30,${0.72 * hush})`);
      g.fillStyle = veil;
      g.fillRect(0, 0, W, H);
    }
    const shine = Math.max(t > FLY.upright ? 1 : 0, 1 - t / 0.6);
    if (shine > 0 && !calm) halo(g, x, cy, r * 2.6, GOLD, 0.75 * Math.min(1, shine));
    const q = calm || t > 0.5 ? 0 : Math.max(0, 1 - t * 5.5);
    person(g, w, w.me, 1, x, w.foot, y, r, angle, { rim: t > FLY.upright || t < 0.3 ? GOLD : "#fff", spun: calm ? 0.45 : spun, tuck: t > FLY.throws ? 1 - free : 0, sx: 1 + q * 0.26, sy: 1 - q * 0.3 }, SPOT, drop);
    const ring = Math.min(part(t, FLY.slow, FLY.slow + 0.2), 1 - part(t, FLY.lands - 0.12, FLY.lands));
    if (t > FLY.slow) gauge(g, x, cy, r * 1.8, angle, 48, ring, w.now / 1000);

    const counts = Math.min(part(t, FLY.throws + 0.05, FLY.throws + 0.3), 1 - part(t, FLY.slow, FLY.slow + 0.25));
    if (counts > 0) {
      g.globalAlpha = counts;
      const n = TURNS ** part(t, FLY.throws, FLY.slow) ** 0.7;
      counter(g, countText(n), x, cy - r * 1.35 - w.letters * 0.55, w.letters * 0.8, "#fff", w.now * 0.02);
      g.globalAlpha = 1;
    }
    g.save();
    g.translate(0, drop);
    w.bits.draw(g, dt);
    number(g, w, dt);
    g.restore();
  },
};

const FILMS = { standard, infinite };

// ---- what both have -------------------------------------------------------------------------------

/** `drop`: so many pixels the cloth is further down than it stands. */
function person(g, w, picture, key, x, base, up, r, angle, o, clothX, drop = 0) {
  const sinks = up > 0 ? 0 : w.cloth.at(clothX, 8000, performance.now()) * w.cam.tall;
  if (drop < w.H) {
    g.fillStyle = `rgba(20,14,40,${0.4 - clamp(up / w.H, 0, 0.28)})`;
    g.beginPath();
    g.ellipse(x, base + drop - sinks, r * clamp(1.1 - up / w.H, 0.4, 1.1), clamp(r * 0.16, 2, 7), 0, 0, 7);
    g.fill();
  }
  figure(g, picture, key, x, base - up - r * 1.45 - sinks, r, angle, o);
}

function trail(g, r, at, k) {
  if (calm) return;
  g.fillStyle = "#fff";
  for (let i = 9; i > 0; i--) {
    const p = at(i * 0.035);
    if (!p) continue;
    g.globalAlpha = k * 0.3 * (1 - i / 10);
    g.beginPath();
    g.arc(p[0], p[1], r * (0.85 - i * 0.065), 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** Light behind somebody who goes up or down very fast. */
function beam(g, w, x, y, speed) {
  const long = clamp(Math.abs(speed) * 7, 0, w.H * 0.7);
  if (calm || long < 6) return;
  const to = y + Math.sign(speed) * long;
  const color = g.createLinearGradient(0, y, 0, to);
  color.addColorStop(0, "rgba(160,225,255,.62)");
  color.addColorStop(1, "rgba(150,110,255,0)");
  g.fillStyle = color;
  g.beginPath();
  for (const [dx, py] of [[-0.8, y], [0.8, y], [0.22, to], [-0.22, to]]) g.lineTo(x + dx * w.r, py);
  g.fill();
}

function halo(g, x, y, r, color, k) {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, "rgba(255,215,94,0)");
  g.globalAlpha = k;
  g.fillStyle = light;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.globalAlpha = 1;
}

/** It is night where there is no end: only the edge of the world glows. */
function horizon(g, w, drop) {
  const y = w.foot + drop;
  const wide = w.W * 0.75;
  g.save();
  g.translate(w.W / 2, y);
  g.scale(1, 0.55);
  const light = g.createRadialGradient(0, 0, 0, 0, 0, wide);
  light.addColorStop(0, "rgba(255,120,190,.75)");
  light.addColorStop(0.35, "rgba(140,80,240,.5)");
  light.addColorStop(1, "rgba(60,60,220,0)");
  g.fillStyle = light;
  g.fillRect(-wide, -wide, 2 * wide, 2 * wide);
  g.restore();
}

function burst(w, x, n, power) {
  const s = w.r / 28;
  const y = w.cam.row(1);
  w.bits.add(calm ? 0 : n, (i) => ({ x: x + (i % 2 ? 1 : -1) * w.r * 0.8, y, vx: (i % 2 ? 1 : -1) * (60 + Math.random() * 300) * s * power, vy: -(90 + Math.random() * 330) * s * power, g: 900 * s, color: i % 4 ? GOLD : "#fff", r: (4 + Math.random() * 4) * s, life: 0.5 + Math.random() * 0.35 }));
}

/** How many turns, where they landed. */
function number(g, w, dt) {
  const n = w.landed;
  if (!n || (n.t += dt) > 1.05) return;
  g.globalAlpha = clamp(3.6 - n.t * 3.6, 0, 1);
  const size = w.letters * (1 + 0.5 * Math.max(0, 1 - n.t * 7));
  g.font = `800 ${size}px system-ui, sans-serif`;
  const half = g.measureText(n.text).width / 2 + w.pad;
  words(g, n.text, clamp(w.cam.X(n.x), half, w.W - half), w.foot - w.r * (n.high + n.t), size, { color: GOLD, weight: 800 });
  g.globalAlpha = 1;
}

/** Name, who plays it now, and the mark to beat. */
function labels(g, w) {
  const { W, H, pad, letters: S } = w;
  const dark = g.createLinearGradient(0, H - pad - S * 2.4, 0, H);
  dark.addColorStop(0, `rgba(${DARK},0)`);
  dark.addColorStop(1, `rgba(${DARK},.72)`);
  g.fillStyle = dark;
  g.fillRect(0, H - pad - S * 2.4, W, pad + S * 2.4);

  const y = H - pad - S * 0.5;
  const r = clamp(S * 0.44, 11, 21);
  const step = r * 1.72;
  g.font = `800 ${S}px system-ui, sans-serif`;
  const long = g.measureText(w.name).width;
  // A long name leaves room for fewer faces.
  let many = Math.min(MOST_FACES, w.count);
  let right = 0;
  let room = 0;
  for (; ; many--) {
    right = W - pad - (w.count > many ? r * 1.9 : 0);
    room = right - pad - (many ? r * 2.9 + (many - 1) * step : 0);
    if (many <= 2 || room > long * 0.76) break;
  }
  words(g, w.name, pad, y, S * Math.min(1, room / long), { align: "left", weight: 800, dark: 0.55 });
  w.people.slice(0, many).forEach((p, i) => {
    const hop = calm ? 0 : Math.max(0, Math.sin(w.now / 260 - i * 0.7)) ** 2 * r * 0.34;
    figure(g, p.picture, p.key, right - r - (many - 1 - i) * step, y - hop, r, 0, { rim: p.mine ? GOLD : "#fff", tuck: 1, bare: true });
  });
  if (w.count > many) words(g, `+${w.count - many}`, W - pad, y, r * 1.05, { align: "right", weight: 800 });

  if (!w.best) return;
  const high = w.pill;
  g.font = `800 ${high * 0.52}px system-ui, sans-serif`;
  const wide = g.measureText(w.best.text).width + high * 2.15;
  const [left, top] = [W - pad - wide, pad];
  g.fillStyle = `rgba(${DARK},.66)`;
  g.beginPath();
  g.roundRect(left, top, wide, high, high / 2);
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = "rgba(255,255,255,.2)";
  g.stroke();
  star(g, left + high * 0.52, top + high / 2, high * 0.27);
  figure(g, w.best.picture, w.best.key, left + high * 1.3, top + high / 2, high * 0.38, 0, { tuck: 1, bare: true });
  g.fillStyle = "#ffe19a";
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillText(w.best.text, left + high * 1.8, top + high * 0.53);
}

function star(g, x, y, r) {
  g.fillStyle = GOLD;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const [a, far] = [-Math.PI / 2 + (i * Math.PI) / 5, i % 2 ? r * 0.46 : r];
    g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }
  g.fill();
}

function measure(w, sharp) {
  const { button, canvas, cam } = w;
  // Not `getBoundingClientRect`: the button grows and shrinks.
  const [W, H] = [button.offsetWidth, button.offsetHeight];
  const [cw, ch] = [Math.round(W * sharp), Math.round(H * sharp)];
  if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
  const least = Math.min(W, H);
  const pad = clamp(least * 0.05, 11, 26);
  const letters = clamp(Math.min(W * 0.105, H * 0.13), 21, 52);
  Object.assign(cam, { width: W, height: H, k: clamp(least * 0.085, 27, 48) });
  cam.gap = clamp(least * 0.028, 7, 15);
  cam.tall = clamp(least * 0.075, 18, 42);
  const foot = H - pad - letters * 1.16 - cam.gap * 1.7;
  cam.ground = foot;
  Object.assign(w, { W, H, pad, letters, foot, pill: clamp(letters * 0.98, 28, 46), r: clamp(foot * 0.115, 13, 48) });
  Object.assign(w.air, { width: W, height: H, ground: foot, k: Math.min(foot / 23, W / 34) });
  Object.assign(w.space, { width: W, height: H });
  FILMS[w.id].size(w);
}

/**
 * `pick(id)`: they have chosen. It is called once, with the way they are in already when they go back to it.
 * Whoever listens for taps and keys on the window has to leave them alone while `isOpen`.
 */
export function chooser({ pick }) {
  const root = document.getElementById("choose");
  let ways = [];
  let open = false;
  let current = null;
  let openedAt = 0;
  let closing = 0;
  let last = 0;
  let frame = 0;
  let pictures = 0;

  const faceOf = (id) => (id === undefined ? undefined : space.faces.get(id));
  const mine = () => space.state?.players?.find((p) => p.ref === space.me)?.face;

  function make(id) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `way way--${id}`;
    button.dataset.way = id;
    const canvas = document.createElement("canvas");
    button.append(canvas);
    button.addEventListener("click", () => choose(id));
    // One of them is the one, no matter whether it is a mouse or the keys that say so.
    button.addEventListener("pointermove", (e) => e.pointerType === "mouse" && open && document.activeElement !== button && button.focus({ preventScroll: true }));
    root.append(button);
    const air = camera();
    return { id, button, canvas, g: canvas.getContext("2d", { alpha: false }), cam: camera(), space: camera(), air, cloth: new Drum(300), bits: new Bits(), hops: [], people: [], guests: [], count: 0, best: null, landed: null, name: "", t: 0, W: 0, H: 0 };
  }

  function update(modes) {
    for (const m of modes) {
      if (!FILMS[m.id]) continue;
      let w = ways.find((x) => x.id === m.id);
      if (!w) ways.push((w = make(m.id)));
      w.from = m;
      w.name = space.t(m.id);
      w.button.classList.toggle("is-mine", m.id === current);
      if (m.id === current) w.button.setAttribute("aria-current", "true");
      else w.button.removeAttribute("aria-current");
      const best = m.best && `★ ${WAYS[m.id].text(m.best.points)} ${m.best.name}`;
      w.button.setAttribute("aria-label", [w.name, m.people.length > 0 && space.t("playing", { n: m.people.length }), best].filter(Boolean).join(", "));
    }
    document.getElementById("swap")?.setAttribute("aria-label", ways.map((w) => w.name).join(" / "));
  }

  /** The pictures of people come later than their names. */
  function meet(w) {
    const self = mine();
    const { people, best } = w.from;
    const list = people.map((p) => ({ key: keyOf(p.name), picture: faceOf(p.face), mine: p.face === self }));
    w.count = list.length;
    w.people = list.sort((a, b) => b.mine - a.mine).slice(0, MOST_FACES);
    w.guests = w.people.filter((p) => !p.mine);
    w.best = best && { text: WAYS[w.id].text(best.points), key: keyOf(best.name), picture: faceOf(best.id) };
    w.me = faceOf(self);
  }

  function draw(now) {
    if (root.hidden) return;
    frame = requestAnimationFrame(draw);
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    // Still pictures only have to keep up with the faces and the size of the window.
    if (document.hidden || (calm && pictures++ % 20 > 0)) return;
    const sharp = Math.min(2, devicePixelRatio || 1);
    for (const w of ways) {
      const film = FILMS[w.id];
      measure(w, sharp);
      if (w.W < 2 || w.H < 2) continue;
      meet(w);
      w.now = calm ? 0 : now;
      const before = w.t;
      w.t = calm ? film.still : (w.t + dt) % film.loop;
      if (!calm) for (const b of film.beats) if (w.t < before ? b <= w.t || b > before : b > before && b <= w.t) film.beat(w, b);
      w.g.setTransform(sharp, 0, 0, sharp, 0, 0);
      film.draw(w.g, w, w.t, dt);
      labels(w.g, w);
    }
  }

  function choose(id) {
    if (!open || performance.now() - openedAt < DEAF_MS) return;
    ways.find((w) => w.id === id)?.button.classList.add("is-chosen");
    close();
    pick(id);
  }

  function close() {
    if (!open) return;
    open = false;
    root.classList.add("is-gone");
    document.getElementById("sky")?.focus({ preventScroll: true });
    closing = setTimeout(() => {
      root.hidden = true;
      cancelAnimationFrame(frame);
    }, FADE_MS);
  }

  const BACK = ["ArrowLeft", "ArrowUp", "KeyA", "KeyW"];
  const ON = ["ArrowRight", "ArrowDown", "KeyD", "KeyS"];
  addEventListener(
    "keydown",
    (e) => {
      if (!open) return;
      root.classList.add("has-focus");
      if (e.code === "Escape" && current) {
        // One step back is the game, and only from there out of it.
        e.stopImmediatePropagation();
        return choose(current);
      }
      // A key that is held since before chooses nothing.
      if (e.repeat && ["Enter", "Space"].includes(e.code)) e.preventDefault();
      const way = BACK.includes(e.code) ? -1 : ON.includes(e.code) ? 1 : 0;
      if (!way) return;
      e.preventDefault();
      const at = ways.findIndex((w) => w.button === document.activeElement);
      ways[at < 0 ? 0 : clamp(at + way, 0, ways.length - 1)]?.button.focus({ preventScroll: true });
    },
    true
  );
  root.addEventListener("pointerdown", (e) => e.pointerType !== "mouse" && root.classList.remove("has-focus"));
  root.addEventListener("click", (e) => e.target === root && current && choose(current));

  return {
    /** They are looking at it, and have not chosen yet. */
    get isOpen() {
      return open;
    },
    show(modes) {
      clearTimeout(closing);
      cancelAnimationFrame(frame);
      // Until they have chosen, the one they are in is nothing they know of.
      current = (!space.state?.choose && modes.find((m) => m.mine)?.id) || null;
      update(modes);
      open = true;
      pictures = 0;
      openedAt = last = performance.now();
      for (const w of ways) {
        w.button.classList.remove("is-chosen");
        Object.assign(w, { t: 0, landed: null });
        w.bits.list.length = w.cloth.rings.length = 0;
      }
      root.classList.remove("is-gone");
      root.classList.toggle("has-focus", !touch);
      root.hidden = false;
      (ways.find((w) => w.id === current) ?? ways[0])?.button.focus({ preventScroll: true });
      draw(openedAt);
    },
    update,
    hide: close,
  };
}
