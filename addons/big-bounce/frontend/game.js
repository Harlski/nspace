/**
 * Big Bounce. Hold to tuck in and turn, let go to come down on your feet. Your own jumps are worked out
 * here, so that nothing waits for the network, and the server checks each one when it is over. Everybody
 * else is shown a quarter of a second late: by then it is known what they did.
 */
import { calm, space, stage, touch } from "/addons/sdk/1/space.js";
import { Balloons } from "./balloons.js";
import { chooser } from "./choose.js";
import { Gifts } from "./gifts.js";
import { Places } from "./places.js";
import { B, lean, noise, pull, swellAt } from "./rules.js";
import { sound } from "./sound.js";
import { countText, slowOf, spunAt, WAYS } from "./ways.js";
import { Bits, camera, clamp, Cloth, colorOf, counter, dizzy, ease, figure, gauge, hint, light, mix, replayed, sky, swears, visitor, words } from "./world.js";

const LATE_MS = 250;
/** Out of the sky and onto the cloth, the first time. */
const FALL_MS = 620;
const FALL_FROM = 13;
/** Twelve times in one jump, each with its end. The server takes no more. */
const MOST_HOLDS = 24;
/** How they lie after a landing that went wrong: on their head, not quite straight. */
const ON_HEAD = 172;
/** How far over the cloth the middle of somebody is who stands on it, in their own size. */
const STANDS = 1.45;
const canvas = document.getElementById("sky");
const cloth = new Cloth(48);
const bits = new Bits();
const balloons = new Balloons();
const places = new Places();
const gifts = new Gifts();
const cam = camera();

let world = null;
/** How they play: `standard` or `infinite`. */
let way = WAYS.standard;
const clock = () => space.time;
/** In a Session Replay: the player it is about. They are shown like everybody else, with the camera on them. */
let watched = null;

const me = { rests: true, asked: false, n: 0, at: 0, v: B.v0, from: 0, glow: 0, x: 0, dx: 0, held: [], got: [], y: 0, angle: 0, ring: 0, fallen: false, squash: 0, last: null, turnsHeard: 0, sentAt: 0, sentDx: 0, passed: false, best: 0, run: 0, spun: 0, turns: 0, slow: 0, whirl: 0 };
const taken = new Set();
const others = new Map();
let earlier = [];
const trail = [];
let numbers = null;
/** How far a run got that is over, for a moment. Only where there is no end. */
let ended = null;
let landed = 0;
let steered = 0;
let startedAt = 0;
/** They have yet to fall. After that the time at which they let go, and then 0. */
let above = false;
let fellAt = 0;
/** They look at the two ways to play. */
const choice = chooser({ pick: (id) => void choose(id) });
const ways = () => choice.show(space.state.modes);

// ---- controls ------------------------------------------------------------------------------------

const input = { hold: false, steer: 0, pointer: null, fromX: 0, keys: new Set() };
const isHold = (e) => ["Space", "ArrowUp", "ArrowDown", "KeyW", "KeyS", "Enter"].includes(e.code);
const side = (e) => (["ArrowLeft", "KeyA"].includes(e.code) ? -1 : ["ArrowRight", "KeyD"].includes(e.code) ? 1 : 0);

function hold(on) {
  if (input.hold === on || space.replay) return;
  input.hold = on;
  const ms = Math.round(clock() - me.at);
  if (me.rests || ms < 0 || ms >= way.airMs(me.v) || me.held.length % 2 === (on ? 1 : 0) || me.held.length >= MOST_HOLDS) return;
  me.held.push(Math.max(ms, me.held.at(-1) ?? 0));
  tell(true);
}
addEventListener("pointerdown", (e) => {
  if (e.button > 0 || e.target !== canvas) return;
  // The newest finger counts.
  input.pointer = e.pointerId;
  input.fromX = e.clientX;
  input.steer = 0;
  canvas.setPointerCapture?.(e.pointerId);
  hold(true);
});
addEventListener("pointermove", (e) => {
  if (e.pointerId !== input.pointer || !input.hold) return;
  const d = e.clientX - input.fromX;
  input.steer = clamp((d - Math.sign(d) * Math.min(Math.abs(d), 12)) / 56, -1, 1);
  // Turning back is not a long way.
  if (Math.abs(d) > 68) input.fromX = e.clientX - Math.sign(d) * 68;
});
for (const type of ["pointerup", "pointercancel"])
  addEventListener(type, (e) => {
    if (e.pointerId !== input.pointer) return;
    input.pointer = null;
    input.steer = 0;
    hold(false);
  });
addEventListener("keydown", (e) => {
  if (choice.isOpen || e.target instanceof HTMLButtonElement) return;
  if (isHold(e) || side(e)) e.preventDefault();
  if (e.repeat) return;
  if (isHold(e)) hold(true);
  if (side(e)) input.keys.add(side(e));
});
addEventListener("keyup", (e) => {
  if (isHold(e)) hold(false);
  if (side(e)) input.keys.delete(side(e));
});
addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("blur", () => {
  input.keys.clear();
  input.steer = 0;
  hold(false);
});
const steering = () => clamp(input.steer + (input.keys.has(1) ? 1 : 0) - (input.keys.has(-1) ? 1 : 0), -1, 1);

/** What the others see of a jump that is going on. */
function tell(now) {
  const t = performance.now();
  if (me.rests || (!now && (t - me.sentAt < 220 || Math.abs(me.dx - me.sentDx) < 1.2))) return;
  const ms = Math.round(clock() - me.at);
  if (ms < 0 || ms > way.airMs(me.v)) return;
  me.sentAt = t;
  me.sentDx = me.dx;
  void space.call("bounce.air", { n: me.n, ms, on: me.held.length % 2, x: me.x, dx: me.dx });
}

