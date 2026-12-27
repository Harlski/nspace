/**
 * When to redraw the build HUD because the room itself changed (blocks or floor edited by anyone).
 *
 * The redraw forces layout several times, and busy rooms send many edits a second. A walking
 * player sees no build tools, so nothing there can change; with tools open one redraw per
 * frame is enough. Player actions still redraw directly.
 */
export class BuildHudWorldSync {
  /** Whether the last redraw had tools open: the first edit after they close must still clear them. */
  private toolsDrawn = true;
  private frame: number | null = null;

  constructor(
    private readonly toolsOpen: () => boolean,
    private readonly redraw: () => void
  ) {}

  /** Blocks or floor changed. In a hidden tab the redraw waits until the tab is shown. */
  worldChanged(): void {
    if (this.frame !== null) return;
    if (!this.toolsDrawn && !this.toolsOpen()) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.redraw();
    });
  }

  /** Every redraw reports here; it covers any that was still waiting. */
  redrawn(): void {
    this.cancel();
    this.toolsDrawn = this.toolsOpen();
  }

  cancel(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
  }
}
