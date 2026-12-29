import { apiUrl } from "../net/apiBase.js";
import {
  CANVAS_ROOM_ID,
  PIXEL_ROOM_ID,
  getRoomBaseBounds,
  normalizeRoomId,
  type RoomBounds,
} from "../game/roomLayouts.js";
import { pixelImplicitFloorColorRgb } from "../game/pixelFloorColors.js";
import { isGameWorldRoomId } from "../communityGames/types.js";
import { EXPERIENCE_HALL_ROOM_ID, isHallRunRoom } from "../connected/hallTypes.js";
import { isOverspaceRoomId } from "../wilds/overspace/layout.js";
import { isWildsRoomId } from "../wilds/types.js";
import { FIELD_ROOM_ID, isMatchPitchRoomId } from "../worldcup/config.js";

/** One tile seen from above. `rgb: null` means no floor (sky shows through). */
export type MinimapTile = { x: number; z: number; rgb: number | null; raised: boolean };

export type MinimapTiles = {
  tiles: MinimapTile[];
  /** The room streams by chunk: `tiles` covers only the loaded part. */
  partial: boolean;
  roomBounds: RoomBounds;
};

/** Room contents for every room except Pixel, which has its own full-board image. */
export type MinimapSource = {
  revision(): number;
  collect(): MinimapTiles;
  /** Only the tiles edited since the last collect, or null when a full collect is needed. */
  collectEdited?(): MinimapTile[] | null;
};

/** What the minimap needs from the game each frame (world tile coordinates). */
export type RoomMinimapView = {
  /** Floor points under the screen corners (isometric view = rotated quad). */
  footprint: ReadonlyArray<{ x: number; z: number }> | null;
  self: { x: number; z: number } | null;
  /** Where the player is walking to. */
  goal?: { x: number; z: number } | null;
};

export type RoomMinimap = {
  /**
   * Point the map at the room the player just entered. With `hold`, the last picture stays
   * until {@link show}, which turns it into the new one.
   */
  setRoom(roomId: string, opts?: { hold?: boolean }): void;
  show(): void;
  /**
   * Pixel: mirror floor colors the client receives (`baseFloorColorDelta.add`).
   * `remove` there only means a chunk left the player's view, so it is ignored.
   */
  applyPaint(add: ReadonlyArray<{ x: number; z: number; colorRgb?: number }>): void;
  dispose(): void;
};

/**
 * The client only receives paints near its own view, so the full board is
 * refreshed from `GET /pixels.png` on this interval (conditional request, a
 * 304 when nothing changed).
 */
const BOARD_POLL_MS = 30_000;
/** Paints seen live are re-applied over a fetched board for this long, in case the PNG lags. */
const RECENT_PAINT_KEEP_MS = 45_000;
/** Redraw rate for the view outline / self dot. */
const FRAME_MS = 100;
const LS_COLLAPSED = "nspace.pixelMinimap.collapsed";
const LS_ZOOMED = "nspace.pixelMinimap.zoomed";
/** Tiles across the zoomed-in window in Pixel (whole board is 500; one tile ≈ 1.5 px here). */
const PIXEL_ZOOM_TILES = 125;
/** Tiles across the zoomed-in window elsewhere. Rooms this small or smaller do not zoom. */
const ROOM_ZOOM_TILES = 24;
/** Redraw the room at most this often while it is being edited. */
const ROOM_REBUILD_MS = 250;
/** Board pixels per tile in rooms, so raised blocks can have a shaded edge. */
const ROOM_TILE_PX = 4;
/** Above this many tiles across, a room is drawn at 1 px per tile. */
const ROOM_DETAIL_MAX_TILES = 128;
/** One room's map spreads over the last one's from the player's dot, like the blocks do. */
const SWAP_MS = 1_100;
/** The map leaves or joins the corner (rooms without one). */
const SLIDE_MS = 450;
/** Give up waiting for `show`. */
const HOLD_MAX_MS = 10_000;
const VOID_COLOR = "#0b1120";

