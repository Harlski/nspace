/**
 * Talks to Nimiq Space from inside a game's frame. Guide: docs/addons/making-a-game.md
 *
 *   import { space, grid } from "/addons/sdk/1/space.js";
 *   space.start({ state(s) { ... }, refused(reason) { ... }, close() { ... } });
 *
 * A game in a world of its own fills the window: see `stage` and `tones` below.
 */

let port = null;
let handlers = {};
let strings = {};
let nextId = 1;
const waiting = new Map();

/** From the clock of this page to the clock of the place: `ms` is used, and goes to `to` without a jump. */
const ahead = { ms: null, to: 0, at: 0 };
function heardTime(now) {
  if (typeof now !== "number" || space.replay) return;
  const here = performance.now();
  // The quickest message is the truest one.
  ahead.to = ahead.ms === null ? now - here : Math.max(ahead.to - 0.2, now - here);
  ahead.ms ??= ahead.to;
}
/** In a Session Replay the clock of this page is the clock of the place then. It can stand still, go faster and jump. */
const film = { at: 0, since: 0, speed: 0 };
const realNow = performance.now.bind(performance);

export const space = {
  /** "p1", "p2" and so on, or null for somebody who watches. */
  me: null,
  lang: "en",
  /** The newest state, or null before the first one. */
  state: null,
  /** In a world of its own: pixels on each side that the bars of Space or the edge of the screen take. */
  inset: { top: 0, right: 0, bottom: 0, left: 0 },
  /** In a world of its own: the picture of a player, by `face` in `state.players` and `id` in `state.marks`. For `drawImage`. */
  faces: new Map(),
  /** In a world of its own: how loud this player wants sounds, from 0 to 1. */
  volume: 0,
  /** In a world of its own: nothing covers it any more. The way in still does before that, and `view` in {@link start} says when. */
  inView: false,
  /** This is a Session Replay: somebody looks at what `me` did then. Take nothing from the keys, and `me` from the news like everybody else. */
  replay: false,
  /** In a world of its own: what the clock of the place says now, in milliseconds. `now` in its state and its news is from there. */
  get time() {
    const here = performance.now();
    if (space.replay || ahead.ms === null) return here;
    const far = Math.abs(ahead.to - ahead.ms) > 1500;
    ahead.ms += (ahead.to - ahead.ms) * (far ? 1 : 1 - Math.exp((ahead.at - here) * 0.0012));
    ahead.at = here;
    return here + ahead.ms;
  },

  /**
   * Call once. Every new state arrives in `state`, whole: draw it, and forget the one before. In a world
   * of its own it comes once, and after that `news` says what has happened.
   */
  start(h) {
    handlers = h;
    addEventListener("message", (e) => {
      if (port || e.source !== parent || e.data?.type !== "space" || !e.ports[0]) return;
      port = e.ports[0];
      port.onmessage = (m) => receive(m.data);
      port.postMessage({ type: "ready" });
      new ResizeObserver(sendHeight).observe(document.body);
    });
    // The way out of a game is the same everywhere, also while the game has the keys.
    addEventListener("keydown", (e) => e.key === "Escape" && port?.postMessage({ type: "back" }));
  },

  /** Whether the game waits for this player. */
  get myTurn() {
    return this.me !== null && this.state?.phase === "playing" && this.state.active.includes(this.me);
  },

  /** Ask for a move. Resolves to null when the server took it, otherwise to why not. */
  call(fn, args) {
    if (!port) return Promise.resolve("not-now");
    const id = nextId++;
    port.postMessage({ type: "call", id, fn, args });
    return new Promise((done) => waiting.set(id, done)).then((reason) => {
      if (reason) handlers.refused?.(reason);
      return reason;
    });
  },

  /** Name of a player. Write it with `textContent`, never as HTML. */
  name(ref) {
    return this.state?.players.find((p) => p.ref === ref)?.name ?? "";
  },

  /** Text from `strings` in addon.json, in the player's language: t("won", { name }). */
  t(key, values = {}) {
    return (strings[key] ?? key).replace(/\{(\w+)\}/g, (all, k) => String(values[k] ?? all));
  },
};

