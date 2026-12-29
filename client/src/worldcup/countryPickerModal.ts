/** Choosing a country: for the flag on the profile, and for goals in the World Cup season. */
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { createFlagImg } from "../ui/flags.js";
import { gameWindow, type GameWindow } from "../ui/window.js";
import { COUNTRIES, countryName, flagEmoji } from "./countries.js";

export type CountryPickerOptions = {
  parent: HTMLElement;
  currentCode: string | null;
  onPick: (code: string) => void;
  /** Optional reason line (e.g. "You scored! Pick your country."). */
  prompt?: string;
};

let open: GameWindow | null = null;

export function closeCountryPicker(): void {
  const w = open;
  if (!w) return;
  open = null;
  w.root.hidden = true;
  windowClosed("country");
  w.pages.destroy();
  w.root.remove();
}

export function showCountryPickerModal(opts: CountryPickerOptions): void {
  closeCountryPicker();
  const w = gameWindow({
    parent: opts.parent,
    id: "country",
    className: "country-window",
    onClose: closeCountryPicker,
  });
  w.head.title.textContent = "Pick your country";

  const search = document.createElement("input");
  search.type = "search";
  search.className = "gw__input country-window__search";
  search.placeholder = "Search countries…";
  search.setAttribute("aria-label", "Search countries");
  search.autocomplete = "off";
  search.spellcheck = false;
  w.head.root.after(search);

  const current = opts.currentCode?.toUpperCase() ?? null;
  const pick = (code: string): void => {
    closeCountryPicker();
    opts.onPick(code);
  };
  const render = (): void => {
    const q = search.value.trim().toLowerCase();
    const found = COUNTRIES.filter((c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q));
    const list = document.createElement("div");
    list.className = "country-window__list";
    for (const c of found) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "country-window__country";
      b.dataset.code = c.code;
      b.setAttribute("aria-pressed", String(c.code === current));
      b.append(createFlagImg(c.code) ?? "🏳️", c.name);
      b.addEventListener("click", () => pick(c.code));
      list.append(b);
    }
    const line = (text: string): HTMLElement => {
      const p = document.createElement("p");
      p.className = "gw__text country-window__say";
      p.textContent = text;
      return p;
    };
    const parts: HTMLElement[] = [];
    if (opts.prompt && !q) parts.push(line(opts.prompt));
    parts.push(found.length ? list : line("No matches"));
    w.body.replaceChildren(...parts);
    w.pages.first();
  };
  search.addEventListener("input", render);
  search.addEventListener("keydown", (e) => {
    // Typing is not for the game.
    e.stopPropagation();
    if (e.key !== "Enter") return;
    e.preventDefault();
    w.body.querySelector<HTMLButtonElement>("[data-code]")?.click();
  });
  render();
  open = w;
  windowOpened("country", closeCountryPicker);
  w.root.hidden = false;
  if (current) {
    const mine = w.body.querySelector(`[data-code="${current}"]`);
    if (mine) w.pages.show(mine);
  }
  // On a phone the keyboard would cover the list before anyone has seen it.
  if (!window.matchMedia("(pointer: coarse)").matches) search.focus();
}

export { countryName, flagEmoji };