// ---- the place -----------------------------------------------------------------------------------

space.start({
  state(s) {
    const g = s.game;
    const first = !world;
    const other = way !== (WAYS[g.mode] ?? WAYS.standard);
    way = WAYS[g.mode] ?? WAYS.standard;
    world = g;
    if (other) {
      cloth.rings.length = trail.length = 0;
      Object.assign(me, { passed: false, spun: 0, run: 0, slow: 0 });
      // What to do is not the same, so it is said again to whoever is new to this one.
      landed = steered = 0;
      ended = null;
      taken.clear();
    }
    cloth.width = g.width;
    me.best = s.best.today;
    others.clear();
    for (const p of g.people) {
      if (p.ref === space.me && space.replay) watched = guest(p);
      else if (p.ref === space.me) adopt(p);
      else others.set(p.ref, guest(p));
    }
    if (space.replay) {
      cloth.rings.length = trail.length = 0;
      numbers = null;
      watch(0);
      cam.x = me.x;
    }
    earlier = s.earlier.map((r, i) => ({ ...r, slot: i, start: performance.now() + 500 + i * 900, at: -1 })).filter((r) => r.run?.jumps?.length);
    if (first || other) {
      cam.x = me.x;
      startedAt = performance.now();
    }
    if (first) above = (!space.inView || s.choose) && !space.replay;
    else if (other && !space.replay) (above = true), (fellAt = performance.now());
    me.asked = false;
    if (s.modes) choice.update(s.modes);
    if (s.choose && space.inView) ways();
    begin();
  },
  view(yes) {
    if (!yes) return;
    if (space.state?.choose) ways();
    else if (above) fellAt = performance.now();
  },
  news(n) {
    if (n.modes) choice.update(n.modes);
    if (!n.game || !world) return;
    for (const w of n.game.what) {
      const mine = w.ref === space.me;
      const p = mine ? watched : others.get(w.ref);
      if (w.k === "gone") others.delete(w.ref);
      else if (mine && !space.replay) {
        if (w.k === "rest") {
          me.rests = true;
          me.asked = false;
          begin();
        } else if (w.k === "up" && (me.rests || w.n > me.n || (w.n === me.n && (w.v !== me.v || w.from !== me.from || w.glow !== me.glow)))) adopt({ ...w, rests: false });
      } else if (w.k === "here") mine ? (watched = guest(w)) : others.set(w.ref, guest(w));
      else if (!p) continue;
      else if (w.k === "rest") Object.assign(p, { rests: true, jumps: [], x: w.x });
      else if (w.k === "up") {
        p.rests = false;
        p.jumps.push({ ...w, air: [] });
        if (p.jumps.length > 4) p.jumps.shift();
      } else if (w.k === "air") p.jumps.find((j) => j.n === w.n)?.air.push(w);
    }
  },
});

/** A jump as the server has it. */
function adopt(p) {
  Object.assign(me, { rests: p.rests, n: p.n, at: p.at, v: p.v, from: p.from, glow: p.glow, x: p.x, spun: p.spun ?? 0, held: [], got: [], turnsHeard: 0, fallen: false });
}

/** How they want to play. When that is how they do already, they just go on. */
async function choose(id) {
  const same = !space.state.choose && way.id === id;
  if (!same && (await space.call("place.mode", { mode: id }))) return ways();
  if (space.state.choose) space.state.choose = false;
  if (above) fellAt = performance.now();
  canvas.focus();
  begin();
}

/** The other way to play is one press away, while there is nothing to lose. */
const swap = document.getElementById("swap");
swap.addEventListener("click", () => {
  hold(false);
  ways();
  me.rests = true;
  me.asked = false;
  void space.call("bounce.rest", { on: 1 });
});
function offerSwap() {
  swap.hidden = space.replay || choice.isOpen || !space.state.modes || above || way.top(me.v) > way.top(way.first) + 6;
}

/** Up they go, as soon as the server knows that they see it. */
function begin() {
  if (!me.rests || me.asked || document.hidden || above || choice.isOpen || space.replay) return;
  me.asked = true;
  void space.call("bounce.rest", { on: 0 }).then((refused) => {
    if (refused) setTimeout(() => ((me.asked = false), begin()), 400);
  });
}
document.addEventListener("visibilitychange", () => {
  if (!world || space.replay) return;
  if (!document.hidden) return begin();
  me.rests = true;
  me.asked = false;
  hold(false);
  void space.call("bounce.rest", { on: 1 });
});

const guest = (p) => ({ ref: p.ref, rests: p.rests, x: p.x, jumps: p.rests ? [] : [{ ...p, how: null }], shown: p.n, y: 0, angle: 0, tuck: 0, squash: 0, fallen: false, whirl: 0, row: [0, 2, 3][Number(p.ref.slice(1)) % 3], pan: 0 });

// ---- a jump of yours -----------------------------------------------------------------------------

/** On a wave, when they come down at `x`. */
function rides(x, at) {
  const s = swellAt(at, world.width);
  if (s !== null && Math.abs(s - x) < B.ride + 0.6) return true;
  const now = performance.now();
  return cloth.rings.some((r) => {
    const age = (now - r.at) / 1000;
    return r.by === "other" && age > 0.1 && age < 2.4 && Math.abs(Math.abs(x - r.x) - age * B.waveSpeed) < B.ride;
  });
}

/** The best ones, when they took more than count. In the order in which the server adds them up. */
const MOST_LIGHTS = 8;
const taking = () => me.got.sort((a, b) => b.gives - a.gives).slice(0, MOST_LIGHTS);

