/**
 * What is on screen once a run is over. Alone, the fall goes on: out of the room, through the sky and
 * onto a cloud. With others, a tower grows out of the clouds under everybody, one tile for each step
 * they got past, so the picture is the list of results. The same for every game (`HallResults`).
 */
import { t as say } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { el, redraw, type Child } from "./coursesDom.js";
import {
  chance, cloud, confetti, crown, dizzy, easeBoth, easeIn, easeOut, face, farClouds, mix, part, rays, rush, shorten, sky, spring, tile, type Paint2d,
} from "./hallOverDraw.js";
import { AGAIN_PATH, GoneSince } from "./hallAgain.js";
import { Climb } from "./hallClimb.js";
import type { HallAfter, HallClimb, HallCue, HallGameId, HallResultRow, HallRun } from "./hallTypes.js";

export type Ending = {
  together: boolean;
  rows: readonly HallResultRow[];
  /** A color for every step. */
  trail: readonly number[];
  /** Too few were left, so it does not count. */
  dropped: boolean;
  record: boolean;
  /** Up on the board, to be seen. */
  climb?: HallClimb;
  /** 1: their own best, or won against others. 2: the first place on the board. */
  honour: 0 | 1 | 2;
  /** Large. A number is counted up to. */
  title: string | number;
  /** What the number counts, when it is not points. */
  unit?: string;
  facts: readonly string[];
  /** All of it in words, for whoever does not see it. */
  said: string;
};

/** What shows the end of a run: this one, or the world of a game (`worlds/shell.ts`). */
export interface EndScreen {
  readonly open: boolean;
  /** What is in the picture now, for a copy of it. */
  readonly picture: HTMLCanvasElement | null;
  /** They fell, and the server is about to say how it went. */
  begin(now: number): void;
  show(ending: Ending, now: number): void;
  /** The buttons, and what stands above them. */
  below(...children: Child[]): void;
  /** With others: who wants to play again, and who has gone. */
  after(is: HallAfter | undefined, now: number): void;
  /** They want to go again, and the server has yet to say so. */
  push(now: number): void;
  /** `up`: to the next run. */
  leave(up: boolean, now: number): void;
}

/** A place says something once there are a few to be ahead of. */
const RANKED_FROM = 10;
export const placeText = (s: { place: number; of: number }): string => (s.of < RANKED_FROM ? "" : say("hall.place", { place: s.place, of: s.of }));

/** How far they got, where the points do not say it. The Long Run counts the islands behind them. */
const REACHED: Partial<Record<HallGameId, string>> = {
  "color-call": "hall.round", crossfire: "hall.stage.wave", slide: "hall.stage.room", vault: "hall.stage.room",
  "hidden-path": "hall.stage.crossing", "paint-rush": "hall.stage.floor", "blend-in": "hall.stage.square", overboard: "hall.stage.wave",
};