function receive(m) {
  if (m.type === "open") {
    space.me = m.me;
    if (m.replay) {
      space.replay = true;
      performance.now = () => film.at + (realNow() - film.since) * film.speed;
    }
    space.lang = document.documentElement.lang = m.lang;
    strings = m.strings;
    for (const [k, v] of Object.entries(m.theme)) document.documentElement.style.setProperty(`--${k}`, v);
  } else if (m.type === "time") {
    Object.assign(film, { at: m.at, speed: m.speed, since: realNow() });
  } else if (m.type === "state") {
    space.state = m.state;
    // Another one than before, once they have gone to another hall.
    if (m.me !== undefined) space.me = m.me;
    // That one has a clock of its own.
    ahead.ms = null;
    heardTime(m.state.game?.now);
    handlers.state?.(m.state);
    sendHeight();
  } else if (m.type === "news") {
    // Who is here and how far they got stays right without the game having to do anything.
    if (space.state) for (const k of ["players", "marks", "modes"]) if (m.news[k]) space.state[k] = m.news[k];
    heardTime(m.news.game?.now);
    handlers.news?.(m.news);
  } else if (m.type === "view") {
    space.inView = m.inView;
    handlers.view?.(m.inView);
  } else if (m.type === "face") {
    space.faces.set(m.id, m.picture);
  } else if (m.type === "result") {
    waiting.get(m.id)?.(m.reason);
    waiting.delete(m.id);
  } else if (m.type === "close") {
    port.close();
    port = null;
    handlers.close?.();
  }
  if (m.inset) {
    space.inset = m.inset;
    for (const [side, px] of Object.entries(m.inset)) document.documentElement.style.setProperty(`--${side}`, `${px}px`);
    handlers.resize?.();
  }
  if (typeof m.volume === "number") space.volume = m.volume;
  if (m.maxHeight) document.documentElement.style.setProperty("--max-height", `${m.maxHeight}px`);
}

/** The panel is as high as the page in it, up to a limit that Space sets. */
function sendHeight() {
  port?.postMessage({ type: "height", height: Math.ceil(document.body.getBoundingClientRect().height) });
}

/**
 * A board for games of the kinds "board" and "move". Draws `state.game.cells` as buttons with the
 * classes `p1`, `p2`, `last`, `leaving` and `line`, for "move" also `gone`, `from` and `can` (where
 * this player can go), and asks for the move when one is pressed.
 */
export function grid(root) {
  let cells = [];
  let asking = false;

  const pick = async (x, y) => {
    if (asking || !space.myTurn) return;
    asking = true;
    root.classList.add("asking");
    const { moves, place } = space.state.game;
    if (moves) await space.call("move.to", { x, y });
    else await space.call("board.place", place === "drop" ? { x } : { x, y });
    asking = false;
    root.classList.remove("asking");
  };

  return {
    draw(s) {
      const g = s.game;
      if (!g) return;
      const rows = g.cells.split("/");
      if (cells.length === 0) {
        root.classList.add("grid");
        root.style.setProperty("--columns", g.width);
        root.style.setProperty("--rows", g.height);
        cells = rows.flatMap((row, y) =>
          [...row].map((_, x) => {
            const b = document.createElement("button");
            b.type = "button";
            b.style.setProperty("--y", y);
            b.addEventListener("click", () => pick(x, y));
            // Dropping: the whole column lights up.
            b.addEventListener("pointerenter", () => root.style.setProperty("--column", x));
            b.dataset.x = x;
            root.append(b);
            return b;
          })
        );
      }
      const on = (list, x, y) => !!list?.some((c) => c.x === x && c.y === y);
      cells.forEach((b, i) => {
        const x = i % g.width;
        const y = Math.floor(i / g.width);
        const ref = { 1: "p1", 2: "p2" }[rows[y][x]];
        const can = g.moves ? on(g.moves, x, y) : g.place === "drop" ? rows[0][x] === "." : !ref;
        b.className = [
          ref,
          g.last && on([g.last], x, y) && "last",
          g.leaving && on([g.leaving], x, y) && "leaving",
          g.from && on([g.from], x, y) && "from",
          rows[y][x] === "#" && "gone",
          g.moves && can && space.myTurn && "can",
          on(g.line, x, y) && "line",
        ]
          .filter(Boolean)
          .join(" ");
        b.disabled = !space.myTurn || !can;
        b.setAttribute("aria-label", `${x + 1}, ${y + 1}${ref ? `: ${space.name(ref)}` : ""}`);
      });
      root.classList.toggle("mine", space.myTurn);
      root.dataset.me = space.me ?? "";
    },
  };
}

/** Players who asked for less motion get no shaking, no flashing and no drifting background. */
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Whether this player steers with a finger. */
export const touch = matchMedia("(pointer: coarse)").matches;

/**
 * A canvas for a game in a world of its own. It fills the window and stays sharp on every screen.
 * `picture(g, view)` draws one picture, in CSS pixels: `view` has `width`, `height`, `now` and `dt`
 * (milliseconds), and `left`, `top`, `right`, `bottom`: the part that no bar covers.
 */
