/** Land HUD: whose zone you step into, what you can do here, your zones, and the buy and pay panels. */
import { t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { notes } from "../ui/notes.js";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { gameWindow, type GameWindow } from "../ui/window.js";
import type { LandSpot } from "./placement.js";
import { boundsOf, rectDepth, rectWidth, type LandRect } from "./rules.js";
import type { LandRoomChoice, LandVisitorWire } from "./types.js";

/** A zone you own, as listed under My land. `unnamed`: what to call it while you have given it no name. */
export type LandPlace = { id: number; parts: LandRect[]; given: string; unnamed: string; tiles: number; here: boolean };

export type LandHudView = {
  zone: { mine: boolean } | null;
  ownsLand: boolean;
  selling: boolean;
  /** goldRoom: players can gift one. */
  goldGifts: boolean;
  /** Your zones, while the list is open. */
  places: LandPlace[] | null;
  /** Visitors to your zones, while that list is open. */
  visitors: LandVisitorWire[] | null;
  /** Your rooms, while you pick one to place. `fits`: on some land of yours. */
  rooms: Array<LandRoomChoice & { fits: boolean }> | null;
  placing: {
    name: string;
    w: number;
    h: number;
    /** The whole room is on your land there. */
    ok: boolean;
    /** Blocks that would go. */
    replaces: number;
    pinned: boolean;
    /** Waiting for the server: for the room to show, or to place it. */
    busy: boolean;
    offScreen: boolean;
  } | null;
  buying: {
    /** Extending a zone you own, rather than starting a new one. */
    grow: boolean;
    /** This would join two or more of your zones. */
    joins: boolean;
    /** A new zone right beside your own land. */
    separate: boolean;
    w: number;
    h: number;
    /** What the selection gets you. */
    tiles: number;
    price: string;
    /** Discount already in the price. */
    percentOff: number;
    problem: LandSpot["problem"];
    /** Chosen, as opposed to following the mouse. */
    pinned: boolean;
    sent: boolean;
    /** The spot is out of view. */
    offScreen: boolean;
  } | null;
  /** `away`: the player looks at something else meanwhile. */
  paying: { tiles: number; price: string; state: "ready" | "opening" | "confirming"; test: boolean; away: boolean } | null;
};

export type LandHudActions = {
  frameRect(): DOMRect;
  buy(): void;
  grow(): void;
  setGrow(grow: boolean): void;
  cancel(): void;
  confirm(): void;
  pay(): void;
  cancelOrder(): void;
  /** Leave the payment for now, or come back to it. */
  payLater(later: boolean): void;
  /** Another window opened: whatever was going on here ends. */
  leave(): void;
  walkThere(): void;
  resize(w: number, h: number): void;
  pickRoom(id: string): void;
  closeRooms(): void;
  place(): void;
  cancelPlace(): void;
  turn(clockwise: boolean): void;
  undoRoom(): void;
  showPlaces(): void;
  visit(zoneId: number): void;
  rename(zoneId: number, name: string): void;
  closePlaces(): void;
  showVisitors(): void;
  closeVisitors(): void;
  restrict(address: string, state: LandVisitorWire["state"]): void;
  toPath(): void;
  giftGold(): void;
};

const STYLE_ID = "land-hud-style";
const SIZES = [10, 15, 25] as const;
const TOAST_MS = 3200;
const NAME_MS = 2600;
/** Same limit as the server. */
const NAME_MAX = 24;
const ROAD =
  '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#0582CA"/><path fill="#fff" d="M16.5 9h2.6v5h1.8V9h2.6l5.5 22h-8.1v-5h-1.8v5H11zm2.6 8v5h1.8v-5z"/></svg>';
const MUTE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4.3 3 3 4.3l2 2V20l4-4h5.7l5 5 1.3-1.3zM21 5a2 2 0 0 0-2-2H8.5L20.7 15.2c.2-.3.3-.8.3-1.2z"/></svg>';
const BLOCK =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM4.5 12A7.5 7.5 0 0 1 16.5 6L6 16.5A7.5 7.5 0 0 1 4.5 12zM12 19.5c-1.7 0-3.2-.5-4.5-1.5L18 7.5a7.5 7.5 0 0 1-6 12z"/></svg>';
const PENCIL =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 17.2V21h3.8L17.8 9.9l-3.7-3.7L3 17.2zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7L20.7 7z"/></svg>';

const CSS = `
.land-hud{position:fixed;inset:0;pointer-events:none;z-index:38;color:#fff;font:700 14px/1.3 Mulish,Muli,system-ui,sans-serif;-webkit-user-select:none;user-select:none}
.land-hud *,.land-top *{box-sizing:border-box}
.land-hud button,.land-top button{font:inherit;color:inherit;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.land-top{display:flex;flex-direction:column;align-items:inherit;gap:6px;color:#fff;font:700 14px/1.3 Mulish,Muli,system-ui,sans-serif;-webkit-user-select:none;user-select:none}
.land-top:not(:has(>:not([hidden]):not(:empty))){display:none}
.land-name{position:absolute;left:50%;top:30%;display:flex;align-items:center;gap:10px;width:max-content;max-width:calc(100% - 24px);min-height:52px;padding:6px 20px 6px 8px;border-radius:26px;background:rgba(31,35,72,.94);font-size:18px;font-weight:800;opacity:0;transform:translate(-50%,8px);transition:opacity .25s,transform .25s}
.land-name.on{opacity:1;transform:translate(-50%,0)}
.land-name img,.land-name svg{width:40px;height:40px;flex:none}
.land-name div{min-width:0}
.land-name small{display:block;font-size:12px;font-weight:700;opacity:.75}
.land-name span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (prefers-reduced-motion:reduce){.land-name{transition:none;transform:translate(-50%,0)}}
.land-acts{display:flex;flex-wrap:wrap;gap:6px}
.land-btn{pointer-events:auto;min-height:36px;padding:0 14px;border:0;border-radius:18px;background:rgba(31,35,72,.92);cursor:pointer;white-space:nowrap}
.land-btn:active{transform:scale(.97)}
.land-btn:disabled{opacity:.4;cursor:default}
.land-btn.main{background:linear-gradient(135deg,#265DD7,#0582CA)}
.land-btn.go{background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348;font-weight:800}
.land-window .gw__body{display:flex;flex-direction:column;gap:8px;font-size:14px}
.land-row{display:flex;flex:none;align-items:center;gap:8px}
.land-row>.gw__btn{flex:1;min-width:0}
.land-row>.gw__btn[aria-pressed=true]{border-color:transparent;background:rgba(59,130,246,.4)}
.land-row>.gw__btn.land-icon{flex:none;width:44px;min-height:44px;padding:0;font-size:20px}
.land-window .land-icon svg{display:block;width:20px;height:20px;margin:auto}
.land-row>.gw__btn.land-icon.on{border-color:transparent;background:#b93629}
.land-place{flex:1;min-width:0;display:flex;align-items:center;gap:10px;min-height:44px;padding:2px 12px 2px 6px;text-align:left}
.land-place :is(svg,img){width:34px;height:34px;flex:none}
.land-place span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.land-place small{flex:none;font-size:12px;font-weight:600;color:#b6c1d4}
.land-who{box-sizing:border-box;border:1px solid transparent;font-weight:600}
.land-step{flex:1;min-width:0;font-size:13px;text-align:center;display:flex;align-items:center;justify-content:space-between;border-radius:9px;background:rgba(148,163,184,.14);font-weight:600;font-variant-numeric:tabular-nums}
.land-step button{width:44px;height:44px;padding:0;border:0;background:none;color:inherit;font:inherit;font-size:20px;cursor:pointer}
.land-say{margin:0;color:#c3cde0;line-height:1.4}
.land-say.strong{color:#ffc43d}
.land-row>.land-price{flex:1}
.land-price{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0;color:#c3cde0}
.land-price b{color:#fff;font-size:20px;font-weight:800;font-variant-numeric:tabular-nums}
.land-test{align-self:center;padding:2px 10px;border-radius:8px;background:#7a3dff;font-size:12px}
.land-toast{max-width:340px;padding:9px 16px;border-radius:18px;background:rgba(31,35,72,.96)}
.land-undo{pointer-events:auto;display:flex;align-items:center;gap:12px;padding:6px 6px 6px 16px;border-radius:26px;background:rgba(31,35,72,.96);box-shadow:0 8px 24px rgba(0,0,0,.4)}
.land-undo[hidden],.land-toast[hidden]{display:none}
.land-undo .land-btn{min-height:40px;border-radius:20px;background:#fff;color:#1F2348;font-weight:800}
.land-toast.warn{background:#D94432}
@media (max-height:500px){.land-name{top:42%}}
html.nspace-mobile-landscape.nspace-window-open .land-name{left:75%;max-width:45%}
/* As much of the game as possible stays in sight, as the spot is picked there. */
.land-window--pick{--gw-side:42%}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** A zone's outline, the same way up as on the minimap. */
function shapeOf(parts: readonly LandRect[]): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const b = boundsOf(parts);
  const side = Math.max(rectWidth(b), rectDepth(b));
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `${b.minX - (side - rectWidth(b)) / 2} ${b.minZ - (side - rectDepth(b)) / 2} ${side} ${side}`);
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("fill", "#21BCA5");
  path.setAttribute("d", parts.map((p) => `M${p.minX} ${p.minZ}h${rectWidth(p)}v${rectDepth(p)}h${-rectWidth(p)}z`).join(""));
  svg.append(path);
  return svg;
}

/** What the window has in it. `go`: the button at the bottom. */
type Shown = { title: string; rows: HTMLElement[]; go?: HTMLButtonElement; close: () => void };

export class LandHud {
  private readonly root = el("div", "land-hud");
  /** In the column at the top of the game. */
  private readonly top = el("div", "land-top");
  private readonly nameEl = el("div", "land-name");
  private nameTimer = 0;
  private readonly acts = el("div", "land-acts");
  /** Beside the player: land and rooms are picked in the game itself. */
  private w: GameWindow | null = null;
  private onClose = (): void => {};
  private readonly toastEl = el("div", "land-toast");
  private toastTimer = 0;
  private readonly undoEl = el("div", "land-undo");
  private undoTimer = 0;
  private frameKey = "";
  private readonly clock = el("span");
  /** What is on screen now, so a step or a server update never rebuilds a menu in use. */
  private drawn = "";
  private view: LandHudView | null = null;
  /** The zone being renamed. The field outlives a redraw, so nothing typed is lost. */
  private naming: { id: number; field: HTMLInputElement } | null = null;

  constructor(private readonly a: LandHudActions) {
    this.toastEl.setAttribute("role", "status");
    this.nameEl.setAttribute("role", "status");
    this.undoEl.setAttribute("role", "status");
    this.undoEl.hidden = true;
    this.toastEl.hidden = true;
    this.top.append(this.toastEl, this.undoEl, this.acts);
    this.root.append(this.nameEl);
    // Taps on the HUD must not walk the player.
    for (const ev of ["pointerdown", "pointerup", "click", "wheel"]) {
      for (const box of [this.root, this.top]) box.addEventListener(ev, (e) => e.stopPropagation());
    }
  }

  /** `host` has to be inside what goes fullscreen, or none of this shows there. */
  mount(host: HTMLElement): void {
    if (!document.getElementById(STYLE_ID)) {
      const s = el("style");
      s.id = STYLE_ID;
      s.textContent = CSS;
      document.head.append(s);
    }
    const hud = host.querySelector<HTMLElement>(".hud") ?? host;
    hud.append(this.root);
    notes(host).append(this.top);
    this.w = gameWindow({
      parent: hud,
      id: "land",
      className: "land-window",
      dock: true,
      onClose: () => this.onClose(),
      onBack: () => {
        if (!this.naming) return false;
        this.setNaming(null);
        return true;
      },
    });
  }

  unmount(): void {
    this.open(false);
    this.w?.pages.destroy();
    this.w?.root.remove();
    this.w = null;
    this.root.remove();
    this.top.remove();
    this.offerUndo(0);
    this.hideName();
    this.drawn = "";
    this.frameKey = "";
  }

  /** Stay inside the game frame. */
  syncFrame(): void {
    const r = this.a.frameRect();
    if (r.width <= 0) return;
    const key = [r.left, r.top, r.width, r.height].map(Math.round).join();
    if (key === this.frameKey) return;
    this.frameKey = key;
    const st = this.root.style;
    st.inset = `${r.top}px auto auto ${r.left}px`;
    st.width = `${r.width}px`;
    st.height = `${r.height}px`;
  }

  toast(text: string, tone: "info" | "warn"): void {
    this.toastEl.textContent = text;
    this.toastEl.className = `land-toast ${tone}`;
    this.toastEl.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toastEl.hidden = true), TOAST_MS);
  }

  /** A room was just placed: say so, with a way back for this long. 0 takes the offer away. */
  offerUndo(ms: number): void {
    clearTimeout(this.undoTimer);
    this.undoEl.hidden = ms <= 0;
    if (ms <= 0) return;
    this.undoEl.replaceChildren(el("span", "", t("land.roomPlaced")), this.pill(t("land.undo"), this.a.undoRoom));
    this.undoTimer = window.setTimeout(() => this.offerUndo(0), ms);
  }

  render(v: LandHudView): void {
    this.view = v;
    if (!v.places?.some((p) => p.id === this.naming?.id)) this.naming = null;
    const key = JSON.stringify([v, this.naming?.id]);
    if (key === this.drawn || !this.w) return;
    this.drawn = key;
    const typing = this.naming !== null && document.activeElement === this.naming.field;
    const shown = this.shown(v);
    this.acts.hidden = shown !== null;
    this.acts.replaceChildren(...this.actions(v));
    if (shown) {
      const { head, body, foot, pages } = this.w;
      this.onClose = shown.close;
      this.w.root.classList.toggle("land-window--pick", v.buying !== null || v.placing !== null);
      head.title.textContent = shown.title;
      head.back.hidden = this.naming === null;
      body.replaceChildren(...shown.rows);
      foot.replaceChildren(pages.bar, ...(shown.go ? [shown.go] : []));
    }
    this.open(shown !== null);
    if (typing) this.naming?.field.focus();
  }

  private open(on: boolean): void {
    if (!this.w || this.w.root.hidden !== on) return;
    this.w.root.hidden = !on;
    if (!on) return windowClosed("land");
    this.w.pages.first();
    windowOpened("land", this.a.leave);
  }

  private shown(v: LandHudView): Shown | null {
    if (v.buying) return this.buyRows(v.buying, v.ownsLand);
    if (v.placing) return this.placingRows(v.placing);
    if (v.rooms) return this.roomRows(v.rooms);
    if (v.paying && !v.paying.away) return this.payRows(v.paying);
    if (v.places) return this.placeRows(v.places);
    if (v.visitors) return this.visitorRows(v.visitors);
    return null;
  }

  /** The player is out on the paths, where the chat is everyone's. */
  showRoad(): void {
    const icon = el("div");
    icon.innerHTML = ROAD;
    this.popName(icon.firstElementChild!, t("land.worldSpace"), "");
  }

  /** Whose zone the player just stepped into. */
  showName(zone: { owner: string; name?: string; whose: string }): void {
    const face = el("img");
    face.alt = "";
    void identiconDataUrl(zone.owner).then((url) => (face.src = url));
    this.popName(face, zone.name ?? zone.whose, zone.name ? zone.whose : "");
  }

  /** Goes away by itself. */
  private popName(icon: Element, title: string, sub: string): void {
    const text = el("div");
    text.append(el("span", "", title));
    if (sub) text.append(el("small", "", sub));
    this.nameEl.replaceChildren(icon, text);
    this.nameEl.classList.add("on");
    clearTimeout(this.nameTimer);
    this.nameTimer = window.setTimeout(() => this.hideName(), NAME_MS);
  }

  hideName(): void {
    clearTimeout(this.nameTimer);
    this.nameEl.classList.remove("on");
  }

  private placeRows(places: LandPlace[]): Shown {
    const naming = this.naming;
    if (naming) {
      const save = (): void => {
        this.a.rename(naming.id, naming.field.value);
        this.setNaming(null);
      };
      naming.field.onkeydown = (e) => {
        // Letters typed here are not game keys.
        e.stopPropagation();
        if (e.key === "Enter" && !e.isComposing) save();
      };
      return { title: t("land.rename"), rows: [naming.field], go: this.go(t("land.save"), save), close: this.a.closePlaces };
    }
    const rows = places.map((p) => {
      const b = this.button("", () => this.a.visit(p.id), "land-place");
      b.disabled = p.here;
      const size = p.here ? t("land.youAreHere") : t("land.tiles", { tiles: p.tiles.toLocaleString("en-US") });
      b.append(shapeOf(p.parts), el("span", "", p.given || p.unnamed), el("small", "", size));
      return this.row(b, this.iconButton(PENCIL, t("land.rename"), p.given || p.unnamed, () => this.setNaming(p)));
    });
    return { title: t("land.myLand"), rows, close: this.a.closePlaces };
  }

  private visitorRows(people: LandVisitorWire[]): Shown {
    const rows = people.map((p) => {
      const who = el("div", "land-place land-who");
      const face = el("img");
      face.alt = "";
      void identiconDataUrl(p.address).then((url) => (face.src = url));
      const state = p.state ? t(`land.${p.state}`) : p.here ? t("land.isHere") : "";
      who.append(face, el("span", "", p.name), el("small", "", state));
      const toggle = (icon: string, what: "muted" | "blocked", on: string, off: string): HTMLButtonElement => {
        const active = p.state === what;
        const b = this.iconButton(icon, t(active ? off : on), p.name, () => this.a.restrict(p.address, active ? null : what));
        b.classList.toggle("on", active);
        return b;
      };
      return this.row(who, toggle(MUTE, "muted", "land.mute", "land.unmute"), toggle(BLOCK, "blocked", "land.block", "land.unblock"));
    });
    if (rows.length === 0) rows.push(this.say(t("land.noVisitors")));
    return { title: t("land.visitors"), rows, close: this.a.closeVisitors };
  }

  private roomRows(rooms: NonNullable<LandHudView["rooms"]>): Shown {
    const rows = rooms.map((r) => {
      const b = this.button("", () => this.a.pickRoom(r.id), "land-place");
      b.disabled = !r.fits;
      const size = `${r.w}×${r.h}`;
      const box = { minX: 0, minZ: 0, maxX: r.w - 1, maxZ: r.h - 1 };
      b.append(shapeOf([box]), el("span", "", r.name), el("small", "", r.fits ? size : t("land.needs", { size })));
      return this.row(b);
    });
    rows.unshift(this.say(t(rooms.length ? "land.roomsAreCopies" : "land.noRooms")));
    return { title: t("land.myRooms"), rows, close: this.a.closeRooms };
  }

  private placingRows(p: NonNullable<LandHudView["placing"]>): Shown {
    const hint = !p.ok ? "outside" : !p.pinned ? "choose" : p.replaces > 0 ? "replaces" : "move";
    const rows = [
      this.row(
        this.priceRow(`${p.w}×${p.h}`, ""),
        this.iconButton("↺", t("land.turnLeft"), "", () => this.a.turn(false)),
        this.iconButton("↻", t("land.turnRight"), "", () => this.a.turn(true))
      ),
      this.say(t(`land.place.${hint}`, { n: p.replaces }), hint === "outside" || hint === "replaces"),
    ];
    if (p.offScreen && p.pinned) rows.push(this.row(this.button(t("land.walkThere"), this.a.walkThere)));
    const go = this.go(t("land.placeHere"), this.a.place);
    go.disabled = !p.ok || !p.pinned || p.busy;
    return { title: p.name, rows, go, close: this.a.cancelPlace };
  }

  private iconButton(icon: string, does: string, what: string, run: () => void): HTMLButtonElement {
    const b = this.button("", run, "land-icon");
    b.innerHTML = icon;
    b.title = does;
    b.setAttribute("aria-label", what ? `${does}: ${what}` : does);
    return b;
  }

  private setNaming(p: LandPlace | null): void {
    this.naming = null;
    if (p) {
      const field = el("input", "gw__input");
      field.type = "text";
      field.maxLength = NAME_MAX;
      field.value = p.given;
      field.placeholder = p.unnamed;
      field.setAttribute("aria-label", t("land.rename"));
      this.naming = { id: p.id, field };
    }
    if (this.view) this.render(this.view);
    this.naming?.field.focus();
    this.naming?.field.select();
  }

  private button(label: string, run: () => void, cls = ""): HTMLButtonElement {
    const b = el("button", `gw__btn ${cls}`.trim(), label);
    b.type = "button";
    b.addEventListener("click", run);
    return b;
  }

  private go(label: string, run: () => void): HTMLButtonElement {
    return this.button(label, run, "gw__btn--primary");
  }

  /** In the column at the top. */
  private pill(label: string, run: () => void, cls = ""): HTMLButtonElement {
    const b = this.button(label, run);
    b.className = `land-btn ${cls}`.trim();
    return b;
  }

  private say(text: string, strong = false): HTMLElement {
    return el("p", `land-say${strong ? " strong" : ""}`, text);
  }

  private actions(v: LandHudView): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (v.paying?.away) out.push(this.pill(t("land.pay", { price: v.paying.price }), () => this.a.payLater(false), "go"));
    if (v.zone?.mine) {
      if (v.selling) out.push(this.pill(t("land.grow"), this.a.grow));
      out.push(this.pill(t("land.visitors"), this.a.showVisitors));
    } else if (v.zone) {
      out.push(this.pill(t("land.toPath"), this.a.toPath));
    }
    if (v.ownsLand) out.push(this.pill(t("land.myLand"), this.a.showPlaces));
    if (v.goldGifts) out.push(this.pill(t(v.zone ? "gold.giftHere" : "gold.gift"), this.a.giftGold));
    if (v.selling) out.push(this.pill(t("land.buy"), this.a.buy, v.ownsLand ? "" : "main"));
    return out;
  }

  private row(...items: HTMLElement[]): HTMLElement {
    const r = el("div", "land-row");
    r.append(...items);
    return r;
  }

  private priceRow(left: string, price: string): HTMLElement {
    const r = el("div", "land-price");
    r.append(el("span", "", left), el("b", "", price));
    return r;
  }

  private buyRows(m: NonNullable<LandHudView["buying"]>, ownsLand: boolean): Shown {
    const choice = (label: string, on: boolean, run: () => void): HTMLButtonElement => {
      const b = this.button(label, run);
      b.setAttribute("aria-pressed", String(on));
      return b;
    };
    const all = m.w * m.h;
    const count = m.tiles < all ? t("land.tilesOf", { tiles: m.tiles, all }) : t("land.tiles", { tiles: m.tiles });
    const off = m.percentOff > 0 ? ` · ${t("land.percentOff", { percent: m.percentOff })}` : "";
    const hint = m.joins ? "joins" : m.separate ? "separate" : m.pinned ? "move" : "choose";
    const rows = [
      // First what there is to know, then what can be changed.
      ...(m.problem ? [] : [this.priceRow(count + off, m.price)]),
      m.offScreen && m.pinned && !m.problem
        ? this.row(this.button(t("land.walkThere"), this.a.walkThere))
        : this.say(t(`land.say.${m.problem ?? hint}`, { w: m.w, h: m.h }), m.joins),
      ...(ownsLand
        ? [
            this.row(
              choice(t("land.newZone"), !m.grow, () => this.a.setGrow(false)),
              choice(t("land.growMine"), m.grow, () => this.a.setGrow(true))
            ),
          ]
        : []),
      this.row(...SIZES.map((n) => choice(`${n}×${n}`, m.w === n && m.h === n, () => this.a.resize(n, n)))),
      this.row(
        this.stepper(t("land.width"), m.w, (d) => this.a.resize(m.w + d, m.h)),
        this.stepper(t("land.depth"), m.h, (d) => this.a.resize(m.w, m.h + d))
      ),
    ];
    const go = this.go(t(m.sent ? "land.reserving" : m.joins ? "land.buyJoin" : "land.buyNow"), this.a.confirm);
    go.disabled = m.problem !== null || !m.pinned || m.sent;
    return { title: t("land.buy"), rows, go, close: this.a.cancel };
  }

  private payRows(p: NonNullable<LandHudView["paying"]>): Shown {
    const rows = [this.priceRow(t("land.tiles", { tiles: p.tiles }), p.price)];
    if (p.test) rows.push(el("div", "land-test", t("land.testPay")));
    const say = this.say("");
    if (p.state === "confirming") say.textContent = t("land.confirming");
    else say.append(this.clock);
    rows.push(say);
    // Once sent, paying again would be a mistake: only the cancelled wallet comes back here.
    if (p.state === "confirming") return { title: t("land.buy"), rows, close: () => this.a.payLater(true) };
    const go = this.go(t("land.pay", { price: p.price }), this.a.pay);
    go.disabled = p.state === "opening";
    return { title: t("land.buy"), rows, go, close: this.a.cancelOrder };
  }

  /** Time left to pay. Kept out of `render`, so the buttons are never rebuilt under a finger. */
  setClock(ms: number): void {
    const s = Math.ceil(ms / 1000);
    const text = t("land.held", { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` });
    if (this.clock.textContent !== text) this.clock.textContent = text;
  }

  private stepper(label: string, value: number, step: (delta: number) => void): HTMLElement {
    const box = el("div", "land-step");
    const make = (sign: string, delta: number): HTMLButtonElement => {
      const b = el("button", "", sign);
      b.type = "button";
      b.setAttribute("aria-label", `${label} ${sign}`);
      b.addEventListener("click", () => step(delta));
      return b;
    };
    box.append(make("−", -1), el("span", "", `${label} ${value}`), make("+", 1));
    return box;
  }
}
