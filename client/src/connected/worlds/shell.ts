/**
 * The window of a game with a world of its own, as `hall.ts` and session replay know it (`HallGameUi`). It covers
 * all of Space, with one small way out. The world itself is loaded when it is needed (`games.ts`).
 */
import { t as say } from "@nspace/i18n";
import { CLOSE_ICON } from "../../ui/window.js";
import { button, el, redraw, type Child } from "../coursesDom.js";
import type { EndScreen, Ending } from "../hallOver.js";
import { AGAIN_MARK, GONE_MARK, GoneSince } from "../hallAgain.js";
import { Climb } from "../hallClimb.js";
import { HallMeter, infoButton } from "../hallMeter.js";
import type { HallAfter, HallGameUi, HallRun, HallTask } from "../hallTypes.js";
import { pressAnyhow } from "../press.js";
import { Ear, rung, type Desk } from "./ear.js";
import type { Honour } from "./glory.js";
import { Stage, type Insets } from "./stage.js";
import { Steer } from "./steer.js";
import type { OnScreen, WorldGame, WorldKit, WorldMaker } from "./world.js";
import { SKIP } from "./shared/news.js";
import "./world.css";

export type ShellHost = {
  parent: HTMLElement;
  /** For a replay that is heard as well. */
  ear?: Ear | null;
  /** Missing in a recording: nobody plays, and without an `ear` nothing sounds. */
  play?: { act(msg: object): void; leave(): void; desk(): Desk | null; /** How it goes, beside the game. */ info?(): void; /** What to say when they get past the points they were given. */ beaten?(): string; /** It waits for their first press: what it is about is there until then, and not in the next runs. What stands over it meanwhile. */ waits?(): Insets | null };
};
/** A run that goes on behind the title of its game (`show.ts`), with nobody at the controls. */
export type Idle = { feed(now: number, take: (run: HallRun, now: number) => void): { turning: boolean }; /** What the title leaves free. */ insets(): Insets };
/** News of a run that came while its world was still loading. More are not needed: each view says it all. */
const KEPT = 4;
/** Whoever asks where they will be asks again in each picture. */
const AWAITED_MS = 60;
/** No button is where a finger has just been playing. */
const BUTTONS_MS = 450;
/** The latest that the result is there, however long the picture takes. */
const NUMBER_MS = 1200;
const COUNT_MS = 700;
/** The one line about the game is there for so long, and only in the first runs of a sitting. */
const TASK_MS = 5000;
const TASKS = 3;
/** Whoever wants to leave is on their way for so long. After that the connection is gone, and the game is still there. */
const LEAVES_MS = 4000;
/** What somebody says is over their head for so long, and longer the more there is to read. */
const SAID_MS = 3000;

export class WorldShell implements HallGameUi {
  readonly root: HTMLElement;
  readonly over: WorldOver;
  private place: Stage | null = null;
  private live: WorldGame | null = null;
  private ear: Ear | null = null;
  private steer: Steer | null = null;
  private readonly early: Array<{ run: HallRun; now: number }> = [];
  private run: HallRun | null = null;
  private at = 0;
  private gone = false;
  private failed = false;
  /** Nobody on this screen plays: they look at others. */
  private watched = false;
  private idle: Idle | null = null;
  /** People wait on the floor of the game: what the panel over it leaves free. */
  private panel: (() => Insets) | null = null;
  /** Over the heads of those who want to play again. */
  private readonly wants = new Map<string, HTMLElement>();
  /** What they say while they wait, over their heads. */
  private readonly said = new Map<string, { root: HTMLElement; until: number }>();
  private kit: WorldKit | null = null;
  /** Between two runs, and between the title and a run. */
  private readonly veil = el("div", "cww-veil");
  private readonly count = el("div", "cww-count");
  private readonly exit: HTMLButtonElement;
  /** A thin line along the upper edge: the time that is left, in games against others. */
  private readonly time = el("div", "cww-time", el("i"));
  private readonly info: HTMLButtonElement;
  private readonly meter: HallMeter;
  /** Since when they are on their way out: the world stands still, and it gets dark. */
  private leftAt = -Infinity;
  /** A run that they left was better than ever: the world behind the title says so. */
  private honoured: { level: 1 | 2; at: number } | null = null;
  private wentAt = 0;
  /** When somebody last asked where this player will be. */
  private awaitedAt = -Infinity;

