/** Editor panel, room list and floating toolbar for voxel text. DOM only: no game state here. */
import { t } from "@nspace/i18n";
import { createColorField } from "../ui/colorField.js";
import { paged } from "../ui/pages.js";
import { BACK_ICON, CLOSE_ICON } from "../ui/window.js";
import { layoutVoxelText } from "./font.js";
import {
  VOXEL_TEXT_FACINGS,
  VOXEL_TEXT_FILLS,
  VOXEL_TEXT_MAX_CHARS,
  VOXEL_TEXT_MAX_Y,
  VOXEL_TEXT_MIN_UNIT,
  VOXEL_TEXT_MOTIONS,
  VOXEL_TEXT_ROOM_CAP,
  maxUnitFor,
  sanitizeVoxelTextContent,
  voxelTextSizeInVoxels,
  type VoxelTextFields,
  type VoxelTextSpec,
} from "./spec.js";
import {
  VOXEL_TEXT_LOOKS,
  cssHex,
  styleCssBackground,
  type VoxelTextStyle,
} from "./styles.js";

export type VoxelTextPanelTab = "edit" | "list";

export const VOXEL_TEXT_AXES = ["x", "y", "z"] as const;
export type VoxelTextAxis = (typeof VOXEL_TEXT_AXES)[number];
/** How an axis runs on screen now, so sliding right always moves the text right (or up). */
export type VoxelTextAxisView = {
  /** 1 when the axis grows toward the slider's right end, else -1. */
  sign: 1 | -1;
  /** Direction of the slider's right end on screen, clockwise degrees from "right". */
  angle: number;
};

export type VoxelTextListRow = {
  spec: VoxelTextSpec;
  editable: boolean;
  mine: boolean;
  /** Tiles from the player, rounded. */
  distance: number;
};

export type VoxelTextPanelState = {
  visible: boolean;
  /** Id of the selected text; null while writing a new one. */
  selectedId: string | null;
  fields: VoxelTextFields;
  /** Bottom of the text above the ground (selected) or above what it is placed on (new). */
  height: number;
  isAdmin: boolean;
  snap: boolean;
  canUndo: boolean;
  rows: VoxelTextListRow[];
  mineCount: number;
  /** How many texts this player may have here; null when only the room's limit applies. */
  mineCap: number | null;
  dragging: boolean;
  axes: Record<VoxelTextAxis, VoxelTextAxisView>;
};

export type VoxelTextPanelHandlers = {
  onText: (raw: string) => void;
  onStyle: (style: Partial<VoxelTextStyle>) => void;
  onFields: (patch: Partial<VoxelTextFields>) => void;
  onHeight: (h: number) => void;
  onSnap: (on: boolean) => void;
  onRotate: (deg: number) => void;
  /** Pointer drag on the toolbar's height handle, in screen pixels since it began (up is positive). */
  onHeightDrag: (dyPx: number, phase: "start" | "move" | "end") => void;
  /** Slider drag: tiles moved along the axis since it began. */
  onSlide: (axis: VoxelTextAxis, delta: number, phase: "start" | "move" | "end") => void;
  /** One small step along the axis. */
  onStep: (axis: VoxelTextAxis, dir: 1 | -1) => void;
  /** Place the new text in the part of the room that is in view. */
  onPlace: () => void;
  onDuplicate: () => void;
  onDelete: (id: string) => void;
  onDone: () => void;
  onUndo: () => void;
  onSelect: (id: string) => void;
  onGoTo: (id: string) => void;
  onClose: () => void;
};

const SYMBOLS = ["♥", "★", "←", "→", "↑", "↓"];