function comeDown() {
  const air = way.airMs(me.v);
  const at = me.at + air;
  const wave = rides(me.x, at);
  const x = Math.round(me.x * 100) / 100;
  const lights = taking();
  const done = way.land(me, me.held, lights.reduce((sum, l) => sum + l.gives, 0) + (wave && !way.endless ? B.waveGlow : 0), wave);
  void space.call("bounce.land", { n: me.n, held: me.held, x, lights: lights.map((l) => l.id), wave: wave ? 1 : 0 }).then((refused) => {
    if (!refused || refused === "rate") return;
    // The server lost sight of them. From the bottom, both together.
    me.rests = true;
    me.asked = true;
    void space.call("bounce.rest", { on: 1 }).then(() => ((me.asked = false), begin()));
  });
  const from = me.v;
  const points = way.points(from);
  balloons.stands(x);
  me.run = Math.max(me.run, points);
  const crash = done.how === "crash";
  if (crash && way.endless && me.run > 60) ended = { t: 0, spun: me.spun + done.turns, points: me.run, best: me.run >= me.best };
  show(done, wave, from);
  if (points > me.best) me.best = points;
  Object.assign(me, { n: me.n + 1, at: at + (crash ? B.downMs : B.contactMs), ...done.next, x, held: [], got: [], turnsHeard: 0, fallen: crash, last: done, spun: crash ? 0 : me.spun + done.turns });
  if (crash) Object.assign(me, { passed: false, run: 0 });
}

const powerOf = (v) => (way.endless ? clamp(0.5 + way.top(v) / 70, 0.5, 1.6) : clamp(v / 26, 0.42, 1.5));

/** What the world answers. The better it was, the more. */
function show(done, wave, v) {
  const [px, py] = [cam.X(me.x), cam.row(1)];
  const power = powerOf(v);
  cloth.ring(me.x, power, "me");
  me.squash = 1;
  sound.layers(Math.ceil(done.next.glow / 5));
  if (done.how === "crash") {
    sound.thud(0.5, 78);
    sound.slide(392, 262, 0.35, 0.1);
    sound.duck(0.35, 0.6);
    bits.add(12, () => ({ x: px, y: py, vx: (Math.random() - 0.5) * 380, vy: -Math.random() * 260, color: "#e6edf7", r: 6, life: 0.7 }));
    return;
  }
  sound.thud(0.26 + 0.2 * power, 100 + 26 * power);
  if (done.turns > 0) {
    landed++;
    const note = clamp(done.next.glow / 3, 0, 5);
    sound.step(note, { gain: done.how === "perfect" ? 0.2 : done.how === "good" ? 0.12 : 0.05 });
    if (done.how === "perfect") {
      sound.step(note + 2, { gain: 0.14, delay: 0.075 });
      try {
        if (touch) navigator.vibrate?.(12);
      } catch {
        // Not everywhere.
      }
    }
    numbers = { turns: done.turns, how: done.how, t: 0, x: me.x };
  }
  if (way.endless) sound.boom(power, done.how === "perfect");
  if (wave) {
    sound.step(7, { gain: 0.12, delay: 0.09, len: 0.9 });
    sound.rush(0.5, 0.12, 500, 2400);
  }
  const n = done.how === "perfect" ? 20 : done.how === "good" ? 8 : 3;
  const color = wave ? "#7df3ff" : done.how === "perfect" ? "#ffd75e" : "#fff";
  bits.add(calm ? 4 : n + (wave ? 10 : 0), (i) => ({ x: px, y: py, vx: (i % 2 ? 1 : -1) * (80 + Math.random() * 340), vy: -90 - Math.random() * 330, color, r: 4 + Math.random() * 4, life: 0.5 + Math.random() * 0.3 }));
}

/** The way into the place: from above, with one turn, and the cloth takes them. */
function fall() {
  me.y = me.angle = 0;
  if (!above) return;
  const k = fellAt ? clamp((performance.now() - fellAt) / FALL_MS, 0, 1) : 0;
  me.y = FALL_FROM * (1 - k * k);
  me.angle = -360 * (1 - k);
  if (k < 1) return;
  above = false;
  me.squash = 1;
  cloth.ring(me.x, 0.9, "me");
  sound.thud(0.4, 96);
  begin();
}

function fly(dt, seconds) {
  const now = clock();
  if (me.rests) return fall();
  let ms = now - me.at;
  // More than one only after the page stood still for a moment.
  for (let i = 0; i < 3 && ms >= way.airMs(me.v); i++) {
    comeDown();
    ms = now - me.at;
  }
  if (ms < 0) {
    me.y = 0;
    me.angle = me.fallen ? mix(me.angle, me.angle > 180 || me.angle < 0 ? -ON_HEAD : ON_HEAD, ease(18, dt)) : me.from * clamp(1 + ms / B.contactMs, 0, 1);
    if (input.hold && me.held.length === 0) me.queued = true;
    if (me.fallen && ms > -160) me.angle *= 0.6;
    return;
  }
  me.fallen = false;
  if (me.queued || (input.hold && me.held.length === 0)) {
    me.queued = false;
    if (input.hold) {
      me.held.push(Math.max(0, Math.round(ms)));
      tell(true);
    }
  }
  const want = steering() * B.drift * (1 - 0.65 * me.slow);
  me.dx = mix(me.dx, want, ease(want ? 9 : 2.6, dt));
  if (Math.abs(want) > 3) steered += dt;
  const half = world.width / 2 - 1.2;
  me.x = clamp(me.x + me.dx * dt, -half, half);
  if (Math.abs(me.x) >= half) me.dx = 0;
  tell(false);
  const under = me.y;
  me.y = way.heightAt(me.v, ms);
  if (balloons.hit(under, me.y, me.x)) {
    sound.thud(0.34, 330);
    sound.rush(0.16, 0.16, 900, 3800);
  }
  const before = me.angle;
  me.angle = way.angleAt(me.v, me.from, me.held, ms);
  me.blur = clamp(((me.angle - before) / Math.max(dt, 0.001)) * 0.016, 0, 60);
  me.turns = spunAt(way, me.v, me.from, me.held, ms);
  // Every whole turn can be heard, so that they can count without looking.
  const turns = Math.floor((me.angle + 150) / 360);
  if (turns > me.turnsHeard) {
    me.turnsHeard = turns;
    if (me.blur < 15) sound.step(clamp(turns - 1, 0, 7), { gain: 0.06, oct: -1, len: 0.14 });
  }
  reach(seconds, under);
  const mine = way.height(Math.max(me.best, 0));
  if (!me.passed && mine > 5 && me.y > mine) {
    me.passed = true;
    [3, 5, 7].forEach((s, i) => sound.step(s, { gain: 0.12, len: 1, delay: i * 0.09 }));
    const y = cam.Y(mine);
    bits.add(calm ? 6 : 26, (i) => ({ x: (cam.width * (i + 0.5)) / 26, y, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 60, g: 300, color: "#ffd75e", r: 4, life: 0.9 }));
  }
}