  constructor(readonly id: string, private readonly load: () => Promise<{ default: WorldMaker }>, private readonly host: ShellHost) {
    this.meter = new HallMeter((level) => this.live?.gotAhead(level), host.play?.beaten);
    this.root = el("section", "cww");
    this.root.dataset.game = id;
    this.root.hidden = true;
    this.count.setAttribute("aria-hidden", "true");
    this.exit = button("leave", "cww-exit", null, () => {});
    pressAnyhow(this.exit, () => host.play?.leave());
    this.exit.innerHTML = CLOSE_ICON;
    this.exit.setAttribute("aria-label", say("hall.leave"));
    this.exit.hidden = !host.play;
    this.over = new WorldOver(() => this.live?.ended ?? null, () => this.skip(), (what) => this.sounds(what));
    this.info = infoButton(() => host.play?.info?.());
    this.info.hidden = !host.play?.info;
    this.root.append(this.veil, this.time, this.meter.root, this.count, this.exit, this.info, this.over.root);
    host.parent.append(this.root);
  }

  private open(): void {
    if (this.place || this.gone || this.failed) return;
    let stage: Stage;
    try {
      stage = new Stage(!this.host.play);
    } catch (error) {
      console.error("[hall] no graphics for a world of its own", error);
      this.failed = true;
      return;
    }
    // The canvas goes below everything else in the window.
    this.root.prepend(stage.canvas);
    stage.watch(this.root);
    this.place = stage;
    this.ear = this.host.ear ?? new Ear(() => (this.idle ? null : (this.host.play?.desk() ?? null)));
    this.steer = new Steer(stage, {
      tap: (on, x, y) => this.live?.tap(on, x, y),
      touched: () => this.skip(),
      fire: () => this.run?.phase !== "wait" && this.live?.fire(),
      turned: (dx, dy) => this.live?.turned(dx, dy),
      pressed: (x, y) => this.touched(x, y),
    });
    void this.load().then(({ default: { make } }) => {
      if (this.gone || this.place !== stage) return;
      this.live = make((this.kit = {
        game: this.id, stage, ear: this.ear!, steer: this.steer!, watched: this.watched, recorded: !this.host.play, ends: () => this.over.seen,
        act: (msg) => this.host.play?.act(msg), insets: () => this.idle?.insets() ?? this.panel?.() ?? this.host.play?.waits?.() ?? null,
        foot: () => this.over.high,
      }));
      for (const { run, now } of this.early.splice(0)) this.live.take(run, now);
    }, (error) => {
      console.error("[hall] the world of a game did not load", error);
      this.failed = true;
      this.host.play?.leave();
    });
  }

  /** They got past somebody on the board, or are where they belong now. */
  private sounds(what: number | Honour["level"], done = false): void {
    const { ear } = this;
    if (!ear) return;
    if (!done) return ear.bell(rung(what + 1), { g: 0.14, d: 380 });
    ear.chord({ g: what === 2 ? 0.12 : 0.09 });
    if (what === 2) for (const [i, n] of [3, 5, 7].entries()) ear.bell(rung(n), { g: 0.12, d: 900, in: 170 + i * 130 });
  }

  /** At once, before the server has heard of it: nobody presses twice. False when they are on their way already. */
  leaves(): boolean {
    if (performance.now() - this.leftAt < LEAVES_MS) return false;
    this.leftAt = performance.now();
    this.steer?.forget();
    this.ear?.hush(160);
    this.veil.classList.remove("is-cut");
    this.veil.classList.add("is-on");
    this.root.classList.add("is-leaving");
    return true;
  }
  private get leaving(): boolean {
    if (this.leftAt < 0) return false;
    if (performance.now() - this.leftAt < LEAVES_MS) return true;
    this.stays();
    return false;
  }
  /** The way out did not work, or is over. */
  stays(): void {
    if (this.leftAt < 0) return;
    this.leftAt = -Infinity;
    this.veil.classList.remove("is-on");
    this.root.classList.remove("is-leaving");
  }
  /** On the title: what they left was better than ever. */
  celebrate(level: 1 | 2): void {
    this.honoured = { level, at: performance.now() };
    this.sounds(level, true);
  }

