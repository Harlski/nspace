/** The parts every window shares: its frame (`window.css`), its head, and the ways out of it. */
import { getSharedTranslator, t } from "@nspace/i18n";
import type { OverlayBackStack } from "./overlayBackStack.js";
import { paged, type Pages } from "./pages.js";

const svg = (path: string): string =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
export const BACK_ICON = svg("M15 5l-7 7 7 7");
export const CLOSE_ICON = svg("M6 6l12 12M18 6L6 18");

export type WindowHead = {
  root: HTMLElement;
  title: HTMLHeadingElement;
  back: HTMLButtonElement;
  close: HTMLButtonElement;
  /** For a head that is made anew each time: call it when it goes. */
  forget: () => void;
};

/** ‹ title ✕. ‹ goes one step back inside the window and hides at its first step, ✕ closes it. */
export function windowHead(o: { id?: string; title?: string; onClose: () => void; onBack?: () => void }): WindowHead {
  const root = document.createElement("header");
  root.className = "gw__head";
  const button = (cls: string, icon: string, run: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.innerHTML = icon;
    b.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      run();
    });
    return b;
  };
  const back = button("gw__back", BACK_ICON, () => o.onBack?.());
  back.hidden = true;
  const title = document.createElement("h2");
  title.className = "gw__title";
  if (o.id) title.id = o.id;
  title.textContent = o.title ?? "";
  const close = button("gw__close", CLOSE_ICON, o.onClose);
  root.append(back, title, close);
  return { root, title, back, close, forget: labelWaysOut(back, close) };
}

/** Names for ‹ and ✕ in the player's language, also after they switch it. Returns what ends that. */
export function labelWaysOut(back: HTMLElement | null, close: HTMLElement | null): () => void {
  const label = (): void => {
    back?.setAttribute("aria-label", t("common.back"));
    close?.setAttribute("aria-label", t("common.close"));
  };
  label();
  return getSharedTranslator().subscribe(label);
}

export type GameWindow = {
  root: HTMLElement;
  panel: HTMLElement;
  head: WindowHead;
  body: HTMLElement;
  /** Below the pages: the page buttons on the left, then what the window puts there. */
  foot: HTMLElement;
  pages: Pages;
  /** Closes it for good. For a window that is made anew each time. */
  destroy: () => void;
};

/**
 * A whole window with all of it: frame, head, pages, a tap beside it, the back button and Escape.
 * It is open while `root.hidden` is false. `onBack` goes one step back inside and returns true;
 * without it (or when it returns nothing) the window closes.
 */
export function gameWindow(o: {
  parent: HTMLElement;
  id: string;
  className?: string;
  /** Beside the player, who goes on playing: a tap next to the window is not for the window. */
  dock?: boolean;
  onClose: () => void;
  onBack?: () => boolean | void;
}): GameWindow {
  const div = (cls: string): HTMLElement => {
    const el = document.createElement("div");
    el.className = cls;
    return el;
  };
  const root = div(`gw${o.dock ? " gw--dock" : ""} ${o.className ?? ""}`.trim());
  root.hidden = true;
  if (!o.dock) {
    const shade = div("gw__shade");
    shade.setAttribute("aria-hidden", "true");
    shade.addEventListener("click", o.onClose);
    root.append(shade);
  }
  const panel = div("gw__panel");
  panel.setAttribute("role", "dialog");
  const goBack = (): boolean | void => o.onBack?.() || o.onClose();
  const head = windowHead({ id: `${o.id}-window-title`, onClose: o.onClose, onBack: goBack });
  panel.setAttribute("aria-labelledby", head.title.id);
  const body = div("gw__body");
  const foot = div("gw__foot");
  panel.append(head.root, body, foot);
  const pages = paged(body, { slot: foot });
  root.append(panel);
  o.parent.append(root);
  watchLayer(root, o.id, goBack);
  const destroy = (): void => {
    root.hidden = true;
    head.forget();
    pages.destroy();
    root.remove();
  };
  return { root, panel, head, body, foot, pages, destroy };
}

/**
 * A yes or no question on top of everything. It is gone once answered; "no" is also a tap beside
 * it, the back button and Escape. Returns what takes it away without an answer.
 */
export function ask(o: {
  parent: HTMLElement;
  id: string;
  className?: string;
  title: string;
  /** One or more lines. */
  text?: string | readonly string[];
  /** Something to read letter by letter, such as an address. */
  detail?: string;
  yes: string;
  no?: string;
  /** Yes throws something away: it is red, and no has the focus. */
  danger?: boolean;
  onYes: () => void;
  onNo?: () => void;
}): () => void {
  const gone = (): void => w.destroy();
  const no = (): void => {
    gone();
    o.onNo?.();
  };
  const w = gameWindow({ parent: o.parent, id: o.id, className: `gw--ask ${o.className ?? ""}`.trim(), onClose: no });
  w.head.title.textContent = o.title;
  const button = (cls: string, label: string, run: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `gw__btn ${cls}`.trim();
    b.textContent = label;
    b.addEventListener("click", run);
    return b;
  };
  const line = (cls: string, text: string): void => {
    if (!text) return;
    const p = document.createElement("p");
    p.className = cls;
    p.textContent = text;
    w.body.append(p);
  };
  for (const text of [o.text ?? ""].flat()) line("gw__text", text);
  line("gw__detail", o.detail ?? "");
  const noBtn = button("", o.no ?? t("common.cancel"), no);
  const yesBtn = button(o.danger ? "gw__btn--danger" : "gw__btn--primary", o.yes, () => {
    gone();
    o.onYes();
  });
  w.foot.append(noBtn, yesBtn);
  w.root.hidden = false;
  (o.danger ? noBtn : yesBtn).focus({ preventScroll: true });
  return gone;
}