/** What the results of a run say, to the player who is `me` in it, or to somebody who only watches. */
export function endingOf({ game, mode, results, rules }: HallRun): Ending {
  const { rows, trail, dropped, record, standing, climb } = results ?? { rows: [], trail: [], dropped: false, record: false, standing: null, climb: undefined };
  const mine = rows.find((r) => r.me);
  const together = mode === "together";
  const winners = rows.filter((r) => r.place === 1 && r.points > 0);
  const title = dropped ? (results?.with?.length === 1 ? say("hall.here.left", { name: results.with[0]!.name }) : say("hall.over.dropped"))
    : !together ? (mine?.points || say("hall.over.none"))
    // Nobody has done anything, so nobody has won.
    : !winners.length ? say("hall.over.none")
    : !mine ? say("hall.won", { name: winners.slice(0, 3).map((r) => r.name).join(", ") })
    // Whoever shares the first place has not beaten everybody.
    : mine.place === 1 ? say(winners.length > 1 ? "hall.over.tie" : "hall.over.won") : say("hall.over.place", { n: mine.place });
  const rooms = !together && mine?.moves !== undefined ? mine.points : 0;
  const first = climb?.rows.some((r) => r.me && r.place === 1) ?? false;
  const facts = [
    dropped ? say("hall.over.droppedAbout") : !!rules && say("hall.rules.forFun"),
    first ? say(mode === "daily" ? "hall.over.firstToday" : "hall.over.first") : record && say("hall.over.record"),
    standing && (together ? mine?.place === 1 && say("hall.wins", { n: standing.points }) : !record && mode === "alone" && say("hall.yourBest", { points: standing.points.toLocaleString() })),
    // The rows of the board say it better.
    standing && !together && !climb && placeText(standing),
    !!rooms && say("hall.moves", { n: mine!.moves! }),
    !together && !!mine && mine.moves === undefined && !!REACHED[game] && say(REACHED[game], { n: mine.steps + 1 }),
    !together && !!mine?.steps && game === "long-run" && say("hall.over.islands", { n: mine.steps }),
    !together && !!mine?.steps && game === "skid" && say("hall.stage.stars", { n: mine.steps }),
  ].filter((f): f is string => !!f);
  const list = together ? rows.map((r) => `${r.place}. ${r.name}, ${say("hall.points", { points: r.points })}`) : [];
  const said = [typeof title === "number" ? (rooms ? say("hall.rooms", { n: rooms }) : say("hall.points", { points: title })) : title, ...facts, ...(climb && !first && standing ? [say("hall.over.place", { n: standing.place })] : []), ...list].map((s) => (/[.!?！。]$/.test(s) ? s : `${s}.`)).join(" ");
  const honour = first ? 2 : record || (together && !dropped && !!mine && winners.includes(mine)) ? 1 : 0;
  return { together, rows, trail, dropped, record, ...(climb ? { climb } : {}), honour, title, ...(rooms ? { unit: say("hall.unit.rooms", { n: rooms }) } : {}), facts, said };
}

type Box = { x: number; y: number; w: number; h: number };
type Stage = { g: Paint2d; w: number; h: number; box: Box; font: string };

/** Round and round while they fall. They land the right way up, so only at these times. */
const TURN = 0.009;
const FIRST_LANDING = 1250;
const NEXT_LANDING = (2 * Math.PI) / TURN;
/** The cloud has to come into the picture before that. */
const LANDING_AHEAD = 450;
const BONK = 950;
/** The cloud gives way under a push. If nothing comes of it, it comes back up. */
const PUSH_MS = 1600;
const UP_MS = 560;
const FADE_MS = 200;
/** Until the towers start, and how long they all take at most. */
const TOWERS_AT = 550;
const STEP_MS = 230;
const TOWERS_MS = 2800;
/** From here on it only sways, and half of the pictures are enough. */
const CALM_MS = 6000;
const PLAIN = 0x55638f;
/** With less motion there is only the last picture. */
const STILL = 1e6;
const NEVER = -1e9;

export class HallOver implements EndScreen {
  readonly root: HTMLElement;
  private readonly canvas = document.createElement("canvas");
  private readonly head: HTMLElement;
  private readonly title = el("strong");
  private readonly facts = el("p", "cwx-facts");
  private readonly said = el("p", "cwx-over__said");
  private readonly foot = el("div", "cwx-over__foot");
  private readonly climb = new Climb((n) => this.hear("step", `climb${n}`));
  private readonly faces = new Map<string, HTMLImageElement | null>();
  private readonly sizes: ResizeObserver | null;
  private ending: Ending | null = null;
  private startedAt = 0;
  /** When the result came, and when they land with it, both from the start. */
  private cameAt = Infinity;
  private landAt = Infinity;
  private pushedAt = NEVER;
  private again: readonly string[] = [];
  private readonly since = new GoneSince();
  /** When each of them said so. */
  private readonly wanted = new Map<string, number>();
  private gone: { at: number; up: boolean } | null = null;
  private asked = 0;
  private drawnAt = 0;
  private heard = new Set<string>();
  private stage: { w: number; h: number; box: Box; font: string } | null = null;

