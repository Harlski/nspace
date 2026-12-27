/** Land HUD: whose zone you step into, what you can do here, your zones, and the buy and pay panels. */
import { t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconTexture.js";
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
  paying: { tiles: number; price: string; state: "ready" | "opening" | "confirming"; test: boolean } | null;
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
/** Most rows on one page of a list, and the height one takes. */
const PAGE_MAX = 5;
const PLACE_PX = 58;
/** Height the rest of the screen needs beside the list. */
const PAGE_ROOM_PX = 230;
const ROAD =
  '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#0582CA"/><path fill="#fff" d="M16.5 9h2.6v5h1.8V9h2.6l5.5 22h-8.1v-5h-1.8v5H11zm2.6 8v5h1.8v-5z"/></svg>';
const MUTE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4.3 3 3 4.3l2 2V20l4-4h5.7l5 5 1.3-1.3zM21 5a2 2 0 0 0-2-2H8.5L20.7 15.2c.2-.3.3-.8.3-1.2z"/></svg>';
const BLOCK =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM4.5 12A7.5 7.5 0 0 1 16.5 6L6 16.5A7.5 7.5 0 0 1 4.5 12zM12 19.5c-1.7 0-3.2-.5-4.5-1.5L18 7.5a7.5 7.5 0 0 1-6 12z"/></svg>';
const PENCIL =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 17.2V21h3.8L17.8 9.9l-3.7-3.7L3 17.2zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7L20.7 7z"/></svg>';

const CSS = `
.land-hud{position:fixed;inset:0;pointer-events:none;z-index:40;color:#fff;font:700 14px/1.3 Mulish,Muli,system-ui,sans-serif;-webkit-user-select:none;user-select:none}
.land-hud *{box-sizing:border-box}
.land-hud button{font:inherit;color:inherit;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.land-top{position:absolute;left:calc(10px + env(safe-area-inset-left,0px));top:calc(var(--land-top,56px) + 8px);display:flex;flex-direction:column;align-items:flex-start;gap:6px;max-width:calc(100% - 165px)}
.land-name{position:absolute;left:50%;top:30%;display:flex;align-items:center;gap:10px;width:max-content;max-width:calc(100% - 24px);min-height:52px;padding:6px 20px 6px 8px;border-radius:26px;background:rgba(31,35,72,.94);font-size:18px;font-weight:800;opacity:0;transform:translate(-50%,8px);transition:opacity .25s,transform .25s}
.land-name.on{opacity:1;transform:translate(-50%,0)}
.land-name img,.land-name svg{width:40px;height:40px;flex:none}
.land-name div{min-width:0}
.land-name small{display:block;font-size:12px;font-weight:700;opacity:.75}
.land-name span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (prefers-reduced-motion:reduce){.land-name{transition:none;transform:translate(-50%,0)}}
.land-places{display:flex;flex-direction:column;gap:6px}
.land-row>.land-btn.land-turn{flex:none;width:44px;min-height:44px;border-radius:22px;padding:0;font-size:20px}
.land-row>.land-price{flex:1;min-width:0}
.land-price span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.land-page{flex:none;min-width:40px;text-align:center;font-variant-numeric:tabular-nums}
.land-place{flex:1;min-width:0;display:flex;align-items:center;gap:12px;min-height:52px;padding:6px 14px 6px 8px;border:0;border-radius:12px;background:rgba(255,255,255,.12);text-align:left;cursor:pointer}
.land-place:disabled{opacity:.5;cursor:default}
.land-place svg{width:40px;height:40px;flex:none}
.land-pencil{flex:none;width:44px;height:52px;padding:12px;border:0;border-radius:12px;background:rgba(255,255,255,.12);cursor:pointer}
.land-pencil.on{background:#D94432}
.land-who{cursor:default}
.land-who img{width:36px;height:36px;flex:none}
.land-none{padding:18px 8px;text-align:center;font-weight:600}
.land-pencil svg{display:block;width:20px;height:20px}
.land-panel input{flex:1;min-width:0;height:44px;padding:0 14px;border:0;border-radius:12px;background:rgba(255,255,255,.12);color:#fff;font:700 16px Mulish,Muli,system-ui,sans-serif;-webkit-user-select:text;user-select:text}
.land-panel input::placeholder{color:rgba(255,255,255,.55)}
.land-place span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.land-place small{flex:none;font-size:12px;opacity:.75}
.land-acts{display:flex;flex-wrap:wrap;gap:6px}
.land-btn{pointer-events:auto;min-height:36px;padding:0 14px;border:0;border-radius:18px;background:rgba(31,35,72,.92);cursor:pointer;white-space:nowrap}
.land-btn:active{transform:scale(.97)}
.land-btn:disabled{opacity:.4;cursor:default}
.land-btn.main{background:linear-gradient(135deg,#265DD7,#0582CA)}
.land-btn.go{background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348;font-weight:800}
.land-panel{pointer-events:auto;position:absolute;left:50%;bottom:calc(var(--land-bottom,10px) + 8px);transform:translateX(-50%);width:min(360px,calc(100% - 20px));padding:14px;border-radius:16px;background:rgba(31,35,72,.96);box-shadow:0 8px 24px rgba(0,0,0,.4);display:flex;flex-direction:column;gap:10px}
.land-panel[hidden],.land-panel:empty,.land-acts[hidden]{display:none}
.land-row{display:flex;align-items:center;gap:8px}
.land-row>.land-btn{flex:1;min-width:0;padding:0 8px;background:rgba(255,255,255,.12)}
.land-row>.land-btn.on{background:#fff;color:#1F2348}
.land-row>.land-btn.go{flex:2;background:linear-gradient(135deg,#E9B213,#EC991C)}
.land-step{flex:1;display:flex;align-items:center;justify-content:space-between;border-radius:18px;background:rgba(255,255,255,.12);font-variant-numeric:tabular-nums}
.land-step button{width:36px;height:36px;border:0;background:none;font-size:18px;cursor:pointer}
.land-say{min-height:18px;text-align:center;font-size:13px}
.land-say.strong{color:#FFC43D}
.land-price{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-height:28px;font-size:13px}
.land-price b{font-size:20px;font-weight:800;font-variant-numeric:tabular-nums}
.land-test{align-self:center;padding:2px 10px;border-radius:8px;background:#7a3dff;font-size:12px}
.land-toast{position:absolute;left:50%;top:calc(var(--land-top,56px) + 100px);transform:translateX(-50%);max-width:min(340px,calc(100% - 24px));padding:9px 16px;border-radius:18px;background:rgba(31,35,72,.96);text-align:center;opacity:0;transition:opacity .2s}
.land-toast.on{opacity:1}
.land-undo{pointer-events:auto;position:absolute;left:50%;top:calc(var(--land-top,56px) + 146px);transform:translateX(-50%);display:flex;align-items:center;gap:12px;width:max-content;max-width:calc(100% - 24px);padding:6px 6px 6px 16px;border-radius:26px;background:rgba(31,35,72,.96);box-shadow:0 8px 24px rgba(0,0,0,.4)}
.land-undo[hidden]{display:none}
.land-undo .land-btn{min-height:40px;border-radius:20px;background:#fff;color:#1F2348;font-weight:800}
.land-toast.warn{background:#D94432}
@media (max-width:600px) and (min-height:501px){.land-panel{bottom:var(--land-bottom,8px)}}
@media (max-height:500px){.land-panel{gap:6px;padding:8px;bottom:var(--land-bottom,8px)}.land-top{left:calc(215px + env(safe-area-inset-left,0px));max-width:calc(100% - 465px)}.land-name{top:42%}}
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

export class LandHud {
  private readonly root = el("div", "land-hud");
  private readonly nameEl = el("div", "land-name");
  private nameTimer = 0;
  private readonly acts = el("div", "land-acts");
  private readonly panel = el("div", "land-panel");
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
  /** Page of the open list. */
  private page = 0;
  private naming: { id: number; field: HTMLInputElement } | null = null;

  constructor(private readonly a: LandHudActions) {
    this.toastEl.setAttribute("role", "status");
    this.nameEl.setAttribute("role", "status");
    this.undoEl.setAttribute("role", "status");
    this.undoEl.hidden = true;
    const top = el("div", "land-top");
    top.append(this.acts);
    this.root.append(top, this.nameEl, this.panel, this.toastEl, this.undoEl);
    // Taps on the HUD must not walk the player.
    for (const ev of ["pointerdown", "pointerup", "click", "wheel"]) {
      this.root.addEventListener(ev, (e) => e.stopPropagation());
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
    host.append(this.root);
  }

  unmount(): void {
    this.root.remove();
    this.offerUndo(0);
    this.hideName();
    this.drawn = "";
    this.frameKey = "";
  }

  /** Stay inside the game frame, below its top bar and above the avatar button. */
  syncFrame(): void {
    const r = this.a.frameRect();
    if (r.width <= 0) return;
    const bar = document.querySelector(".hud-top-wrap")?.getBoundingClientRect();
    const avatar = document.querySelector(".player-menu__trigger-row")?.getBoundingClientRect();
    const top = bar && bar.height > 0 ? bar.bottom - r.top : 56;
    const bottom = avatar && avatar.height > 0 ? r.bottom - avatar.top + 8 : 10;
    const key = [r.left, r.top, r.width, r.height, top, bottom].map(Math.round).join();
    if (key === this.frameKey) return;
    this.frameKey = key;
    const st = this.root.style;
    st.inset = `${r.top}px auto auto ${r.left}px`;
    st.width = `${r.width}px`;
    st.height = `${r.height}px`;
    st.setProperty("--land-top", `${Math.round(top)}px`);
    st.setProperty("--land-bottom", `${Math.round(bottom)}px`);
  }

  toast(text: string, tone: "info" | "warn"): void {
    this.toastEl.textContent = text;
    this.toastEl.className = `land-toast on ${tone}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove("on"), TOAST_MS);
  }

  /** A room was just placed: say so, with a way back for this long. 0 takes the offer away. */
  offerUndo(ms: number): void {
    clearTimeout(this.undoTimer);
    this.undoEl.hidden = ms <= 0;
    if (ms <= 0) return;
    this.undoEl.replaceChildren(el("span", "", t("land.roomPlaced")), this.button(t("land.undo"), this.a.undoRoom));
    this.undoTimer = window.setTimeout(() => this.offerUndo(0), ms);
  }

  render(v: LandHudView): void {
    this.view = v;
    if (!v.places?.some((p) => p.id === this.naming?.id)) this.naming = null;
    const listed = v.places || v.visitors || v.rooms;
    if (!listed) this.page = 0;
    const key = JSON.stringify([v, this.naming?.id, this.page, listed && this.perPage()]);
    if (key === this.drawn) return;
    this.drawn = key;
    const typing = this.naming !== null && document.activeElement === this.naming.field;
    const rows = v.buying
      ? this.buyRows(v.buying, v.ownsLand)
      : v.placing
        ? this.placingRows(v.placing)
        : v.rooms
          ? this.roomRows(v.rooms)
          : v.paying
            ? this.payRows(v.paying)
            : v.places
              ? this.placeRows(v.places)
              : v.visitors
                ? this.visitorRows(v.visitors)
                : [];
    this.acts.hidden = rows.length > 0;
    this.acts.replaceChildren(...this.actions(v));
    this.panel.hidden = rows.length === 0;
    this.panel.replaceChildren(...rows);
    if (typing) this.naming?.field.focus();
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

  private placeRows(places: LandPlace[]): HTMLElement[] {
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
        else if (e.key === "Escape") this.setNaming(null);
      };
      return [
        this.row(naming.field),
        this.row(this.button(t("land.cancel"), () => this.setNaming(null)), this.button(t("land.save"), save, "go")),
      ];
    }
    return this.pagedRows(places, this.a.closePlaces, (p) => {
      const b = el("button", "land-place");
      b.type = "button";
      b.disabled = p.here;
      const size = p.here ? t("land.youAreHere") : t("land.tiles", { tiles: p.tiles.toLocaleString("en-US") });
      b.append(shapeOf(p.parts), el("span", "", p.given || p.unnamed), el("small", "", size));
      b.addEventListener("click", () => this.a.visit(p.id));
      return this.row(b, this.iconButton(PENCIL, t("land.rename"), p.given || p.unnamed, () => this.setNaming(p)));
    });
  }

  private visitorRows(people: LandVisitorWire[]): HTMLElement[] {
    if (people.length === 0) {
      return [el("div", "land-none", t("land.noVisitors")), this.row(this.button(t("land.close"), this.a.closeVisitors))];
    }
    return this.pagedRows(people, this.a.closeVisitors, (p) => {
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
  }

  private roomRows(rooms: NonNullable<LandHudView["rooms"]>): HTMLElement[] {
    if (rooms.length === 0) {
      return [el("div", "land-none", t("land.noRooms")), this.row(this.button(t("land.close"), this.a.closeRooms))];
    }
    const list = this.pagedRows(rooms, this.a.closeRooms, (r) => {
      const b = el("button", "land-place");
      b.type = "button";
      b.disabled = !r.fits;
      const size = `${r.w}×${r.h}`;
      const box = { minX: 0, minZ: 0, maxX: r.w - 1, maxZ: r.h - 1 };
      b.append(shapeOf([box]), el("span", "", r.name), el("small", "", r.fits ? size : t("land.needs", { size })));
      b.addEventListener("click", () => this.a.pickRoom(r.id));
      return this.row(b);
    });
    return [el("div", "land-say", t("land.roomsAreCopies")), ...list];
  }

  private placingRows(p: NonNullable<LandHudView["placing"]>): HTMLElement[] {
    const turn = (sign: string, label: string, clockwise: boolean): HTMLButtonElement => {
      const b = this.button(sign, () => this.a.turn(clockwise), "land-turn");
      b.setAttribute("aria-label", label);
      b.title = label;
      return b;
    };
    const what = this.priceRow(p.name, `${p.w}×${p.h}`);
    const rows = [this.row(what, turn("↺", t("land.turnLeft"), false), turn("↻", t("land.turnRight"), true))];
    const hint = !p.ok ? "outside" : !p.pinned ? "choose" : p.replaces > 0 ? "replaces" : "move";
    const strong = hint === "outside" || hint === "replaces";
    rows.push(el("div", `land-say${strong ? " strong" : ""}`, t(`land.place.${hint}`, { n: p.replaces })));
    if (p.offScreen && p.pinned) rows.push(this.row(this.button(t("land.walkThere"), this.a.walkThere)));
    const go = this.button(t("land.placeHere"), this.a.place, "go");
    go.disabled = !p.ok || !p.pinned || p.busy;
    rows.push(this.row(this.button(t("land.cancel"), this.a.cancelPlace), go));
    return rows;
  }

  private iconButton(icon: string, does: string, what: string, run: () => void): HTMLButtonElement {
    const b = el("button", "land-pencil");
    b.type = "button";
    b.innerHTML = icon;
    b.title = does;
    b.setAttribute("aria-label", `${does}: ${what}`);
    b.addEventListener("click", run);
    return b;
  }

  /** One page of a list, with buttons to turn pages when there are more. */
  private pagedRows<T>(items: T[], onClose: () => void, rowOf: (item: T) => HTMLElement): HTMLElement[] {
    const per = this.perPage();
    const pages = Math.ceil(items.length / per);
    this.page = Math.min(this.page, pages - 1);
    const list = el("div", "land-places");
    // A short last page keeps the panel as tall as the others.
    if (pages > 1) list.style.minHeight = `${per * PLACE_PX - 6}px`;
    list.append(...items.slice(this.page * per, (this.page + 1) * per).map(rowOf));
    const close = this.button(t("land.close"), onClose);
    if (pages < 2) return [list, this.row(close)];
    const turn = (sign: string, label: string, by: number): HTMLButtonElement => {
      const b = this.button(sign, () => this.turnPage(by), "land-turn");
      b.setAttribute("aria-label", label);
      b.disabled = this.page + by < 0 || this.page + by >= pages;
      return b;
    };
    return [
      list,
      this.row(
        turn("‹", t("land.prevPage"), -1),
        el("span", "land-page", `${this.page + 1} / ${pages}`),
        turn("›", t("land.nextPage"), 1),
        close
      ),
    ];
  }

  /** As many rows as fit without scrolling. */
  private perPage(): number {
    const fit = Math.floor((this.a.frameRect().height - PAGE_ROOM_PX) / PLACE_PX);
    return Math.max(2, Math.min(PAGE_MAX, fit));
  }

  private turnPage(by: number): void {
    this.page += by;
    if (this.view) this.render(this.view);
  }

  private setNaming(p: LandPlace | null): void {
    this.naming = null;
    if (p) {
      const field = el("input");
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
    const b = el("button", `land-btn ${cls}`, label);
    b.type = "button";
    b.addEventListener("click", run);
    return b;
  }

  private actions(v: LandHudView): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (v.zone?.mine) {
      if (v.selling) out.push(this.button(t("land.grow"), this.a.grow));
      out.push(this.button(t("land.visitors"), this.a.showVisitors));
    } else if (v.zone) {
      out.push(this.button(t("land.toPath"), this.a.toPath));
    }
    if (v.ownsLand) out.push(this.button(t("land.myLand"), this.a.showPlaces));
    if (v.goldGifts) out.push(this.button(t(v.zone ? "gold.giftHere" : "gold.gift"), this.a.giftGold));
    if (v.selling) out.push(this.button(t("land.buy"), this.a.buy, v.ownsLand ? "" : "main"));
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

  private buyRows(m: NonNullable<LandHudView["buying"]>, ownsLand: boolean): HTMLElement[] {
    const mode = (label: string, grow: boolean): HTMLButtonElement =>
      this.button(label, () => this.a.setGrow(grow), m.grow === grow ? "on" : "");
    const rows = [
      ...(ownsLand ? [this.row(mode(t("land.newZone"), false), mode(t("land.growMine"), true))] : []),
      this.row(
        ...SIZES.map((n) => this.button(`${n}×${n}`, () => this.a.resize(n, n), m.w === n && m.h === n ? "on" : ""))
      ),
      this.row(
        this.stepper(t("land.width"), m.w, (d) => this.a.resize(m.w + d, m.h)),
        this.stepper(t("land.depth"), m.h, (d) => this.a.resize(m.w, m.h + d))
      ),
    ];
    const all = m.w * m.h;
    const count = m.tiles < all ? t("land.tilesOf", { tiles: m.tiles, all }) : t("land.tiles", { tiles: m.tiles });
    const off = m.percentOff > 0 ? ` · ${t("land.percentOff", { percent: m.percentOff })}` : "";
    if (!m.problem) rows.push(this.priceRow(count + off, m.price));
    if (m.offScreen && m.pinned && !m.problem) {
      rows.push(this.row(this.button(t("land.walkThere"), this.a.walkThere)));
    } else {
      const hint = m.joins ? "joins" : m.separate ? "separate" : m.pinned ? "move" : "choose";
      rows.push(el("div", `land-say${m.joins ? " strong" : ""}`, t(`land.say.${m.problem ?? hint}`, { w: m.w, h: m.h })));
    }
    const go = this.button(t(m.sent ? "land.reserving" : m.joins ? "land.buyJoin" : "land.buyNow"), this.a.confirm, "go");
    go.disabled = m.problem !== null || !m.pinned || m.sent;
    rows.push(this.row(this.button(t("land.cancel"), this.a.cancel), go));
    return rows;
  }

  private payRows(p: NonNullable<LandHudView["paying"]>): HTMLElement[] {
    const rows = [this.priceRow(t("land.tiles", { tiles: p.tiles }), p.price)];
    if (p.test) rows.push(el("div", "land-test", t("land.testPay")));
    const say = el("div", "land-say");
    if (p.state === "confirming") say.textContent = t("land.confirming");
    else say.append(this.clock);
    const go = this.button(t("land.pay", { price: p.price }), this.a.pay, "go");
    go.disabled = p.state === "opening" || (p.test && p.state === "confirming");
    // Once sent, paying again would be a mistake: only the cancelled wallet comes back here.
    const buttons = p.state === "confirming" ? [] : [this.row(this.button(t("land.cancel"), this.a.cancelOrder), go)];
    rows.push(say, ...buttons);
    return rows;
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