export function stage(canvas, picture) {
  const g = canvas.getContext("2d", { alpha: false });
  const view = { width: 0, height: 0, left: 0, top: 0, right: 0, bottom: 0, now: performance.now(), dt: 0 };
  let last = view.now;
  const draw = (frame) => {
    requestAnimationFrame(draw);
    const now = space.replay ? performance.now() : frame;
    if (document.hidden || innerWidth === 0) return;
    // More than two pixels for one cannot be seen, and costs a phone a lot.
    const sharp = Math.min(2, devicePixelRatio || 1);
    const [w, h] = [Math.round(innerWidth * sharp), Math.round(innerHeight * sharp)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const { top, right, bottom, left } = space.inset;
    Object.assign(view, { width: innerWidth, height: innerHeight, left, top, right: innerWidth - right, bottom: innerHeight - bottom });
    // After a break the world does not jump.
    view.dt = Math.max(0, Math.min(100, now - last));
    view.now = last = now;
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    picture(g, view);
  };
  requestAnimationFrame(draw);
  return view;
}

/**
 * Sounds made of tones and noise, without any file. They keep to the volume the player has chosen,
 * and start with the first tap or key.
 *   const sound = tones();
 *   sound.tone({ from: 440, to: 880, seconds: 0.2, gain: 0.3, type: "sine", pan: 0 });
 *   sound.noise({ seconds: 0.4, gain: 0.2, low: 200, high: 1200 });
 *   const hum = sound.hold({ from: 80, type: "triangle" }); hum.set({ gain: 0.2, pitch: 90 });
 */
export function tones() {
  let ctx = null;
  let out = null;
  let hiss = null;
  const wake = () => {
    if (typeof AudioContext === "undefined") return;
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createDynamicsCompressor();
      const all = ctx.createGain();
      out.connect(all).connect(ctx.destination);
      const loud = () => all.gain.setTargetAtTime(space.volume, ctx.currentTime, 0.05);
      loud();
      setInterval(loud, 500);
      hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  };
  for (const e of ["pointerdown", "pointerup", "keydown"]) addEventListener(e, wake, { passive: true });
  document.addEventListener("visibilitychange", () => ctx && (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}));
  // Where the page has been played with already, no tap is needed.
  setTimeout(wake, 0);

  const ready = () => ctx?.state === "running" && space.volume > 0;
  const place = (node, pan) => {
    if (!pan || !ctx.createStereoPanner) return node.connect(out);
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(p).connect(out);
  };
  const shape = (seconds, gain, attack, at) => {
    const v = ctx.createGain();
    v.gain.setValueAtTime(0.0001, at);
    v.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + attack);
    v.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    return v;
  };

  return {
    tone({ from, to = from, seconds = 0.2, gain = 0.2, type = "sine", pan = 0, delay = 0, attack = 0.01 }) {
      if (!ready()) return;
      const at = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(from, at);
      o.frequency.exponentialRampToValueAtTime(to, at + seconds);
      const v = shape(seconds, gain, attack, at);
      o.connect(v);
      place(v, pan);
      o.start(at);
      o.stop(at + seconds + 0.05);
    },
    noise({ seconds = 0.3, gain = 0.2, low = 100, high = 4000, pan = 0, delay = 0, attack = 0.01 }) {
      if (!ready()) return;
      const at = ctx.currentTime + delay;
      const s = ctx.createBufferSource();
      s.buffer = hiss;
      s.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = Math.sqrt(low * high);
      band.Q.value = Math.max(0.3, Math.sqrt(low * high) / (high - low));
      const v = shape(seconds, gain, attack, at);
      s.connect(band).connect(v);
      place(v, pan);
      s.start(at, Math.random());
      s.stop(at + seconds + 0.05);
    },
    /** A sound that goes on. It is silent until it is given a `gain`. */
    hold({ from = 100, type = "sine", noise = false }) {
      let v = null;
      let source = null;
      return {
        set({ gain, pitch }) {
          if (!ready()) return;
          if (!v) {
            v = ctx.createGain();
            v.gain.value = 0;
            source = noise ? ctx.createBiquadFilter() : ctx.createOscillator();
            if (noise) {
              source.type = "bandpass";
              source.Q.value = 0.7;
              const s = ctx.createBufferSource();
              s.buffer = hiss;
              s.loop = true;
              s.connect(source);
              s.start();
            } else {
              source.type = type;
              source.start();
            }
            source.frequency.value = from;
            source.connect(v).connect(out);
          }
          if (gain !== undefined) v.gain.setTargetAtTime(gain, ctx.currentTime, 0.08);
          if (pitch !== undefined) source.frequency.setTargetAtTime(pitch, ctx.currentTime, 0.08);
        },
      };
    },
  };
}