/** Lights that they fly through, since they were at `under`. */
function reach(seconds, under) {
  // With the 0.6 below it is never more than the `reach` of the server.
  const half = clamp(figureSize() / cam.k + 0.5, 1.3, B.reach - 0.6);
  const [low, high] = way.endless ? [Math.min(under, me.y), Math.max(under, me.y)] : [me.y, me.y];
  for (const l of way.lights(world, clock(), low - 4, high + 4)) {
    if (l.shown < 0.6 || taken.has(l.id) || (!way.endless && me.got.length >= MOST_LIGHTS)) continue;
    if (Math.hypot(l.x - me.x, l.y - 0.6 - clamp(l.y - 0.6, low, high)) > half) continue;
    taken.add(l.id);
    if (taken.size > 400) taken.delete(taken.values().next().value);
    me.got.push({ id: l.id, gives: way.gives(l) });
    sound.step(clamp(2 + me.got.length + Math.min(l.worth, 3), 0, 7), { gain: 0.16, len: 0.7 });
    const to = () => [cam.X(me.x), cam.Y(me.y) - figureSize() * 0.6];
    const color = colorOf(l.worth);
    bits.add(6 + Math.min(l.worth, 5) * 4, () => ({ x: cam.X(l.x), y: cam.Y(l.y), vx: (Math.random() - 0.5) * 320, vy: (Math.random() - 0.5) * 320, g: 0, color, r: 5, life: 0.55, to }));
    me.shine = seconds;
    me.color = color;
  }
}

/** How much of a blur somebody is who turns: all of it only where nobody can follow it with their eyes. */
function whirling(v, ms, turning) {
  const slow = slowOf(way, v);
  if (!slow || !turning) return 0;
  return clamp((slow.blur - 760) / 700, 0, 1) * clamp((slow.fly - 60 - ms) / 200, 0, 1);
}

// ---- the others ----------------------------------------------------------------------------------

/** How somebody else stands or flies, at a time a little ago. */
function follow(p, dt) {
  const t = clock() - LATE_MS;
  p.squash = Math.max(0, p.squash - dt * 5);
  if (p.rests || p.jumps.length === 0) return void ((p.y = 0), (p.angle = 0), (p.tuck = 0));
  let i = p.jumps.length - 1;
  while (i > 0 && p.jumps[i].at > t) i--;
  // The landing before a jump that has not begun yet.
  const next = p.jumps[i + 1];
  const j = (p.jump = p.jumps[i]);
  const ms = t - j.at;
  const air = way.airMs(j.v);
  if (next && ms >= air && p.shown !== next.n) {
    p.shown = next.n;
    p.x = next.x;
    p.squash = 1;
    p.fallen = next.how === "crash";
    const near = 1 / (1 + Math.abs(next.x - me.x) * 0.25);
    const pan = clamp((next.x - me.x) / 12, -0.8, 0.8);
    cloth.ring(next.x, powerOf(j.v), p === watched ? "me" : "other");
    if (p === watched && way.endless) {
      p.run = Math.max(p.run ?? 0, way.points(j.v));
      if (next.how === "crash") {
        if (p.run > 60) ended = { t: 0, spun: (j.spun ?? 0) + next.turns, points: p.run, best: false };
        p.run = 0;
      }
    }
    if (p === watched && next.turns > 0 && next.how !== "crash") numbers = { turns: next.turns, how: next.how, t: 0, x: next.x };
    sound.thud(0.11 * near, 92, pan);
    if (next.how === "perfect") {
      sound.step(clamp(next.glow / 3, 0, 5), { gain: 0.04 * near, oct: -1, pan });
      bits.add(5, () => ({ x: cam.X(next.x), y: cam.row(p.row), vx: (Math.random() - 0.5) * 300, vy: -60 - Math.random() * 180, color: "#ffe9a8", r: 4, life: 0.45 }));
    }
  }
  if (ms >= air || ms < 0) {
    p.y = p.whirl = 0;
    p.angle = p.fallen ? ON_HEAD : mix(p.angle % 360 > 180 ? (p.angle % 360) - 360 : p.angle % 360, 0, ease(12, dt));
    return;
  }
  p.fallen = false;
  const held = [];
  let x = j.x;
  for (const a of j.air) {
    if (a.ms > ms) break;
    if (a.on !== held.length % 2) held.push(a.ms);
    x = a.x + (a.dx * (Math.min(ms, a.ms + 400) - a.ms)) / 1000;
  }
  p.x = mix(p.x, x, ease(16, dt));
  p.y = way.heightAt(j.v, ms);
  p.angle = way.angleAt(j.v, j.from, held, ms);
  if (p === watched) p.turns = spunAt(way, j.v, j.from, held, ms);
  p.whirl = mix(p.whirl, whirling(j.v, ms, held.length % 2), ease(16, dt));
  p.tuck = mix(p.tuck, held.length % 2, ease(20, dt));
  p.glow = j.glow;
}

