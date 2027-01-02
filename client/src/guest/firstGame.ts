/**
 * The first games of somebody who has never been here. One of them goes on behind the card of the front page, with
 * their own face, and Play puts them into it: no room, no banner and no title in between. When it is over, the
 * others are there as pictures, and one press leads out of a picture into its game. They run in this page alone
 * like a game in a post (`docs/games-in-posts.md`), so there is nothing to wait for and nothing is recorded. The
 * Arcade gets ready below them meanwhile. See `docs/guests.md`.
 */
import "../connected/shared.css";
import "../connected/hall.css";
import "../connected/worlds/world.css";
import "./firstGame.css";
import { t } from "@nspace/i18n";
import { button, el } from "../connected/coursesDom.js";
import type { Insets } from "../connected/worlds/stage.js";
import { GAMES } from "../post/games.js";
import { getSoundSettings } from "../sound/settings.js";
import { keepGuestBest } from "./bests.js";
import { besideGames, cornerGame, fetchNextGame, frontGames, nextGames, type StartGame } from "./gameTiles.js";
import type { FirstGameId, Table, TableHost } from "./table.js";

/** Longer between two pictures is a pause, and no part of the game. */
const STEP_MS = 100;
/** As in `firstGame.css`. */
const FADE_MS = 420;
const LOUD = 0.7;
/** What comes next is loaded while they play, but not while the game begins. */
const AHEAD_MS = 4000;

export type FirstGame = {
  /** All the others as pictures, for the front page. `pick`: with this one they want to begin. */
  tiles(pick: StartGame): HTMLElement;
  /** They play, until they have had enough of it. `fades`: they have, and what is below it comes to light. `way`: the one they picked, out of its picture. */
  play(fades: () => void, way?: Parameters<StartGame>): Promise<void>;
  dispose(): void;
};

async function open(id: FirstGameId, host: TableHost, behind: boolean): Promise<Table | null> {
  const table = id === "big-bounce" ? await (await import("./bounceTable.js")).bounceTable(host, behind) : await (await import("./hallTable.js")).hallTable(id, host, behind);
  table?.root.classList.add("first-game");
  return table;
}
const fetchGame = (id: FirstGameId): Promise<unknown> => (id === "big-bounce" ? import("./bounceTable.js") : Promise.all([import("./hallTable.js"), GAMES[id].rules(), GAMES[id].world()]));

/** Null when the first of `ids` cannot be shown here: then the Arcade stays behind the card. */
export async function mountFirstGame(o: { host: HTMLElement; ids: readonly FirstGameId[]; me: string; free: () => Insets }): Promise<FirstGame | null> {
  const [first, ...others] = o.ids;
  if (!first) return null;
  let clock = 0;
  let raf = 0;
  let ahead = 0;
  let over: { fades: () => void; done: () => void } | null = null;
  let sound: { ctx: AudioContext; out: GainNode } | null = null;
  let gone = false;
  let going = false;
  /** What they have not seen yet comes first. */
  const queue = [...others, first];
  const host: TableHost = {
    parent: o.host, me: o.me, free: o.free, sound: () => sound, leave: () => void leave(),
    ended(points, ending) {
      keepGuestBest(at.id, points);
      // All of them are on the screen then.
      beside.hidden = true;
      at.over.show(ending, clock);
      at.over.below(
        queue[0] !== at.id && nextGames(queue.filter((id) => id !== at.id), o.me, (...way) => void go(...way)),
        el("div", "cwx-buttons", button("again", "cw-btn", t("hall.again"), start), button("leave", "cw-btn", t("guest.moreGames"), () => void leave())),
      );
    },
    other: () => (queue[0] === at.id ? null : cornerGame(queue[0]!, o.me, (...way) => void go(...way))),
  };
  const table = await open(first, host, true);
  if (!table) return null;
  let at = table;
  const beside = el("div", "first-beside");
  beside.hidden = true;
  o.host.append(beside);

  /** The browser only allows it after a press, and that was Play. */
  function listen(): void {
    const { music, effects } = getSoundSettings();
    if (!music.on && !effects.on) return;
    try {
      const ctx = new AudioContext();
      const out = ctx.createGain();
      out.gain.value = LOUD;
      out.connect(ctx.destination);
      sound = { ctx, out };
    } catch {
      /* Then it is played without sound. */
    }
  }
  function start(): void {
    at.start();
    beside.replaceChildren(...besideGames(queue.filter((id) => id !== at.id), o.me, (...way) => void go(...way)));
    beside.hidden = false;
    clearTimeout(ahead);
    ahead = window.setTimeout(() => {
      fetchNextGame(queue[0]!);
      void fetchGame(queue[0]!).catch(() => {});
    }, AHEAD_MS);
  }
  /** Out of its picture, which grows over the window, into another game. */
  async function go(id: FirstGameId, from: HTMLElement): Promise<void> {
    if (going) return;
    going = true;
    const old = at;
    old.root.inert = true;
    const tile = from.parentElement!;
    tile.classList.add("is-next");
    const r = from.getBoundingClientRect();
    const made = await open(id, host, false).catch(() => null);
    going = false;
    if (!over || gone) return made?.dispose();
    if (!made) {
      // No connection: the one they have still goes.
      old.root.inert = false;
      return tile.remove();
    }
    at = made;
    for (const [side, px] of Object.entries({ top: r.top, right: innerWidth - r.right, bottom: innerHeight - r.bottom, left: r.left })) at.root.style.setProperty(`--${side}`, `${Math.max(0, px)}px`);
    at.root.classList.add("is-out-of");
    queue.push(...queue.splice(queue.indexOf(id), 1));
    start();
    setTimeout(() => old.dispose(), FADE_MS * 3);
  }
  async function leave(): Promise<void> {
    if (!over) return;
    const { fades, done } = over;
    over = null;
    fades();
    beside.remove();
    at.root.classList.add("is-gone");
    await new Promise((r) => setTimeout(r, FADE_MS));
    dispose();
    done();
  }
  function dispose(): void {
    gone = true;
    cancelAnimationFrame(raf);
    clearTimeout(ahead);
    beside.remove();
    at.dispose();
    void sound?.ctx.close().catch(() => {});
    sound = null;
  }

  let last = performance.now();
  const frame = (now: number): void => {
    raf = requestAnimationFrame(frame);
    clock += Math.min(STEP_MS, Math.max(0, now - last));
    last = now;
    if (at.frame(clock)) at.root.classList.add("is-on");
  };
  raf = requestAnimationFrame(frame);

  return {
    tiles: (pick) => frontGames(others, o.me, pick),
    play: (fades, way) => new Promise((done) => {
      over = { fades, done };
      listen();
      if (way && way[0] !== first) return void go(...way);
      start();
    }),
    dispose,
  };
}
