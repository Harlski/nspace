import { t as say } from "@nspace/i18n";
import type { Game } from "../../game/Game.js";
import type { StageView } from "../../game/stageView.js";
import { el } from "../../connected/coursesDom.js";
import { GAMES } from "../../connected/hallGames.js";
import { HallOver, endingOf, type EndScreen } from "../../connected/hallOver.js";
import type { HallCue, HallGameUi, HallRun, HallSound } from "../../connected/hallTypes.js";
import { Ear } from "../../connected/worlds/ear.js";
import type { WorldShell } from "../../connected/worlds/shell.js";
import "../../connected/shared.css";
import "../../connected/courses.css";
import "../../connected/hall.css";
import "../../gameFonts.css";
import { paintDom } from "../clip/paintDom.js";
import { PageClock } from "../pageClock.js";
import { keyOf } from "../people.js";
import type { Scene } from "../scenes.js";
import { lastAt } from "../timeline.js";
import { HallBar } from "./hallBar.js";
import { HallRain } from "./hallRain.js";
import { hallStates, ownOf, toldOf, type HallStates } from "./hallStates.js";
import type { Eye, RoomPart } from "./part.js";

/** What they could do at the end (`renderResults` in `connected/hall.ts`). Here it is only part of the picture. */
function buttons({ watching, mode }: HallRun): HTMLElement {
  const last = watching ? [] : [el("span", "cw-btn", say("hall.menu")), el("span", "cw-btn cw-btn--primary", say(mode === "daily" ? "hall.over.alone" : "hall.again"))];
  return el("div", "cwx-buttons", el("span", `cw-btn${watching ? " cw-btn--primary" : ""}`, say(watching ? "hall.back" : "hall.leave")), ...last);
}

/** Further than this from one picture to the next is a jump. */
const JUMP_MS = 1500;
/** On the way to a moment, what may still move there is worked out in small steps. */
const NEAR_MS = 2500;
const NEAR_STEP_MS = 50;
/** What has only just begun is where it is to the last pixel. */
const LAST_MS = 1200;
const LAST_STEP_MS = 16;
const OVER_STEP_MS = 100;
/** Before that no step is longer than a picture may take in the game, so what adds up over time comes to the same. */
const FAR_STEP_MS = 100;
/** The way through a long run gets no more steps than this, and longer ones instead. */
const MOST_STEPS = 2500;
/** The count-in is only told to a timer now and then: it goes by itself. */
const COUNT_KEY = "replay";
/** The way to a moment may take so long in one picture. The rest of it comes with the next ones. */
const BUDGET_MS = 60;
const none = hallStates([]);

/**
 * A game in the Experience Hall, drawn by the game itself from what its players were told. It is worked through
 * from its beginning, also for a moment in the middle, so what is on screen is what was on theirs. Whoever is
 * watched pushes off when they did, and not a moment later like the others.
 */
export class HallPart implements RoomPart {
  private lines: HallStates = none;
  /** The last state that is in the picture. */
  private done = -1;
  private now: { run: HallRun; at: number } | null = null;
  private ui: { of: HallRun["game"]; is: HallGameUi } | null = null;
  private subject = "";
  /** Without anybody whose eyes it is seen with: from where this player stands, as those who watched saw it. */
  private follows = "";
  /** Ends of games that they had seen before this one: the later ones are shorter. */
  private seen = 0;
  private t = -Infinity;
  private drawnAt = -Infinity;
  /** The run that cannot be drawn. */
  private broken: number | null = null;
  /** When the first state of the run was said. */
  private began = 0;
  /** The picture is that of the moment that was asked for. */
  ready = true;
  private readonly clock = new PageClock();
  private readonly over: HallOver;
  private readonly bar: HallBar;
  private readonly rain: HallRain;

  /** Null: without a sound, as in session replay. */
  private readonly ear: Ear | null;
  private going = false;
  private pace = 1;
  /** The picture is on its way to another moment, and what happened until then is not heard. */
  private onWay = true;

