/** Sound in a post: from the first press on, because no browser allows it earlier, with one button to turn it off. */
import { t } from "@nspace/i18n";
import { pressAnyhow } from "../connected/press.js";
import type { Desk } from "../connected/worlds/ear.js";

const LOUD = 0.7;
const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 19V5L7.500 9.500z" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"><path class="is-loud" d="M15.500 9a4.300 4.300 0 0 1 0 6M18 6.300a8 8 0 0 1 0 11.400"/><path class="is-mute" d="m16 9.500 5 5m0-5-5 5"/></g></svg>';

/** One press turns the sound off, and another one on again. */
export class SoundButton {
  readonly el = document.createElement("button");
  on = true;
  constructor(private readonly turned: () => void) {
    this.el.type = "button";
    this.el.className = "post-sound";
    this.el.innerHTML = SPEAKER;
    pressAnyhow(this.el, () => {
      this.on = !this.on;
      this.tell();
      this.turned();
    });
    this.tell();
  }
  private tell(): void {
    this.el.setAttribute("aria-pressed", String(this.on));
    this.el.setAttribute("aria-label", t(this.on ? "guest.soundOff" : "guest.soundOn"));
  }
}

export class Speaker {
  private readonly sound = new SoundButton(() => this.tell());
  readonly button = this.sound.el;
  private at: { ctx: AudioContext; out: GainNode } | null = null;
  private held = false;

  constructor() {
    for (const e of ["pointerdown", "pointerup", "touchend", "keydown"]) window.addEventListener(e, this.unlock, { capture: true, passive: true });
  }

  readonly desk = (): Desk | null => this.at;

  /** Safari only counts the end of a touch. Also brings it back after a call. */
  private readonly unlock = (): void => {
    try {
      if (!this.at) {
        const ctx = new AudioContext();
        const out = ctx.createGain();
        out.connect(ctx.destination);
        this.at = { ctx, out };
        this.tell();
      }
      if (!this.held && this.at.ctx.state !== "running") void this.at.ctx.resume().catch(() => {});
    } catch {
      /* then it is played without sound */
    }
  };

  /** While the game stands still, so does what is heard of it. */
  hold(held: boolean): void {
    if (held === this.held) return;
    this.held = held;
    if (!this.at) return;
    void (held ? this.at.ctx.suspend() : this.at.ctx.resume()).catch(() => {});
  }
  private tell(): void {
    this.at?.out.gain.setTargetAtTime(this.sound.on ? LOUD : 0, this.at.ctx.currentTime, 0.02);
  }
}