/** The one that a replay is about: everything here goes by `me`. */
function watch(dt) {
  if (!watched) return;
  follow(watched, dt);
  const { x, y, angle, squash, tuck, rests, fallen, jump, turns, whirl } = watched;
  Object.assign(me, { x, y, angle, squash, rests: rests || !jump, fallen, held: tuck > 0.5 ? [0] : [], turns, whirl });
  if (jump) Object.assign(me, { v: jump.v, at: jump.at + LATE_MS, glow: jump.glow, spun: jump.spun ?? 0 });
}

/** A real run from an earlier day, again and again, on a free spot near you. */
function again(r, seconds) {
  const now = performance.now();
  let ms = now - r.start;
  if (ms < 0) return null;
  const jumps = r.run.jumps;
  let i = 0;
  while (i < jumps.length && ms >= way.airMs(jumps[i].v) + B.contactMs) ms -= way.airMs(jumps[i++].v) + B.contactMs;
  if (i >= jumps.length) {
    if (ms > 2600) {
      r.start = now + 300;
      r.at = -1;
      r.home = undefined;
    }
    return { x: r.lastX ?? 0, y: 0, angle: 84, tuck: 0 };
  }
  const j = jumps[i];
  if (r.home === undefined) r.home = freeSpot(r.slot);
  const shift = r.home - jumps[0].x;
  const air = way.airMs(j.v);
  const half = world.width / 2 - 1.5;
  const x = clamp(shift + mix(j.x, j.to, clamp(ms / air, 0, 1)), -half, half);
  r.lastX = x;
  if (r.at !== i) {
    if (r.at >= 0) cloth.ring(x, 0.3, "earlier");
    r.at = i;
  }
  return { x, y: ms < air ? way.heightAt(j.v, ms) : 0, angle: ms < air ? way.angleAt(j.v, j.from, j.held, ms) : 0, tuck: ms < air && j.held.filter((h) => h <= ms).length % 2 ? 1 : 0, seconds };
}

function freeSpot(slot) {
  const s = [-1, 1, -2, 2][slot % 4];
  return clamp(Math.round((me.x + s * 2.7) * 10) / 10, -world.width / 2 + 2, world.width / 2 - 2);
}

// ---- one picture ---------------------------------------------------------------------------------

const figureSize = () => clamp(cam.k * 0.8, way.endless ? 27 : 23, 60);

function look(view, dt) {
  const { width: W, height: H } = view;
  const upright = H > W;
  cam.width = W;
  cam.height = H;
  const floor = view.bottom - (upright ? clamp(H * 0.17, 90, 150) : clamp(H * 0.2, 58, 150));
  const flies = !me.rests && clock() >= me.at;
  const top = way.top(me.v);
  const rises = flies && clock() - me.at < way.airMs(me.v) / 2;
  const rest = upright ? 10 : 6.6;
  // Going up they see where they are going, coming down the cloth comes to meet them.
  const all = Math.max(rest, balloons.room(top), (rises ? Math.max(me.y, top * 0.94) : me.y * 1.02) * 1.03 + 1.5);
  // Without an end the cloth cannot stay in view, or nobody would see themselves any more.
  const want = way.endless ? Math.min(all, upright ? 30 : 21) : all;
  cam.view = mix(cam.view, want, ease(want > cam.view ? 3 : calm ? 1.6 : me.slow > 0.1 ? 9 : 2.4, dt));
  // Room for them and their number at the very top.
  cam.k = (floor - view.top - 96) / cam.view;
  const was = cam.ground;
  cam.ground = floor + (way.endless ? Math.max(0, me.y - cam.view * 0.5) * cam.k : 0);
  cam.fast = cam.ground - was;
  cam.gap = clamp(cam.k * 0.4, 6, 20);
  cam.tall = clamp(cam.k, 20, 58);
  const ahead = clamp(me.dx * 0.25, -2, 2);
  cam.x = mix(cam.x, me.x + ahead, ease(5, dt));
  cam.left = cam.x - (view.left + view.right) / 2 / cam.k;
}

/** What you have on your head, and since when. */
function hatOf() {
  const id = space.state?.players.find((p) => p.ref === space.me)?.hat;
  const picture = space.faces.get(id);
  if (!picture) return {};
  if (me.hat !== id) Object.assign(me, { hat: id, hatAt: performance.now() });
  const k = calm ? 1 : clamp((performance.now() - me.hatAt) / 420, 0, 1);
  return { hat: picture, hatSize: k + 0.9 * Math.sin(k * Math.PI) * (1 - k * 0.4) };
}
const faceOf = (ref) => space.faces.get(space.state?.players.find((p) => p.ref === ref)?.face);

