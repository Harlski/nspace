/**
 * Hush. Bring crystals to the fire before it burns down, and do not get caught by what hears you.
 * Everybody sees the same piece of the cave, a circle around them, on every screen: more space around it
 * stays dark. You walk here first and tell the server when you turned; everybody else is drawn as the
 * server has them.
 */
import { calm, space, stage, touch } from "/addons/sdk/1/space.js";
import * as d from "./draw.js";
import { DX, DY, H, placeOf, press, walk } from "./rules.js";
import { sound } from "./sound.js";

const $ = (id) => document.getElementById(id);
const canvas = $("cave");
const callBtn = $("call");
const say = $("say");
/** What is told later than this is not shown as it happens. */
const LATE_MS = 1500;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let game = null;
let cells = [];
/** When each cell was seen first. Until then it is not drawn, even when the page knows of it. */
let seenAt = new Map();
const waves = new Map();
/** Where everybody is drawn, by ref, and `h` with a number for a hunter. */
const shown = new Map();
let cam = null;
let sparks = [];
let floats = [];
/** The circle opens over a new cave. */
let openedAt = 0;
let overAt = 0;
let beatAt = 0;
let tickAt = 0;
let counted = 0;
let stepCell = "";
const did = { walk: false, call: false, bring: 0 };

/** You, as you walk on this screen. `calls`: turns that the server has not answered yet. */
const self = { w: null, calls: 0, askedAt: 0, off: { x: 0, y: 0 } };

const free = (x, y) => x >= 0 && y >= 0 && x < game.size && y < game.size && game.map[y * game.size + x] !== "#";
const mine = () => game?.people.find((p) => p.ref === space.me);
const playing = () => !!game && !game.over && !space.replay;
const fuelAt = (now) => Math.max(0, game.fuel.ms - (now - game.fuel.at) * game.fuel.burns);
const faceOf = (ref) => space.faces.get(space.state.players.find((p) => p.ref === ref)?.face);

/** Steps through the known ways, from one cell. */
function steps(x, y, most) {
  const out = new Map([[y * game.size + x, 0]]);
  for (const [c, n] of out) {
    if (n >= most) continue;
    for (let k = 1; k <= 4; k++) {
      const next = c + DX[k] + DY[k] * game.size;
      if (game.map[next] === "." && !out.has(next)) out.set(next, n + 1);
    }
  }
  return out;
}

// ---- steering -----------------------------------------------------------------------------------------

let stick = null;
let held = 0;
const keys = [];

function go(dir) {
  held = dir;
  const p = mine();
  if (!playing() || !self.w || !p || p.out > space.time || self.w.want === dir) return;
  if (dir) did.walk = true;
  const t = Math.round(space.time);
  walkSelf(t);
  press(self.w, dir, t, free);
  self.askedAt = performance.now();
  self.calls++;
  void space.call("dark.walk", { dir, t }).then((refused) => {
    self.calls--;
    // The server has them going another way.
    if (refused) adopt(false);
  });
}
const walkSelf = (t) => walk(self.w, t, free, () => {}, () => {});

canvas.addEventListener("pointerdown", (e) => {
  if (stick || e.button > 0 || space.replay) return;
  stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerId !== stick?.id) return;
  let [dx, dy] = [e.clientX - stick.x, e.clientY - stick.y];
  const len = Math.hypot(dx, dy);
  // The stick comes along, so that turning back is always a short way.
  const most = 40;
  if (len > most) {
    stick.x += dx * (1 - most / len);
    stick.y += dy * (1 - most / len);
    [dx, dy] = [(dx * most) / len, (dy * most) / len];
  }
  if (Math.min(len, most) < 11) return go(0);
  const [w, h] = [Math.abs(dx), Math.abs(dy)];
  // Near the diagonal it keeps the way it has.
  const sideways = held === 2 || held === 4 ? w > h * 0.75 : held === 1 || held === 3 ? w > h * 1.33 : w > h;
  go(sideways ? (dx > 0 ? 2 : 4) : dy > 0 ? 3 : 1);
});
for (const end of ["pointerup", "pointercancel"]) {
  canvas.addEventListener(end, (e) => {
    if (e.pointerId !== stick?.id) return;
    stick = null;
    go(0);
  });
}
const KEYS = { ArrowUp: 1, ArrowRight: 2, ArrowDown: 3, ArrowLeft: 4, KeyW: 1, KeyD: 2, KeyS: 3, KeyA: 4 };
addEventListener("keydown", (e) => {
  if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    if (!e.repeat) call();
    return;
  }
  const dir = KEYS[e.code] ?? KEYS[e.key];
  if (!dir || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (e.repeat) return;
  keys.push(dir);
  go(dir);
});
addEventListener("keyup", (e) => {
  const dir = KEYS[e.code] ?? KEYS[e.key];
  if (!dir) return;
  while (keys.includes(dir)) keys.splice(keys.indexOf(dir), 1);
  go(keys.at(-1) ?? 0);
});
const letGo = () => {
  keys.length = 0;
  stick = null;
  go(0);
};
addEventListener("blur", letGo);
document.addEventListener("visibilitychange", () => document.hidden && letGo());

