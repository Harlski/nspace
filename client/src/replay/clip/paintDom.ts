/**
 * Draws words, faces and marks of the page into a Clip, where they are and as they look right now: boxes, text,
 * pictures and simple icons. That is all that stands over a game of the Experience Hall.
 */
type Pen = CanvasRenderingContext2D;
/** Where the host is on the page, and dots of the Clip for each pixel there. The page may show it smaller than it is. */
type Frame = { x: number; y: number; k: number };

/** `roots` are in `host`, which takes all of the width `w` of the Clip. Canvases right below a root are drawn by the game itself. */
export function paintDom(g: Pen, host: HTMLElement, w: number, roots: readonly Element[]): void {
  const { left, top, width } = host.getBoundingClientRect();
  if (!width) return;
  const f: Frame = { x: left, y: top, k: w / width };
  const size = w / (host.offsetWidth || width);
  for (const root of roots) {
    g.save();
    if (seen(g, getComputedStyle(root))) for (const e of root.children) if (!(e instanceof HTMLCanvasElement)) paint(g, e, f, size);
    g.restore();
  }
}

/** False when nothing of it is to be seen. */
function seen(g: Pen, s: CSSStyleDeclaration): boolean {
  g.globalAlpha *= Number(s.opacity || 1);
  return s.display !== "none" && s.visibility !== "hidden" && g.globalAlpha > 0.004;
}

/** `size`: dots for each pixel of its style. */
function paint(g: Pen, e: Element, f: Frame, size: number): void {
  const s = getComputedStyle(e);
  const r = e.getBoundingClientRect();
  g.save();
  if (seen(g, s) && s.clipPath === "none") {
    const at = { x: (r.left - f.x) * f.k, y: (r.top - f.y) * f.k, w: r.width * f.k, h: r.height * f.k };
    // Whatever makes it larger or smaller for a moment does so with all that is in it.
    size *= Number(/^matrix\((?:[^,]+,){3}([^,]+)/.exec(s.transform)?.[1] ?? 1);
    box(g, s, at, size);
    if (s.overflow === "hidden") {
      outline(g, s, at, size);
      g.clip();
    }
    if (e instanceof SVGSVGElement) icon(g, e, at);
    else if (e instanceof HTMLCanvasElement || (e instanceof HTMLImageElement && e.complete && e.naturalWidth)) g.drawImage(e, at.x, at.y, at.w, at.h);
    else for (const c of e.childNodes) {
      if (c instanceof Element) paint(g, c, f, size);
      else if (c instanceof Text && c.data.trim()) words(g, c, s, f, size);
    }
  }
  g.restore();
}

type Box = { x: number; y: number; w: number; h: number };
const sees = (color: string): boolean => color !== "transparent" && !/, 0\)$/.test(color);

function outline(g: Pen, s: CSSStyleDeclaration, { x, y, w, h }: Box, size: number): void {
  const round = s.borderTopLeftRadius;
  const r = round.endsWith("%") ? (Math.min(w, h) * parseFloat(round)) / 100 : (parseFloat(round) || 0) * size;
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

function box(g: Pen, s: CSSStyleDeclaration, at: Box, size: number): void {
  if (at.w <= 0 || at.h <= 0) return;
  if (sees(s.backgroundColor)) {
    outline(g, s, at, size);
    g.fillStyle = s.backgroundColor;
    g.fill();
  }
  const line = parseFloat(s.borderTopWidth) * size;
  if (line > 0 && s.borderTopStyle !== "none" && sees(s.borderTopColor)) {
    outline(g, s, { x: at.x + line / 2, y: at.y + line / 2, w: at.w - line, h: at.h - line }, size);
    g.lineWidth = line;
    g.strokeStyle = s.borderTopColor;
    g.stroke();
  }
}

/** `text-shadow`, the last one first: the first one is on top. */
function shadows(css: string): Array<{ color: string; x: number; y: number; blur: number }> {
  return [...css.matchAll(/(rgba?\([^)]*\)|#\w+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/g)].map((m) => ({ color: m[1]!, x: Number(m[2]), y: Number(m[3]), blur: Number(m[4]) })).reverse();
}

function words(g: Pen, node: Text, s: CSSStyleDeclaration, f: Frame, size: number): void {
  g.font = `${s.fontStyle} ${s.fontWeight} ${parseFloat(s.fontSize) * size}px ${s.fontFamily}`;
  g.textBaseline = "alphabetic";
  g.fillStyle = s.color;
  const range = document.createRange();
  // Line by line, as the page has broken it.
  const lines: Array<{ text: string; left: number; right: number; top: number; bottom: number }> = [];
  for (const m of node.data.matchAll(/\S+\s*/g)) {
    range.setStart(node, m.index);
    range.setEnd(node, m.index + m[0].trimEnd().length);
    const r = range.getBoundingClientRect();
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.top - r.top) < r.height / 2) {
      line.text += m[0];
      line.right = r.right;
    } else lines.push({ text: m[0], left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  }
  for (const l of lines) {
    const text = l.text.trimEnd();
    const said = s.textTransform === "uppercase" ? text.toUpperCase() : text;
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = g.measureText(said);
    const x = (l.left - f.x) * f.k;
    const y = ((l.top + l.bottom) / 2 - f.y) * f.k + (up - down) / 2;
    const wide = Math.max(1, (l.right - l.left) * f.k);
    for (const { color, x: dx, y: dy, blur } of shadows(s.textShadow)) {
      [g.shadowColor, g.shadowOffsetX, g.shadowOffsetY, g.shadowBlur] = [color, dx * size, dy * size, blur * size];
      g.fillText(said, x, y, wide);
    }
    g.shadowColor = "transparent";
    g.fillText(said, x, y, wide);
  }
}

/** Paths and circles, in the colors they have on the page. */
function icon(g: Pen, svg: SVGSVGElement, { x, y, w, h }: Box): void {
  const v = svg.viewBox.baseVal;
  if (!v.width) return;
  g.translate(x, y);
  g.scale(w / v.width, h / v.height);
  for (const e of svg.children) {
    const s = getComputedStyle(e);
    const path = new Path2D(e.getAttribute("d") ?? undefined);
    if (e instanceof SVGCircleElement) path.arc(e.cx.baseVal.value, e.cy.baseVal.value, e.r.baseVal.value, 0, 2 * Math.PI);
    if (s.fill !== "none") {
      g.fillStyle = s.fill;
      g.fill(path);
    }
    if (s.stroke === "none") continue;
    g.strokeStyle = s.stroke;
    g.lineWidth = parseFloat(s.strokeWidth);
    g.lineJoin = s.strokeLinejoin as CanvasLineJoin;
    g.stroke(path);
  }
}