/** Best of everybody, as faces at the height they reached. The next one that you can beat has a name. */
function marks(g, view, seconds) {
  const s = space.state;
  balloons.take(s.marks, way.height);
  balloons.draw(g, cam, view, seconds, calm, bits);
  const R = figureSize();
  gifts.take(s.marks, way.height, me.x);
  gifts.draw(g, cam, view, seconds, calm, R, [cam.X(me.x), cam.Y(me.y) - R * 2.4], bits);
  if (balloons.goal) return;
  const list = s.marks.filter((m) => m.ref !== space.me && !m.gift).sort((a, b) => a.points - b.points);
  const next = list.find((m) => m.points > me.best);
  const right = view.right - 8;
  let last = Infinity;
  const line = (points, color, dash, to) => {
    const y = cam.Y(way.height(points));
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.setLineDash(dash);
    g.beginPath();
    g.moveTo(view.left, y);
    g.lineTo(to, y);
    g.stroke();
    g.setLineDash([]);
    return y;
  };
  for (const m of [...(next ? [next] : []), ...list.filter((x) => x !== next)]) {
    const y = cam.Y(way.height(m.points));
    if (y < view.top + 14 || y > Math.min(cam.height + 20, cam.ground - 30)) continue;
    const first = m === next;
    if (!first && Math.abs(y - last) < 26) continue;
    last = y;
    const r = first ? 15 : 10;
    g.globalAlpha = first ? 1 : 0.6;
    if (first) line(m.points, "rgba(255,255,255,.55)", [3, 9], right - 34);
    figure(g, space.faces.get(m.id), m.points, right - r, y, r, first ? Math.sin(seconds * 2) * 6 : 0, { tuck: 1, bare: true });
    if (first) words(g, `${m.ever ? "★ " : ""}${m.name}  ${way.text(m.points)}`, right - 38, y - 12, 13, { align: "right" });
    else if (m.ever) words(g, "★", right - 26, y, 13, { color: "#ffd75e" });
    g.globalAlpha = 1;
  }
  if (me.best > 45 && !me.passed) {
    const y = line(me.best, "#ffd75e", [10, 8], view.right);
    if (y > view.top + 6) words(g, way.text(me.best), view.left + 12, y - 12, 14, { color: "#ffd75e", align: "left" });
  }
}

function person(g, p, picture, key, base, r, o = {}) {
  const x = cam.X(p.x);
  const sinks = p.y > 0 ? 0 : cloth.at(p.x, clock(), performance.now()) * cam.tall;
  const y = base - p.y * cam.k - r * (p.fallen ? 0.72 : STANDS) - sinks;
  // How fast they go up or down is what their arms and legs show.
  const body = o.of ?? p;
  const t = performance.now();
  const gone = clamp((t - (body.seen ?? t)) / 1000, 0.004, 0.1);
  body.rise = mix(body.rise ?? 0, p.y > 0 ? clamp((p.y - (body.was ?? p.y)) / gone / 7, -1, 1) : 0, ease(9, gone));
  body.was = p.y;
  body.seen = t;
  if (base < cam.height + 60) {
    g.fillStyle = `rgba(20,14,40,${o.mine ? 0.42 : 0.22})`;
    g.beginPath();
    g.ellipse(x, base - cloth.at(p.x, clock(), performance.now()) * cam.tall, r * clamp(1.1 - p.y / 26, 0.34, 1.1), clamp(r * 0.16, 3, 7), 0, 0, 7);
    g.fill();
  }
  const q = calm ? 0 : (p.squash ?? 0);
  const speed = calm || p.tuck > 0.5 ? 0 : clamp(p.y / 60, 0, 0.12);
  figure(g, picture, key, x, y, r, p.angle, { tuck: p.tuck, sx: 1 + q * 0.26 - speed, sy: 1 - q * 0.3 + speed, blur: calm ? 0 : p.blur, spun: p.whirl, still: calm, rise: body.rise, kick: p.fallen ? 1 : 0, ...o });
  if (p.fallen && !o.ghost) dizzy(g, x, y - r * 1.05, r, calm ? 0 : t / 1000);
  return [x, y];
}

