/**
 * The Overspace on an upright phone: the picture fills the screen, and a sheet at the bottom holds
 * the story and the one button there is. The button walks you to the portal first; only under it
 * does it let you leave.
 */
import { wt } from "../i18n.js";
import { BUZZ, buzz } from "./haptics.js";
import { el, layer, story, type Knockout } from "./story.js";

/** On `<html>` while the sheet stands in for the game's bars (see the rules below). */
const APP_CLASS = "nspace-overspace-app";
/** A tap meant for "walk there" must not land on "leave" as you arrive. */
const CHANGE_GUARD_MS = 800;
/** How far to drag before the sheet follows. */
const DRAG_PX = 28;
/** On a short screen it starts folded: the picture behind it comes first. */
const LARGEST_PART = 0.35;

const CSS = `
html.${APP_CLASS} :is(.hud-top-wrap,.hud-bar,.hud-bottom-left,.player-menu,.hud-portal-enter){visibility:hidden!important;pointer-events:none!important}
.wos-app{position:fixed;inset:0;z-index:40;pointer-events:none;overflow:hidden;color:#fff;font:600 15px/1.4 Muli,Mulish,system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.wos-app[hidden]{display:none}
.wos-app button{font:inherit;color:inherit;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.wos-app .menu{position:absolute;top:calc(10px + env(safe-area-inset-top,0px));right:calc(10px + env(safe-area-inset-right,0px));width:48px;height:48px;padding:0;border-radius:50%;display:grid;place-items:center;background:rgba(20,23,48,.42);pointer-events:auto;opacity:0;transition:opacity .4s ease,background .2s ease}
.wos-app.up .menu{opacity:1}
.wos-app .menu:active{background:rgba(20,23,48,.7)}
.wos-app .menu svg{width:24px;height:24px;fill:currentColor}
.wos-app .sheet{position:absolute;left:0;right:0;bottom:0;box-sizing:border-box;padding:0 20px calc(20px + env(safe-area-inset-bottom,0px));border-radius:28px 28px 0 0;background:#1b1f41;box-shadow:0 -1px 0 rgba(255,255,255,.07),0 -10px 40px rgba(5,8,28,.38);pointer-events:auto;touch-action:none;transform:translateY(110%);transition:transform .5s cubic-bezier(.05,.7,.1,1)}
.wos-app.up .sheet{transform:translateY(var(--drag,0px))}
.wos-app.dragging .sheet{transition:none}
.wos-app .handle{height:28px;display:grid;place-items:center}
.wos-app .handle::before{content:"";width:32px;height:4px;border-radius:2px;background:rgba(255,255,255,.36)}
.wos-app h2{margin:0;font:800 20px/26px Muli,Mulish,system-ui,sans-serif;text-wrap:balance}
.wos-app p{margin:0}
.wos-app .where{margin-top:2px;font-weight:700}
.wos-app .more{display:grid;grid-template-rows:0fr;transition:grid-template-rows .4s cubic-bezier(.2,0,0,1),opacity .25s ease;opacity:0}
.wos-app .more>div{overflow:hidden;display:flex;flex-direction:column;gap:10px}
.wos-app .more>div>:first-child{margin-top:14px}
.wos-app.open .more{grid-template-rows:1fr;opacity:1}
.wos-app .items{display:flex;flex-wrap:wrap;gap:8px}
.wos-app .items span{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;box-sizing:border-box;border-radius:8px;background:rgba(255,255,255,.09)}
.wos-app .stays{color:rgba(255,255,255,.72);font-size:14px}
.wos-app.short .handle{height:22px}
.wos-app.short .handle::before,.wos-app.short .more{display:none}
.wos-app .go{position:relative;overflow:hidden;display:block;width:100%;height:56px;margin-top:18px;border-radius:28px;font-weight:800;font-size:16px;background:rgba(255,255,255,.13);transition:background .3s ease,transform .15s ease,box-shadow .3s ease}
.wos-app .go:active{transform:scale(.98)}
.wos-app .go::before{content:"";position:absolute;inset:0;background:radial-gradient(100% 100% at 100% 100%,#265dd7,#0582ca);opacity:0;transition:opacity .35s ease}
.wos-app .go.ready::before{opacity:1}
.wos-app .go.ready{box-shadow:0 6px 20px rgba(5,130,202,.45)}
.wos-app .go>span{position:relative}
.wos-app .go i{position:absolute;width:20px;height:20px;margin:-10px;border-radius:50%;background:rgba(255,255,255,.32);animation:wos-ripple .55s cubic-bezier(.2,0,0,1) forwards}
@keyframes wos-ripple{to{transform:scale(38);opacity:0}}
.wos-app.off{z-index:8}
.wos-app.off .sheet{transform:translateY(110%)}
.wos-app.off .menu{top:calc(var(--hud-below-top-wrap,56px) + 8px);background:rgba(20,23,48,.85)}
.wos-app.leaving .sheet{transform:translateY(110%);transition-duration:.35s;transition-timing-function:cubic-bezier(.3,0,.8,.15)}
.wos-app.leaving .menu{opacity:0;pointer-events:none}
@media (prefers-reduced-motion:reduce){.wos-app .sheet,.wos-app .more,.wos-app .go{transition-duration:.01s}.wos-app .go i{display:none}}
`;