const toggleIcon = (paths: string): string =>
  `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const HIDE_MAP_ICON = toggleIcon('<path d="M6 12h12"/>');
const SHOW_MAP_ICON = toggleIcon(
  '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>'
);

const ZOOM_IN_ICON = toggleIcon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8M10.5 8v5M8 10.5h5"/>');
const ZOOM_OUT_ICON = toggleIcon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8M8 10.5h5"/>');

const PIXEL_BOUNDS = getRoomBaseBounds(PIXEL_ROOM_ID);

/** Rooms without a map: the Maze (it would show the route and exit), the Wilds with the Overspace, soccer, and the Experience Hall, where it would cover a doorway or the floor of a game. */
export function roomHasMinimap(roomId: string): boolean {
  const id = normalizeRoomId(roomId);
  return !(
    id === CANVAS_ROOM_ID ||
    id === FIELD_ROOM_ID ||
    isMatchPitchRoomId(id) ||
    isWildsRoomId(id) ||
    isOverspaceRoomId(id) ||
    isGameWorldRoomId(id) ||
    id === EXPERIENCE_HALL_ROOM_ID ||
    isHallRunRoom(id)
  );
}

/** Smallest rectangle holding every tile that has something to draw. */
export function minimapTileBounds(tiles: readonly MinimapTile[]): RoomBounds | null {
  let out: RoomBounds | null = null;
  for (const t of tiles) {
    if (t.rgb === null) continue;
    if (!out) out = { minX: t.x, maxX: t.x, minZ: t.z, maxZ: t.z };
    else {
      out.minX = Math.min(out.minX, t.x);
      out.maxX = Math.max(out.maxX, t.x);
      out.minZ = Math.min(out.minZ, t.z);
      out.maxZ = Math.max(out.maxZ, t.z);
    }
  }
  return out;
}

function sameBounds(a: RoomBounds, b: RoomBounds): boolean {
  return a.minX === b.minX && a.maxX === b.maxX && a.minZ === b.minZ && a.maxZ === b.maxZ;
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key: string, v: boolean): void {
  try {
    localStorage.setItem(key, v ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
}

function hex(rgb: number): string {
  return `#${(rgb & 0xffffff).toString(16).padStart(6, "0")}`;
}

/**
 * Room minimap: the whole room from above with an outline of what the camera
 * sees and a dot for the player; clicking it walks there. Pixel's 500×500 board comes from
 * `/pixels.png`; every other room is drawn from the client's own room data.
 * Pure 2D canvas; costs nothing in the 3D scene.
 */
