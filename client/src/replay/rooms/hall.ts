import { t as say } from "@nspace/i18n";
import type { Game } from "../../game/Game.js";
import { GAMES } from "../../connected/hallGames.js";
import { HallOver, endingOf } from "../../connected/hallOver.js";
import type { HallGameUi, HallRun } from "../../connected/hallTypes.js";
import "../../connected/hall.css";
import { keyOf } from "../people.js";
import { countdown, type Eye, type Line, type RoomPart } from "./part.js";

/** What a game shows now can depend on this many messages before: a tile that falls was there a moment ago. */
const LOOK_BACK = 8;

/** A game in the Experience Hall: the marks on its floor, who falls, and the picture at its end, all drawn by the game. */
export class HallPart implements RoomPart {
  /** The last messages, oldest first. */
  private told: { run: HallRun; at: number }[] = [];
  /** How many of them are in the picture. */
  private done = 0;
  private ui: { of: HallRun["game"]; is: HallGameUi } | null = null;
  /** The last one that is in the picture, through the eyes of `subject`. */
  private now: { run: HallRun; at: number } | null = null;
  private subject = "";
  private readonly over: HallOver;
  private t = 0;

  constructor(private readonly game: Game, host: HTMLElement) {
    this.over = new HallOver(host, () => this.now?.run.players.find((p) => p.me)?.address ?? "", () => {}, () => this.t);
  }

  clear(): void {
    this.told = [];
    this.wipe();
  }

  take(m: Line, at: number): void {
    if (m.type !== "hallRun") return;
    const run = m.run as HallRun;
    // A recording can be older than the game is gone.
    if (!(run.game in GAMES)) return;
    this.told.push({ run, at });
    if (this.told.length <= LOOK_BACK) return;
    this.told.shift();
    // Far ahead: what was in the picture has nothing to do with what comes now.
    if (this.done === 0) this.wipe();
    else this.done--;
  }

  draw(t: number, eye: Eye): void {
    this.t = t;
    if (eye.subject !== this.subject) this.wipe();
    this.subject = eye.subject;
    while (this.done < this.told.length) this.step(this.told[this.done++]!, eye);
    const { ui, now, over } = this;
    if (!ui || !now) return;
    ui.is.frame(t);
    const gone = now.run.phase === "go" && !over.open ? ui.is.goneAt?.(now.run) : null;
    if (gone && t >= gone) over.begin(gone);
    over.draw();
  }

  board(t: number, eye: Eye): string {
    const { ui, now } = this;
    // The picture at the end says it all.
    if (!ui || !now || now.run.phase === "over" || this.over.open) return "";
    const { run, at } = now;
    // They look at the ways to play it.
    if (run.phase === "choose") return say(`hall.game.${run.game}`);
    const left = run.phase === "go" ? ui.is.clock(run)?.leftMs : run.leftMs;
    const me = eye.subject ? run.players.find((p) => p.me) : undefined;
    return [
      say(`hall.game.${run.game}`),
      run.phase === "go" && ui.is.progress(run),
      run.phase === "gather" && run.mode === "together" ? say("hall.gather") : ui.is.task(run).text,
      left && countdown(left - (t - at)),
      run.mode === "together" && say("hall.left", { n: run.players.filter((p) => !p.out).length }),
      me && run.phase === "go" && say("hall.points", { points: me.points }),
    ].filter(Boolean).join(" · ");
  }

  drawOver(g: CanvasRenderingContext2D, w: number, h: number): void {
    this.over.drawInto(g, w, h);
  }

  /** One message further. */
  private step({ run: said, at }: { run: HallRun; at: number }, eye: Eye): void {
    const run = this.seenBy(said, eye);
    const before = this.now?.run;
    this.now = { run, at };
    if (this.ui?.of !== run.game) {
      this.ui?.is.dispose();
      this.ui = { of: run.game, is: new GAMES[run.game].ui(this.game, () => {}) };
    }
    const { ui, over } = this;
    if (run.phase !== "over" && before?.phase === "over") over.leave(true, at);
    ui.is.update(run, at);
    if (run.phase !== "over" || before?.phase === "over") return;
    const gone = ui.is.goneAt?.(run);
    if (gone && gone <= at && !over.open) over.begin(gone);
    over.show(endingOf(run), at);
  }

  /** The recording has no names, and nobody in it is `me`. Alone, it can only be about the one who plays. */
  private seenBy(run: HallRun, { subject, nameOf }: Eye): HallRun {
    const key = keyOf(subject || (run.mode === "together" ? "" : (run.players[0]?.address ?? "")));
    const who = <T extends { address: string }>(p: T): T & { name: string; me: boolean } => ({ ...p, name: nameOf(p.address), me: keyOf(p.address) === key });
    return { ...run, players: run.players.map(who), ...(run.results ? { results: { ...run.results, rows: run.results.rows.map(who) } } : {}) };
  }

  /** Back to an empty picture. What was told stays, and is worked through again. */
  private wipe(): void {
    this.done = 0;
    this.now = null;
    this.ui?.is.update(null, this.t);
    this.over.reset();
  }
}