const ICON_MENU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/></svg>';
const ICON_CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.3 5.7a1 1 0 0 0-1.4 0L12 10.6 7.1 5.7a1 1 0 0 0-1.4 1.4l4.9 4.9-4.9 4.9a1 1 0 1 0 1.4 1.4l4.9-4.9 4.9 4.9a1 1 0 0 0 1.4-1.4L13.4 12l4.9-4.9a1 1 0 0 0 0-1.4Z"/></svg>';

export type SheetActions = {
  /** Walk to the portal. */
  walk(): void;
  leave(): void;
};

export class Sheet {
  private readonly root = el("div", "wos-app");
  private readonly head = el("div");
  private readonly more = el("div");
  private readonly go = el("button", "go") as HTMLButtonElement;
  private readonly goText = el("span");
  private readonly menu = el("button", "menu") as HTMLButtonElement;
  private ready = false;
  private changedAt = -Infinity;
  /** The player asked for the game's own bars. */
  private aside = false;
  private shown = false;
  private shrunk = false;
  private readonly sheet = el("section", "sheet");

  constructor(
    private readonly what: Knockout | null,
    private readonly actions: SheetActions
  ) {
    const style = document.createElement("style");
    style.textContent = CSS;
    const { sheet } = this;
    const grab = el("div");
    grab.append(el("div", "handle"), this.head);
    const more = el("div", "more");
    more.append(this.more);
    this.go.type = this.menu.type = "button";
    this.go.append(this.goText);
    sheet.append(grab, more, this.go);
    this.root.append(style, this.menu, sheet);
    this.root.hidden = true;
    this.root.classList.add("open");
    this.relabel();
    this.go.addEventListener("pointerdown", (e) => this.ripple(e));
    this.go.addEventListener("click", () => this.press());
    this.menu.addEventListener("click", () => {
      buzz(BUZZ.tap);
      this.aside = !this.aside;
      this.sync();
    });
    this.dragging(grab, sheet);
    layer().append(this.root);
  }

  relabel(): void {
    const s = this.what ? story(this.what) : null;
    this.head.replaceChildren(el("h2", "", s?.headline ?? wt("ko.title")));
    if (s) {
      const where = el("p", "where", s.where);
      where.style.color = s.tint;
      this.head.append(where);
    }
    // What to do next is on the button.
    const details = s?.details() ?? [];
    this.more.replaceChildren(...details);
    this.root.classList.toggle("short", details.length === 0);
    this.label();
  }