let calledAt = -Infinity;
function call() {
  const p = mine();
  const t = Math.round(space.time);
  if (!playing() || !self.w || !p || p.out > t || t - calledAt < H.callRestMs) return;
  did.call = true;
  calledAt = t;
  // It runs at once here, and the server says the same a moment later.
  const w = { id: "mine", ...self.w, at: t, reach: H.callReach, by: space.me };
  hear(w);
  void space.call("dark.call", { t }).then((refused) => {
    if (!refused) return;
    calledAt = -Infinity;
    waves.delete("mine");
  });
}
// Not on `click`: the other thumb is on the screen, walking.
callBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  call();
});
callBtn.addEventListener("click", (e) => e.detail === 0 && call());

// ---- what the server says --------------------------------------------------------------------------------

space.start({
  state(s) {
    const other = !game || game.depth !== s.game.depth || game.startsAt !== s.game.startsAt;
    game = s.game;
    waves.clear();
    if (other || space.replay) newCave(space.time - (space.replay ? 5000 : 0));
    setMap();
    for (const w of game.waves) waves.set(w.id, { ...w, way: steps(w.x, w.y, w.reach) });
    overAt = game.over ? space.time - 5000 : 0;
    did.bring = Math.max(did.bring, s.best.ever > 0 ? 9 : 0);
    if (s.best.ever > 0) did.walk = did.call = true;
    adopt(true);
    tickAt = 0;
    callBtn.hidden = !playing();
    callBtn.firstElementChild.textContent = space.t("call");
  },
  news(n) {
    if (!n.game || !game) return;
    const was = { ...game };
    Object.assign(game, n.game);
    // Told long after it happened: then it is only how things are now.
    const late = space.time - game.now > LATE_MS;
    if (game.depth !== was.depth) {
      newCave(game.now);
      if (!late) {
        sound.land();
        burst(game.fire, "#ffc46b", 30, 1.6);
      }
    }
    if (n.game.map) setMap();
    if (game.nextAt && !was.nextAt && !late) sound.deeper();
    if (n.game.waves) {
      for (const w of game.waves) if (!waves.has(w.id)) hear(w);
      for (const id of waves.keys()) if (id !== "mine" && !game.waves.some((w) => w.id === id)) waves.delete(id);
    }
    if (n.game.people && game.depth === was.depth && !late) for (const p of game.people) happened(p, was.people.find((o) => o.ref === p.ref));
    if (game.over && !was.over) {
      overAt = game.now;
      callBtn.hidden = true;
      sound.out();
      letGo();
    }
    adopt(false);
  },
});

function newCave(now) {
  cells = [];
  seenAt = new Map();
  waves.clear();
  shown.clear();
  sparks = [];
  floats = [];
  cam = null;
  openedAt = now;
}

function setMap() {
  cells = d.cellsOf(game.map, game.size);
  for (const w of waves.values()) w.way = steps(w.x, w.y, w.reach);
}

/** You are where the server has you, unless it does not know yet of your last turns. */
function adopt(jump) {
  const p = mine();
  if (!p) return void (self.w = null);
  const old = self.w && !jump ? placeOf(self.w, space.time) : null;
  if (self.calls > 0 && self.w && p.out === 0 && !jump) return void (self.w.step = p.step);
  self.w = { x: p.x, y: p.y, dir: p.dir, want: p.want, at: p.at, step: p.step };
  if (!old) return;
  walkSelf(space.time);
  const at = placeOf(self.w, space.time);
  const far = Math.hypot(old.x - at.x, old.y - at.y);
  self.off = far > 2 ? { x: 0, y: 0 } : { x: self.off.x + old.x - at.x, y: self.off.y + old.y - at.y };
}