export function createRoomMinimap(
  parent: HTMLElement,
  getView: () => RoomMinimapView,
  source: MinimapSource,
  /** The player clicked this tile on the map. */
  onPick: (x: number, z: number) => void = () => {}
): RoomMinimap {
  const root = document.createElement("div");
  root.className = "room-minimap";
  root.hidden = true;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "room-minimap__toggle";
  const canvas = document.createElement("canvas");
  canvas.className = "room-minimap__canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Room map");
  const zoomBtn = document.createElement("button");
  zoomBtn.type = "button";
  zoomBtn.className = "room-minimap__toggle room-minimap__zoom";
  root.append(canvas, zoomBtn, toggle);
  // First in the top-right stack.
  parent.prepend(root);

  // `tilePx` px per tile; the display canvas scales it.
  const board = document.createElement("canvas");
  let bounds: RoomBounds = PIXEL_BOUNDS;
  let tilesX = 1;
  let tilesZ = 1;
  let tilePx = 1;
  const bctx = board.getContext("2d");
  const ctx = canvas.getContext("2d");

  let roomId: string | null = null;
  let isPixel = false;
  let roomRevision = -1;
  let roomBuiltAt = 0;
  let collapsed = readFlag(LS_COLLAPSED);
  let zoomed = readFlag(LS_ZOOMED);
  let disposed = false;
  let boardSeeded = false;
  let boardDirty = true;
  let lastEtag: string | null = null;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let frameTimer: ReturnType<typeof setInterval> | null = null;
  let inFlight: AbortController | null = null;
  let lastViewSig = "";
  /** What the last drawn picture shows, to turn a click back into a tile. */
  let shown: { srcX: number; srcZ: number; scale: number; offX: number; offZ: number } | null = null;
  /** Set while the last room's picture is kept: when to stop waiting. */
  let holdUntil: number | null = null;
  /** Last map drawn, without view outline and dots. */
  const lastMap = document.createElement("canvas");
  type Px = [number, number];
  let lastView: Px[] | null = null;
  let lastSelf: Px | null = null;
  let hasPicture = false;
  /** Running change from one room's picture to the next. */
  let swap: { startMs: number; map: HTMLCanvasElement; view: Px[] | null; self: Px | null } | null = null;
  let slide: Animation | undefined;
  const recent = new Map<string, { x: number; z: number; rgb: number; at: number }>();

  /** Resize the board; this also clears it. */
  function setBoard(next: RoomBounds, px: number): void {
    bounds = { ...next };
    tilePx = px;
    tilesX = bounds.maxX - bounds.minX + 1;
    tilesZ = bounds.maxZ - bounds.minZ + 1;
    board.width = tilesX * px;
    board.height = tilesZ * px;
    boardDirty = true;
  }

  function paintRoomTiles(tiles: readonly MinimapTile[]): void {
    if (!bctx) return;
    for (const t of tiles) {
      const px = (t.x - bounds.minX) * tilePx;
      const pz = (t.z - bounds.minZ) * tilePx;
      if (t.rgb === null) {
        bctx.clearRect(px, pz, tilePx, tilePx);
        continue;
      }
      bctx.fillStyle = hex(t.rgb);
      bctx.fillRect(px, pz, tilePx, tilePx);
      if (t.raised && tilePx > 1) {
        bctx.fillStyle = "rgba(0, 0, 0, 0.35)";
        bctx.fillRect(px, pz + tilePx - 1, tilePx, 1);
        bctx.fillRect(px + tilePx - 1, pz, 1, tilePx - 1);
      }
    }
  }

  /** False when an edit may grow or shrink the map: floor outside it, or its edge taken away. */
  function keepsBounds(t: MinimapTile): boolean {
    const inside =
      t.x >= bounds.minX && t.x <= bounds.maxX && t.z >= bounds.minZ && t.z <= bounds.maxZ;
    if (t.rgb !== null) return inside;
    const onEdge =
      t.x === bounds.minX || t.x === bounds.maxX || t.z === bounds.minZ || t.z === bounds.maxZ;
    return !(inside && onEdge);
  }

  /** Redraw the room (not Pixel) when its floor or blocks changed. */
  function refreshRoomBoard(): void {
    if (!bctx || isPixel) return;
    const revision = source.revision();
    if (revision === roomRevision) return;
    const now = performance.now();
    if (roomRevision !== -1 && now - roomBuiltAt < ROOM_REBUILD_MS) return;
    const first = roomRevision === -1;
    roomRevision = revision;
    roomBuiltAt = now;
    const edited = first ? null : (source.collectEdited?.() ?? null);
    if (edited && edited.every(keepsBounds)) {
      paintRoomTiles(edited);
      boardDirty = true;
      return;
    }
    const { tiles, partial, roomBounds } = source.collect();
    const next = partial ? roomBounds : (minimapTileBounds(tiles) ?? roomBounds);
    // A streamed room keeps the parts drawn earlier, so the map fills in as you explore.
    if (first || !partial || !sameBounds(next, bounds)) {
      const across = Math.max(next.maxX - next.minX, next.maxZ - next.minZ) + 1;
      setBoard(next, across > ROOM_DETAIL_MAX_TILES ? 1 : ROOM_TILE_PX);
    }
    paintRoomTiles(tiles);
    boardDirty = true;
    syncZoomHint();
  }

  function zoomTiles(): number {
    return isPixel ? PIXEL_ZOOM_TILES : ROOM_ZOOM_TILES;
  }

  function canZoom(): boolean {
    return Math.max(tilesX, tilesZ) > zoomTiles();
  }

  function seedImplicitBoard(): void {
    if (!bctx || boardSeeded) return;
    boardSeeded = true;
    setBoard(PIXEL_BOUNDS, 1);
    const img = bctx.createImageData(tilesX, tilesZ);
    const d = img.data;
    for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
      for (let x = bounds.minX; x <= bounds.maxX; x++) {
        const rgb = pixelImplicitFloorColorRgb(x, z);
        const i = ((z - bounds.minZ) * tilesX + (x - bounds.minX)) * 4;
        d[i] = (rgb >> 16) & 0xff;
        d[i + 1] = (rgb >> 8) & 0xff;
        d[i + 2] = rgb & 0xff;
        d[i + 3] = 255;
      }
    }
    bctx.putImageData(img, 0, 0);
  }

  function paintTile(x: number, z: number, rgb: number): void {
    if (!bctx) return;
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return;
    bctx.fillStyle = hex(rgb);
    bctx.fillRect(x - bounds.minX, z - bounds.minZ, 1, 1);
    boardDirty = true;
  }

  async function fetchBoard(): Promise<void> {
    inFlight?.abort();
    const ctrl = new AbortController();
    inFlight = ctrl;
    try {
      const res = await fetch(apiUrl("/pixels.png"), {
        cache: "no-cache",
        signal: ctrl.signal,
      });
      if (!res.ok) return;
      const etag = res.headers.get("ETag");
      if (etag && etag === lastEtag) return;
      const bitmap = await createImageBitmap(await res.blob());
      if (disposed || ctrl.signal.aborted || !bctx || !isPixel) {
        bitmap.close();
        return;
      }
      bctx.imageSmoothingEnabled = false;
      bctx.drawImage(bitmap, 0, 0, tilesX, tilesZ);
      bitmap.close();
      lastEtag = etag;
      const now = Date.now();
      for (const [k, p] of recent) {
        if (now - p.at > RECENT_PAINT_KEEP_MS) recent.delete(k);
        else paintTile(p.x, p.z, p.rgb);
      }
      boardDirty = true;
    } catch {
      /* offline or aborted; keep the last board */
    } finally {
      if (inFlight === ctrl) inFlight = null;
    }
  }

  function schedulePoll(delay: number): void {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
    if (!running() || !isPixel || holdUntil !== null) return;
    pollTimer = setTimeout(() => {
      pollTimer = null;
      if (!running() || document.hidden) {
        schedulePoll(BOARD_POLL_MS);
        return;
      }
      void fetchBoard().finally(() => schedulePoll(BOARD_POLL_MS));
    }, delay);
  }

  function running(): boolean {
    return roomId !== null && !collapsed && !disposed;
  }

  function syncCanvasSize(): boolean {
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW <= 0 || cssH <= 0) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      boardDirty = true;
    }
    return true;
  }

  function draw(): void {
    if (holdUntil !== null) {
      if (performance.now() < holdUntil) return;
      show();
      return;
    }
    if (!ctx || !running() || !syncCanvasSize()) return;
    refreshRoomBoard();
    const view = getView();
    const sig = view.footprint
      ? view.footprint.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(";") +
        `|${view.self ? `${view.self.x.toFixed(1)},${view.self.z.toFixed(1)}` : ""}` +
        `|${view.goal ? `${view.goal.x},${view.goal.z}` : ""}`
      : "";
    if (!boardDirty && !swap && sig === lastViewSig) return;
    boardDirty = false;
    lastViewSig = sig;

    const w = canvas.width;
    const h = canvas.height;
    // Source window in tiles: the whole room, or a square around the player
    // clamped to the room.
    let srcX = 0;
    let srcZ = 0;
    let srcW = tilesX;
    let srcH = tilesZ;
    const center = view.self ?? footprintCenter(view.footprint);
    if (zoomed && canZoom() && center) {
      srcW = Math.min(zoomTiles(), tilesX);
      srcH = Math.min(zoomTiles(), tilesZ);
      const cx = center.x - bounds.minX + 0.5;
      const cz = center.z - bounds.minZ + 0.5;
      srcX = Math.max(0, Math.min(tilesX - srcW, cx - srcW / 2));
      srcZ = Math.max(0, Math.min(tilesZ - srcH, cz - srcH / 2));
    }
    // Rooms are not always square: fit the longer side and center the other.
    const scale = Math.min(w / srcW, h / srcH);
    const offX = (w - srcW * scale) / 2;
    const offZ = (h - srcH * scale) / 2;
    shown = { srcX, srcZ, scale, offX, offZ };
    // Tile x covers [x - 0.5, x + 0.5] in world units.
    const toPx = (x: number, z: number): Px => [
      offX + (x - bounds.minX + 0.5 - srcX) * scale,
      offZ + (z - bounds.minZ + 0.5 - srcZ) * scale,
    ];

    const mix = swap ? Math.min(1, (performance.now() - swap.startMs) / SWAP_MS) : 1;
    const eased = mix * mix * (3 - 2 * mix);
    const glide = (from: Px | null | undefined, to: Px): Px =>
      from ? [from[0] + (to[0] - from[0]) * eased, from[1] + (to[1] - from[1]) * eased] : to;
    const self = view.self ? glide(swap?.self, toPx(view.self.x, view.self.z)) : null;

    ctx.save();
    if (swap) {
      ctx.drawImage(swap.map, 0, 0, w, h);
      const [cx, cz] = self ?? [w / 2, h / 2];
      ctx.beginPath();
      ctx.arc(cx, cz, Math.max(0.01, Math.hypot(Math.max(cx, w - cx), Math.max(cz, h - cz)) * eased), 0, Math.PI * 2);
      ctx.clip();
    }
    // Shrunk: averaged, so the picture reads at a glance. Enlarged: crisp tiles.
    ctx.imageSmoothingEnabled = scale < tilePx;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = VOID_COLOR;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(
      board,
      srcX * tilePx,
      srcZ * tilePx,
      srcW * tilePx,
      srcH * tilePx,
      offX,
      offZ,
      srcW * scale,
      srcH * scale
    );
    ctx.restore();
    if (lastMap.width !== w || lastMap.height !== h) {
      lastMap.width = w;
      lastMap.height = h;
    }
    lastMap.getContext("2d")?.drawImage(canvas, 0, 0);
    lastView = null;
    lastSelf = self;
    hasPicture = true;

    const dpr = w / Math.max(1, canvas.clientWidth);
    if (view.footprint && view.footprint.length === 4) {
      const corners = view.footprint.map((p, i) => glide(swap?.view?.[i], toPx(p.x, p.z)));
      lastView = corners;
      ctx.beginPath();
      corners.forEach(([px, pz], i) => {
        if (i === 0) ctx.moveTo(px, pz);
        else ctx.lineTo(px, pz);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(56, 189, 248, 0.08)";
      ctx.fill();
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
      ctx.lineWidth = 3 * dpr;
      ctx.stroke();
      ctx.strokeStyle = "#e0f2fe";
      ctx.lineWidth = 1.25 * dpr;
      ctx.stroke();
    }
    if (view.goal) {
      const [px, pz] = toPx(view.goal.x, view.goal.z);
      ctx.beginPath();
      ctx.arc(px, pz, 4.5 * dpr, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
      ctx.lineWidth = 4 * dpr;
      ctx.stroke();
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 2 * dpr;
      ctx.stroke();
    }
    if (self) {
      const [px, pz] = self;
      ctx.beginPath();
      ctx.arc(px, pz, 3.5 * dpr, 0, Math.PI * 2);
      ctx.fillStyle = "#f43f5e";
      ctx.fill();
      ctx.lineWidth = 1.5 * dpr;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }
    if (mix >= 1) swap = null;
    else if (swap) requestAnimationFrame(draw);
  }

  /** Turn the last room's picture into this one's. */
  function show(): void {
    if (holdUntil === null) return;
    holdUntil = null;
    const wasShown = !root.hidden;
    const willShow = roomId !== null;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    if (wasShown && willShow && hasPicture && !collapsed && !still) {
      const map = document.createElement("canvas");
      map.width = lastMap.width;
      map.height = lastMap.height;
      map.getContext("2d")?.drawImage(lastMap, 0, 0);
      swap = { startMs: performance.now(), map, view: lastView, self: lastSelf };
    }
    if (wasShown && !willShow && !still) {
      slideMap(true);
    } else {
      syncRunning();
      if (!wasShown && willShow && !still) slideMap(false);
    }
    syncZoomHint();
  }

  /** The button under the map moves with it instead of jumping. */
  function slideMap(out: boolean): void {
    if (typeof root.animate !== "function") {
      if (out) syncRunning();
      return;
    }
    slide?.cancel();
    const there = { height: `${root.offsetHeight}px`, marginTop: "8px", opacity: 1 };
    const gone = { height: "0px", marginTop: "0px", opacity: 0 };
    const anim = root.animate(out ? [there, gone] : [gone, there], {
      duration: SLIDE_MS,
      easing: "ease-in-out",
    });
    slide = anim;
    anim.onfinish = () => {
      if (slide !== anim) return;
      slide = undefined;
      if (out) syncRunning();
    };
  }

  function footprintCenter(
    fp: RoomMinimapView["footprint"]
  ): { x: number; z: number } | null {
    if (!fp || fp.length === 0) return null;
    let x = 0;
    let z = 0;
    for (const p of fp) {
      x += p.x;
      z += p.z;
    }
    return { x: x / fp.length, z: z / fp.length };
  }

  function syncZoomHint(): void {
    const zoomable = canZoom();
    zoomBtn.hidden = !zoomable || collapsed;
    const label = zoomed ? "Show the whole map" : "Zoom in";
    if (zoomBtn.title === label) return;
    zoomBtn.title = label;
    zoomBtn.setAttribute("aria-label", label);
    zoomBtn.innerHTML = zoomed ? ZOOM_OUT_ICON : ZOOM_IN_ICON;
  }

  function syncRunning(): void {
    if (roomId === null) hasPicture = false;
    root.hidden = roomId === null;
    root.classList.toggle("room-minimap--collapsed", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    const toggleLabel = collapsed ? "Show map" : "Hide map";
    toggle.title = toggleLabel;
    toggle.setAttribute("aria-label", toggleLabel);
    toggle.innerHTML = collapsed ? SHOW_MAP_ICON : HIDE_MAP_ICON;
    if (running()) {
      if (isPixel) seedImplicitBoard();
      boardDirty = true;
      if (!frameTimer) frameTimer = setInterval(draw, FRAME_MS);
      if (isPixel && !pollTimer && !inFlight) schedulePoll(0);
      draw();
    } else {
      if (frameTimer) clearInterval(frameTimer);
      frameTimer = null;
      if (pollTimer) clearTimeout(pollTimer);
      pollTimer = null;
      inFlight?.abort();
      inFlight = null;
    }
  }

  const onVisibility = (): void => {
    if (!document.hidden && running()) schedulePoll(0);
  };
  document.addEventListener("visibilitychange", onVisibility);

  toggle.addEventListener("click", (e) => {
    e.stopPropagation();
    collapsed = !collapsed;
    writeFlag(LS_COLLAPSED, collapsed);
    syncRunning();
    syncZoomHint();
  });
  canvas.title = "Click to walk there";
  canvas.addEventListener("click", (e) => {
    e.stopPropagation();
    const rect = canvas.getBoundingClientRect();
    if (!shown || rect.width <= 0 || rect.height <= 0) return;
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const pz = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const x = Math.floor((px - shown.offX) / shown.scale + shown.srcX) + bounds.minX;
    const z = Math.floor((pz - shown.offZ) / shown.scale + shown.srcZ) + bounds.minZ;
    // The bars beside a room that is not square are not part of it.
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return;
    onPick(x, z);
  });
  zoomBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    zoomed = !zoomed;
    writeFlag(LS_ZOOMED, zoomed);
    syncZoomHint();
    boardDirty = true;
    draw();
  });
  syncZoomHint();
  // Keep clicks on the map from walking the player.
  root.addEventListener("pointerdown", (e) => e.stopPropagation());

  return {
    setRoom(nextRoomId, opts): void {
      const next = normalizeRoomId(nextRoomId.trim().toLowerCase());
      roomId = roomHasMinimap(next) ? next : null;
      shown = null;
      const wasPixel = isPixel;
      isPixel = next === PIXEL_ROOM_ID;
      if (!isPixel || !wasPixel) {
        // Start from a fresh board; a later Pixel visit refetches the latest one.
        if (pollTimer) clearTimeout(pollTimer);
        pollTimer = null;
        inFlight?.abort();
        inFlight = null;
        lastEtag = null;
        recent.clear();
        boardSeeded = false;
        roomRevision = -1;
      }
      swap = null;
      slide?.cancel();
      slide = undefined;
      if (opts?.hold) {
        holdUntil = performance.now() + HOLD_MAX_MS;
        if (!frameTimer) frameTimer = setInterval(draw, FRAME_MS);
        return;
      }
      holdUntil = null;
      syncRunning();
      syncZoomHint();
    },
    show,
    applyPaint(add): void {
      if (!isPixel) return;
      const now = Date.now();
      for (const t of add) {
        if (t.colorRgb === undefined) continue;
        recent.set(`${t.x},${t.z}`, { x: t.x, z: t.z, rgb: t.colorRgb, at: now });
        if (boardSeeded) paintTile(t.x, t.z, t.colorRgb);
      }
    },
    dispose(): void {
      disposed = true;
      roomId = null;
      syncRunning();
      document.removeEventListener("visibilitychange", onVisibility);
      root.remove();
    },
  };
}
