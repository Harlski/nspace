import { $, el } from "./dom.js";
import { clock } from "./timeline.js";

/** What takes the place of the event list for a while. Opening one closes the other. */
let close: (() => void) | null = null;

export function closePanel(): void {
  close?.();
}

/** `onClose` runs however it goes away. */
export function openPanel(title: string, body: readonly Node[], onClose: () => void = () => {}): void {
  closePanel();
  const panel = $("panel");
  const head = el("header", {}, el("b", { textContent: title }), el("button", { type: "button", textContent: "×", title: "Close", ariaLabel: "Close", onclick: closePanel }));
  panel.replaceChildren(head, ...body);
  $("side").classList.add("has-panel");
  close = () => {
    close = null;
    $("side").classList.remove("has-panel");
    panel.replaceChildren();
    onClose();
  };
}

export function field(label: string, input: HTMLElement): HTMLElement {
  return el("label", { className: "rp-in" }, el("span", { textContent: label }), input);
}

/** Two buttons that take the time you are looking at, and how long it is from one to the other. */
export class RangeField {
  readonly root = el("div", { className: "rp-range-in" });
  private readonly text = el("output", {});

  constructor(
    private range: { t0: number; t1: number },
    private readonly opts: { start: number; now: () => number; maxMs: number; seek: (t: number) => void; onChange?: () => void }
  ) {
    const set = (part: Partial<typeof range>): void => {
      const next = { ...this.range, ...part };
      // Moving one end past the other takes the other along.
      if (next.t1 <= next.t0) {
        if (part.t0 !== undefined) next.t1 = next.t0 + 10_000;
        else next.t0 = next.t1 - 10_000;
      }
      this.range = next;
      this.draw();
      opts.onChange?.();
    };
    this.root.append(
      el("button", { type: "button", textContent: "Start here", onclick: () => set({ t0: opts.now() }) }),
      el("button", { type: "button", textContent: "End here", onclick: () => set({ t1: opts.now() }) }),
      this.text
    );
    this.text.addEventListener("click", () => opts.seek(this.range.t0));
    this.text.title = "Go to the start";
    this.draw();
  }

  get value(): { t0: number; t1: number } {
    return this.range;
  }

  private draw(): void {
    const { t0, t1 } = this.range;
    const { start, maxMs } = this.opts;
    this.text.textContent = `${clock(t0 - start)} to ${clock(t1 - start)}, ${Math.round((t1 - t0) / 1000)} s${t1 - t0 > maxMs ? ` (at most ${Math.round(maxMs / 60_000)} min)` : ""}`;
    this.text.classList.toggle("is-bad", t1 - t0 > maxMs);
  }
}
