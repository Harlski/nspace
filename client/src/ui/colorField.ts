/**
 * The one way to choose a color, everywhere in the game: a square (pale to strong, dark to light),
 * a bar with all hues next to it, and the color code to read or type.
 */
import { t } from "@nspace/i18n";
import "./color-field.css";
import { clampColorRgb, formatColorRgbHex, hsvToRgbNumber, previewColorRgbHex, rgbToHsv, tryParseColorRgbHex } from "../game/blockStyle.js";

/** While a finger moves, `onCommit` runs at most this often. */
const COMMIT_EVERY_MS = 120;

export type ColorField = {
  root: HTMLElement;
  /** Below the current color: room for a button of the window, such as a pipette. */
  side: HTMLElement;
  rgb(): number;
  /** Shows a color that came from elsewhere. Nobody is told, and a finger on the field goes first. */
  set(rgb: number): void;
};

export function createColorField(o: {
  label: string;
  /** Every step while dragging or typing: show it at once. */
  onInput?: (rgb: number) => void;
  /** To send or store: now and then while dragging, and always the last one. */
  onCommit?: (rgb: number) => void;
}): ColorField {
  const div = (cls: string, parent: HTMLElement): HTMLElement => {
    const el = document.createElement("div");
    el.className = cls;
    parent.append(el);
    return el;
  };
  const root = document.createElement("div");
  root.className = "color-field";
  root.dataset.pageKeep = "";
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", o.label);
  const slider = (cls: string, label: string, max: number): HTMLElement => {
    const el = div(cls, root);
    el.setAttribute("role", "slider");
    el.tabIndex = 0;
    el.setAttribute("aria-label", label);
    el.setAttribute("aria-valuemin", "0");
    el.setAttribute("aria-valuemax", String(max));
    el.dataset.noSwipe = "";
    return el;
  };
  const square = slider("color-field__square", t("color.square"), 100);
  const dot = div("color-field__dot", square);
  const bar = slider("color-field__hue", t("color.hue"), 359);
  bar.setAttribute("aria-orientation", "vertical");
  const mark = div("color-field__mark", bar);
  const side = div("color-field__side", root);
  const code = document.createElement("input");
  code.type = "text";
  code.className = "color-field__code";
  code.maxLength = 7;
  code.spellcheck = false;
  code.autocomplete = "off";
  code.setAttribute("autocapitalize", "off");
  code.setAttribute("aria-label", t("color.code"));
  side.append(code);

  let hsv = { h: 0, s: 1, v: 1 };
  let rgb = 0xff0000;
  /** The color before typing, for Escape. */
  let before = rgb;
  let held = false;
  let timer = 0;

  function paint(): void {
    const css = formatColorRgbHex(rgb);
    root.style.setProperty("--color-hue", String(hsv.h));
    root.style.setProperty("--color-now", css);
    dot.style.left = `${hsv.s * 100}%`;
    dot.style.top = `${(1 - hsv.v) * 100}%`;
    mark.style.top = `${(hsv.h / 360) * 100}%`;
    bar.setAttribute("aria-valuenow", String(Math.round(hsv.h) % 360));
    square.setAttribute("aria-valuenow", String(Math.round(hsv.s * 100)));
    square.setAttribute("aria-valuetext", t("color.square.value", { strong: Math.round(hsv.s * 100), light: Math.round(hsv.v * 100) }));
    if (document.activeElement !== code) code.value = css;
  }

  /** Gray has no hue and black has nothing at all: then the bar and the dot stay where they are. */
  function take(next: number): void {
    rgb = clampColorRgb(next);
    const to = rgbToHsv(rgb);
    hsv = { h: to.s && to.v ? to.h : hsv.h, s: to.v ? to.s : hsv.s, v: to.v };
  }

  function commit(): void {
    clearTimeout(timer);
    timer = 0;
    o.onCommit?.(rgb);
  }

  function changed(done: boolean): void {
    paint();
    o.onInput?.(rgb);
    if (done) commit();
    else timer ||= window.setTimeout(commit, COMMIT_EVERY_MS);
  }

  function move(next: Partial<typeof hsv>, done: boolean): void {
    const fit = (n: number): number => Math.max(0, Math.min(1, n));
    const to = { ...hsv, ...next };
    hsv = { h: Math.max(0, Math.min(359.9, to.h)), s: fit(to.s), v: fit(to.v) };
    rgb = hsvToRgbNumber(hsv.h, hsv.s, hsv.v);
    changed(done);
  }

  function drag(el: HTMLElement, at: (x: number, y: number) => Partial<typeof hsv>): void {
    const pick = (e: PointerEvent): void => {
      const r = el.getBoundingClientRect();
      const part = (n: number, size: number): number => Math.max(0, Math.min(1, n / Math.max(1, size)));
      move(at(part(e.clientX - r.left, r.width), part(e.clientY - r.top, r.height)), false);
    };
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      code.blur();
      held = true;
      el.setPointerCapture(e.pointerId);
      pick(e);
    });
    el.addEventListener("pointermove", (e) => {
      if (el.hasPointerCapture(e.pointerId)) pick(e);
    });
    // Also when the finger leaves the screen or the window closes under it.
    el.addEventListener("lostpointercapture", () => {
      held = false;
      commit();
    });
  }
  drag(square, (x, y) => ({ s: x, v: 1 - y }));
  drag(bar, (_x, y) => ({ h: y * 360 }));

  function keys(el: HTMLElement, by: (key: string, step: number) => Partial<typeof hsv> | null): void {
    el.addEventListener("keydown", (e) => {
      const next = by(e.key, e.shiftKey ? 3 : 1);
      if (!next) return;
      e.preventDefault();
      e.stopPropagation();
      move(next, true);
    });
  }
  keys(square, (key, step) => {
    const d = 0.03 * step;
    if (key === "ArrowLeft") return { s: hsv.s - d };
    if (key === "ArrowRight") return { s: hsv.s + d };
    if (key === "ArrowUp") return { v: hsv.v + d };
    if (key === "ArrowDown") return { v: hsv.v - d };
    return null;
  });
  keys(bar, (key, step) => {
    if (key === "ArrowUp" || key === "ArrowLeft") return { h: (hsv.h - 5 * step + 360) % 360 };
    if (key === "ArrowDown" || key === "ArrowRight") return { h: (hsv.h + 5 * step) % 360 };
    return null;
  });

  code.addEventListener("focus", () => {
    before = rgb;
    code.select();
  });
  code.addEventListener("input", () => {
    const typed = previewColorRgbHex(code.value);
    if (typed === null) return;
    take(typed);
    changed(false);
  });
  code.addEventListener("blur", () => {
    const to = tryParseColorRgbHex(code.value) ?? before;
    if (to === rgb && to === before) return paint();
    take(to);
    changed(true);
  });
  // Letters are for the code, not shortcuts of the game.
  code.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      code.value = formatColorRgbHex(before);
      code.blur();
    } else if (e.key === "Enter") code.blur();
  });

  paint();
  return {
    root,
    side,
    rgb: () => rgb,
    set(next) {
      if (held || document.activeElement === code || clampColorRgb(next) === rgb) return;
      take(next);
      paint();
    },
  };
}
