/**
 * Voxel text in the game: the "Text" build tool, its panel, and the room's texts.
 * Click to place, click a text to select it, drag to move it anywhere (no tiles).
 */
import * as THREE from "three";
import { t } from "@nspace/i18n";
import type { CanvasPointerTool, Game, SurfaceHit } from "../game/Game.js";
import type { VoxelTextCommand } from "../net/ws.js";
import { VoxelTextGizmo, type GizmoMark } from "./gizmo.js";
import { cameraFacingYaw } from "./layer.js";
import { createVoxelTextPanel } from "./panel.js";
import {
  VOXEL_TEXT_FILLS,
  VOXEL_TEXT_FACINGS,
  VOXEL_TEXT_MAX_Y,
  VOXEL_TEXT_MOTIONS,
  maxUnitFor,
  normalizeYawDeg,
  sanitizeVoxelTextContent,
  voxelTextSizeInVoxels,
  voxelTextTiles,
  type VoxelTextErrorCode,
  type VoxelTextFields,
  type VoxelTextSpec,
} from "./spec.js";
import { VoxelTextStore, fieldsOf } from "./store.js";
import { VOXEL_TEXT_LOOKS } from "./styles.js";

const GHOST_ID = "ghost";
const DRAG_START_PX = 5;
const STYLE_STORAGE_KEY = "nspace.voxelTextStyle";
const NUDGE = 0.1;
const NUDGE_FAST = 0.5;

export type VoxelTextViewer = {
  address: string;
  name: string;
  isAdmin: boolean;
};

export type VoxelTextEditorDeps = {
  game: Game;
  host: HTMLElement;
  viewer: () => VoxelTextViewer;
  send: (cmd: VoxelTextCommand) => boolean;
  /** The Text tool is picked in the build bar. */
  isToolActive: () => boolean;
  selectTool: () => void;
  leaveTool: () => void;
  walkToTile: (x: number, z: number) => void;
};

type Drag = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  /** Height of the plane the text slides on: where it was grabbed. */
  planeY: number;
  offsetX: number;
  offsetZ: number;
  from: { x: number; y: number; z: number };
  moved: boolean;
};

type Press = { pointerId: number; startX: number; startY: number; touch: boolean };

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const round = (v: number, step: number): number => Math.round(v / step) * step;
/** Enough precision to look exact, without long tails in messages and saves. */
const tidy = (v: number): number => Math.round(v * 1000) / 1000;

function defaultDraft(): VoxelTextFields {
  return {
    text: "",
    x: 0,
    y: 0,
    z: 0,
    yawDeg: 45,
    unit: 0.09,
    letterSpacing: 1,
    ...VOXEL_TEXT_LOOKS[0].style,
    motion: "none",
    motionAmp: 0.25,
    motionSpeed: 1.6,
    facing: "fixed",
  };
}

function loadDraft(): VoxelTextFields {
  const draft = defaultDraft();
  try {
    const raw = JSON.parse(localStorage.getItem(STYLE_STORAGE_KEY) ?? "null") as Partial<VoxelTextFields> | null;
    if (!raw) return draft;
    for (const k of [
      "unit",
      "color",
      "color2",
      "emissive",
      "emissiveIntensity",
      "motionAmp",
      "motionSpeed",
    ] as const) {
      if (typeof raw[k] === "number" && Number.isFinite(raw[k])) draft[k] = raw[k];
    }
    if (VOXEL_TEXT_FILLS.includes(raw.fill!)) draft.fill = raw.fill!;
    if (VOXEL_TEXT_MOTIONS.includes(raw.motion!)) draft.motion = raw.motion!;
    if (VOXEL_TEXT_FACINGS.includes(raw.facing!)) draft.facing = raw.facing!;
  } catch {
    /* a broken or blocked storage only loses the remembered style */
  }
  return draft;
}

