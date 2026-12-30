/** Moves what CSS animates by the clock of the recording: it stands still with it, slows down with it and is in the same place in every Clip. */
export class PageClock {
  private readonly from = new WeakMap<Animation, number>();
  private readonly began = new WeakMap<Element, number>();

  /** This element is as old as that, whenever it was put on the page. */
  since(e: Element, at: number): void {
    this.began.set(e, at);
  }

  run(root: Element, t: number): void {
    // Not there in tests.
    for (const a of root.getAnimations?.({ subtree: true }) ?? []) {
      let from = this.from.get(a);
      if (from === undefined) {
        const of = (a.effect as KeyframeEffect | null)?.target;
        from = (of && this.began.get(of)) ?? t;
        this.from.set(a, from);
        a.pause();
      }
      const ms = Math.max(0, t - from);
      if (ms < Number(a.effect?.getComputedTiming().endTime ?? 0)) a.currentTime = ms;
      else if (a.playState !== "finished") a.finish();
    }
  }
}