  private label(): void {
    this.goText.textContent = wt(this.ready ? "over.leave" : "over.toPortal");
    this.go.classList.toggle("ready", this.ready);
    this.menu.innerHTML = this.aside ? ICON_CLOSE : ICON_MENU;
    this.menu.setAttribute("aria-label", wt(this.aside ? "over.closeMenu" : "over.menu"));
  }

  /** `on`: this is an upright phone. `up`: time for the sheet to come in. `ready`: under the portal. */
  update(on: boolean, up: boolean, ready: boolean): void {
    // On the way out it keeps what it said when it was pressed.
    if (ready !== this.ready && !this.root.classList.contains("leaving")) {
      this.ready = ready;
      this.changedAt = performance.now();
      this.label();
      if (ready && on) buzz(BUZZ.tap);
    }
    if (on !== !this.root.hidden) {
      this.root.hidden = !on;
      this.shown = false;
    }
    if (up !== this.shown) {
      this.shown = up;
      // From below the edge, also when it was not laid out until now.
      if (this.sheet.offsetHeight > this.root.offsetHeight * LARGEST_PART) this.shrink();
    }
    this.sync();
  }

  /** Down to the essentials, once; the player can pull it up again. */
  shrink(): void {
    if (this.shrunk) return;
    this.shrunk = true;
    this.root.classList.remove("open");
  }

  /** How much of the picture it takes, in pixels. */
  height(): number {
    return this.shown && !this.aside && !this.root.classList.contains("leaving") ? this.sheet.offsetHeight : 0;
  }

  private sync(): void {
    const on = !this.root.hidden;
    this.root.classList.toggle("up", this.shown);
    if (this.root.classList.contains("off") !== this.aside) {
      this.root.classList.toggle("off", this.aside);
      this.label();
    }
    document.documentElement.classList.toggle(APP_CLASS, on && !this.aside);
  }

  private press(): void {
    if (performance.now() - this.changedAt < CHANGE_GUARD_MS) return;
    buzz(BUZZ.tap);
    if (this.ready) this.actions.leave();
    else this.actions.walk();
  }

  private ripple(e: PointerEvent): void {
    const r = this.go.getBoundingClientRect();
    const drop = el("i");
    drop.style.left = `${e.clientX - r.left}px`;
    drop.style.top = `${e.clientY - r.top}px`;
    drop.addEventListener("animationend", () => drop.remove());
    this.go.append(drop);
  }

  /** Pull it down to see more of the picture, up to read. A tap on the top does either. */
  private dragging(grab: HTMLElement, sheet: HTMLElement): void {
    let from: number | null = null;
    let dy = 0;
    grab.addEventListener("pointerdown", (e) => {
      from = e.clientY;
      dy = 0;
      grab.setPointerCapture(e.pointerId);
      this.root.classList.add("dragging");
    });
    grab.addEventListener("pointermove", (e) => {
      if (from === null) return;
      dy = e.clientY - from;
      // It gives a little; the rest happens on letting go.
      const give = Math.sign(dy) * Math.min(46, Math.abs(dy) * 0.45);
      sheet.style.setProperty("--drag", `${Math.max(0, give)}px`);
    });
    const end = (): void => {
      if (from === null) return;
      from = null;
      this.root.classList.remove("dragging");
      sheet.style.removeProperty("--drag");
      const open = this.root.classList.contains("open");
      if (Math.abs(dy) < 6) this.root.classList.toggle("open", !open);
      else if (Math.abs(dy) >= DRAG_PX) this.root.classList.toggle("open", dy < 0);
    };
    grab.addEventListener("pointerup", end);
    grab.addEventListener("pointercancel", end);
  }

  leave(): void {
    this.aside = false;
    this.root.classList.add("leaving");
    this.sync();
  }

  dispose(): void {
    this.root.remove();
    document.documentElement.classList.remove(APP_CLASS);
  }
}