  /**
   * `floor`: draws a game that is played in a room where there is no such room (`connected/hallReplay.ts`).
   * `sound`: it is heard as whoever is watched heard it.
   */
  constructor(private readonly game: Game | null, private readonly host: HTMLElement, private readonly floor?: (ear: Ear | null) => HallGameUi, private readonly sound?: HallSound) {
    this.ear = sound ? new Ear(() => sound.desk()) : null;
    this.over = new HallOver(host, () => this.now?.run.players.find((p) => p.me)?.address ?? "", (what) => this.cue(what), () => this.t);
    this.bar = new HallBar(host, (level) => this.cue(level === 2 ? "won" : "step"));
    this.rain = new HallRain(host, this.clock);
  }

  /** It goes on, `pace` times as fast as it was, or stands still. */
  hears(plays: boolean, pace: number): void {
    this.going = plays;
    this.pace = pace;
    this.listens();
  }
  /** The next picture is that of another moment. */
  skips(): void {
    this.onWay = true;
    this.ear?.cut();
    this.listens();
  }
  private get heard(): boolean {
    return this.going && !this.onWay;
  }
  private listens(): void {
    this.ear?.hears(this.heard, this.pace);
    if (!this.heard) this.sound?.countIn(COUNT_KEY, null);
  }
  private cue(what: HallCue): void {
    if (this.heard) this.sound?.cue(what);
  }
  /** Alone nobody waits for anybody, and nothing counts down. */
  private countsIn(t: number): void {
    const { now } = this;
    if (this.sound && this.heard && now?.run.phase === "ready" && now.run.mode === "together") this.sound.countIn(COUNT_KEY, (now.run.leftMs - (t - now.at)) / this.pace);
  }

  clear(scene: Pick<Scene, "shown">): void {
    const lines = hallStates(scene.shown);
    if (lines === this.lines) return;
    this.lines = lines;
    this.broken = null;
    // One stretch of a recording ends in the middle of a game, and the next begins there.
    const same = lastAt(lines.states, this.t, (s) => s.at);
    this.done = this.now && lines.states[same]?.run.id === this.now.run.id ? same : -1;
    this.rain.clear();
  }

  take(): void {}

  draw(t: number, eye: Eye): void {
    const run = this.lines.states[lastAt(this.lines.states, t, (s) => s.at)]?.run.id;
    if (this.broken !== null && this.broken === run) return;
    this.broken = null;
    try {
      this.drawn(t, eye);
    } catch (error) {
      // What the server says of a game changes with it, and a recording can be 90 days old.
      console.error("[replay] a game of the hall cannot be drawn", error);
      this.broken = run ?? null;
      this.ready = true;
      const { ui } = this;
      this.now = this.ui = null;
      this.done = -1;
      this.over.reset();
      this.bar.clear();
      this.rain.clear();
      ui?.is.dispose();
    }
  }

  private drawn(t: number, eye: Eye): void {
    const { states } = this.lines;
    const floor = lastAt(states, t, (s) => s.at);
    this.ready = true;
    if (floor < 0) return this.wipe();
    const subject = keyOf(eye.subject || eye.follows || "");
    const i = this.lines.onScreen(floor, t, subject);
    const first = this.lines.firstOf(i);
    // What went on while they still looked at the end of a game is worked through from its beginning, too.
    const missed = this.done < i && (states[this.done + 1]?.at ?? 0) < this.t;
    const goesOn = this.now && this.done <= i && !missed && t >= this.t && subject === this.subject && (first <= this.done || t - this.t < JUMP_MS);
    this.subject = subject;
    if (this.sound && !this.onWay && (!goesOn || t - this.t > JUMP_MS)) this.skips();
    if (!goesOn) this.from(first, eye);
    this.ready = this.go(i, t, eye);
    if (!this.ready || !this.ui || !this.now) return;
    this.picture(t, false);
    if (this.onWay) {
      this.onWay = false;
      this.listens();
    }
    this.countsIn(t);
    this.rain.draw(this.now.run.phase === "choose" ? [] : this.lines.cheers, t, subject);
    this.clock.run(this.host, t);
  }

