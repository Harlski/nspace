/** Small pieces of interface that the experience windows share. */
import type { CoursePartKind } from "./coursesTypes.js";

export type Child = Node | string | null | false | undefined;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false && c !== ""));
  return node;
}

/** `id` keeps the keyboard on the same button when the window is drawn again. */
export function button(id: string, className: string, label: Child, press: () => void): HTMLButtonElement {
  const b = el("button", className, label);
  b.type = "button";
  b.dataset.id = id;
  b.addEventListener("click", press);
  return b;
}

/** Replace what is in `box`, and give the keyboard back to where it was. */
export function redraw(box: HTMLElement, ...children: Child[]): void {
  const at = document.activeElement;
  const id = at instanceof HTMLElement && box.contains(at) ? at.dataset.id : undefined;
  const scroll = box.scrollTop;
  box.replaceChildren(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false && c !== ""));
  box.scrollTop = scroll;
  if (id) box.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

const PATHS: Record<CoursePartKind | "undo" | "share" | "run" | "guide" | "people" | "lock", string> = {
  spawn: '<circle cx="12" cy="12" r="8"/><path d="M10 8.5v7l6-3.5z" fill="currentColor"/>',
  checkpoint: '<path d="M6 21V4h12l-3 4 3 4H6"/>',
  finish: '<path d="M5 21V4h14v9H5M9.7 4v9M14.3 4v9M5 8.5h14"/>',
  coin: '<path d="m12 3.500 2.600 5.300 5.900.9-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.9z"/>',
  wall: '<path d="M3 5h18v14H3zM3 9.700h18M3 14.300h18M9 5v4.700M15 5v4.700M6 9.700v4.600M12 9.700v4.600M18 9.700v4.600M9 14.300V19M15 14.300V19"/>',
  plate: '<path d="M4 17h16v3H4zM7 17v-3h10v3M12 3v7m-3-3 3 3 3-3"/>',
  switch: '<rect x="3" y="7" width="18" height="10" rx="5"/><circle cx="16" cy="12" r="2.500" fill="currentColor"/>',
  timer: '<circle cx="12" cy="13" r="7.500"/><path d="M12 9v4l2.500 2M9.500 2.500h5"/>',
  gate: '<path d="M4 21V5h16v16M8 5v16M12 5v16M16 5v16M4 11h16"/>',
  platform: '<path d="M5 14h14v4H5zM3 9h18M6 6 3 9l3 3M18 6l3 3-3 3"/>',
  drop: '<path d="M4 5h16v5H4zM12 13v7m-3.500-3.500L12 20l3.500-3.500M9 5l1.500 2.500L9 10"/>',
  random: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01" stroke-width="3"/>',
  counter: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v5M8 21h8M8 8v4M12 8v4M16 8v4"/>',
  undo: '<path d="M9 7H15a5 5 0 0 1 0 10H8M9 3 5 7l4 4"/>',
  share: '<path d="M12 15V4m-4 4 4-4 4 4M5 13v7h14v-7"/>',
  guide: '<path d="M12 6.500C10 5 7 4.500 3.500 5v13c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500v13"/>',
  lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  run: '<path d="M7 5v14l12-7z" fill="currentColor"/>',
  people: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 2.500-6.500 6.500-6.500s6.500 2.500 6.500 6.500M16 5a3.500 3.500 0 0 1 0 6.500M18 14.300c2.200.9 3.500 2.900 3.500 5.700"/>',
};

export function icon(name: keyof typeof PATHS): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "cwc-icon");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = PATHS[name];
  return svg;
}