  /** All of the end at once. Session replay has to know, so that it ends there as it did here. */
  private skip(): void {
    const end = this.live?.ended;
    if (!end || end.ms >= end.full) return;
    this.live!.skip();
    this.host.play?.act({ a: SKIP });
  }

  /** Where a finger or the mouse came down, at once, whatever the game makes of it. */
  private touched(x: number, y: number): void {
    const r = this.root.getBoundingClientRect();
    const ring = el("i", "cww-touch");
    ring.style.left = `${x - r.left}px`;
    ring.style.top = `${y - r.top}px`;
    ring.addEventListener("animationend", () => ring.remove());
    this.root.append(ring);
  }

  /**
   * Behind the title of the game. The same world goes on with the run that they start from there, so that nothing
   * is built anew between them.
   */
  rest(idle: Idle): void {
    if (idle === this.idle) return;
    this.idle = idle;
    // Out of the dark that it left in.
    const left = this.leaving;
    this.stays();
    if (left) this.veil.classList.add("is-on");
    else if (this.panel) this.cut();
    this.panel = null;
    this.talk(null, 0);
    this.run = null;
    this.over.leave();
    this.onlyThese([]);
    this.early.length = 0;
    this.root.hidden = false;
    this.root.dataset.phase = "idle";
    this.exit.hidden = this.info.hidden = true;
    this.looksOn(true);
    this.open();
  }
  /** Until somebody starts it, those who wait walk about on the floor of the game. `insets`: what the panel leaves free of it. */
  waits(run: HallRun, now: number, insets: () => Insets): void {
    if (run.id !== this.run?.id || this.idle) {
      this.idle = this.honoured = null;
      this.stays();
      this.over.leave();
      this.cut();
    }
    this.panel = insets;
    this.shows(run, now);
    this.exit.hidden = this.info.hidden = true;
  }
  /** The room they go to is whole, and comes up out of the dark. What stays behind is only its last picture. */
  fadesOut(): void {
    this.gives?.remove();
    if (this.root.hidden) return;
    const last = (this.gives = el("div", "cww-gives"));
    last.dataset.ink = this.root.dataset.ink ?? "";
    this.root.after(last);
    last.addEventListener("animationend", () => last.remove());
    this.putAway();
  }
  private gives: HTMLElement | null = null;
  /** Nothing of it is on screen any more. */
  putAway(): void {
    this.idle = null;
    this.honoured = null;
    this.update(null, 0);
  }
  /** Whoever only looks at it does not play. */
  private looksOn(yes: boolean): void {
    this.watched = yes;
    if (this.kit) this.kit.watched = yes;
  }
  /** Where this player is in the picture, for somebody who is about to be there. Until then nobody stands in for them. */
  me(): OnScreen | null {
    this.awaitedAt = performance.now();
    return this.live?.meOnScreen() ?? null;
  }

  update(run: HallRun | null, now: number): void {
    if (run && (this.idle || this.panel)) {
      this.idle = this.honoured = this.panel = null;
      this.cut();
    }
    // The one they are leaving may still say something.
    if (run && run.id !== this.run?.id) this.stays();
    if (run?.phase === "go" && (this.run?.phase !== "go" || this.run.id !== run.id)) this.wentAt = now;
    this.shows(run, now);
    this.exit.hidden = !this.host.play || run?.phase === "over";
    this.info.hidden = !this.host.play?.info;
  }
  private shows(run: HallRun | null, now: number): void {
    this.run = run;
    this.at = now;
    this.root.hidden = !run;
    this.root.dataset.phase = run?.phase ?? "";
    if (!run) return this.close();
    this.looksOn(!!run.watching);
    this.open();
    if (this.live) this.live.take(run, now);
    else {
      if (this.early.length && this.early[0]!.run.id !== run.id) this.early.length = 0;
      this.early.push({ run, now });
      if (this.early.length > KEPT) this.early.splice(1, 1);
    }
  }

  /** Something else is in the picture at once. It comes up from the dark, and nobody waits for that. */
  private cut(): void {
    this.veil.classList.remove("is-on");
    this.veil.classList.remove("is-cut");
    void this.veil.offsetWidth;
    this.veil.classList.add("is-cut");
  }