  /** Back to before this state, whatever was in the picture. */
  private from(first: number, eye: Eye): void {
    const { run, at } = this.lines.states[first]!;
    this.seen = this.lines.endsBefore(first, this.subject) + (eye.hallEnds?.(run.game, this.lines.states[0]!.at) ?? 0);
    if (this.ui && this.ui.of !== run.game) {
      this.ui.is.dispose();
      this.ui = null;
    }
    if (this.world) this.world.rewind(this.seen);
    else this.ui?.is.update(null, at);
    this.over.reset();
    this.now = null;
    this.follows = "";
    this.done = first - 1;
    this.t = this.began = at;
  }

  /** Up to the state `to` and close to `t`. False when it is not there yet. */
  private go(to: number, t: number, eye: Eye): boolean {
    const { states } = this.lines;
    const began = performance.now();
    while (true) {
      if (this.world && !this.world.ready) return false;
      if (this.done >= to) break;
      const next = states[this.done + 1]!;
      if (this.now) this.moments(next.at, t);
      this.step(++this.done, eye);
      if (performance.now() - began > BUDGET_MS) return false;
    }
    this.moments(t, t);
    return true;
  }

  /** The pictures on the way to `until` that nobody sees. */
  private moments(until: number, goal: number): void {
    const far = Math.max(FAR_STEP_MS, (goal - this.began) / MOST_STEPS);
    while (true) {
      const left = goal - this.t;
      const near = left <= NEAR_MS;
      const next = this.t + (left <= LAST_MS ? LAST_STEP_MS : near ? NEAR_STEP_MS : far);
      if (next < until) this.unseen(next, near);
      else {
        // What comes next finds everything as it was then, and them where they had gone.
        if (until < goal && until > this.t && (near || this.pushedOff(until))) this.unseen(until, near);
        return;
      }
    }
  }
  /** Whoever is watched has pushed off since the last picture. */
  private pushedOff(until: number): boolean {
    const me = this.now?.run.players.find((p) => p.me)?.address;
    return !!me && this.lines.hopIn(this.done, me, this.t, until);
  }
  private unseen(t: number, near: boolean): void {
    this.picture(t, true);
    if (!near) return;
    // Its words come in from the moment they are first drawn.
    if (Math.abs(t - this.drawnAt) >= OVER_STEP_MS) {
      this.drawnAt = t;
      this.over.draw();
    }
    this.clock.run(this.host, t);
  }

  private picture(t: number, unseen: boolean): void {
    const { ui, now, over, world } = this;
    if (!ui || !now) return;
    for (const { act } of this.lines.actsOf(this.subject, now.run.id, this.t, t)) world?.did(act);
    this.t = t;
    if (world) return void world.frame(t, unseen);
    ui.is.frame(t);
    const gone = now.run.phase === "go" && !over.open ? ui.is.goneAt?.(now.run) : null;
    if (gone && t >= gone) over.begin(gone);
    if (now.run.phase === "choose" || over.open) this.bar.clear();
    else this.bar.show(now.run, ui.is, now.at);
    this.bar.frame(now.run, ui.is, now.at, t);
    if (!unseen) over.draw();
  }

  private get world(): WorldShell | undefined {
    return this.ui?.is.world as WorldShell | undefined;
  }
  /** A game with a world of its own has its end in there. */
  private get end(): EndScreen {
    return this.world?.over ?? this.over;
  }

  /** Of a game that is played in a room, clear of what stands over it (`frameStage` in `connected/hall.ts`). */
  field(): StageView | null {
    const area = this.ui && this.now && !this.world ? this.ui.is.stage(this.now.run) : null;
    return area && { area, insets: { top: this.bar.height + 4, bottom: 16, left: 0, right: 0 } };
  }
  get plays(): boolean {
    return !!this.now && this.now.run.phase !== "choose";
  }
  /** The room is not in the picture. */
  get covers(): boolean {
    return !!this.now && (!!this.world || this.over.open);
  }

  board(): string {
    const { now } = this;
    if (this.broken !== null) return "The game has changed since then, so this run cannot be shown any more.";
    // They look at the ways to play it. As soon as they play, the game says it all.
    return now?.run.phase === "choose" ? say(`hall.game.${now.run.game}`) : "";
  }