/** Left and right, and how loud: what is far away is quiet. */
function from(at) {
  const [dx, dy] = [at.x - (cam?.x ?? at.x), at.y - (cam?.y ?? at.y)];
  return [clamp(dx / 7, -0.8, 0.8), 1 / (1 + Math.hypot(dx, dy) * 0.2)];
}

function hear(w) {
  if (w.id !== "mine" && w.by === space.me && waves.has("mine")) {
    // The one that is there already.
    waves.set(w.id, { ...waves.get("mine"), id: w.id });
    waves.delete("mine");
    return;
  }
  waves.set(w.id, { ...w, way: steps(w.x, w.y, w.reach) });
  if (space.time - w.at > 700) return;
  if (w.by) sound.call(game.people.find((p) => p.ref === w.by)?.color ?? 0, ...from(w));
  else sound.growl(...from(w));
}

function happened(p, was) {
  if (!was) return;
  const me = p.ref === space.me;
  const [pan, loud] = from(p);
  if (p.out > was.out && !game.nextAt) {
    burst(was, `rgb(${d.RED})`, me ? 34 : 14, 1);
    if (me) sound.caught();
    return;
  }
  if (p.carry > was.carry) {
    if (me) sound.pick(p.carry - 1);
    burst(p, "#8fe8ff", me ? 14 : 6, 0.8);
  } else if (p.carry === 0 && was.carry > 0) {
    const n = was.carry;
    sound.bring(n, me ? 1 : 0.3);
    burst(game.fire, "#ffc46b", 12 + n * 6, 0.8 + n * 0.12);
    if (game.depth > 0) floats.push({ x: game.fire.x, y: game.fire.y - 0.7, text: `+${(game.depth * n * (n + 1)) / 2}`, size: 0.62 + Math.min(0.7, n * 0.09), color: `rgb(${d.COLORS[p.color]})`, age: 0 });
    if (me) did.bring++;
  }
  if (p.bright && !was.bright) {
    burst(p, "#ffd06a", 40, 1.7);
    if (me) sound.shine();
  }
  const scored = space.state.players.find((q) => q.ref === p.ref)?.points;
  if (p.bright && was.points !== undefined && scored > was.points) sound.burst(pan, loud);
  p.points = scored;
}

function burst(at, color, count, force) {
  for (let i = 0; i < (calm ? 0 : count); i++) {
    const a = Math.random() * d.TAU;
    const v = (0.0015 + Math.random() * 0.0045) * force;
    sparks.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 350 + Math.random() * 550, color });
  }
}

// ---- one picture --------------------------------------------------------------------------------------

/** Others go on the way they go until we hear of them again. */
function other(p, now) {
  const w = { x: p.x, y: p.y, dir: p.dir, want: p.want, at: p.at, step: p.step };
  walk(w, Math.min(now, p.at + p.step * 2), free, () => {}, () => {});
  return placeOf(w, now);
}

function follow(key, to, dt, fast = 45) {
  let at = shown.get(key);
  if (!at || Math.hypot(at.x - to.x, at.y - to.y) > 2.5) shown.set(key, (at = { x: to.x, y: to.y, walked: 0, light: at?.light ?? 0, trail: [] }));
  const k = fast === 0 ? 1 : 1 - Math.exp(-dt / fast);
  const [dx, dy] = [(to.x - at.x) * k, (to.y - at.y) * k];
  at.x += dx;
  at.y += dy;
  at.walked += Math.hypot(dx, dy);
  const last = at.trail[0];
  if (!last || Math.hypot(last.x - at.x, last.y - at.y) > 0.1) at.trail.unshift({ x: at.x, y: at.y });
  if (at.trail.length > 70) at.trail.pop();
  return at;
}

/** Points along the way they came, for the string of crystals behind them. */
function string(at, count) {
  const out = [];
  let far = 0;
  let last = at;
  for (const q of at.trail) {
    far += Math.hypot(q.x - last.x, q.y - last.y);
    last = q;
    if (far >= 0.55 + out.length * 0.4) out.push(q);
    if (out.length === count) return out;
  }
  while (out.length < count) out.push({ x: last.x, y: last.y });
  return out;
}

