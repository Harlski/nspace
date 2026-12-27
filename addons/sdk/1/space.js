/**
 * Talks to Nimiq Space from inside a game's frame. Guide: docs/addons/making-a-game.md
 *
 *   import { space, grid } from "/addons/sdk/1/space.js";
 *   space.start({ state(s) { ... }, refused(reason) { ... }, close() { ... } });
 */

let port = null;
let handlers = {};
let strings = {};
let nextId = 1;
const waiting = new Map();

export const space = {
  /** "p1" or "p2", or null for somebody who watches. */
  me: null,
  lang: "en",
  /** The newest state, or null before the first one. */
  state: null,

  /** Call once. Every new state arrives in `state`, whole: draw it, and forget the one before. */
  start(h) {
    handlers = h;
    addEventListener("message", (e) => {
      if (port || e.source !== parent || e.data?.type !== "space" || !e.ports[0]) return;
      port = e.ports[0];
      port.onmessage = (m) => receive(m.data);
      port.postMessage({ type: "ready" });
      new ResizeObserver(sendHeight).observe(document.body);
    });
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
    space.lang = document.documentElement.lang = m.lang;
    strings = m.strings;
    for (const [k, v] of Object.entries(m.theme)) document.documentElement.style.setProperty(`--${k}`, v);
  } else if (m.type === "state") {
    space.state = m.state;
    handlers.state?.(m.state);
    sendHeight();
  } else if (m.type === "result") {
    waiting.get(m.id)?.(m.reason);
    waiting.delete(m.id);
  } else if (m.type === "close") {
    port.close();
    port = null;
    handlers.close?.();
  }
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
