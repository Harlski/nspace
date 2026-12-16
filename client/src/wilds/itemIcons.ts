/**
 * Item icons. Most Wilds items use the emoji from the server defs, but some have no fitting
 * emoji (there is no "cooked fish" in Unicode, and 🍤 reads as shrimp), so those get a small
 * inline SVG drawn here. Use these helpers wherever an item icon is shown in the DOM; the
 * emoji from defs stays the fallback for canvas text.
 */
import type { WildsDefs } from "./types.js";

const STYLE_ID = "wilds-ico-style";
const CSS = `.wilds-ico{display:inline-block;width:1.35em;height:1.16em;vertical-align:-.2em;object-fit:contain;pointer-events:none;user-select:none}.wilds-cell .wilds-ico{vertical-align:middle}`;

/** Grilled fish: golden-brown body, char stripes, a crisp tail and a wisp of steam. */
const COOKED_FISH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="1 2 58 50">
<defs>
<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c063"/><stop offset=".55" stop-color="#d98a2b"/><stop offset="1" stop-color="#9c5418"/></linearGradient>
<clipPath id="c"><path d="M8 35c6-11 17-16 29-16 9 0 15 5 19 12-4 7-10 12-19 12-12 0-23-4-29-8z"/></clipPath>
</defs>
<path d="M13 35 L2 22 Q8 35 2 48z" fill="#8a4613" stroke="#4a2408" stroke-width="2" stroke-linejoin="round"/>
<path d="M8 35c6-11 17-16 29-16 9 0 15 5 19 12-4 7-10 12-19 12-12 0-23-4-29-8z" fill="url(#b)" stroke="#4a2408" stroke-width="2.4" stroke-linejoin="round"/>
<g clip-path="url(#c)" stroke="#3b1c06" stroke-width="3.2" stroke-linecap="round" opacity=".8">
<path d="M18 46 L30 18"/><path d="M27 47 L39 19"/><path d="M36 47 L47 21"/>
</g>
<path d="M22 22c4-4 10-6 16-6l-3 4z" fill="#a85d1c" stroke="#4a2408" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M49 28c1 2 1 4-1 6" fill="none" stroke="#4a2408" stroke-width="1.8" stroke-linecap="round"/>
<circle cx="51.5" cy="29.5" r="2.3" fill="#fff8e6" stroke="#2a1404" stroke-width="1.2"/>
<circle cx="51.9" cy="29.6" r="1" fill="#2a1404"/>
<path d="M26 14c-2-3 2-5 0-8M34 13c-2-3 2-5 0-8" fill="none" stroke="#e8eef7" stroke-width="2" stroke-linecap="round" opacity=".85"/>
</svg>`;

const CUSTOM_SVG: Record<string, string> = {
  cookedFish: COOKED_FISH_SVG,
};

const urls = new Map<string, string>();
function svgUrl(id: string): string | null {
  const svg = CUSTOM_SVG[id];
  if (!svg) return null;
  let u = urls.get(id);
  if (!u) {
    u = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    urls.set(id, u);
  }
  return u;
}

function ensureStyle(): void {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = CSS;
  document.head.appendChild(st);
}

/** The emoji (or id) for text-only places such as canvas labels. */
export function itemIconText(id: string, defs: WildsDefs | null | undefined): string {
  return defs?.items[id]?.icon ?? id;
}

/** A DOM node for the item's icon: the drawn SVG when there is one, else the emoji as text. */
export function itemIconNode(id: string, defs: WildsDefs | null | undefined): Node {
  const url = svgUrl(id);
  if (!url) return document.createTextNode(itemIconText(id, defs));
  ensureStyle();
  const img = document.createElement("img");
  img.className = "wilds-ico";
  img.src = url;
  img.alt = defs?.items[id]?.name ?? id;
  img.draggable = false;
  return img;
}

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** HTML for the item's icon, for markup built as a string. */
export function itemIconHtml(id: string, defs: WildsDefs | null | undefined): string {
  const url = svgUrl(id);
  if (!url) return escapeHtml(itemIconText(id, defs));
  ensureStyle();
  return `<img class="wilds-ico" src="${url}" alt="${escapeHtml(defs?.items[id]?.name ?? id)}" draggable="false">`;
}