const circle = { x: 0, y: 0, r: 0 };
function measure(v) {
  const [wide, high] = [v.right - v.left, v.bottom - v.top];
  // The number of the cave is on the rim, at the top.
  circle.r = Math.max(60, Math.min(wide / 2 - 12, (high - 32) / 2));
  const upright = high > wide * 1.15;
  circle.x = clamp(v.width / 2, v.left + circle.r + 12, v.right - circle.r - 12);
  circle.y = v.top + 20 + circle.r + (upright ? (high - 2 * circle.r - 32) * 0.28 : 0);
  const top = upright ? circle.y + circle.r + 20 : circle.y + circle.r - 66;
  say.style.top = `${top}px`;
  // On a short phone it is beside the button.
  say.classList.toggle("beside", upright && top + 56 > v.bottom - 134);
}

function hint() {
  const p = mine();
  const key = !playing() || !p ? "" : !did.walk ? (touch ? "walk" : "walkKeys") : !did.call ? (touch ? "callNow" : "callKeys") : did.bring === 0 && p.carry > 0 ? "bring" : did.bring === 1 && p.carry === 1 ? "more" : "";
  const words = key ? space.t(key) : "";
  if (say.textContent !== words) say.textContent = words;
}

stage(canvas, (g, v) => {
  g.fillStyle = "#04050b";
  g.fillRect(0, 0, v.width, v.height);
  hint();
  if (!game) return;
  const now = space.time;
  const { dt } = v;
  measure(v);
  const cell = circle.r / H.view;
  const p = mine();

  // You.
  let me = game.fire;
  if (p && self.w) {
    // What is held counts again as soon as they can move.
    if (playing() && p.out <= now && self.calls === 0 && self.w.want !== held && performance.now() - self.askedAt > 150) go(held);
    if (p.out <= now && !game.over) walkSelf(now);
    const k = Math.exp(-dt / 90);
    self.off = { x: self.off.x * k, y: self.off.y * k };
    const at = placeOf(self.w, now);
    me = follow(p.ref, { x: at.x + self.off.x, y: at.y + self.off.y }, dt, 0);
  }
  for (const o of game.people) if (o !== p) follow(o.ref, other(o, now), dt);
  const afraid = game.people.some((o) => o.bright > now);
  for (const h of game.hunters) Object.assign(follow(`h${h.id}`, other(h, now), dt, 30), { hunts: h.hunts });
  cam ??= { x: me.x, y: me.y };
  const near = calm ? 1 : 1 - Math.exp(-dt / 70);
  cam = { x: cam.x + (me.x - cam.x) * near, y: cam.y + (me.y - cam.y) * near };

  // What there is to see for the first time.
  const seen = (c, at) => at < (seenAt.get(c) ?? Infinity) && seenAt.set(c, at);
  const lights = game.people.map((o) => {
    const at = shown.get(o.ref);
    const way = steps(Math.round(at.x), Math.round(at.y), o.bright > now ? 6 : 4);
    for (const [c, n] of way) if (n <= H.sight) seen(c, now);
    return { o, at, way };
  });
  for (const w of waves.values()) for (const [c, n] of w.way) if (now >= w.at + n * H.waveMs) seen(c, w.at + n * H.waveMs);

  const inView = cells.filter((c) => Math.hypot(c.x - cam.x, c.y - cam.y) < H.view + 1);
  const known = (k) => clamp((now - (seenAt.get(k.y * game.size + k.x) ?? Infinity)) / 220, 0, 1);
  const rgb = d.rock(game.depth);
  const fuel = fuelAt(now);
  const flare = game.nextAt ? clamp((now - (game.nextAt - H.flareMs)) / H.flareMs, 0, 1) : 0;

  g.save();
  g.translate(circle.x - (cam.x + 0.5) * cell, circle.y - (cam.y + 0.5) * cell);
  g.lineCap = g.lineJoin = "round";
  // What they remember.
  d.lit(g, inView.filter((c) => seenAt.get(c.c) <= now), rgb, 0.34, cell);
  g.globalCompositeOperation = "lighter";
  for (const { o, at, way } of lights) {
    const far = o.bright > now ? 5.6 : 3.7;
    d.glowing(g, inView, (c) => (way.has(c.c) ? clamp(1.12 - Math.hypot(c.x - at.x, c.y - at.y) / far, 0, 0.95) : 0), o.bright > now ? "255, 205, 110" : d.COLORS[o.color], cell);
  }
  for (const w of waves.values()) {
    const age = now - w.at;
    const color = w.by ? d.COLORS[game.people.find((q) => q.ref === w.by)?.color ?? 0] : d.RED;
    const t = (c) => age - (w.way.get(c.c) ?? Infinity) * H.waveMs;
    d.glowing(g, inView, (c) => (t(c) < 0 || t(c) > H.glowMs ? 0 : 0.95 * (1 - t(c) / H.glowMs) ** 1.3 * (1 - (w.way.get(c.c) / w.reach) * 0.3)), color, cell);
    if (!calm) d.lit(g, inView.filter((c) => t(c) >= 0 && t(c) < 150), w.by ? "255, 255, 255" : "255, 170, 150", 0.9, cell);
  }
  // Their glow comes around the corner before they do.
  for (const h of game.hunters) {
    const at = shown.get(`h${h.id}`);
    const way = steps(Math.round(at.x), Math.round(at.y), 2);
    d.glowing(g, inView, (c) => (way.has(c.c) ? clamp(1 - Math.hypot(c.x - at.x, c.y - at.y) / 2.8, 0, 1) * at.light : 0), afraid ? "110, 130, 255" : d.RED, cell);
  }
  // The fire flares up, and its light runs through all of the cave.
  if (flare > 0) d.glowing(g, inView, (c) => clamp(flare * 26 - Math.hypot(c.x - game.fire.x, c.y - game.fire.y), 0, 1), "255, 190, 100", cell);
  g.globalCompositeOperation = "source-over";

  const [fx, fy] = [(game.fire.x + 0.5) * cell, (game.fire.y + 0.5) * cell];
  d.fire(g, fx, fy, cell * (1 + (calm ? 0 : flare * 1.3)), now, game.over ? 0 : clamp((fuel / game.fuel.most) * (1 + flare), 0.05, 1.6));
  for (const k of game.crystals) if (known(k) > 0) d.crystal(g, k, cell, now, known(k));
  if (game.ember && known(game.ember) > 0) d.ember(g, game.ember, cell, now, known(game.ember));
  for (const [key, at] of shown) {
    if (key[0] !== "h") continue;
    const here = game.hunters.some((h) => `h${h.id}` === key);
    at.light = clamp(at.light + (here ? dt / 110 : -dt / 260), 0, 1);
    if (at.light > 0) d.hunter(g, at, { hunts: at.hunts, afraid, light: at.light }, cell, now);
    else if (!here) shown.delete(key);
  }
  for (const { o, at } of [...lights].sort((a, b) => (a.o === p) - (b.o === p))) d.person(g, o, at, string(at, o.carry), faceOf(o.ref), cell, now);
  drawSparks(g, dt, cell);
  // What it would be worth now.
  if (p?.carry > 1 && game.depth > 0 && !game.nextAt) d.text(g, `+${(game.depth * p.carry * (p.carry + 1)) / 2}`, (me.x + 0.5) * cell, (me.y - 0.42) * cell, clamp(cell * (0.34 + p.carry * 0.025), 13, 34), p.carry > 4 ? "#ffd75e" : "#fff", 4);
  g.restore();

  // The circle opens, closes on the way down, and gets tight when the fire is nearly out.
  const open = calm ? 1 : clamp((now - openedAt) / 420, 0, 1);
  const shut = calm ? 0 : clamp((flare * H.flareMs - 980) / 480, 0, 1);
  const low = game.depth > 0 && !game.nextAt && fuel < 10_000;
  const tight = low ? 0.8 + 0.2 * (fuel / 10_000) : 1;
  d.dark(g, circle, v.width, v.height, Math.max(1, circle.r * (1 - (1 - open) ** 3) * (1 - shut * shut) * tight));
  if (game.over) d.eyes(g, circle, now, clamp((now - overAt) / 1600, 0, 1));
  const heart = beat(p, now);
  d.rim(g, circle, { fuel: fuel / game.fuel.most, low, need: game.need, got: game.nextAt ? game.need : game.got, depth: game.depth, now, beat: heart, rgb });
  if (!game.over && !flare) {
    const point = (x, y, face) => Math.hypot(x - cam.x, y - cam.y) > H.view * 0.96 && d.pointer(g, circle, x - cam.x, y - cam.y, face, now);
    for (const o of game.people) if (o !== p) point(shown.get(o.ref).x, shown.get(o.ref).y, faceOf(o.ref));
    point(game.fire.x, game.fire.y, null);
  }
  if (low && !game.over) d.text(g, String(Math.ceil(fuel / 1000 / game.fuel.burns)), circle.x, circle.y - circle.r * 0.74, 30, "#ff8a5c", 6);
  // Three, two, one.
  const begins = game.startsAt - now;
  if (game.depth === 0 && begins > 0 && begins < 3000) {
    const count = Math.ceil(begins / 1000);
    d.text(g, String(count), circle.x, circle.y - circle.r * 0.45, circle.r * (0.42 + (calm ? 0 : 0.14 * (1 - (begins % 1000) / 1000) ** 4)), "#fff", 8);
    if (count !== counted) sound.hurry();
    counted = count;
  }
  if (game.depth > 0 && now - openedAt < 1300) {
    const k = clamp((now - openedAt) / 1300, 0, 1);
    g.globalAlpha = 1 - k ** 3;
    d.text(g, String(game.depth), circle.x, circle.y - circle.r * 0.45, circle.r * (0.5 + (calm ? 0 : 0.12 * k)), `rgb(${rgb})`, 8);
    g.globalAlpha = 1;
  }
  drawStick(g);

  const rest = clamp((now - calledAt) / H.callRestMs, 0, 1);
  callBtn.classList.toggle("rests", rest < 1);
  callBtn.style.setProperty("--rest", String(rest));
  if (low && now - tickAt > 1000 && !game.over) {
    tickAt = now;
    sound.hurry();
  }
  sound.air(game.over ? 0 : clamp(1.2 - Math.hypot(me.x - game.fire.x, me.y - game.fire.y) / 6, 0, 1), game.depth);
  const here = `${Math.round(me.x)},${Math.round(me.y)}`;
  if (here !== stepCell && stepCell) sound.step(1 + (p?.carry ?? 0) * 0.35);
  stepCell = here;
});