let pictures = 0;
let skipped = 0;
stage(canvas, (g, view) => {
  // Behind the choice every third picture is enough.
  if (choice.isOpen && pictures++ % 3) return void (skipped += view.dt);
  const dt = Math.min(0.1, (view.dt + skipped) / 1000);
  skipped = 0;
  const seconds = view.now / 1000;
  if (!world) {
    g.fillStyle = "#5fb4ea";
    g.fillRect(0, 0, view.width, view.height);
    return;
  }
  begin();
  if (space.replay) watch(dt);
  else fly(dt, seconds);
  look(view, dt);
  const now = clock();
  feel(dt, now);
  offerSwap();
  if (!space.replay) me.squash = Math.max(0, me.squash - dt * 5.5);
  me.tuck = mix(me.tuck ?? 0, me.held.length % 2 && me.y > 0 ? 1 : 0, ease(26, dt));
  const speed = me.rests || me.y === 0 ? 0 : way.endless ? clamp(Math.abs(cam.fast) * 3, 0, 60) * (1 - me.slow) : Math.abs(me.v - (pull(me.v) * (now - me.at)) / 1000);
  const R = figureSize();
  // Silence at the top, the wind on the way down.
  sound.wind(clamp((speed - 7) / 70, 0, 0.17), 260 + speed * 24);

  if (!way.endless) places.go(balloons.goal?.level, cam.X(me.x), cam.Y(me.y) - R, calm);
  places.draw(g, cam, (place) => sky(g, cam, now, calm, place, way.endless, cam.fast));
  visitor(g, cam, now);
  streaks(g, view);
  marks(g, view, seconds);
  for (const l of way.lights(world, now, cam.heightAt(view.height) - 1, cam.heightAt(0) + 1)) {
    const [x, y] = [cam.X(l.x), cam.Y(l.y)];
    if (l.shown > 0 && !taken.has(l.id) && x > -30 && x < view.width + 30 && y > -30) light(g, x, y + Math.sin(seconds * 1.4 + l.x) * 3, clamp(cam.k * 0.26, 6, 13) * (0.85 + Math.min(l.worth, 4) * 0.2), l.worth, l.shown, seconds);
  }
  places.draw(g, cam, (place) => cloth.draw(g, cam, now, place));
  shade(g, view);

  const live = [...others.values()];
  for (const p of live) follow(p, dt);
  const ghosts = earlier.slice(0, Math.max(0, 4 - live.length)).flatMap((r) => {
    const p = again(r, seconds);
    return p ? [{ r, p }] : [];
  });
  for (const { r, p } of ghosts) {
    const [x, y] = person(g, p, space.faces.get(r.id), r.points, cam.row(3), R * 0.72, { ghost: true, of: r });
    if (cam.k > 13 || p.y === 0) replayed(g, r.name, x, y - R * 0.72 - 10);
  }
  live.sort((a, b) => b.row - a.row);
  const few = live.length <= 6;
  for (const p of live) {
    const r = R * [0.95, 0.9, 0.82, 0.76][p.row];
    // Somebody right in front of you does not hide you.
    const covers = Math.hypot(cam.X(p.x) - cam.X(me.x), (p.y - me.y) * cam.k) < R * 1.5;
    g.globalAlpha = covers ? 0.4 : 1;
    const x = cam.X(p.x);
    const who = space.state.players.find((q) => q.ref === p.ref);
    const over = way.endless && cam.Y(p.y) < view.top;
    // Far below: nobody has to look for them there.
    if (way.endless && cam.Y(p.y) - 2 * r > view.height) continue;
    if (over) {
      figure(g, faceOf(p.ref), Number(p.ref.slice(1)), clamp(x, view.left + 16, view.right - 16), view.top + 16, 12, p.angle, { tuck: 1, bare: true, spun: p.whirl });
    } else if (x < view.left - r || x > view.right + r) {
      // Out of view at the side: still there, at their height.
      const left = x < cam.width / 2;
      const y = clamp(cam.Y(p.y) - 14, view.top + 16, cam.ground);
      figure(g, faceOf(p.ref), Number(p.ref.slice(1)), left ? view.left + 14 : view.right - 14, y, 12, p.angle, { tuck: 1, bare: true });
      words(g, left ? "‹" : "›", left ? view.left + 32 : view.right - 32, y - 1, 16);
    } else {
      const [px, py] = person(g, p, faceOf(p.ref), Number(p.ref.slice(1)), cam.row(p.row), r);
      if (p.fallen) swears(g, px + r * 0.5, py - r * 2.5, clamp(r * 0.42, 11, 17));
      else if (who && (few || Math.abs(p.x - me.x) < 6)) words(g, who.name, px, py - r - 11, 12, { weight: 600 });
    }
    g.globalAlpha = 1;
  }

  drawMe(g, view, dt, seconds, R);
  bits.draw(g, dt);
  if (way.endless) drawCounter(g, view, dt, seconds);
  else drawNumbers(g, dt, R);
  if (!space.replay && !choice.isOpen) drawHints(g, view, seconds);
});

function drawMe(g, view, dt, seconds, R) {
  const glow = clamp(me.glow / B.mostGlow, 0, 1);
  const [x, foot] = [cam.X(me.x), cam.row(1)];
  const color = way.endless ? (me.color ?? "#ffffff") : me.passed ? "#ffd75e" : glow > 0.55 ? "#ff9be0" : glow > 0.28 ? "#7df3ff" : "#ffffff";
  if (!calm) {
    trail.push([me.x, me.y]);
    if (trail.length > 30) trail.shift();
    if (me.y > 0.2 && me.glow > 0)
      trail.forEach(([tx, ty], i) => {
        if (i % 2 || ty < 0.3) return;
        g.globalAlpha = (i / 30) * (0.12 + glow * 0.45);
        g.fillStyle = color;
        g.beginPath();
        g.arc(cam.X(tx), foot - ty * cam.k - R * STANDS, R * (0.25 + 0.6 * (i / 30)), 0, 7);
        g.fill();
      });
  }
  const cy = foot - me.y * cam.k - R * STANDS;
  if (me.glow > 0) {
    const r = R * (1.5 + glow * 0.9 + 0.08 * Math.sin(seconds * 5) + clamp(0.5 - (seconds - (me.shine ?? -9)), 0, 0.5));
    const halo = g.createRadialGradient(x, cy, R * 0.6, x, cy, r);
    halo.addColorStop(0, color);
    halo.addColorStop(1, "rgba(255,255,255,0)");
    g.globalAlpha = 0.22 + glow * 0.4;
    g.fillStyle = halo;
    g.fillRect(x - r, cy - r, 2 * r, 2 * r);
  }
  g.globalAlpha = 1;
  const slow = slowOf(way, me.v);
  if (slow) gauge(g, x, cy, R * 1.75, me.angle, slow.limit, me.slow * (me.y > 0 ? 1 : 0), seconds);
  person(g, me, faceOf(space.me), 1, foot, R, { mine: true, rim: "#fff", ...hatOf() });
  const over = Math.max(view.top + 16, cy - R * (me.hat ? 1.9 : 1) - 18);
  if (me.y > 5 && me.slow < 0.3 && !balloons.covers(cam, x, over)) words(g, way.now(me.y), x, over, way.endless ? 21 : clamp(17 + me.y / 8, 17, 30), { color: me.passed ? "#ffd75e" : "#fff" });
}

/** How many turns, where they landed. */
function drawNumbers(g, dt, R) {
  if (!numbers) return;
  numbers.t += dt;
  if (numbers.t > 1) return void (numbers = null);
  const { t, turns, how, x } = numbers;
  g.globalAlpha = clamp(3.4 - t * 3.6, 0, 1);
  const size = (how === "perfect" ? 34 : how === "good" ? 26 : 20) * (1 + 0.5 * Math.max(0, 1 - t * 7));
  words(g, `×${turns}`, cam.X(x) + R + 30, cam.row(1) - 40 - t * 26, size, { color: how === "perfect" ? "#ffd75e" : how === "good" ? "#fff" : "#c3cbe0" });
  g.globalAlpha = 1;
}