  drawOver(g: CanvasRenderingContext2D, w: number, h: number): void {
    if (!this.now) return;
    const world = this.world?.picture;
    if (world) g.drawImage(world, 0, 0, w, h);
    else this.over.drawInto(g, w, h);
    paintDom(g, this.host, w, [this.world?.root ?? this.bar.root, this.over.root, this.rain.root]);
  }

  /** One state further. */
  private step(i: number, eye: Eye): void {
    const { at } = this.lines.states[i]!;
    const run = this.seenBy(i, eye);
    const before = this.now?.run;
    this.now = { run, at };
    if (this.ui?.of !== run.game) {
      this.ui?.is.dispose();
      this.ui = { of: run.game, is: this.floor?.(this.ear) ?? GAMES[run.game].ui({ game: this.game!, cue: () => {}, parent: this.host, ear: this.ear }) };
      this.world?.rewind(this.seen);
    }
    const { ui, end: over } = this;
    if (run.phase !== "over" && before?.phase === "over") over.leave(true, at);
    ui.is.update(run, at);
    if (run.phase !== "over" || before?.phase === "over") return;
    const gone = ui.is.goneAt?.(run);
    if (gone && gone <= at && !over.open) over.begin(gone);
    over.show(endingOf(run), at);
    over.below(buttons(run));
  }

  /** The recording has no names, and nobody in it is `me`. Alone, it can only be about the one who plays. */
  private seenBy(i: number, { nameOf }: Eye): HallRun {
    const state = this.lines.states[i]!;
    const { run } = state;
    const told = toldOf(run);
    const plays = (a: string): boolean => run.players.some((p) => keyOf(p.address) === a) && !this.lines.hasLeft(run.id, a, state.at);
    let me = run.mode === "together" ? this.subject : keyOf(run.players[0]?.address ?? "");
    const watching = !plays(me);
    if (watching) me = told ? this.best(run) : "";
    const own = watching ? undefined : ownOf(state, me);
    const who = <T extends { address: string }>(p: T, is = !watching): T & { name: string; me: boolean } => ({ ...p, name: nameOf(p.address), me: is && keyOf(p.address) === me });
    return {
      ...run,
      ...(watching ? { watching: true as const } : {}),
      players: run.players.map((p) => who(p, true)),
      view: {
        ...run.view, ...own?.view,
        ...(told && { who: ((own?.view as typeof told | undefined)?.who ?? told.who).map((w) => ({ ...w, next: this.lines.next(i, w.a, w.h) })) }),
      },
      ...(run.results ? { results: { ...run.results, ...(own?.standing ? { standing: own.standing as typeof run.results.standing } : {}), rows: run.results.rows.map((p) => who(p)), ...(run.results.climb ? { climb: { ...run.results.climb, rows: run.results.climb.rows.map((r) => (r.me ? { ...r, name: nameOf(run.players[0]?.address ?? "") } : r)) } } : {}) } } : {}),
    };
  }

  /** Those who watch see it from where the best one stands, and stay with them (`connected/hall.ts`). */
  private best({ players }: HallRun): string {
    if (!players.some((p) => p.address === this.follows)) {
      const worth = (p: HallRun["players"][number]): number => (p.out ? -1 : p.points);
      this.follows = players.reduce<HallRun["players"][number] | undefined>((a, b) => (a && worth(a) >= worth(b) ? a : b), undefined)?.address ?? "";
    }
    return keyOf(this.follows);
  }

  dispose(): void {
    this.hears(false, 1);
    this.wipe();
    this.ui?.is.dispose();
    this.ui = null;
    this.ear?.dispose();
    this.over.dispose();
    this.bar.dispose();
  }

  /** Nothing is played here. */
  private wipe(): void {
    if (!this.now) return;
    this.now = null;
    this.done = -1;
    this.ui?.is.update(null, this.t);
    this.over.reset();
    this.bar.clear();
    this.rain.clear();
  }
}
