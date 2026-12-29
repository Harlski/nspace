/** Line icons for the Bottom Bar and its Player Menu (24px grid, drawn with currentColor). */
const ICONS = {
  atlas: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8ZM12 3v1M3 12h1M20 12h1M12 20v1"/>',
  friends: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-1a6.5 5 0 0 1 13 0v1M16 5a3.5 3.5 0 0 1 0 6.5M18 14c2.3.7 3.5 2.5 3.5 5v1"/>',
  homes: '<path d="m3 11 9-8 9 8M5 10v10h14V10M9 13l3-2 3 2v3l-3 2-3-2Z"/>',
  courses: '<path d="M5 21V4l4-1 6 2 5-1v10l-5 1-6-2-4 1M5 9l4-1 6 2 5-1M10 4v9M15 6v8"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  wardrobe: '<path d="M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0Z"/>',
  shop: '<path d="M5 8h14l1 12H4L5 8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  bag: '<path d="M6 10a6 6 0 0 1 12 0v10H6V10Z"/><path d="M10 4V3h4v1M9 20v-6h6v6M9.5 10h5"/>',
  achievements:
    '<path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4a3 3 0 0 0 3.5 4M17 6h3a3 3 0 0 1-3.5 4M12 14v4M8 20h8"/>',
  rooms: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
  forum:
    '<path d="M4 5.5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3.2v-3.2H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2Z"/><path d="M19.5 9.5h.5a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2h-.8v2.6L16 18h-3.5"/>',
  membership: '<path d="M8.5 4h7a2 2 0 0 1 1.7 1l3.3 6a2 2 0 0 1 0 2l-3.3 6a2 2 0 0 1-1.7 1h-7a2 2 0 0 1-1.7-1l-3.3-6a2 2 0 0 1 0-2l3.3-6a2 2 0 0 1 1.7-1Z"/><path d="M12 8.5v7M8.5 12h7"/>',
  "finish-tutorial": '<path d="M6 21V4h11l-2 4 2 4H6"/>',
  "reset-tutorial": '<path d="M5 12a7 7 0 1 0 2.5-5.4"/><path d="M5 4v4.5h4.5"/>',
  "return-from-shaper": '<path d="M10 7 5 12l5 5M5 12h9a5 5 0 0 1 5 5v1"/>',
  "return-to-hub": '<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4v-9Z"/>',
  "get-wallet": '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4V7Zm0 0 11-3v3"/><path d="M16 13.5h.01"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
  privacy: '<path d="M12 3 5 6v5.5c0 4.3 2.9 7.8 7 9.5 4.1-1.7 7-5.2 7-9.5V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
  blocked: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  logout: '<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>',
  leave: '<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>',
} as const;

export type HudBarIcon = keyof typeof ICONS;

export function hudBarIcon(name: HudBarIcon): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "hud-bar-icon");
  // Constant markup from the table above, never user text.
  svg.innerHTML = ICONS[name];
  return svg;
}
