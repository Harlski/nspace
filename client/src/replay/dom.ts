/** Small helpers shared by the parts of `/replay.html`. */

/** Phones, upright and on their side. The same as in `replay.css`. */
export const SMALL_SCREEN = "(max-width: 760px), (max-height: 480px)";

export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]>,
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

export function status(text: string | null): void {
  $("status").hidden = text === null;
  if (text !== null) $("status").textContent = text;
}

export function press(root: HTMLElement, value: string): void {
  for (const b of root.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.value === value));
}

let hintTimer: ReturnType<typeof setTimeout> | undefined;

/** A line over the picture that goes away by itself, or stays until the next one. */
export function hint(text: string | null, stays = false): void {
  clearTimeout(hintTimer);
  $("hint").hidden = text === null;
  if (text === null) return;
  $("hint").textContent = text;
  if (!stays) hintTimer = setTimeout(() => ($("hint").hidden = true), 4000);
}

/** A button that stays in. */
export function toggle(id: string, on: boolean, onChange: (on: boolean) => void): void {
  const b = $(id);
  b.setAttribute("aria-pressed", String(on));
  b.addEventListener("click", () => {
    b.setAttribute("aria-pressed", String((on = !on)));
    onChange(on);
  });
}

export function utcTime(t: number): string {
  return `${new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;
}

export const params = new URLSearchParams(location.search);

export function setParam(key: string, value: string | null): void {
  if (value) params.set(key, value);
  else params.delete(key);
  history.replaceState(history.state, "", `?${params}`);
}

/** The address bar shows a visit. `push`: Back returns to what was there. */
export function setVisitInUrl(id: string, day: string | null, push: boolean): void {
  const heat = params.get("heat");
  for (const key of [...params.keys()]) params.delete(key);
  params.set("session", id);
  if (day) params.set("day", day);
  if (heat) params.set("heat", heat);
  if (push) history.pushState(null, "", `?${params}`);
  else history.replaceState(history.state, "", `?${params}`);
}

export function isTyping(e: KeyboardEvent): boolean {
  return e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && e.target.matches("input:not([type=checkbox]), select, textarea"));
}
