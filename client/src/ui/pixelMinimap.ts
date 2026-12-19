import { apiUrl } from "../net/apiBase.js";
import { PIXEL_ROOM_ID, getRoomBaseBounds } from "../game/roomLayouts.js";
import { pixelImplicitFloorColorRgb } from "../game/pixelFloorColors.js";

/** What the minimap needs from the game each frame (world tile coordinates). */
export type PixelMinimapView = {
  /** Floor points under the screen corners (isometric view = rotated quad). */
  footprint: ReadonlyArray<{ x: number; z: number }> | null;
  self: { x: number; z: number } | null;
};

export type PixelMinimap = {
  /** Show the minimap while the player is in Pixel; hide (and stop polling) elsewhere. */
  setRoom(roomId: string): void;
  /**
   * Mirror floor colors the client receives (`baseFloorColorDelta.add`).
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
/** Tiles across the zoomed-in window (whole board is 500; one tile ≈ 1.5 px here). */
const ZOOM_TILES = 125;

const bounds = getRoomBaseBounds(PIXEL_ROOM_ID);
const TILES_X = bounds.maxX - bounds.minX + 1;
const TILES_Z = bounds.maxZ - bounds.minZ + 1;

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
 * Pixel room minimap: the whole 500×500 board with an outline of what the
 * camera sees and a dot for the player. Pure 2D canvas; costs nothing in the
 * 3D scene.
 */
export function createPixelMinimap(
  parent: HTMLElement,
  getView: () => PixelMinimapView
): PixelMinimap {
  const root = document.createElement("div");
  root.className = "pixel-minimap";
  root.hidden = true;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "pixel-minimap__toggle";
  toggle.textContent = "Map";
  const canvas = document.createElement("canvas");
  canvas.className = "pixel-minimap__canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Pixel board overview");
  root.append(toggle, canvas);
  parent.appendChild(root);

  // 1 px per tile; the display canvas scales it down.
  const board = document.createElement("canvas");
  board.width = TILES_X;
  board.height = TILES_Z;
  const bctx = board.getContext("2d");
  const ctx = canvas.getContext("2d");

  let active = false;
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
  const recent = new Map<string, { x: number; z: number; rgb: number; at: number }>();

  function seedImplicitBoard(): void {
    if (!bctx || boardSeeded) return;
    boardSeeded = true;
    const img = bctx.createImageData(TILES_X, TILES_Z);
    const d = img.data;
    for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
      for (let x = bounds.minX; x <= bounds.maxX; x++) {
        const rgb = pixelImplicitFloorColorRgb(x, z);
        const i = ((z - bounds.minZ) * TILES_X + (x - bounds.minX)) * 4;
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
      if (disposed || ctrl.signal.aborted || !bctx) {
        bitmap.close();
        return;
      }
      bctx.imageSmoothingEnabled = false;
      bctx.drawImage(bitmap, 0, 0, TILES_X, TILES_Z);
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
    if (!running()) return;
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
    return active && !collapsed && !disposed;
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
    if (!ctx || !running() || !syncCanvasSize()) return;
    const view = getView();
    const sig = view.footprint
      ? view.footprint.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(";") +
        `|${view.self ? `${view.self.x.toFixed(1)},${view.self.z.toFixed(1)}` : ""}`
      : "";
    if (!boardDirty && sig === lastViewSig) return;
    boardDirty = false;
    lastViewSig = sig;

    const w = canvas.width;
    const h = canvas.height;
    // Source window in board pixels (1 px per tile): the whole board, or a
    // ZOOM_TILES square around the player clamped to the board.
    let srcX = 0;
    let srcZ = 0;
    let srcW = TILES_X;
    let srcH = TILES_Z;
    const center = view.self ?? footprintCenter(view.footprint);
    if (zoomed && center) {
      srcW = Math.min(ZOOM_TILES, TILES_X);
      srcH = Math.min(ZOOM_TILES, TILES_Z);
      const cx = center.x - bounds.minX + 0.5;
      const cz = center.z - bounds.minZ + 0.5;
      srcX = Math.max(0, Math.min(TILES_X - srcW, cx - srcW / 2));
      srcZ = Math.max(0, Math.min(TILES_Z - srcH, cz - srcH / 2));
    }
    const sx = w / srcW;
    const sz = h / srcH;
    // Tile x covers [x - 0.5, x + 0.5] in world units.
    const toPx = (x: number, z: number): [number, number] => [
      (x - bounds.minX + 0.5 - srcX) * sx,
      (z - bounds.minZ + 0.5 - srcZ) * sz,
    ];

    // Zoomed: crisp tiles. Whole board: averaged, so the picture reads at a glance.
    ctx.imageSmoothingEnabled = srcW === TILES_X;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(board, srcX, srcZ, srcW, srcH, 0, 0, w, h);

    const dpr = w / Math.max(1, canvas.clientWidth);
    if (view.footprint && view.footprint.length === 4) {
      ctx.beginPath();
      view.footprint.forEach((p, i) => {
        const [px, pz] = toPx(p.x, p.z);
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
    if (view.self) {
      const [px, pz] = toPx(view.self.x, view.self.z);
      ctx.beginPath();
      ctx.arc(px, pz, 3.5 * dpr, 0, Math.PI * 2);
      ctx.fillStyle = "#f43f5e";
      ctx.fill();
      ctx.lineWidth = 1.5 * dpr;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }
  }

  function footprintCenter(
    fp: PixelMinimapView["footprint"]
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
    canvas.title = zoomed ? "Click to show the whole board" : "Click to zoom in";
    root.classList.toggle("pixel-minimap--zoomed", zoomed);
  }

  function syncRunning(): void {
    root.hidden = !active;
    root.classList.toggle("pixel-minimap--collapsed", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.title = collapsed ? "Show map" : "Hide map";
    if (running()) {
      seedImplicitBoard();
      boardDirty = true;
      if (!frameTimer) frameTimer = setInterval(draw, FRAME_MS);
      if (!pollTimer && !inFlight) schedulePoll(0);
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
  });
  canvas.addEventListener("click", (e) => {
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
    setRoom(roomId: string): void {
      const next = roomId.trim().toLowerCase() === PIXEL_ROOM_ID;
      if (next === active) return;
      active = next;
      if (!active) {
        // A later visit refetches the latest board.
        lastEtag = null;
        recent.clear();
      }
      syncRunning();
    },
    applyPaint(add): void {
      const now = Date.now();
      for (const t of add) {
        if (t.colorRgb === undefined) continue;
        recent.set(`${t.x},${t.z}`, { x: t.x, z: t.z, rgb: t.colorRgb, at: now });
        if (boardSeeded) paintTile(t.x, t.z, t.colorRgb);
      }
    },
    dispose(): void {
      disposed = true;
      syncRunning();
      document.removeEventListener("visibilitychange", onVisibility);
      root.remove();
    },
  };
}