  get ink(): "light" | "dark" | null {
    return this.live?.ink ?? null;
  }

  /** `unseen`: a recording is on its way to another moment, and nobody looks yet. */
  frame(now: number, unseen = false): boolean {
    const { live, place: stage, run } = this;
    if (this.idle) return this.rests(now);
    if (!run || !stage) return false;
    this.counted(now);
    if (!live) return false;
    // The picture stands still, and what was heard of it is over.
    if (this.leaving) {
      if (!unseen) stage.render();
      return true;
    }
    live.honour = this.over.honour(live.ended);
    live.frame(now);
    this.together(live, now);
    if (this.said.size) this.talk(live, now);
    if (this.root.dataset.ink !== live.ink) this.root.dataset.ink = live.ink;
    if (!unseen) stage.render();
    stage.pace(now - this.drawnAt);
    this.drawnAt = now;
    const left = live.ended || this.panel ? null : live.timeLeft();
    this.time.hidden = left === null;
    if (left !== null) this.time.style.setProperty("--left", String(Math.max(0, Math.min(1, left))));
    this.time.classList.toggle("is-soon", left !== null && left < 0.12);
    this.over.frame(live.ended);
    this.measure(run, live, now);
    return true;
  }
  /** At the end: who wants to play again says so over their own head, and whoever goes away fades out of the picture. */
  private together(live: WorldGame, now: number): void {
    const { ended } = live;
    const { again, since } = this.over;
    const there = ended && ended.ms >= ended.full ? again : [];
    this.onlyThese(there);
    if (!ended) return;
    for (const a of there) {
      let e = this.wants.get(a);
      if (!e) {
        this.wants.set(a, (e = el("i", "cww-wants")));
        e.innerHTML = AGAIN_MARK;
        this.root.append(e);
      }
      const at = live.headOf(a);
      e.hidden = !at;
      if (at) e.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    }
    for (const a of since.back.splice(0)) live.withdraw(a, 0);
    for (const a of since.all) live.withdraw(a, since.part(a, now));
  }
  /** Somebody who waits with them has said something. */
  says(address: string, text: string, now: number): void {
    if (!this.panel || !text.trim()) return;
    let is = this.said.get(address);
    if (!is) {
      this.said.set(address, (is = { root: el("p", "cww-said"), until: 0 }));
      this.root.append(is.root);
    }
    is.until = now + SAID_MS + Math.min(80, text.length) * 50;
    is.root.textContent = text;
    is.root.classList.toggle("is-emoji", /^[\p{Extended_Pictographic}\u200d\ufe0f\s]{1,8}$/u.test(text));
    is.root.hidden = true;
  }
  private talk(live: WorldGame | null, now: number): void {
    for (const [a, { root, until }] of this.said) {
      const at = live && this.panel && now < until ? live.headOf(a) : null;
      if (!live || !this.panel || now >= until) {
        this.said.delete(a);
        root.remove();
        continue;
      }
      root.hidden = !at;
      if (at) root.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    }
  }
  private onlyThese(who: readonly string[]): void {
    for (const [a, e] of this.wants) {
      if (who.includes(a)) continue;
      this.wants.delete(a);
      e.remove();
    }
  }
  private rests(now: number): boolean {
    const { live, place: stage, idle } = this;
    if (!live || !stage || !idle) return false;
    if (this.leaving) {
      stage.render();
      return true;
    }
    const { turning } = idle.feed(now, (run, at) => live.take(run, at));
    this.veil.classList.toggle("is-on", turning);
    live.honour = this.honoured && { level: this.honoured.level, ms: performance.now() - this.honoured.at };
    live.frame(now);
    if (this.root.dataset.ink !== live.ink) this.root.dataset.ink = live.ink;
    if (performance.now() - this.awaitedAt < AWAITED_MS) live.without(() => stage.render());
    else stage.render();
    stage.pace(now - this.drawnAt);
    this.drawnAt = now;
    this.time.hidden = true;
    this.meter.show(null, {}, false);
    return true;
  }
  private drawnAt = 0;

  /* ---------------- for session replay ---------------- */