  /** `clock`: for session replay, where time can stand still. Then nothing moves but by `draw`. */
  constructor(parent: HTMLElement, private readonly me: () => string, private readonly cue: (what: HallCue) => void, private readonly clock?: () => number) {
    this.canvas.setAttribute("aria-hidden", "true");
    this.title.setAttribute("aria-hidden", "true");
    this.facts.setAttribute("aria-hidden", "true");
    this.head = el("div", "cwx-over__head", this.title, this.facts, this.climb.root, this.said);
    this.said.setAttribute("role", "status");
    this.root = el("section", "cwx-over", this.canvas, this.head, this.foot);
    this.root.hidden = true;
    parent.append(this.root);
    this.sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      this.stage = null;
      this.play();
    });
    for (const box of [this.root, this.head, this.foot]) this.sizes?.observe(box);
  }

  get open(): boolean {
    return !this.root.hidden && !this.gone;
  }

  get picture(): HTMLCanvasElement | null {
    return this.open ? this.canvas : null;
  }

  begin(now: number): void {
    this.start(now);
    this.head.classList.remove("is-on");
  }

  show(ending: Ending, now: number): void {
    if (!this.open || this.ending) this.start(now);
    this.ending = ending;
    this.cameAt = now - this.startedAt;
    this.landAt = FIRST_LANDING;
    while (this.landAt < this.cameAt + LANDING_AHEAD) this.landAt += NEXT_LANDING;
    for (const r of ending.rows) this.load(r.address);
    this.root.dataset.how = ending.together && !ending.dropped ? "towers" : "landing";
    this.title.textContent = typeof ending.title === "number" ? ending.title.toLocaleString() : ending.title;
    this.title.classList.toggle("is-best", ending.honour > 0);
    this.facts.classList.toggle("is-best", ending.honour > 0);
    this.climb.set(ending.climb);
    this.facts.replaceChildren(...ending.facts.map((f) => el("span", "", f)));
    this.facts.hidden = !ending.facts.length;
    this.said.textContent = ending.said;
    this.stage = null;
    this.play();
  }

  below(...children: Child[]): void {
    redraw(this.foot, ...children);
  }

  after(is: HallAfter | undefined, now: number): void {
    this.again = is?.again ?? [];
    for (const a of [...this.wanted.keys()]) if (!this.again.includes(a)) this.wanted.delete(a);
    for (const a of this.again) if (!this.wanted.has(a)) this.wanted.set(a, now);
    this.since.set(is?.gone ?? [], now);
    this.play();
  }

  /** Again: the cloud gives way, and throws them up as soon as the server says so. */
  push(now: number): void {
    this.pushedAt = now;
  }

  /** `up`: back up to the floor, where the next run waits. */
  leave(up: boolean, now: number): void {
    if (this.root.hidden || this.gone) return;
    this.gone = { at: now, up: up && !this.still };
    this.root.classList.add("is-gone");
    if (this.still) this.hide();
    else this.play();
  }

  /** The picture as it is now, for whoever has a clock of their own. */
  draw(): void {
    if (!this.root.hidden) this.frame();
  }

  /** The same picture in a video, without the words. */
  drawInto(g: Paint2d, w: number, h: number): void {
    if (this.root.hidden) return;
    g.save();
    g.globalAlpha = Number(this.root.style.opacity || 1);
    g.drawImage(this.canvas, 0, 0, w, h);
    g.restore();
  }

  /** At once, as if it had never been there. */
  reset(): void {
    this.hide();
  }

  dispose(): void {
    this.hide();
    this.sizes?.disconnect();
    this.root.remove();
  }

  private start(now: number): void {
    this.hide();
    this.startedAt = now;
    this.load(this.me());
    this.root.classList.remove("is-gone");
    this.root.hidden = false;
    this.play();
  }

  private hide(): void {
    cancelAnimationFrame(this.asked);
    this.asked = 0;
    this.root.hidden = true;
    this.root.style.opacity = "";
    this.head.classList.remove("is-on");
    this.foot.replaceChildren();
    this.ending = this.gone = this.stage = null;
    this.climb.set(undefined);
    this.cameAt = this.landAt = Infinity;
    this.pushedAt = NEVER;
    this.after(undefined, 0);
    this.heard.clear();
  }

  private get still(): boolean {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  private load(address: string): void {
    if (!address || this.faces.has(address)) return;
    // Nobody meets this many people in one go.
    if (this.faces.size > 60) this.faces.clear();
    this.faces.set(address, null);
    void identiconDataUrl(address).then((url) => {
      if (!url) return;
      const picture = new Image();
      picture.onload = () => {
        this.faces.set(address, picture);
        this.play();
      };
      picture.src = url;
    }, () => {});
  }

  /** Once for each run. */
  private hear(what: HallCue, key: string): void {
    if (this.heard.has(key)) return;
    this.heard.add(key);
    this.cue(what);
  }

  private play(): void {
    if (!this.root.hidden && !this.clock) this.asked ||= requestAnimationFrame(this.frame);
  }

  private readonly frame = (): void => {
    this.asked = 0;
    if (this.root.hidden) return;
    const now = this.clock?.() ?? performance.now();
    const { still, gone, ending } = this;
    if (gone && now - gone.at > (gone.up ? UP_MS : FADE_MS)) return this.hide();
    const t = still ? STILL : now - this.startedAt;
    const settled = ending ? (ending.together ? this.done(ending) : this.landAt + 350) : Infinity;
    if (!still) this.play();
    if (!still && !this.clock && t > settled + CALM_MS && !gone && now - this.pushedAt > PUSH_MS && now - this.drawnAt < 28) return;
    this.drawnAt = now;
    this.head.classList.toggle("is-on", t >= settled);
    if (typeof ending?.title === "number") this.title.textContent = Math.round(ending.title * easeOut(part(t, settled, settled + 900))).toLocaleString();
    // When the number is there. The crown comes with the first place.
    const crowned = settled + 900 + this.climb.ms;
    this.climb.frame(t - settled - 900);
    if (ending?.honour === 2 && t >= crowned) this.hear("won", "first");
    const fade = gone && !gone.up ? 1 - part(now - gone.at, 0, FADE_MS) : gone ? 1 - part(now - gone.at, UP_MS * 0.55, UP_MS) : part(t, 0, ending?.together ? 260 : 180);
    this.root.style.opacity = String(fade);
    const stage = this.measure();
    if (!stage) return;
    if (ending?.together && !ending.dropped) this.towers(stage, ending, t, now, !still);
    else this.landing(stage, ending, t, now, !still);
  };

  /** The canvas, and the part of it that nothing else covers. */
  private measure(): Stage | null {
    if (!this.stage) {
      const { offsetWidth } = this.root;
      if (!offsetWidth) return null;
      // The page may show all of it smaller than it is.
      const k = offsetWidth / this.root.getBoundingClientRect().width;
      const boxOf = (e: HTMLElement): DOMRect => {
        const r = e.getBoundingClientRect();
        return new DOMRect(r.x * k, r.y * k, r.width * k, r.height * k);
      };
      const all = boxOf(this.root);
      const [head, foot] = [boxOf(this.head), boxOf(this.foot)];
      // On a phone held sideways both are at the left, one above the other.
      const beside = foot.left < all.left + all.width * 0.2 && foot.width < all.width * 0.5 && all.width > all.height;
      const x = beside ? Math.max(head.right, foot.right) - all.left + 8 : 8;
      const y = (beside ? head.top : head.bottom) - all.top;
      const bottom = (beside ? foot.bottom : foot.top) - all.top;
      this.stage = { w: all.width, h: all.height, box: { x, y, w: all.width - 8 - x, h: Math.max(60, bottom - y - (beside ? 0 : 12)) }, font: getComputedStyle(this.root).fontFamily };
    }
    const { w, h } = this.stage;
    // A video has two dots for each pixel, whatever the screen has.
    const dpr = this.clock ? 2 : Math.min(2, window.devicePixelRatio || 1);
    const [cw, ch] = [Math.round(w * dpr), Math.round(h * dpr)];
    if (this.canvas.width !== cw || this.canvas.height !== ch) [this.canvas.width, this.canvas.height] = [cw, ch];
    const g = this.canvas.getContext("2d");
    if (!g) return null;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    return { ...this.stage, g };
  }

  /* ---------------- alone: onto a cloud ---------------- */

  private landing({ g, w, h, box }: Stage, ending: Ending | null, t: number, now: number, moves: boolean): void {
    const mine = ending?.rows.find((r) => r.me);
    // Whoever did not fall comes down on their tile.
    const rides = !!ending && (mine?.tile ?? null) === null;
    const land = Math.min(this.landAt, STILL / 2);
    const since = t - land;
    const up = this.gone?.up ? easeIn(part(now - this.gone.at, 0, UP_MS - 60)) * h * 1.2 : 0;
    const pushed = now - this.pushedAt;
    const give = this.gone?.up ? 0.8 * (1 - part(now - this.gone.at, 0, 120)) : pushed < PUSH_MS ? 0.8 * easeOut(part(pushed, 0, 140)) : Math.max(0, spring(pushed - PUSH_MS + 100, 6, 16));

    const sunk = since < 0 ? t * 1.15 : land * 1.15 + easeOut(part(since, 0, 260)) * 18;
    const arrives = ending ? easeOut(part(t, this.cameAt, land + 250)) : 0;
    sky(g, w, h, t, easeBoth(part(t, 0, 1100)), sunk, up);
    farClouds(g, w, h, moves ? t : 0, (1 - arrives) * h * 0.7 + up * 0.35, arrives);
    rush(g, w, h, t, sunk, 1 - part(t, land - 500, land - 60));

    const d = Math.min(Math.max(124, h * 0.17), Math.max(52, Math.min(box.w * 0.4, box.h * 0.3)));
    const x = box.x + box.w / 2;
    const rest = box.y + box.h * 0.5 + d * 0.12;
    const sways = moves ? Math.sin(t / 900) * 3 : 0;
    // How far the cloud still has to come up to them.
    const below = Math.max(0, -since) * 1.15;
    const dent = Math.max(0, spring(since, 4.2, 15)) * 0.55;
    const down = (dent * 0.5 + give * 0.35) * d * 0.5;
    if (ending) cloud(g, x, rest + below + sways + d * 0.38 + down + up * 0.4, d * 0.8, "#fff", "#c5a0ff", dent * 0.45 + give * 0.4);

    const held = h * 0.34;
    const enters = mix(-d, held, easeOut(part(t, 0, 380)));
    const falls = rides ? easeBoth(part(t, 0, land)) : easeIn(part(t, land - 1200, land));
    let y = mix(enters, rest, falls);
    let turn = rides ? Math.sin(t / 240) * 0.09 * (1 - part(t, land - 200, land + 100)) : since < 0 ? (t - FIRST_LANDING) * TURN : 0;
    let flat = 0;
    if (since > 0) {
      y += sways + down - spring(since, 4.2, 15) * d * 0.12;
      turn += spring(since, 2.6, 9) * 0.16;
      flat = spring(since, 6, 19) * 0.3;
      this.hear("land", "land");
    }
    y -= up * 1.1;
    const hit = since - BONK;
    const knocked = rides ? 0 : Math.max(0, spring(hit, 7, 20));
    if (hit > 0 && !rides) this.hear(ending?.record ? "won" : "step", "bonk");
    if (rides) tile(g, x, y + d * 0.42, d * 1.05, PLAIN);
    const stars = !ending || rides || ending.record || this.gone ? 0 : part(since, 250, 600);
    dizzy(g, x, y, d, moves ? t : 0, true, stars);
    face(g, this.faces.get(mine?.address ?? this.me()), x, y + knocked * 5, d, { turn, wide: (1 + flat) * (1 + knocked * 0.1), high: (1 - flat) * (1 - knocked * 0.16) });
    dizzy(g, x, y, d, moves ? t : 0, false, stars);
    const drop = part(hit, -480, 0);
    if (ending && !rides && drop > 0) {
      const high = (1 - drop * drop) * h * 0.62;
      if (ending.record) crown(g, x + d * 0.02, y - d * 0.52 - high + knocked * 4, d * 0.2, 0.1 + (1 - drop) * 2);
      // The tile they stood on comes last, and stays on the head.
      else tile(g, x, y - d * 0.47 - high + knocked * 5, d * 0.56, mine!.tile!, 0.16, (1 - drop) * 3 + (drop === 1 ? -0.13 + (moves ? Math.sin(t / 380) * 0.035 : 0) : 0));
    }
    // What the landing stirs up.
    const puff = part(since, 0, 600);
    if (puff > 0 && puff < 1) {
      g.save();
      g.globalAlpha = (1 - puff) * 0.8;
      g.fillStyle = "#fff";
      for (let i = 0; i < 12; i++) {
        const a = Math.PI + (i * Math.PI) / 11;
        const far = easeOut(puff);
        g.beginPath();
        g.arc(x + Math.cos(a) * d * (0.6 + far * 0.8), rest + d * 0.3 + Math.sin(a) * d * far * 0.5, d * 0.09 * (1 - far * 0.5), 0, 2 * Math.PI);
        g.fill();
      }
      g.restore();
    }
    if (moves && ending?.record) confetti(g, w, h, hit);
  }

  /* ---------------- with others: towers out of the clouds ---------------- */

  private stepMs(e: Ending): number {
    return Math.min(STEP_MS, TOWERS_MS / Math.max(1, e.trail.length));
  }
  /** Everybody is as high as they got. */
  private done(e: Ending): number {
    return e.dropped ? this.landAt + 350 : TOWERS_AT + e.trail.length * this.stepMs(e) + 150;
  }

  private towers({ g, w, h, box, font }: Stage, e: Ending, t: number, now: number, moves: boolean): void {
    const each = this.stepMs(e);
    const done = this.done(e);
    // The best one in the middle, the others in turn to the left and to the right.
    const row: HallResultRow[] = [];
    [...e.rows].sort((a, b) => a.place - b.place).forEach((r, i) => (i & 1 ? row.unshift(r) : row.push(r)));
    const gap = Math.min(box.w / Math.max(1, row.length), Math.max(112, h * 0.15));
    const wide = Math.min(gap / 1.16, box.h * 0.36);
    const d = wide * 0.88;
    // Where names have no room beside each other, every other one is a line lower.
    const small = gap < 64;
    const [nameSize, pointSize] = small ? [11.5, 13] : [14, 16];
    const label = nameSize * (small ? 2 : 1) + pointSize + (small ? 18 : 12);
    const rises = (1 - easeOut(part(t, 0, 520))) * h * 0.7;
    const base = box.y + box.h - label - wide * 0.24 + rises;
    const step = Math.min(wide * 0.36, Math.max(2, (base - rises - box.y - d * 1.45) / Math.max(1, e.trail.length)));
    const at = (i: number): number => box.x + box.w / 2 + (i - (row.length - 1) / 2) * gap;
    const top = (steps: number): number => base - steps * step;

    sky(g, w, h, moves ? t : 0, 1, 0, 0);
    farClouds(g, w, h, moves ? t : 0, rises * 0.6, 1);
    row.forEach((r, i) => {
      if (r.place === 1) rays(g, at(i), top(r.steps) - d * 0.4, Math.min(h * 0.5, d * 3.4), t, part(t, done, done + 500));
    });
    // Behind the towers it is clouds all the way.
    const bank = Math.max(gap * 0.8, 46);
    for (let i = -1; i <= Math.ceil(w / bank) + 1; i++) cloud(g, i * bank, base + bank * 0.92 + chance(i + 5) * 10, bank * (0.8 + chance(i + 9) * 0.25), "#efe3ff", "#c39cf5");

    row.forEach((r, i) => {
      const x = at(i);
      let high = 0;
      for (let k = 0; k < r.steps; k++) {
        const p = part(t, TOWERS_AT + k * each, TOWERS_AT + k * each + Math.min(190, each));
        if (p <= 0) break;
        g.globalAlpha = Math.min(1, p * 3);
        tile(g, x, top(k + 1) - (1 - p * p) * 70 + (p === 1 ? Math.max(0, spring(t - TOWERS_AT - k * each - 190, 9, 26)) * 2 : 0), wide, e.trail[k] ?? PLAIN, step / wide);
        g.globalAlpha = 1;
        if (p === 1) high = k + 1;
        this.hear("step", `step${k}`);
      }
      // Up with every tile, and dizzy where it ends.
      const ends = TOWERS_AT + r.steps * each;
      const climbs = t > TOWERS_AT && t < ends;
      const hop = climbs ? Math.sin(part((t - TOWERS_AT) % each, 0, Math.min(190, each)) * Math.PI) * step * 1.5
        : r.place === 1 && t > done && moves ? Math.abs(Math.sin((t - done) / 260)) * wide * 0.2 : 0;
      const fell = r.place > 1 && !r.left;
      const sinks = fell ? Math.max(0, spring(t - ends - 120, 6, 18)) : 0;
      const y = top(high) - d * 0.38 - hop + sinks * 6;
      const stars = fell && moves ? part(t, ends + 100, ends + 300) * (1 - part(t, done + 2200, done + 2700)) : 0;
      const there = (r.left ? 0.5 : 1) * (1 - (moves ? this.since.part(r.address, now) : Number(this.since.part(r.address, now) > 0)));
      g.globalAlpha = there;
      dizzy(g, x, y, d, t, true, stars);
      face(g, this.faces.get(r.address), x, y, d, { turn: fell && moves ? Math.sin((t + i * 200) / 700) * 0.05 : 0, high: 1 - sinks * 0.3 });
      dizzy(g, x, y, d, t, false, stars);
      g.globalAlpha = 1;
      const crowned = r.place === 1 && r.points ? part(t, done, done + 380) : 0;
      g.globalAlpha = Math.max(there, 0.35);
      if (crowned) crown(g, x, y - d * 0.55 * Math.min(1, 0.2 + there) - (1 - crowned * crowned) * 90, d * 0.21, (1 - crowned) * 2);
      g.globalAlpha = 1;
      const wants = this.wanted.get(r.address);
      if (wants !== undefined && t > done) this.calls(g, x, y - d * (r.place === 1 ? 1.02 : 0.78), d * 0.25 * (moves ? easeOut(part(now, wants, wants + 220)) : 1), moves ? now / 1600 : 0);
    });

    // These hide where the towers come out, and carry the names.
    const front = Math.max(gap * 0.56, label * 0.8);
    row.forEach((_, i) => cloud(g, at(i), base + front * 0.86, front, "#fff", "#e0cfff"));
    row.forEach((r, i) => {
      const x = at(i);
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      const first = base + wide * 0.24;
      const line = first + nameSize + (small ? pointSize + 5 + (i & 1) * (nameSize + 6) : 0);
      g.font = `${r.me ? 800 : 700} ${nameSize}px ${font}`;
      const atEdge = i === 0 || i === row.length - 1;
      const pad = r.me ? 7 : 3;
      const name = shorten(g, r.name, gap * (!small ? 1 : atEdge ? 1.5 : 2) - pad * 2);
      const half = g.measureText(name).width / 2 + pad;
      // The first and the last one move in as far as they have to.
      const mid = small ? Math.max(at(-0.5) + half, Math.min(at(row.length - 0.5) - half, x)) : x;
      if (r.me && name) {
        g.fillStyle = "#4a2a94";
        g.beginPath();
        g.roundRect(mid - half, line - nameSize - 1, half * 2, nameSize + 6, 7);
        g.fill();
      }
      g.fillStyle = r.me ? "#ffd367" : "#5a4a86";
      const away = this.since.part(r.address, now) > 0;
      g.globalAlpha = away ? 0.5 : 1;
      g.fillText(name, mid, line);
      g.globalAlpha = part(t, TOWERS_AT + r.steps * each, TOWERS_AT + r.steps * each + 300);
      g.font = `800 ${pointSize}px ${font}`;
      g.fillStyle = "#2b1a5c";
      g.fillText(r.left || away ? shorten(g, say("hall.over.left"), gap - 2) : r.points.toLocaleString(), x, small ? first + pointSize : line + pointSize + 4);
      g.globalAlpha = 1;
    });
    if (!e.rows.some((r) => r.me && r.place === 1 && r.points)) return;
    if (t > done) this.hear("won", "won");
    if (moves) confetti(g, w, h, t - done);
  }

  /** Somebody wants to play again, and it goes round over their head. */
  private calls(g: Paint2d, x: number, y: number, r: number, turn: number): void {
    if (r < 1) return;
    g.save();
    g.translate(x, y);
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(0, 0, r, 0, 2 * Math.PI);
    g.moveTo(-r * 0.35, r * 0.85);
    g.lineTo(0, r * 1.45);
    g.lineTo(r * 0.35, r * 0.85);
    g.fill();
    g.rotate(turn);
    g.scale(r / 14.5, r / 14.5);
    g.translate(-12, -12);
    g.strokeStyle = "#4a2a94";
    g.lineWidth = 3;
    g.lineCap = g.lineJoin = "round";
    g.stroke(new Path2D(AGAIN_PATH));
    g.restore();
  }
}