// --- Where the picture of the game is ---------------------------------------------------------

/** Biggest height seen for this width: much less than that means that the keyboard is up. */
const fullHeight = new Map<number, number>();
let lastFrame: Parameters<typeof syncWindowFrame> | null = null;

/** Call whenever the picture of the game or the bar at its top changes size. */
export function syncWindowFrame(letterbox: HTMLElement, topBar: HTMLElement, phone: boolean): void {
  if (!lastFrame) {
    // On-screen keyboards that lie over the page.
    window.visualViewport?.addEventListener("resize", () => lastFrame && syncWindowFrame(...lastFrame));
  }
  lastFrame = [letterbox, topBar, phone];
  const r = letterbox.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return;
  const view = window.visualViewport;
  const bottom = view && view.scale < 1.05 ? Math.min(r.bottom, view.offsetTop + view.height) : r.bottom;
  const height = Math.max(0, bottom - r.top);
  const html = document.documentElement;
  const set = (name: string, value: number): void => html.style.setProperty(name, `${Math.round(value * 100) / 100}px`);
  set("--gw-left", r.left);
  set("--gw-top", r.top);
  set("--gw-width", r.width);
  set("--gw-height", height);
  set("--gw-head", Math.max(0, topBar.getBoundingClientRect().bottom - r.top));
  if (!phone) return;
  const width = Math.round(window.innerWidth);
  const seen = Math.max(fullHeight.get(width) ?? 0, height);
  fullHeight.set(width, seen);
  html.classList.toggle("nspace-keyboard", height < seen * 0.78);
}

// --- Back button and Escape ---------------------------------------------------------------------

type Layer = { id: string; onBack: () => boolean | void };

let backStack: OverlayBackStack | null = null;
const layers: Layer[] = [];
let nextId = 0;

/** The game's back stack; from now on every window below answers to it. */
export function useBackStack(stack: OverlayBackStack | null): void {
  backStack = stack;
}

/**
 * Something is open that the phone's back button and Escape have to close. Call what it returns
 * once it is closed. `onBack` closes it, or goes one step back inside and returns true.
 */
export function layerOpened(id: string, onBack: () => boolean | void): () => void {
  const layer: Layer = { id: `${id}:${++nextId}`, onBack };
  let popping = false;
  if (!layers.length) window.addEventListener("keydown", onEscape, true);
  layers.push(layer);
  const stack = backStack;
  stack?.push(layer.id, () => {
    popping = true;
    try {
      if (onBack() === true) return true;
      forget();
      return false;
    } finally {
      popping = false;
    }
  });
  const forget = (): boolean => {
    const at = layers.indexOf(layer);
    if (at < 0) return false;
    layers.splice(at, 1);
    if (!layers.length) window.removeEventListener("keydown", onEscape, true);
    return true;
  };
  return () => {
    // While the back button closes it, the back stack removes the entry itself.
    if (forget() && !popping) stack?.dismiss(layer.id);
  };
}

/** Something is open that hears the keys before the game does. */
export const isLayerOpen = (): boolean => layers.length > 0 || !!backStack?.top();

/** Escape does what the back button does, before anything else hears of it. */
function onEscape(e: KeyboardEvent): void {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  const top = layers.at(-1);
  if (!top) return;
  const front = backStack?.top();
  // Something on top that looks after Escape itself.
  if (front && front !== top.id) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  top.onBack();
}

/** Windows of the shared frame that are open, for what has to make room for them (`window.css`). */
const openFrames = new Set<HTMLElement>();
function noteFrame(root: HTMLElement, open: boolean): void {
  if (!root.classList.contains("gw") || root.classList.contains("gw--ask")) return;
  if (open) openFrames.add(root);
  else openFrames.delete(root);
  document.documentElement.classList.toggle("nspace-window-open", openFrames.size > 0);
}

/** The same for an element that is there all the time and opens by losing `hidden`. */
export function watchLayer(root: HTMLElement, id: string, onBack: () => boolean | void): void {
  let closed: (() => void) | null = null;
  const sync = (): void => {
    const open = !root.hidden && root.isConnected;
    noteFrame(root, open);
    if (open && !closed) closed = layerOpened(id, onBack);
    else if (!open && closed) {
      closed();
      closed = null;
    }
  };
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["hidden"] });
  sync();
}
