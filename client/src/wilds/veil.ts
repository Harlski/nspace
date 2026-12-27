/**
 * A cover over the whole window, game and interface alike. It closes, the room changes behind it,
 * and it opens again on the new one: into the Overspace through black, back out of it through sky.
 */

/** The highest there is: toasts and prompts go dark too (see docs/ui-styling.md). */
const Z_INDEX = 2147483647;
/** Opens by itself if no new room comes (the connection was lost on the way). */
const GIVE_UP_MS = 12_000;

export class Veil {
  private el: HTMLElement | null = null;
  private closedAt = 0;
  private giveUp: ReturnType<typeof setTimeout> | null = null;
  private removal: ReturnType<typeof setTimeout> | null = null;

  /** Closing or closed: the next room comes in behind it. */
  isUp(): boolean {
    return this.giveUp !== null;
  }

  /** How long until nothing of the old room can be seen. 0 when closed, or not up at all. */
  msUntilClosed(): number {
    return this.isUp() ? Math.max(0, this.closedAt - performance.now()) : 0;
  }

  close(color: string, ms: number): void {
    if (this.isUp()) return;
    this.clearTimers();
    const el = this.el ?? document.createElement("div");
    this.el = el;
    el.className = "wilds-veil";
    // Taps and clicks stop here: they were meant for something that is no longer in view.
    el.style.cssText = `position:fixed;inset:0;z-index:${Z_INDEX};background:${color};opacity:0;touch-action:none;`;
    if (!el.isConnected) document.body.append(el);
    void el.offsetWidth; // start the fade from clear
    el.style.transition = `opacity ${ms}ms cubic-bezier(.45,0,.75,.6)`;
    el.style.opacity = "1";
    // One frame more than the fade, so that the last bit of it is on screen.
    this.closedAt = performance.now() + ms + 34;
    this.giveUp = setTimeout(() => this.open(600), ms + GIVE_UP_MS);
  }

  open(ms: number): void {
    const el = this.el;
    if (!el || !this.isUp()) return;
    this.clearTimers();
    el.style.transition = `opacity ${ms}ms cubic-bezier(.3,0,.4,1)`;
    el.style.opacity = "0";
    // The player can walk from the first moment there is something to see.
    el.style.pointerEvents = "none";
    this.removal = setTimeout(() => this.remove(), ms + 50);
  }

  remove(): void {
    this.clearTimers();
    this.el?.remove();
    this.el = null;
  }

  private clearTimers(): void {
    if (this.giveUp !== null) clearTimeout(this.giveUp);
    if (this.removal !== null) clearTimeout(this.removal);
    this.giveUp = null;
    this.removal = null;
  }
}