  /** The world is there, or will never be. */
  get ready(): boolean {
    return !!this.live || this.failed;
  }
  /** The recording goes on from another moment. `seen`: how many ends they had seen until then. */
  rewind(seen: number): void {
    this.live?.rewind();
    this.over.leave();
    this.over.seen = seen;
    this.early.length = 0;
    this.meter.show(null, {}, false);
    this.run = null;
  }
  did(msg: Record<string, unknown>): void {
    if (msg.a === SKIP) this.live?.skip();
    else this.live?.did(msg);
  }

  /** Points, lives and the like, and what to do. At the end the picture says it all. */
  private measure(run: HallRun, live: WorldGame, now: number): void {
    const on = !live.ended && (run.phase === "go" || run.phase === "ready" || (run.phase === "gather" && run.mode !== "together"));
    const waits = !!this.host.play?.waits;
    const first = run.phase !== "go" || (!waits && now - this.wentAt < TASK_MS);
    const about = on && first && !this.watched && this.over.seen < (waits ? 1 : TASKS) ? say(`hall.about.${run.game}`) : null;
    this.meter.show(on ? run : null, on ? { ...live.meters(), about } : {}, this.watched);
  }

  /** 3, 2, 1 with others. Alone nobody waits for anything. */
  private counted(now: number): void {
    const { run } = this;
    const left = run?.phase === "ready" && run.mode === "together" ? run.leftMs - (now - this.at) : 0;
    const n = Math.ceil(left / 1000);
    const text = left > 0 && n <= 3 ? String(n) : "";
    if (this.count.dataset.n === text) return;
    this.count.dataset.n = text;
    redraw(this.count, text && el("b", "", text));
    if (text) this.count.style.setProperty("--ms", `${COUNT_MS}ms`);
  }

  private close(): void {
    this.live?.dispose();
    this.ear?.dispose();
    this.steer?.dispose();
    this.place?.dispose();
    this.live = this.ear = this.steer = this.place = this.kit = null;
    this.stays();
    this.veil.className = "cww-veil";
    this.early.length = 0;
    this.panel = null;
    this.talk(null, 0);
    this.onlyThese([]);
    this.over.leave();
    redraw(this.count);
    this.count.dataset.n = "";
    this.meter.show(null, {}, false);
    for (const ring of this.root.querySelectorAll(".cww-touch")) ring.remove();
  }

  /** What is in the window now, for the way out. */
  get picture(): HTMLCanvasElement | null {
    if (!this.place || !this.live) return null;
    // A canvas forgets its picture when the browser has shown it.
    this.place.render();
    return this.place.canvas;
  }

  task(run: HallRun): HallTask {
    return { text: say(`hall.game.${run.game}`) };
  }
  progress(): string {
    return "";
  }
  clock(): null {
    return null;
  }
  held(): boolean {
    return true;
  }
  stage(): null {
    return null;
  }
  get world(): this {
    return this;
  }

  dispose(): void {
    this.close();
    this.gone = true;
    this.root.remove();
    this.gives?.remove();
  }
}

/** The number of a run and what can be done now, over the end that each game draws in its world. */
export class WorldOver implements EndScreen {
  readonly root = el("div", "cww-end");
  private readonly title = el("strong", "cww-end__title");
  private readonly facts = el("p", "cww-end__facts");
  private readonly list = el("ol", "cww-end__list");
  private readonly foot = el("div", "cww-end__foot");
  private readonly said = el("p", "cwx-over__said");
  private readonly climb = new Climb((n) => this.sounds(n));
  private ending: Ending | null = null;
  /** Who wants to play again. */
  again: readonly string[] = [];
  readonly since = new GoneSince();
  private rang = false;
  /** Ends that were seen in this sitting. */
  seen = 0;

  constructor(private readonly ended: () => { ms: number; full: number } | null, skip: () => void, private readonly sounds: (what: number, done?: boolean) => void = () => {}) {
    this.said.setAttribute("role", "status");
    for (const e of [this.title, this.facts]) e.setAttribute("aria-hidden", "true");
    this.root.append(el("div", "cww-end__head", this.title, this.facts, this.list, this.climb.root, this.said), this.foot);
    this.root.hidden = true;
    this.foot.addEventListener("pointerdown", skip);
  }

  get open(): boolean {
    return !this.root.hidden;
  }
  readonly picture = null;
  /** From the lower edge up to where the buttons begin. */
  get high(): number {
    return this.open ? this.root.clientHeight - this.foot.offsetTop : 0;
  }