/** Your heart, faster and louder the closer something is. How strong the last beat still is, from 0 to 1. */
function beat(p, now) {
  if (!p || game.over || p.near > 6 || p.bright > now || p.out > now) return 0;
  const near = clamp(1 - (p.near - 1) / 6, 0, 1);
  if (now - beatAt > 1100 - near * 760 || now < beatAt) {
    beatAt = now;
    sound.heart(near);
  }
  return near * (calm ? 0.6 : Math.exp(-(now - beatAt) / 260));
}

function drawSparks(g, dt, cell) {
  sparks = sparks.filter((s) => (s.age += dt) < s.life);
  for (const s of sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    g.globalAlpha = 1 - s.age / s.life;
    g.fillStyle = s.color;
    g.beginPath();
    g.arc((s.x + 0.5) * cell, (s.y + 0.5) * cell, cell * 0.06, 0, d.TAU);
    g.fill();
  }
  floats = floats.filter((f) => (f.age += dt) < 1300);
  for (const f of floats) {
    g.globalAlpha = Math.min(1, (1300 - f.age) / 450);
    d.text(g, f.text, (f.x + 0.5) * cell, (f.y + 0.2 - f.age * 0.0008) * cell, cell * f.size * (1 + 0.4 * Math.max(0, 1 - f.age / 160)), f.color, 6);
  }
  g.globalAlpha = 1;
}

function drawStick(g) {
  if (!stick) return;
  g.fillStyle = "rgba(190, 205, 255, 0.1)";
  g.strokeStyle = "rgba(190, 205, 255, 0.35)";
  g.lineWidth = 2;
  g.beginPath();
  g.arc(stick.x, stick.y, 46, 0, d.TAU);
  g.fill();
  g.stroke();
  g.fillStyle = "rgba(225, 233, 255, 0.75)";
  g.beginPath();
  g.arc(stick.x + DX[held] * 27, stick.y + DY[held] * 27, 20, 0, d.TAU);
  g.fill();
}

// For tests in the browser, only in this frame.
window.hush = { self, circle, go, call, waves, shown, get game() { return game; }, get cam() { return cam; } };
