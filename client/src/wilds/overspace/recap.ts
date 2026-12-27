/**
 * What happened, told once: large while you arrive, then small in a corner for as long as you stay.
 * It never takes a tap: the island under it is there to walk on. Upright phones have a sheet
 * instead of the small one (see sheet.ts).
 */
import { wt } from "../i18n.js";
import { el, layer, story, type Knockout } from "./story.js";

/** How long the large version stays. */
const LARGE_MS = 5200;

const CSS = `
.wos{position:fixed;z-index:39;pointer-events:none;-webkit-user-select:none;user-select:none;display:flex;flex-direction:column;align-items:center;text-align:center;color:#fff;font:700 14px/1.35 Muli,Mulish,system-ui,sans-serif;transition:opacity .8s ease;opacity:0}
.wos.in{opacity:1}
.wos .big,.wos .small{transition:opacity .7s ease,transform .7s cubic-bezier(.2,.8,.2,1)}
.wos .big{position:absolute;left:0;right:0;top:0;display:flex;flex-direction:column;align-items:center;gap:6px;padding:0 14px}
.wos .big h2{margin:0;font:900 clamp(30px,8vmin,60px)/1 Muli,Mulish,system-ui,sans-serif;letter-spacing:.01em;text-shadow:0 3px 0 rgba(10,14,34,.55),0 6px 26px rgba(10,14,34,.5)}
.wos p{margin:0;text-shadow:0 1px 2px rgba(10,14,34,.8),0 0 14px rgba(10,14,34,.55)}
.wos .big p{font-size:clamp(14px,2.6vmin,18px)}
.wos .big .where{font-weight:800}
.wos .small{position:absolute;top:0;left:10px;right:10px;margin:0 auto;width:fit-content;max-width:300px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:6px;padding:9px 14px;border-radius:16px;background:rgba(31,35,72,.74);border:1px solid rgba(255,255,255,.14);opacity:0;transform:translateY(-10px)}
.wos .small p{text-shadow:none}
.wos .small b{font-weight:900}
.wos .small .hint{font-size:13px;opacity:.85}
.wos .items{display:flex;flex-wrap:wrap;justify-content:center;gap:5px}
.wos .items span{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:99px;background:rgba(255,255,255,.1);font-size:13px}
.wos .stays{font-size:12px;opacity:.8}
.wos.settled .big{opacity:0;transform:translateY(-14px) scale(.92)}
.wos.settled .small{opacity:1;transform:none}
.wos.leaving{opacity:0}
.wos.wide .small{margin:0;max-width:min(300px,34%);align-items:flex-start;text-align:left}
.wos.wide .items{justify-content:flex-start}
.wos.app .big h2{font-size:44px}
.wos.app .big p{font-size:17px}
.wos.app .small{display:none}
@media (prefers-reduced-motion:reduce){.wos .big,.wos .small{transition:opacity .4s ease;transform:none!important}}
`;

export class Recap {
  private readonly root = el("div", "wos");
  private readonly big = el("div", "big");
  private readonly small = el("div", "small");
  private settle: ReturnType<typeof setTimeout> | null = null;

  /** `frame`: the game picture on the page (it does not fill the window on every phone). */
  constructor(
    private readonly what: Knockout | null,
    private readonly frame: () => DOMRect
  ) {
    const style = document.createElement("style");
    style.textContent = CSS;
    this.root.append(style, this.big, this.small);
    this.root.setAttribute("role", "status");
    this.relabel();
    layer().append(this.root);
    this.place(false);
  }

  relabel(): void {
    this.big.replaceChildren(el("h2", "", wt("ko.title")));
    this.small.replaceChildren();
    if (this.what) {
      const s = story(this.what);
      if (this.what.enemy) this.big.append(el("p", "", s.headline));
      const where = el("p", "where", s.where);
      where.style.color = s.tint;
      this.big.append(where);
      this.small.append(el("p", "", s.headline), ...s.details());
    }
    this.small.append(el("p", "hint", wt("over.hint")));
  }

  /** The island comes into view. After a reload there is nothing to tell but the way out. */
  show(): void {
    this.root.classList.add("in");
    if (!this.what) this.root.classList.add("settled");
    else this.settle = setTimeout(() => this.root.classList.add("settled"), LARGE_MS);
  }

  /** The large version has been read. */
  isSettled(): boolean {
    return this.root.classList.contains("settled");
  }

  /** Keep it over the game picture, below the top bar. `app`: an upright phone, without that bar. */
  place(app: boolean): void {
    const r = this.frame();
    const s = this.root.style;
    s.left = `${r.left}px`;
    s.width = `${r.width}px`;
    s.top = app ? "calc(28px + env(safe-area-inset-top, 0px))" : `${r.top + (r.height < 480 ? 58 : 96)}px`;
    this.root.classList.toggle("app", app);
    // Room beside the island: out of the way of what is above it.
    this.root.classList.toggle("wide", r.width >= 1.4 * r.height || r.width >= 760);
  }

  /** On the way up: nothing left to say. */
  leave(): void {
    this.root.classList.add("leaving");
  }

  dispose(): void {
    if (this.settle !== null) clearTimeout(this.settle);
    this.root.remove();
  }
}
