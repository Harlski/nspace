import type { Heat } from "./api.js";
import { $, el, params, setParam } from "./dom.js";
import { cellAt, HEAT_METRICS, HeatScale, heatTotal, rampCss } from "./heatScale.js";
import type { ReplayStage } from "./stage.js";

/** The heat drawn now: picks tiles for the tooltip and fills the legend. */
export class HeatOverlay {
  private heat: Heat | null = null;
  private readonly select = $<HTMLSelectElement>("metric");

  constructor(private readonly stage: ReplayStage, private readonly opts: { optional: boolean; onDraw?: () => void }) {
    if (opts.optional) this.select.append(el("option", { value: "", textContent: "Off" }));
    for (const m of HEAT_METRICS) this.select.append(el("option", { value: m.id, textContent: m.label }));
    const wanted = params.get("heat") ?? "";
    if (HEAT_METRICS.some((m) => m.id === wanted)) this.select.value = wanted;
    this.select.addEventListener("change", () => {
      setParam("heat", this.select.value);
      this.draw();
    });
    const input = $("input");
    input.addEventListener("pointermove", (e) => this.tip(e));
    // A finger does not hover, so it taps the tile. This comes after its "pointerleave".
    input.addEventListener("click", (e) => this.tip(e));
    input.addEventListener("pointerleave", () => ($("tip").hidden = true));
  }

  show(heat: Heat | null): void {
    this.heat = heat;
    this.draw();
  }

  private cells(): number[] | null {
    return this.select.value ? (this.heat?.cells[this.select.value] ?? []) : null;
  }

  private draw(): void {
    const cells = this.cells();
    const metric = HEAT_METRICS.find((m) => m.id === this.select.value);
    this.stage.setHeat(cells);
    $("tip").hidden = true;
    const legend = $("legend");
    legend.hidden = !cells || !metric;
    if (!cells || !metric) return;
    if (cells.length === 0) {
      legend.replaceChildren(el("b", { textContent: metric.label }), "Nothing here");
      return;
    }
    const scale = new HeatScale(cells);
    const total = heatTotal(cells);
    const bar = el("div", { className: "rp-ramp" });
    bar.style.background = rampCss();
    legend.replaceChildren(
      el("b", { textContent: `${metric.label}: ${total.toLocaleString("en")} ${total === 1 ? metric.one : metric.many}` }),
      bar,
      el(
        "div",
        { className: "rp-ticks" },
        ...scale.ticks().map((n) => el("span", { textContent: n.toLocaleString("en") + (n === scale.top && scale.max > n ? "+" : "") }))
      )
    );
    const { walks = 0, guessedWalks = 0 } = this.heat ?? {};
    if (metric.id === "walk" && guessedWalks > 0) {
      const share = Math.round((guessedWalks / walks) * 100);
      legend.append(el("div", { textContent: `${share === 100 ? "All" : `${share}% of`} walks here are from before routes were logged, so only where they ended is counted.` }));
    }
  }

  private tip(e: MouseEvent): void {
    const tip = $("tip");
    const cells = this.cells();
    const metric = HEAT_METRICS.find((m) => m.id === this.select.value);
    const tile = cells?.length && metric && e.buttons === 0 ? this.stage.tileAt(e.clientX, e.clientY) : null;
    const hit = tile && cellAt(cells!, tile.x, tile.z);
    tip.hidden = !hit;
    if (!hit || !metric) return;
    const players = this.opts.optional ? "" : `, ${hit.players} daily player${hit.players === 1 ? "" : "s"}`;
    tip.textContent = `${hit.amount.toLocaleString("en")} ${hit.amount === 1 ? metric.one : metric.many}${players} (${tile!.x}, ${tile!.z})`;
    const box = $("stage").getBoundingClientRect();
    tip.style.left = `${Math.min(e.clientX - box.left + 14, box.width - tip.offsetWidth - 6)}px`;
    tip.style.top = `${Math.max(6, e.clientY - box.top - 34)}px`;
  }
}