const icon = (d: string): string =>
  `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  text: icon('<path d="M4 7V4h16v3M12 4v16M9 20h6"/>'),
  undo: icon('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  ccw: icon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  cw: icon('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
  height: icon('<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>'),
  copy: icon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>'),
  trash: icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  arrow: icon('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  check: icon('<path d="m5 13 4 4L19 7"/>'),
  walk: icon('<circle cx="12" cy="10" r="3"/><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/>'),
} as const;

type Slider = {
  root: HTMLElement;
  set: (v: number, max?: number) => void;
  setEnabled: (on: boolean) => void;
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  parent?.appendChild(e);
  return e;
}

function button(className: string, label: string, html: string, parent?: HTMLElement): HTMLButtonElement {
  const b = el("button", className, parent);
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.title = label;
  b.innerHTML = html;
  return b;
}

/** Option groups, one shown at a time so the panel never needs to scroll. */
const GROUPS = ["look", "color", "shape", "motion", "position"] as const;
type Group = (typeof GROUPS)[number];

/** Row of buttons where one is on. */
function choice<T extends string>(
  parent: HTMLElement,
  className: string,
  options: readonly { value: T; label: string; swatch?: string }[],
  onPick: (v: T) => void
): (value: T | null) => void {
  const root = el("div", className, parent);
  const buttons = options.map((o) => {
    const b = el("button", "vtext__chip", root);
    b.type = "button";
    if (o.swatch) el("span", "vtext__chip-dot", b).style.background = o.swatch;
    b.append(o.label);
    b.addEventListener("click", () => onPick(o.value));
    return b;
  });
  return (value) =>
    options.forEach((o, i) => buttons[i]!.setAttribute("aria-pressed", String(o.value === value)));
}

function slider(
  parent: HTMLElement,
  label: string,
  range: { min: number; max: number; step: number },
  format: (v: number) => string,
  onInput: (v: number) => void
): Slider {
  const root = el("label", "vtext__slider", parent);
  el("span", "vtext__slider-name", root).textContent = label;
  const input = el("input", "vtext__range", root);
  input.type = "range";
  input.min = String(range.min);
  input.max = String(range.max);
  input.step = String(range.step);
  const out = el("output", "vtext__slider-value", root);
  const paint = (): void => {
    const lo = Number(input.min);
    const hi = Number(input.max);
    const v = Number(input.value);
    input.style.setProperty("--fill", `${hi > lo ? ((v - lo) / (hi - lo)) * 100 : 0}%`);
    out.textContent = format(v);
  };
  input.addEventListener("input", () => {
    paint();
    onInput(Number(input.value));
  });
  return {
    root,
    setEnabled: (on) => {
      input.disabled = !on;
      root.classList.toggle("vtext__slider--off", !on);
    },
    set: (v, max) => {
      if (max !== undefined) input.max = String(max);
      input.value = String(v);
      paint();
    },
  };
}

/** Tiles covered by dragging a slider across its full length. */
const SLIDE_SPAN_TILES = 6;
const STEP_REPEAT_DELAY_MS = 350;
const STEP_REPEAT_MS = 70;

type AxisSlider = { set: (value: number, view: VoxelTextAxisView) => void };

/**
 * Moves the text relative to where it is: the handle returns to the middle when let go, so the
 * reach is unlimited, small moves stay precise, and touching the track never makes it jump.
 */
function axisSlider(
  parent: HTMLElement,
  axis: VoxelTextAxis,
  on: Pick<VoxelTextPanelHandlers, "onSlide" | "onStep">
): AxisSlider {
  let view: VoxelTextAxisView = { sign: 1, angle: 0 };
  const root = el("div", `vtext__axis vtext__axis--${axis}`, parent);
  const name = axis.toUpperCase();
  el("span", "vtext__axis-name", root).textContent = name;

  const stepButton = (end: 1 | -1): HTMLButtonElement => {
    const b = button("vtext__axis-step", "", ICONS.arrow, root);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const step = (): void => on.onStep(axis, (end * view.sign) as 1 | -1);
    const stop = (): void => clearTimeout(timer);
    const repeat = (): void => {
      if (!b.isConnected || b.offsetParent === null) return;
      step();
      timer = setTimeout(repeat, STEP_REPEAT_MS);
    };
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      stop();
      step();
      timer = setTimeout(repeat, STEP_REPEAT_DELAY_MS);
    });
    for (const type of ["pointerup", "pointercancel", "pointerleave"] as const) {
      b.addEventListener(type, stop);
    }
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    // Keyboard and screen readers click without a pointer.
    b.addEventListener("click", (e) => {
      if (e.detail === 0) step();
    });
    return b;
  };

  const less = stepButton(-1);
  const track = el("div", "vtext__axis-track", root);
  track.tabIndex = 0;
  track.setAttribute("role", "slider");
  track.setAttribute("aria-label", t("voxelText.moveAxis", { axis: name }));
  const thumb = el("span", "vtext__axis-thumb", track);
  const more = stepButton(1);
  const out = el("output", "vtext__slider-value", root);

  let from: { id: number; x: number; tilesPerPx: number; reach: number; sign: 1 | -1 } | null = null;
  track.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || from) return;
    e.preventDefault();
    track.focus({ preventScroll: true });
    track.setPointerCapture(e.pointerId);
    const w = Math.max(80, track.clientWidth);
    from = {
      id: e.pointerId,
      x: e.clientX,
      tilesPerPx: SLIDE_SPAN_TILES / w,
      reach: w / 2 - 14,
      sign: view.sign,
    };
    track.classList.add("vtext__axis-track--on");
    on.onSlide(axis, 0, "start");
  });
  track.addEventListener("pointermove", (e) => {
    if (from?.id !== e.pointerId) return;
    const dx = e.clientX - from.x;
    thumb.style.transform = `translateX(${Math.max(-from.reach, Math.min(from.reach, dx))}px)`;
    on.onSlide(axis, dx * from.tilesPerPx * from.sign, "move");
  });
  const end = (e: PointerEvent): void => {
    if (from?.id !== e.pointerId) return;
    from = null;
    track.classList.remove("vtext__axis-track--on");
    thumb.style.transform = "";
    on.onSlide(axis, 0, "end");
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    track.addEventListener(type, end);
  }
  track.addEventListener("keydown", (e) => {
    const dir =
      e.key === "ArrowRight" || e.key === "ArrowUp"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowDown"
          ? -1
          : 0;
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    on.onStep(axis, (dir * view.sign) as 1 | -1);
  });

  return {
    set: (value, next) => {
      view = next;
      const label = (sign: 1 | -1): string =>
        t(sign > 0 ? "voxelText.axisMore" : "voxelText.axisLess", { axis: name });
      for (const [b, end2] of [[less, -1], [more, 1]] as const) {
        const text = label((end2 * view.sign) as 1 | -1);
        if (b.title !== text) {
          b.title = text;
          b.setAttribute("aria-label", text);
        }
        (b.firstElementChild as SVGElement).style.transform =
          `rotate(${Math.round(view.angle + (end2 < 0 ? 180 : 0))}deg)`;
      }
      out.textContent = value.toFixed(2);
      track.setAttribute("aria-valuenow", value.toFixed(2));
    },
  };
}

/** Draws a text's voxels small, in its own colors. */
export function drawVoxelTextPreview(canvas: HTMLCanvasElement, spec: VoxelTextFields): void {
  const { cols, rows } = voxelTextSizeInVoxels(spec.text, spec.letterSpacing);
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);
  const s = Math.min((W - 14) / cols, (H - 8) / rows, 5);
  if (spec.fill === "rainbow") {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    ["#ff6b6b", "#fbbf24", "#4ade80", "#38bdf8", "#a78bfa", "#f472b6"].forEach((c, i) =>
      g.addColorStop(i / 5, c)
    );
    ctx.fillStyle = g;
  } else if (spec.fill === "gradient") {
    const g = ctx.createLinearGradient(0, (H - rows * s) / 2, 0, (H + rows * s) / 2);
    g.addColorStop(0, cssHex(spec.color));
    g.addColorStop(1, cssHex(spec.color2));
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = cssHex(spec.color);
  }
  const bottom = (H + rows * s) / 2;
  layoutVoxelText(spec.text, spec.letterSpacing, (x, y, w, h) => {
    ctx.fillRect(W / 2 + x * s, bottom - (y + h) * s, w * s, h * s);
  });
}

function authorLabel(row: VoxelTextListRow): string {
  if (row.mine) return t("voxelText.list.you");
  if (row.spec.ownerName) return row.spec.ownerName;
  const a = row.spec.ownerAddress;
  return a ? `${a.slice(0, 4)}…${a.slice(-4)}` : t("voxelText.list.unknownAuthor");
}

export type VoxelTextPanel = ReturnType<typeof createVoxelTextPanel>;

export function createVoxelTextPanel(host: HTMLElement, on: VoxelTextPanelHandlers) {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  /** Same limits as the phone layouts in style.css. */
  const compactQuery = window.matchMedia("(max-width: 640px), (max-height: 560px)");
  /** Phones: a selected text shows the slim move bar until the player asks for the options. */
  let moveView = true;
  let state: VoxelTextPanelState | null = null;
  let tab: VoxelTextPanelTab = "edit";
  let group: Group = "look";
  let styling = false;
  let colorSlot: "color" | "color2" = "color";
  let listFilter: "all" | "mine" = "all";
  let shownFor: string | null | undefined;
  let listKey = "";

  const root = el("section", "vtext", host);
  root.hidden = true;
  root.setAttribute("aria-label", t("voxelText.title"));
  // Clicks and typing in the panel must never reach the world or its shortcuts.
  for (const type of ["pointerdown", "wheel", "contextmenu"] as const) {
    root.addEventListener(type, (e) => e.stopPropagation());
  }

  /* ---- head ---- */
  const head = el("header", "vtext__head", root);
  // Phones: from the options back to the words.
  const backBtn = button("vtext__icon-btn vtext__back", t("voxelText.backToWords"), BACK_ICON, head);
  backBtn.addEventListener("click", () => setStyling(false));
  const headIcon = el("span", "vtext__icon", head);
  headIcon.innerHTML = ICONS.text;
  const styleTitle = el("span", "vtext__title", head);
  styleTitle.textContent = t("voxelText.style");
  const tabs = el("div", "vtext__tabs", head);
  tabs.setAttribute("role", "tablist");
  const tabButtons = (["edit", "list"] as const).map((id) => {
    const b = el("button", "vtext__tab", tabs);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.addEventListener("click", () => setTab(id));
    return b;
  }) as [HTMLButtonElement, HTMLButtonElement];
  const undoBtn = button("vtext__icon-btn", t("voxelText.undo"), ICONS.undo, head);
  undoBtn.addEventListener("click", on.onUndo);
  button("vtext__icon-btn", t("voxelText.close"), CLOSE_ICON, head).addEventListener(
    "click",
    on.onClose
  );

  /* ---- edit tab ---- */
  const editPane = el("div", "vtext__pane", root);
  const inputWrap = el("div", "vtext__input-wrap", editPane);
  const input = el("textarea", "vtext__input", inputWrap);
  input.rows = 2;
  input.spellcheck = false;
  input.autocapitalize = "characters";
  input.setAttribute("autocomplete", "off");
  input.maxLength = 80;
  input.placeholder = t("voxelText.placeholder");
  input.setAttribute("aria-label", t("voxelText.placeholder"));
  const counter = el("span", "vtext__count", inputWrap);
  const syncCount = (): void => {
    const n = [...input.value.replace(/\n/g, "")].length;
    counter.textContent = `${n}/${VOXEL_TEXT_MAX_CHARS}`;
    counter.classList.toggle("vtext__count--over", n > VOXEL_TEXT_MAX_CHARS);
  };
  input.addEventListener("input", () => {
    syncCount();
    on.onText(input.value);
  });
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
      e.preventDefault();
      input.blur();
    }
  });
  const symbols = el("div", "vtext__symbols", editPane);
  for (const s of SYMBOLS) {
    const b = el("button", "vtext__symbol", symbols);
    b.type = "button";
    b.textContent = s;
    b.setAttribute("aria-label", t("voxelText.insertSymbol", { symbol: s }));
    b.addEventListener("click", () => {
      const at = input.selectionStart ?? input.value.length;
      input.setRangeText(s, at, input.selectionEnd ?? at, "end");
      syncCount();
      on.onText(input.value);
    });
  }
  el("span", "vtext__symbols-hint", symbols).textContent = t("voxelText.newLineHint");

  const message = el("p", "vtext__message", editPane);
  message.setAttribute("role", "status");
  message.hidden = true;

  // Up whenever a text is selected; on phones only in the move bar.
  const axesBox = el("div", "vtext__axes", editPane);
  const axes = {} as Record<VoxelTextAxis, AxisSlider>;
  for (const a of VOXEL_TEXT_AXES) axes[a] = axisSlider(axesBox, a, on);

  const moveTools = el("div", "vtext__move-tools", editPane);
  const moveUndo = button("vtext__icon-btn", t("voxelText.undo"), ICONS.undo, moveTools);
  moveUndo.addEventListener("click", on.onUndo);
  button("vtext__icon-btn", t("voxelText.turnLeft"), ICONS.ccw, moveTools).addEventListener("click", () =>
    on.onRotate(-15)
  );
  button("vtext__icon-btn", t("voxelText.turnRight"), ICONS.cw, moveTools).addEventListener("click", () =>
    on.onRotate(15)
  );
  button("vtext__icon-btn", t("voxelText.duplicate"), ICONS.copy, moveTools).addEventListener(
    "click",
    on.onDuplicate
  );
  button("vtext__icon-btn vtext__icon-btn--delete", t("voxelText.delete"), ICONS.trash, moveTools).addEventListener(
    "click",
    () => state?.selectedId && on.onDelete(state.selectedId)
  );
  const textButton = (className: string, label: string, parent: HTMLElement, fn: () => void): HTMLButtonElement => {
    const b = el("button", className, parent);
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", fn);
    return b;
  };
  textButton("vtext__secondary", t("voxelText.list.edit"), moveTools, () => setMoveView(false));
  textButton("vtext__primary", t("voxelText.done"), moveTools, on.onDone);

  const more = el("div", "vtext__more", editPane);
  const setGroup = choice(
    more,
    "vtext__seg",
    GROUPS.map((v) => ({ value: v, label: t(`voxelText.${v}`) })),
    (v) => {
      group = v;
      render();
    }
  );
  const groupBox = el("div", "vtext__groups", more);
  const groups = {} as Record<Group, HTMLElement>;
  for (const g of GROUPS) groups[g] = el("div", "vtext__section", groupBox);

  const lookNames = VOXEL_TEXT_LOOKS.map((l) => ({
    value: l.id,
    label: t(`voxelText.look.${l.id}`),
    swatch: styleCssBackground(l.style),
  }));
  const setLook = choice(groups.look, "vtext__looks", lookNames, (id) => {
    on.onStyle({ ...VOXEL_TEXT_LOOKS.find((l) => l.id === id)!.style });
  });

  const colors = groups.color;
  const setFill = choice(
    colors,
    "vtext__seg",
    VOXEL_TEXT_FILLS.map((v) => ({ value: v, label: t(`voxelText.fill.${v}`) })),
    (fill) => on.onStyle({ fill })
  );
  const pickColor = (rgb: number): void => {
    on.onStyle(colorSlot === "color2" ? { color2: rgb } : { color: rgb, emissive: rgb });
  };
  const picker = createColorField({ label: t("voxelText.customColor"), onInput: pickColor });
  colors.append(picker.root);
  // Two colors: which one the square is for. They stand where a single color shows itself.
  const slotButtons = (["color", "color2"] as const).map((key) => {
    const b = el("button", "vtext__slot");
    b.type = "button";
    const dot = el("span", "vtext__slot-dot", b);
    b.append(t(key === "color" ? "voxelText.colorTop" : "voxelText.colorBottom"));
    b.addEventListener("click", () => {
      colorSlot = key;
      render();
    });
    return { key, b, dot };
  });
  picker.side.prepend(...slotButtons.map((s) => s.b));

  const shape = groups.shape;
  const percent = (v: number): string => `${Math.round(v * 100)}%`;
  const size = slider(
    shape,
    t("voxelText.size"),
    { min: VOXEL_TEXT_MIN_UNIT, max: 0.25, step: 0.005 },
    // Letter height in tiles says more than the size of one voxel.
    (v) => (v * 7).toFixed(1),
    (unit) => on.onFields({ unit })
  );
  const spacing = slider(
    shape,
    t("voxelText.spacing"),
    { min: 0, max: 4, step: 1 },
    String,
    (letterSpacing) => on.onFields({ letterSpacing })
  );
  const glow = slider(groups.look, t("voxelText.glow"), { min: 0, max: 2, step: 0.05 }, percent, (v) =>
    on.onStyle({ emissiveIntensity: v })
  );

  const motion = groups.motion;
  const setMotion = choice(
    motion,
    "vtext__motions",
    VOXEL_TEXT_MOTIONS.map((v) => ({ value: v, label: t(`voxelText.motion.${v}`) })),
    (v) => on.onFields({ motion: v })
  );
  const speed = slider(motion, t("voxelText.speed"), { min: 0.2, max: 6, step: 0.1 }, (v) => v.toFixed(1), (v) =>
    on.onFields({ motionSpeed: v })
  );
  const strength = slider(motion, t("voxelText.strength"), { min: 0.05, max: 1, step: 0.05 }, percent, (v) =>
    on.onFields({ motionAmp: v })
  );

  const place = groups.position;
  const setFacing = choice(
    place,
    "vtext__seg",
    VOXEL_TEXT_FACINGS.map((v) => ({ value: v, label: t(`voxelText.facing.${v}`) })),
    (v) => on.onFields({ facing: v })
  );
  const turn = slider(place, t("voxelText.turn"), { min: 0, max: 345, step: 15 }, (v) => `${v}°`, (v) =>
    on.onFields({ yawDeg: v })
  );
  const height = slider(
    place,
    t("voxelText.height"),
    { min: 0, max: VOXEL_TEXT_MAX_Y, step: 0.05 },
    (v) => v.toFixed(1),
    on.onHeight
  );
  const snapRow = el("label", "vtext__toggle", place);
  const snap = el("input", "vtext__checkbox", snapRow);
  snap.type = "checkbox";
  snapRow.append(t("voxelText.snap"));
  snap.addEventListener("change", () => on.onSnap(snap.checked));

  const foot = el("footer", "vtext__foot", editPane);
  const hint = el("span", "vtext__hint", foot);
  // Phones show the words or the options, so the room stays in view (hidden by CSS elsewhere).
  const styleBtn = el("button", "vtext__secondary", foot);
  styleBtn.type = "button";
  styleBtn.textContent = t("voxelText.style");
  styleBtn.addEventListener("click", () => setStyling(true));
  const moveBtn = textButton("vtext__secondary", t("voxelText.move"), foot, () => setMoveView(true));
  const placeBtn = textButton("vtext__primary", t("voxelText.placeHere"), foot, on.onPlace);
  const doneBtn = textButton("vtext__primary", t("voxelText.done"), foot, on.onDone);

  /* ---- list tab ---- */
  const listPane = el("div", "vtext__pane vtext__pane--list", root);
  const tools = el("div", "vtext__list-tools", listPane);
  const search = el("input", "vtext__search", tools);
  search.type = "search";
  search.placeholder = t("voxelText.list.search");
  search.setAttribute("aria-label", t("voxelText.list.search"));
  search.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") search.blur();
  });
  search.addEventListener("input", () => renderList(true));
  const setFilter = choice(
    tools,
    "vtext__seg",
    [
      { value: "all", label: t("voxelText.list.all") },
      { value: "mine", label: t("voxelText.list.mine") },
    ],
    (v) => {
      listFilter = v;
      renderList(true);
    }
  );
  const list = el("ul", "vtext__list", listPane);
  const listPages = paged(list, { keep: ".vtext__row" });
  const empty = el("p", "vtext__empty", listPane);

  /* ---- toolbar over the selected text ---- */
  const bar = el("div", "vtext-bar", host);
  bar.hidden = true;
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", t("voxelText.title"));
  bar.addEventListener("pointerdown", (e) => e.stopPropagation());
  button("vtext-bar__btn", t("voxelText.turnLeft"), ICONS.ccw, bar).addEventListener("click", () =>
    on.onRotate(-15)
  );
  button("vtext-bar__btn", t("voxelText.turnRight"), ICONS.cw, bar).addEventListener("click", () =>
    on.onRotate(15)
  );
  const lift = button("vtext-bar__btn vtext-bar__btn--drag", t("voxelText.dragHeight"), ICONS.height, bar);
  let liftFrom: { id: number; y: number } | null = null;
  lift.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    lift.setPointerCapture(e.pointerId);
    liftFrom = { id: e.pointerId, y: e.clientY };
    on.onHeightDrag(0, "start");
  });
  lift.addEventListener("pointermove", (e) => {
    if (liftFrom?.id === e.pointerId) on.onHeightDrag(liftFrom.y - e.clientY, "move");
  });
  const endLift = (e: PointerEvent): void => {
    if (liftFrom?.id !== e.pointerId) return;
    liftFrom = null;
    on.onHeightDrag(0, "end");
  };
  lift.addEventListener("pointerup", endLift);
  lift.addEventListener("pointercancel", endLift);
  button("vtext-bar__btn", t("voxelText.duplicate"), ICONS.copy, bar).addEventListener(
    "click",
    on.onDuplicate
  );
  button("vtext-bar__btn vtext-bar__btn--danger", t("voxelText.delete"), ICONS.trash, bar).addEventListener(
    "click",
    () => state?.selectedId && on.onDelete(state.selectedId)
  );
  button("vtext-bar__btn vtext-bar__btn--ok", t("voxelText.done"), ICONS.check, bar).addEventListener(
    "click",
    on.onDone
  );

  function setMoveView(next: boolean): void {
    moveView = next;
    input.blur();
    render();
  }

  function setStyling(next: boolean): void {
    styling = next;
    input.blur();
    render();
  }

  /** Phones show the words or the options. */
  function isStyling(): boolean {
    return !!state?.visible && tab === "edit" && styling && compactQuery.matches && !isMoving();
  }

  /** The slim phone bar is up: sliders only, build bar hidden, room in view. */
  function isMoving(): boolean {
    return !!state?.visible && !!state.selectedId && tab === "edit" && moveView && compactQuery.matches;
  }

  function setTab(next: VoxelTextPanelTab): void {
    tab = next;
    render();
  }

  function renderList(force = false): void {
    if (!state || tab !== "list") return;
    const q = search.value.trim().toUpperCase();
    const rows = state.rows.filter(
      (r) =>
        (listFilter === "all" || r.mine) &&
        (!q || r.spec.text.includes(q) || authorLabel(r).toUpperCase().includes(q))
    );
    const key = JSON.stringify([
      state.selectedId,
      rows.map((r) => [r.spec.id, r.spec.text, r.spec.fill, r.spec.color, r.spec.color2, r.editable, r.distance]),
    ]);
    if (!force && key === listKey) return;
    listKey = key;
    setFilter(listFilter);
    empty.hidden = rows.length > 0;
    empty.textContent = t(state.rows.length === 0 ? "voxelText.list.empty" : "voxelText.list.noMatch");
    list.replaceChildren(...rows.map(listRow));
  }

  function listRow(r: VoxelTextListRow): HTMLElement {
    const li = el("li", "vtext__row");
    li.classList.toggle("vtext__row--on", r.spec.id === state?.selectedId);
    const words = r.spec.text.replace(/\n/g, " ");
    const main = el("button", "vtext__row-main", li);
    main.type = "button";
    main.disabled = !r.editable;
    main.title = r.editable ? t("voxelText.list.edit") : t("voxelText.list.notYours");
    main.setAttribute("aria-label", `${words}. ${main.title}`);
    const canvas = el("canvas", "vtext__row-preview", main);
    canvas.width = 176;
    canvas.height = 56;
    drawVoxelTextPreview(canvas, r.spec);
    const info = el("span", "vtext__row-info", main);
    el("span", "vtext__row-text", info).textContent = words;
    el("span", "vtext__row-author", info).textContent =
      `${authorLabel(r)} · ${t("voxelText.list.distance", { count: r.distance })}`;
    main.addEventListener("click", () => {
      on.onSelect(r.spec.id);
      setTab("edit");
    });
    button("vtext__icon-btn", t("voxelText.list.goTo"), ICONS.walk, li).addEventListener("click", () =>
      on.onGoTo(r.spec.id)
    );
    if (r.editable) {
      button("vtext__icon-btn vtext__icon-btn--danger", t("voxelText.delete"), ICONS.trash, li).addEventListener(
        "click",
        () => on.onDelete(r.spec.id)
      );
    }
    return li;
  }

  function render(): void {
    if (!state) return;
    const s = state;
    root.hidden = !s.visible;
    const compact = compactQuery.matches;
    const moving = isMoving();
    const options = isStyling();
    root.classList.toggle("vtext--moving", moving);
    root.classList.toggle("vtext--styling", options);
    host.classList.toggle("hud--voxel-text-alone", moving || options);
    backBtn.hidden = styleTitle.hidden = !options;
    headIcon.hidden = tabs.hidden = options;
    if (!s.visible) {
      bar.hidden = true;
      return;
    }
    root.classList.toggle("vtext--dragging", s.dragging);
    root.classList.toggle("vtext--selected", s.selectedId !== null);
    tabButtons[0].textContent = t(s.selectedId ? "voxelText.tab.edit" : "voxelText.tab.write");
    tabButtons[1].textContent = t("voxelText.tab.list", { count: s.rows.length });
    tabButtons[1].title = `${s.rows.length}/${VOXEL_TEXT_ROOM_CAP}`;
    tabButtons.forEach((b, i) => b.setAttribute("aria-selected", String((i === 0) === (tab === "edit"))));
    undoBtn.disabled = !s.canUndo;
    editPane.hidden = tab !== "edit";
    listPane.hidden = tab !== "list";
    if (tab === "list") {
      renderList();
      return;
    }

    const f = s.fields;
    setGroup(group);
    for (const g of GROUPS) groups[g].hidden = g !== group;
    // While typing, the box keeps the player's own spelling and cursor.
    if (shownFor !== s.selectedId || document.activeElement !== input) {
      if (shownFor !== s.selectedId || sanitizeVoxelTextContent(input.value) !== f.text) {
        input.value = f.text;
      }
      shownFor = s.selectedId;
      syncCount();
    }
    const active = VOXEL_TEXT_LOOKS.find(
      ({ style }) =>
        style.fill === f.fill &&
        (style.fill === "rainbow" || (style.color === f.color && style.emissive === f.emissive)) &&
        (style.fill !== "gradient" || style.color2 === f.color2)
    );
    setLook(active?.id ?? null);
    setFill(f.fill);
    if (f.fill !== "gradient") colorSlot = "color";
    colors.classList.toggle("vtext__section--two", f.fill === "gradient");
    for (const { b } of slotButtons) b.hidden = f.fill !== "gradient";
    picker.root.hidden = f.fill === "rainbow";
    picker.set(f[colorSlot]);
    for (const { key, b, dot } of slotButtons) {
      b.setAttribute("aria-pressed", String(key === colorSlot));
      dot.style.background = cssHex(f[key]);
    }
    size.set(f.unit, Math.max(f.unit, maxUnitFor(f.text, f.letterSpacing, s.isAdmin)));
    spacing.set(f.letterSpacing, Math.max(4, f.letterSpacing));
    glow.set(f.emissiveIntensity, Math.max(2, f.emissiveIntensity));
    setMotion(f.motion);
    // Dimmed rather than hidden, so the panel keeps its shape.
    speed.setEnabled(f.motion !== "none");
    strength.setEnabled(f.motion !== "none" && f.motion !== "spin");
    speed.set(f.motionSpeed);
    strength.set(f.motionAmp);
    setFacing(f.facing);
    turn.setEnabled(f.facing !== "camera");
    turn.set(Math.round(f.yawDeg) % 360);
    height.set(s.height);
    // A placed text has the X / Y / Z sliders instead; a new one only has a height to choose.
    height.root.hidden = s.selectedId !== null;
    axesBox.hidden = compact ? !moving : !s.selectedId;
    axes.x.set(f.x, s.axes.x);
    axes.y.set(s.height, s.axes.y);
    axes.z.set(f.z, s.axes.z);
    moveTools.hidden = !moving;
    moveUndo.disabled = !s.canUndo;
    snap.checked = s.snap;
    doneBtn.hidden = !s.selectedId;
    moveBtn.hidden = !compact || !s.selectedId;
    placeBtn.hidden = !compact || !!s.selectedId || !f.text;
    hint.hidden = compact && s.selectedId !== null;
    const full = s.mineCap !== null && s.mineCount >= s.mineCap;
    hint.textContent = s.selectedId
      ? t(coarse ? "voxelText.hint.moveTouch" : "voxelText.hint.move")
      : full
        ? t("voxelText.error.player_limit", { count: s.mineCap ?? 0 })
        : f.text
          ? t(coarse ? "voxelText.hint.placeTouch" : "voxelText.hint.place")
          : t(coarse ? "voxelText.hint.typeTouch" : "voxelText.hint.type");
    hint.classList.toggle("vtext__hint--warn", !s.selectedId && full);
  }

  const onLayoutChange = (): void => render();
  compactQuery.addEventListener("change", onLayoutChange);

  return {
    root,
    bar,
    /** A text was picked: phones start with the move bar. */
    showMove(): void {
      moveView = true;
      styling = false;
    },
    isCompact: (): boolean => compactQuery.matches,
    /** The axis sliders are on screen. */
    showsAxes: (): boolean => !!state?.visible && !!state.selectedId && axesBox.offsetParent !== null,
    render(next: VoxelTextPanelState): void {
      state = next;
      render();
    },
    setTab,
    /** From the options back to the words. False when they are not what is showing. */
    stepBack(): boolean {
      if (!isStyling()) return false;
      setStyling(false);
      return true;
    },
    setMessage(text: string | null): void {
      message.textContent = text ?? "";
      message.hidden = !text;
    },
    focusInput(): void {
      input.focus({ preventScroll: true });
    },
    /** What is being typed may not have arrived. */
    typeAgain(): void {
      if (document.activeElement === input) on.onText(input.value);
    },
    blurInput(): void {
      input.blur();
    },
    dispose(): void {
      compactQuery.removeEventListener("change", onLayoutChange);
      listPages.destroy();
      host.classList.remove("hud--voxel-text-alone");
      root.remove();
      bar.remove();
    },
  };
}