function saveDraftStyle(f: VoxelTextFields): void {
  try {
    localStorage.setItem(
      STYLE_STORAGE_KEY,
      JSON.stringify({ ...fieldsOf(f), text: undefined, x: undefined, y: undefined, z: undefined })
    );
  } catch {
    /* see loadDraft */
  }
}

export type VoxelTextEditor = ReturnType<typeof createVoxelTextEditor>;

export function createVoxelTextEditor(deps: VoxelTextEditorDeps) {
  const { game } = deps;
  const layer = game.voxelTexts;
  const gizmo = new VoxelTextGizmo();
  game.scene.add(gizmo.lines);

  let roomId = "";
  let managesAll = false;
  let mineCap: number | null = null;

  /** Build mode is on: texts can be picked. */
  let building = false;
  /** Build mode is on with the Text tool. */
  let active = false;
  let selectedId: string | null = null;
  let hoverId: string | null = null;
  let draft = loadDraft();
  /** How far above the floor or block a new text is placed. */
  let draftLift = 0;
  /** Until the player turns it, a new text faces the camera. */
  let draftYawAuto = true;
  let ghostAt: { surface: SurfaceHit; valid: boolean } | null = null;
  let snap = false;
  let drag: Drag | null = null;
  let press: Press | null = null;
  let heightDrag: { y: number; pxPerTile: number } | null = null;
  let renderQueued = false;
  let messageTimer: ReturnType<typeof setTimeout> | null = null;

  const store = new VoxelTextStore(layer, deps.send, {
    onChange: () => {
      game.requestRenderFor(120);
      queueRender();
    },
    onError: (code, id, restored) => {
      showMessage(errorText(code));
      if (restored) {
        // Give the words back instead of making the player type them again.
        if (!draft.text) draft = { ...draft, text: restored.text };
        if (selectedId === id) select(null);
      }
      queueRender();
    },
    onRenamed: (from, to) => {
      if (selectedId === from) selectedId = to;
      if (hoverId === from) hoverId = to;
      if (drag?.id === from) {
        drag.id = to;
        layer.setFrozen(to, true);
      }
    },
    onRemoved: (id) => {
      if (drag?.id === id) drag = null;
      if (selectedId === id) select(null);
      if (hoverId === id) hoverId = null;
    },
  });

  const panel = createVoxelTextPanel(deps.host, {
    onText: (raw) => {
      const text = sanitizeVoxelTextContent(raw);
      showMessage(null);
      const cur = selected();
      const unit = Math.min(
        (cur ?? draft).unit,
        maxUnitFor(text, (cur ?? draft).letterSpacing, deps.viewer().isAdmin)
      );
      if (!cur) {
        draft = { ...draft, text, unit };
        if (!text) clearGhost();
        queueRender();
      } else if (text && text !== cur.text) {
        store.edit(cur.id, unit < cur.unit ? { text, unit } : { text });
      }
    },
    onStyle: (style) => change(style),
    onFields: (patch) => {
      if (patch.yawDeg !== undefined) draftYawAuto = false;
      change(patch);
    },
    onHeight: (h) => {
      const cur = selected();
      if (cur) moveTo(cur, { y: h + bottomOffset(cur) });
      else {
        draftLift = h;
        queueRender();
      }
    },
    onSnap: (on) => {
      snap = on;
      queueRender();
    },
    onRotate: (deg) => rotate(deg),
    onHeightDrag: (dy, phase) => dragHeight(dy, phase),
    onDuplicate: () => duplicate(),
    onDelete: (id) => store.remove(id),
    onDone: () => select(null),
    onUndo: () => undo(),
    onSelect: (id) => select(id),
    onGoTo: (id) => {
      const s = store.get(id);
      if (s) deps.walkToTile(Math.round(s.x), Math.round(s.z));
    },
    onClose: () => deps.leaveTool(),
  });

  /* ---------------- helpers ---------------- */

  function selected(): VoxelTextSpec | null {
    return selectedId ? store.get(selectedId) : null;
  }

  function isMine(s: VoxelTextSpec): boolean {
    return s.ownerAddress !== "" && s.ownerAddress === deps.viewer().address;
  }

  function canEdit(s: VoxelTextSpec): boolean {
    return s.id !== GHOST_ID && (managesAll || deps.viewer().isAdmin || isMine(s));
  }

  /** From the underside of the text to `y`, the center of its lowest voxel row. */
  function bottomOffset(f: VoxelTextFields): number {
    return f.unit / 2;
  }

  function spotValid(f: VoxelTextFields): boolean {
    if (deps.viewer().isAdmin) return true;
    return voxelTextTiles(f).every((tile) => game.voxelTextSpotAllowed(tile.x, tile.z));
  }

  function errorText(code: VoxelTextErrorCode | "offline"): string {
    return t(`voxelText.error.${code}`, { count: mineCap ?? 0 });
  }

  function showMessage(text: string | null): void {
    if (messageTimer) clearTimeout(messageTimer);
    messageTimer = text ? setTimeout(() => panel.setMessage(null), 6000) : null;
    panel.setMessage(text);
  }

  function queueRender(): void {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      renderPanel();
    });
  }

  function renderPanel(): void {
    const cur = selected();
    const f = cur ?? { ...draft, yawDeg: draftYaw() };
    const me = game.getSelfPosition();
    const specs = active ? store.list() : [];
    panel.render({
      visible: active,
      selectedId: cur?.id ?? null,
      fields: f,
      height: cur ? Math.max(0, tidy(cur.y - bottomOffset(cur))) : draftLift,
      isAdmin: deps.viewer().isAdmin,
      snap,
      canUndo: store.canUndo,
      rows: specs
        .map((spec) => ({
          spec,
          editable: canEdit(spec),
          mine: isMine(spec),
          distance: me ? Math.round(Math.hypot(spec.x - me.x, spec.z - me.z)) : 0,
        }))
        .sort((a, b) => a.distance - b.distance),
      mineCount: specs.filter(isMine).length,
      mineCap: deps.viewer().isAdmin ? null : mineCap,
      dragging: drag?.moved === true,
    });
  }

  function select(id: string | null): void {
    if (selectedId === id) return;
    if (selectedId) store.flush(selectedId);
    selectedId = id;
    clearGhost();
    hoverId = null;
    showMessage(null);
    game.requestRenderFor(120);
    queueRender();
  }

  /** Style or shape change from the panel, for the selected text or the next new one. */
  function change(patch: Partial<VoxelTextFields>): void {
    const cur = selected();
    if (patch.letterSpacing !== undefined) {
      const f = cur ?? draft;
      const unit = maxUnitFor(f.text, patch.letterSpacing, deps.viewer().isAdmin);
      if (unit < f.unit) patch = { ...patch, unit };
    }
    if (!cur) {
      draft = { ...draft, ...patch };
      saveDraftStyle(draft);
      refreshGhost();
      queueRender();
      return;
    }
    const next = { ...cur, ...patch };
    const reaches =
      patch.unit !== undefined ||
      patch.yawDeg !== undefined ||
      patch.facing !== undefined ||
      patch.motion !== undefined;
    if (reaches && !spotValid(next)) {
      showMessage(errorText("bad_spot"));
      queueRender();
      return;
    }
    // Growing keeps the feet where they are.
    if (patch.unit !== undefined) patch = { ...patch, y: tidy(cur.y + (patch.unit - cur.unit) / 2) };
    store.edit(cur.id, patch);
  }

  /** Moves a text if the new place is allowed. */
  function moveTo(cur: VoxelTextSpec, to: { x?: number; y?: number; z?: number }): boolean {
    const next = {
      x: tidy(to.x ?? cur.x),
      y: tidy(clamp(to.y ?? cur.y, bottomOffset(cur), VOXEL_TEXT_MAX_Y)),
      z: tidy(to.z ?? cur.z),
    };
    if (!spotValid({ ...cur, ...next })) {
      showMessage(errorText("bad_spot"));
      return false;
    }
    store.edit(cur.id, next);
    return true;
  }

  function draftYaw(): number {
    if (!draftYawAuto) return draft.yawDeg;
    return normalizeYawDeg(round(THREE.MathUtils.radToDeg(cameraFacingYaw(game.camera)), 45));
  }

  function rotate(deg: number): void {
    const cur = selected();
    const turned = (from: number): number => normalizeYawDeg(round(from + deg, 15));
    if (cur) {
      change({ yawDeg: turned(cur.yawDeg) });
      return;
    }
    draft = { ...draft, yawDeg: turned(draftYaw()) };
    draftYawAuto = false;
    refreshGhost();
    queueRender();
  }

  function duplicate(): void {
    const cur = selected();
    if (!cur) return;
    // Just in front of the original, where it can be seen and grabbed.
    const yaw = layer.yawRad(cur.id);
    const gap = Math.max(0.4, cur.unit * 4);
    const copy = fieldsOf(cur);
    copy.x = tidy(cur.x + Math.sin(yaw) * gap);
    copy.z = tidy(cur.z + Math.cos(yaw) * gap);
    if (!spotValid(copy)) Object.assign(copy, { x: cur.x, z: cur.z });
    place(copy);
  }

  function place(fields: VoxelTextFields): boolean {
    const id = store.place(fields, author());
    if (!id) return false;
    select(id);
    panel.blurInput();
    return true;
  }

  function author(): { roomId: string; address: string; name: string } {
    const v = deps.viewer();
    return { roomId, address: v.address, name: v.name };
  }

  function undo(): void {
    const id = store.undo(author());
    if (id) select(id);
  }

  function dragHeight(dyPx: number, phase: "start" | "move" | "end"): void {
    const cur = selected();
    if (!cur) return;
    if (phase === "start") heightDrag = { y: cur.y, pxPerTile: pxPerTileUp(cur) };
    else if (phase === "end") {
      heightDrag = null;
      store.flush(cur.id);
    } else if (heightDrag) {
      const y = heightDrag.y + dyPx / heightDrag.pxPerTile;
      moveTo(cur, { y: snap ? round(y - bottomOffset(cur), 0.25) + bottomOffset(cur) : y });
    }
  }

  function pxPerTileUp(s: { x: number; y: number; z: number }): number {
    const a = game.getWorldScreenPosition(s.x, s.y, s.z);
    const b = game.getWorldScreenPosition(s.x, s.y + 1, s.z);
    return a && b ? Math.max(8, a.y - b.y) : 40;
  }

  /* ---------------- ghost: the new text under the pointer ---------------- */

  function clearGhost(): void {
    if (!ghostAt) return;
    ghostAt = null;
    layer.remove(GHOST_ID);
    game.requestRenderFor(80);
  }

  function fieldsAt(s: SurfaceHit): VoxelTextFields {
    const f = { ...draft, yawDeg: draftYaw() };
    const half = f.unit / 2;
    if (s.kind === "side" && f.facing === "fixed") {
      // Hang it on the wall it points at.
      const { rows } = voxelTextSizeInVoxels(f.text, f.letterSpacing);
      f.yawDeg = tidy(normalizeYawDeg(THREE.MathUtils.radToDeg(Math.atan2(s.nx, s.nz))));
      f.x = tidy(s.x + s.nx * (half + 0.005));
      f.z = tidy(s.z + s.nz * (half + 0.005));
      f.y = tidy(clamp(s.y - ((rows - 1) / 2) * f.unit + draftLift, half, VOXEL_TEXT_MAX_Y));
      return f;
    }
    const step = snap ? 0.5 : 0.001;
    f.x = tidy(round(s.x, step));
    f.z = tidy(round(s.z, step));
    f.y = tidy(Math.min(VOXEL_TEXT_MAX_Y, s.y + half + draftLift));
    return f;
  }

  function showGhost(surface: SurfaceHit): void {
    const f = fieldsAt(surface);
    ghostAt = { surface, valid: spotValid(f) };
    layer.set({
      ...f,
      id: GHOST_ID,
      roomId,
      ownerAddress: "",
      ownerName: "",
      createdAt: 0,
      updatedAt: 0,
    });
    layer.setTint(GHOST_ID, ghostAt.valid ? "none" : "invalid");
    game.requestRenderFor(80);
  }

  function refreshGhost(): void {
    if (ghostAt && draft.text) showGhost(ghostAt.surface);
  }

  /* ---------------- pointer ---------------- */

  function pickEditable(clientX: number, clientY: number): { spec: VoxelTextSpec; y: number } | null {
    const ray = game.pickRayAt(clientX, clientY)?.ray.clone();
    if (!ray) return null;
    const hit = layer.pick(ray, canEdit);
    if (!hit) return null;
    const surface = game.pickSurfaceAt(clientX, clientY);
    // A block in front hides the text; the margin keeps text hung on a wall reachable.
    if (surface && surface.distance < hit.distance - 0.2) return null;
    const spec = store.get(hit.id);
    return spec && { spec, y: hit.point.y };
  }

  function beginDrag(e: PointerEvent, spec: VoxelTextSpec, planeY: number): void {
    const p = game.pickHorizontalPlaneAt(e.clientX, e.clientY, planeY);
    drag = {
      id: spec.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      planeY,
      offsetX: p ? spec.x - p.x : 0,
      offsetZ: p ? spec.z - p.z : 0,
      from: { x: spec.x, y: spec.y, z: spec.z },
      moved: false,
    };
    try {
      (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
    } catch {
      /* the drag still works while the pointer stays over the world */
    }
  }

  function updateDrag(e: PointerEvent): void {
    const d = drag!;
    const cur = store.get(d.id);
    if (!cur) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < DRAG_START_PX) return;
      d.moved = true;
      layer.setFrozen(d.id, true);
    }
    const next = { x: cur.x, y: cur.y, z: cur.z };
    if (e.shiftKey) {
      next.y = d.from.y + (d.startY - e.clientY) / pxPerTileUp(d.from);
      next.y = clamp(next.y, bottomOffset(cur), VOXEL_TEXT_MAX_Y);
      if (snap) next.y = round(next.y - bottomOffset(cur), 0.25) + bottomOffset(cur);
    } else {
      const p = game.pickHorizontalPlaneAt(e.clientX, e.clientY, d.planeY);
      if (!p) return;
      const step = snap ? 0.5 : 0.001;
      next.x = round(p.x + d.offsetX, step);
      next.z = round(p.z + d.offsetZ, step);
    }
    next.x = tidy(next.x);
    next.y = tidy(next.y);
    next.z = tidy(next.z);
    const valid = spotValid({ ...cur, ...next });
    layer.setTint(d.id, valid ? "none" : "invalid");
    if (valid) store.edit(d.id, next);
    else {
      // Shown where the pointer is, but not saved there.
      layer.set({ ...cur, ...next });
      game.requestRenderFor(80);
    }
  }

  function endDrag(cancelled: boolean): void {
    const d = drag;
    if (!d) return;
    drag = null;
    layer.setFrozen(d.id, false);
    layer.setTint(d.id, "none");
    const cur = store.get(d.id);
    if (cur) {
      if (cancelled && d.moved) store.edit(d.id, d.from);
      layer.set(store.get(d.id)!);
      store.flush(d.id);
    }
    game.requestRenderFor(80);
    queueRender();
  }

  function setCursor(kind: "pointer" | "grab" | "grabbing" | "crosshair"): void {
    game.renderer.domElement.style.cursor = kind;
  }

  const tool: CanvasPointerTool = {
    pointerDown(e) {
      if (!active && game.isAwaitingBuildPick()) return false;
      const hit = pickEditable(e.clientX, e.clientY);
      if (hit) {
        if (!active) deps.selectTool();
        syncMode();
        select(hit.spec.id);
        panel.setTab("edit");
        panel.blurInput();
        beginDrag(e, hit.spec, hit.y);
        return true;
      }
      if (!active) return false;
      press = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        touch: e.pointerType === "touch",
      };
      return true;
    },
    pointerMove(e) {
      if (drag) {
        if (drag.pointerId === e.pointerId) {
          updateDrag(e);
          setCursor("grabbing");
        }
        return true;
      }
      if (e.pointerType === "touch") return active;
      if (!active && game.isAwaitingBuildPick()) return false;
      const hit = pickEditable(e.clientX, e.clientY);
      const nextHover = hit && hit.spec.id !== selectedId ? hit.spec.id : null;
      if (nextHover !== hoverId) {
        hoverId = nextHover;
        game.requestRenderFor(80);
      }
      if (hit) {
        clearGhost();
        setCursor("grab");
        return true;
      }
      if (!active) {
        setCursor("pointer");
        return false;
      }
      const placing = !selectedId && draft.text !== "";
      setCursor(placing ? "crosshair" : "pointer");
      const surface = placing ? game.pickSurfaceAt(e.clientX, e.clientY) : null;
      if (surface) showGhost(surface);
      else clearGhost();
      return true;
    },
    pointerUp(e, cancelled) {
      if (drag?.pointerId === e.pointerId) {
        endDrag(cancelled);
        setCursor("grab");
        return true;
      }
      const p = press;
      if (!p || p.pointerId !== e.pointerId) return false;
      press = null;
      if (cancelled || Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > 12) return true;
      if (selectedId) {
        select(null);
        return true;
      }
      if (!draft.text) {
        game.performWalkNavigationAtScreen(e.clientX, e.clientY);
        return true;
      }
      const surface = game.pickSurfaceAt(e.clientX, e.clientY);
      if (!surface) return true;
      const f = fieldsAt(surface);
      if (!spotValid(f)) {
        showMessage(errorText("bad_spot"));
        return true;
      }
      clearGhost();
      if (place(f)) draft = { ...draft, text: "" };
      return true;
    },
    cancel() {
      press = null;
      endDrag(true);
      clearGhost();
    },
  };

  /* ---------------- frame ---------------- */

  /** Follows the build bar and build mode, whatever changed them. */
  function syncMode(): void {
    const nowBuilding = game.getBuildMode();
    const nowActive = nowBuilding && deps.isToolActive();
    if (nowBuilding !== building) {
      building = nowBuilding;
      game.setCanvasPointerTool(building ? tool : null);
      hoverId = null;
    }
    if (nowActive === active) return;
    active = nowActive;
    deps.host.classList.toggle("hud--voxel-text", active);
    let focusInput = false;
    if (active) {
      draftYawAuto = true;
      // A phone keyboard popping up on its own would cover the room.
      if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        focusInput = true;
      }
    } else {
      endDrag(true);
      store.flushAll();
      select(null);
      clearGhost();
      panel.blurInput();
    }
    renderPanel();
    if (focusInput) panel.focusInput();
  }

  function placeToolbar(): void {
    const c = active && selectedId ? layer.corners(selectedId) : null;
    const show = c !== null && !drag?.moved;
    panel.bar.hidden = !show;
    if (!show) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of c) {
      const s = game.getWorldScreenPosition(p.x, p.y, p.z);
      if (!s) return;
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y);
      maxY = Math.max(maxY, s.y);
    }
    const W = deps.host.clientWidth;
    const H = deps.host.clientHeight;
    const off = maxX < 0 || minX > W || maxY < 0 || minY > H;
    panel.bar.style.visibility = off ? "hidden" : "";
    const w = panel.bar.offsetWidth;
    const h = panel.bar.offsetHeight;
    let y = minY - h - 14;
    if (y < 64) y = maxY + 14;
    const x = clamp((minX + maxX) / 2 - w / 2, 8, Math.max(8, W - w - 8));
    panel.bar.style.transform = `translate(${Math.round(x)}px, ${Math.round(clamp(y, 8, H - h - 8))}px)`;
  }

  const stopFrameHook = game.addFrameHook(
    () => {
      syncMode();
      const marks: GizmoMark[] = [];
      if (active && selectedId) marks.push({ id: selectedId, look: "selected" });
      if (ghostAt) marks.push({ id: GHOST_ID, look: ghostAt.valid ? "ghost" : "invalid" });
      if (building && hoverId) marks.push({ id: hoverId, look: "hover" });
      const wasVisible = gizmo.lines.visible;
      if (marks.length || wasVisible) gizmo.update(layer, marks);
      if (building) placeToolbar();
      return wasVisible !== gizmo.lines.visible;
    },
    { afterCamera: true }
  );

  /* ---------------- keyboard ---------------- */

  function nudge(cur: VoxelTextSpec, right: number, away: number, step: number): void {
    // Screen directions: "up" pushes the text away from the viewer.
    const yaw = cameraFacingYaw(game.camera);
    moveTo(cur, {
      x: cur.x + (Math.cos(yaw) * right - Math.sin(yaw) * away) * step,
      z: cur.z + (-Math.sin(yaw) * right - Math.cos(yaw) * away) * step,
    });
  }

  /** Returns true when the key was for the text editor. */
  function handleKey(e: KeyboardEvent): boolean {
    if (!active) return false;
    const target = e.target instanceof HTMLElement ? e.target : null;
    const typing =
      target !== null &&
      (target.isContentEditable ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        (target instanceof HTMLInputElement && !["range", "checkbox"].includes(target.type)));
    if (typing) return false;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const cmd = e.ctrlKey || e.metaKey;
    if (cmd && key === "z" && !e.shiftKey) {
      undo();
      return true;
    }
    if (key === "Escape") {
      if (drag) endDrag(true);
      else if (selectedId) select(null);
      else return false;
      return true;
    }
    if (key === "r" && !cmd && !e.altKey) {
      rotate(e.shiftKey ? -15 : 15);
      return true;
    }
    const cur = selected();
    if (!cur || e.altKey) return false;
    if (cmd) {
      if (key !== "d") return false;
      duplicate();
      return true;
    }
    if (key === "Delete" || key === "Backspace" || key === "d") {
      store.remove(cur.id);
      return true;
    }
    if (target instanceof HTMLInputElement && target.type === "range") return false;
    const step = e.shiftKey || snap ? NUDGE_FAST : NUDGE;
    if (key === "ArrowUp") nudge(cur, 0, 1, step);
    else if (key === "ArrowDown") nudge(cur, 0, -1, step);
    else if (key === "ArrowLeft") nudge(cur, -1, 0, step);
    else if (key === "ArrowRight") nudge(cur, 1, 0, step);
    else if (key === "PageUp") moveTo(cur, { y: cur.y + step });
    else if (key === "PageDown") moveTo(cur, { y: cur.y - step });
    else return false;
    return true;
  }

  return {
    enterRoom(
      room: string,
      specs: readonly VoxelTextSpec[],
      rights: { managesAll: boolean; ownLimit: number | null }
    ): void {
      endDrag(true);
      select(null);
      clearGhost();
      roomId = room;
      managesAll = rights.managesAll;
      mineCap = rights.ownLimit;
      store.reset(specs);
    },
    applyDelta(room: string, upsert: readonly VoxelTextSpec[], remove: readonly string[]): void {
      if (room === roomId) store.applyDelta(upsert, remove);
    },
    applyResult(ref: number, result: { spec?: VoxelTextSpec; code?: VoxelTextErrorCode }): void {
      store.applyResult(ref, result);
    },
    handleKey,
    /** Call when the build tool changes; otherwise the next frame notices. */
    syncMode,
    dispose(): void {
      stopFrameHook();
      game.setCanvasPointerTool(null);
      if (messageTimer) clearTimeout(messageTimer);
      gizmo.dispose();
      panel.dispose();
    },
  };
}
