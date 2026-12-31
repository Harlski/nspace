/** What stands over a game that is played in a room, as `connected/hall.ts` shows it to whoever plays, on the clock of the recording. */
import { t as say } from "@nspace/i18n";
import { el, redraw } from "../../connected/coursesDom.js";
import { HallMeter } from "../../connected/hallMeter.js";
import { endingOf } from "../../connected/hallOver.js";
import type { HallGameUi, HallRun, HallTask } from "../../connected/hallTypes.js";

/** "Go!" is there for so long. */
const GO_MS = 450;

export class HallBar {
  readonly root: HTMLElement;
  private readonly time = el("div", "cww-time", el("i"));
  private readonly meter: HallMeter;
  private readonly card = el("div", "cwx-now");
  private readonly count = el("div", "cwc-count-in");
  private said = "";
  private phase = "";
  private wentAt = -Infinity;

  /** `passed`: as in `HallMeter`. */
  constructor(parent: HTMLElement, passed?: (level: 1 | 2) => void) {
    this.meter = new HallMeter(passed);
    this.root = el("section", "cwx-alone", this.time, this.meter.root, this.card, this.count);
    this.root.hidden = true;
    parent.append(this.root);
  }

  /** So far down it reaches. It never gets less while a run goes on, so the floor below it stands still. */
  get height(): number {
    const { offsetTop, offsetHeight } = this.card;
    if (offsetHeight) this.most = Math.max(this.most, offsetTop + offsetHeight);
    return this.most;
  }
  private most = 0;

  /** The picture at the end says it all, or nothing is played. */
  clear(): void {
    this.root.hidden = true;
    this.phase = this.said = "";
    this.meter.show(null, {}, false);
  }

  /** News of a run that came at `at`. */
  show(run: HallRun, ui: HallGameUi, at: number): void {
    this.root.hidden = false;
    if (this.phase === "ready" && run.phase === "go") this.wentAt = at;
    this.phase = run.phase;
    this.meter.show(run.phase === "gather" || run.phase === "over" ? null : run, ui.meters?.(run) ?? {}, !!run.watching);
    const task = taskOf(run, ui);
    const key = `${run.id}|${run.view.round}|${task.text}`;
    if (key === this.said) return;
    this.said = key;
    redraw(this.card, el("p", `cwx-task${task.tone ? ` is-${task.tone}` : ""}${task.wordless ? " is-wordless" : ""}`, task.mark, el("span", "", task.text)));
  }

  /** Only what changes with the clock. `at`: when `run` was said. */
  frame(run: HallRun, ui: HallGameUi, at: number, t: number): void {
    if (this.root.hidden) return;
    if (ui.turned?.(run)) this.show(run, ui, at);
    const clock = ui.clock(run);
    const left = clock ? clock.leftMs - (t - at) : 0;
    this.time.hidden = !clock;
    this.time.style.setProperty("--left", clock ? (Math.max(0, left) / Math.max(1, clock.totalMs)).toFixed(4) : "0");
    this.time.classList.toggle("is-soon", !!clock && left < 1000);
    const ready = Math.max(1, Math.ceil((run.leftMs - (t - at)) / 1000));
    const text = run.mode !== "together" ? "" : run.phase === "ready" ? (ready > 3 ? "" : String(ready)) : t - this.wentAt < GO_MS ? say("hall.go") : "";
    if (this.count.textContent !== text) this.count.textContent = text;
    this.count.hidden = !text;
  }

  dispose(): void {
    this.root.remove();
  }
}

function taskOf(run: HallRun, ui: HallGameUi): HallTask {
  if (run.phase === "gather" && run.mode === "together") return { text: say("hall.gather") };
  if (run.phase === "over") return { text: String(endingOf(run).title), tone: "good" };
  return ui.task(run);
}