/** Time nearly stands still for them, and they turn so fast that nobody can see it. What that does to the sound, too. */
function feel(dt, now) {
  const slow = slowOf(way, me.v);
  const ms = now - me.at;
  const air = !me.rests && ms >= 0 && me.y > 0;
  const on = air && slow !== null && ms >= slow.fly;
  me.slow = slow ? mix(me.slow, on ? 1 : 0, ease(on ? 16 : 9, dt)) : 0;
  if (!space.replay) me.whirl = mix(me.whirl, air ? whirling(me.v, ms, me.held.length % 2) : 0, ease(16, dt));
  sound.time(me.slow, air && me.held.length % 2 ? (on ? 0.35 : 1) : 0, slow ? Math.log2(1 + slow.each) : 0);
}

/** The world goes by. */
function streaks(g, view) {
  const long = Math.abs(cam.fast ?? 0) * 1.8;
  if (!way.endless || calm || long < 24) return;
  g.fillStyle = "#fff";
  for (let i = 0; i < 16; i++) {
    const x = noise(i * 7 + Math.floor(view.now / 90)) * view.width;
    const y = ((noise(i * 7 + 3) * view.height * 2 + cam.ground * (0.7 + noise(i) * 0.5)) % (view.height * 1.4)) - view.height * 0.2;
    g.globalAlpha = clamp(long / 260, 0.05, 0.3);
    g.fillRect(x, y - long, 2, long * 2);
  }
  g.globalAlpha = 1;
}

/** It gets dark around whoever has all the time in the world. */
function shade(g, view) {
  if (me.slow < 0.02) return;
  const [x, y] = [cam.X(me.x), cam.Y(me.y) - figureSize()];
  const far = Math.max(view.width, view.height) * 0.8;
  const dark = g.createRadialGradient(x, y, figureSize() * 1.6, x, y, far);
  dark.addColorStop(0, "rgba(12,6,44,.12)");
  dark.addColorStop(0.35, "rgba(12,6,44,.5)");
  dark.addColorStop(1, "rgba(8,4,30,.82)");
  g.globalAlpha = me.slow;
  g.fillStyle = dark;
  g.fillRect(0, 0, view.width, view.height);
  g.globalAlpha = 1;
}

/** All turns of this run, and at its end how far it got. */
function drawCounter(g, view, dt, seconds) {
  const x = (view.left + view.right) / 2;
  const room = view.right - view.left - 28;
  const fit = (text, size) => {
    g.font = `800 ${size}px system-ui, sans-serif`;
    return Math.min(size, (size * room) / (g.measureText(text).width + size));
  };
  if (numbers && (numbers.t += dt) > 0.7) numbers = null;
  if (ended) {
    ended.t += dt;
    if (ended.t > 3.4) ended = null;
    else {
      const k = clamp(ended.t * 5, 0, 1) * clamp((3.4 - ended.t) * 2.5, 0, 1);
      const y = view.top + (view.bottom - view.top) * 0.34;
      g.globalAlpha = k;
      const spun = countText(ended.spun);
      counter(g, spun, x, y, fit(spun, 52) * (1 + 0.25 * Math.max(0, 1 - ended.t * 4)), "#ffd75e");
      const high = `${ended.best ? "★ " : ""}${way.text(ended.points)}`;
      words(g, high, x, y + 52, fit(high, 30));
      g.globalAlpha = 1;
      return;
    }
  }
  const spun = me.spun + (me.y > 0 && !me.rests ? me.turns : 0);
  if (spun < 1 || choice.isOpen) return;
  const pop = numbers ? 1 + 0.3 * Math.max(0, 1 - numbers.t * 5) : 1;
  const text = countText(spun);
  counter(g, text, x, view.top + 34, fit(text, 36) * pop, numbers?.how === "perfect" ? "#ffd75e" : "#fff", me.whirl > 0.1 ? seconds * 16 : (me.angle * Math.PI) / 180);
}

function drawHints(g, view, seconds) {
  const middle = (view.left + view.right) / 2;
  const s = space.state;
  const since = performance.now() - startedAt;
  if (others.size === 0 && since < 6500) {
    g.globalAlpha = clamp(Math.min(since / 400, (6500 - since) / 700), 0, 1);
    const more = s.visitors > 1 ? ` · ${space.t("today", { n: s.visitors })}` : "";
    words(g, space.t("alone") + more, middle, view.top + (way.endless ? 68 : 26), 14, { weight: 600 });
    g.globalAlpha = 1;
  }
  // On a low screen it would cover them, so it is beside them there, and all of it in view.
  const x = middle + (view.height < 440 ? Math.min(130, (view.right - view.left) / 2 - 68) : 0);
  const y = Math.min(view.bottom - 58, cam.row(-1) + 46);
  const knows = s.best.ever > (way.endless ? 1000 : 150);
  if (!knows && landed < (way.endless ? 4 : 3)) {
    if (me.rests) return;
    const ms = clock() - me.at;
    const left = way.airMs(me.v) - ms;
    const off = lean(me.angle);
    // Without an end they hold until time is slow, and then a little more until they are upright.
    const down = way.endless ? ms > 0 && (me.slow < 0.5 || off < -14 || off > 40) : ms > 0 && left > 230 && me.angle < 300;
    hint(g, x, y, { down, touch, text: space.t(down ? "hold" : "letGo") });
  } else if (!knows && steered < 0.7 && landed < 9) hint(g, x, y, { down: Math.sin(seconds * 3) > 0, touch, arrows: true, text: space.t(touch ? "steer" : "drift") });
}

// For tests in the browser, only in this frame.
window.bounce = { me, others, cam, input, hold, clock, lean, noise, lights: () => (world ? way.lights(world, clock(), 0, 80) : []), choice, get way() { return way; }, get ended() { return ended; }, get earlier() { return earlier; } };