  begin(): void {}

  show(ending: Ending): void {
    this.ending = ending;
    this.seen++;
    this.root.hidden = false;
    this.root.classList.remove("is-on", "is-ready", "is-hit");
    this.rang = false;
    this.climb.set(ending.climb);
    this.title.textContent = typeof ending.title === "number" ? "" : ending.title;
    this.title.dataset.unit = ending.unit ?? "";
    this.title.classList.toggle("is-word", typeof ending.title !== "number");
    this.root.classList.toggle("is-best", ending.honour > 0);
    this.root.classList.toggle("is-first", ending.honour === 2);
    this.facts.replaceChildren(...ending.facts.map((f) => el("span", "", f)));
    this.facts.hidden = !ending.facts.length;
    this.list.hidden = !ending.together || ending.dropped;
    if (!this.list.hidden) {
      this.list.replaceChildren(...ending.rows.map((r) => {
        const li = el("li", r.me ? "is-me" : r.left ? "is-left" : "", el("i", "", String(r.place)), el("span", "", r.name), el("b", "", r.points.toLocaleString()), el("u"));
        li.dataset.of = r.address;
        return li;
      }));
    }
    this.said.textContent = ending.said;
    this.frame(this.ended());
  }

  /** So long the number counts up. */
  private get counts(): number {
    const { title = "" } = this.ending ?? {};
    return typeof title === "number" ? Math.min(700, 200 + title * 4) : 0;
  }
  /** Better than ever, or the first place: when the number is there and the board has said so. Null: nothing like that. */
  honour(at: { ms: number; full: number } | null): Honour | null {
    const level = this.ending?.honour;
    if (!at || !level || this.root.hidden) return null;
    return { level, ms: at.full ? at.ms - Math.min(at.full, NUMBER_MS) - this.counts - this.climb.ms : 0 };
  }

  /** The number comes when the picture is complete, but nobody waits long for it, and counts up quickly. */
  frame(at: { ms: number; full: number } | null): void {
    const { ending } = this;
    if (!ending || this.root.hidden) return;
    const since = at ? at.ms - Math.min(at.full, NUMBER_MS) : 0;
    this.root.classList.toggle("is-ready", !!at && (at.ms > BUTTONS_MS || since >= 0));
    this.root.classList.toggle("is-on", since >= 0);
    const counts = this.counts;
    // Whoever does not want to see things move has all of it at once.
    this.climb.frame(at && !at.full ? 1e6 : since - counts);
    const honour = this.honour(at);
    const hit = !!honour && honour.ms >= 0;
    this.root.classList.toggle("is-hit", hit);
    if (hit && !this.rang && honour.ms < 1500) this.sounds(honour.level, true);
    this.rang ||= hit;
    if (typeof ending.title !== "number") return;
    const p = Math.min(1, Math.max(0, since / counts));
    const shown = Math.round(ending.title * (1 - (1 - p) ** 3)).toLocaleString();
    if (this.title.textContent !== shown) this.title.textContent = shown;
  }

  below(...children: Child[]): void {
    redraw(this.foot, ...children);
  }
  after(is: HallAfter | undefined, now: number): void {
    this.again = is?.again ?? [];
    this.since.set(is?.gone ?? [], now);
    for (const li of this.list.children as unknown as HTMLElement[]) {
      const a = li.dataset.of!;
      const how = is?.gone.includes(a) ? "gone" : this.again.includes(a) ? "again" : "";
      if (li.dataset.how === how) continue;
      li.dataset.how = how;
      li.lastElementChild!.innerHTML = how === "gone" ? GONE_MARK : how ? AGAIN_MARK : "";
      li.lastElementChild!.setAttribute("aria-label", how === "gone" ? say("hall.over.left") : how ? say("hall.over.wants") : "");
    }
  }
  push(): void {
    this.root.classList.add("is-off");
  }
  leave(): void {
    this.root.hidden = true;
    this.root.classList.remove("is-off", "is-on", "is-ready", "is-hit");
    this.climb.set(undefined);
    this.ending = null;
    this.again = [];
    this.since.set([], 0);
    this.foot.replaceChildren();
  }
  dispose(): void {
    this.leave();
  }
}
