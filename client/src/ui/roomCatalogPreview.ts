import { Game } from "../game/Game.js";
import { normalizeRoomId, PIXEL_ROOM_ID } from "../game/roomLayouts.js";
import { roomSceneBackgroundToRgb } from "../game/wardrobePreviewBackdrop.js";

export type RoomCatalogPreviewHandle = {
  /** Load preview for a room id, or clear when null. */
  selectRoom: (roomId: string | null) => void;
  dispose: () => void;
};

/**
 * Huge spatial rooms (Pixel) strip their floor tiles from the preview snapshot,
 * so the 3D scene would be empty. `spatial` is not part of the Game snapshot
 * type, so widen it here.
 */
type PreviewLayout = Parameters<Game["applyRoomLayoutSnapshot"]>[0] & {
  spatial?: boolean;
};

/** Rooms remembered as still images, so going back to one shows it at once. */
const STILL_CACHE_MAX = 16;
/** How long the renderer survives closing the Rooms menu, so reopening it is quick. */
const RENDERER_KEEP_WARM_MS = 60_000;

type RoomStill = {
  image: HTMLCanvasElement;
  /** Layout response the image was drawn from; an identical response needs no redraw. */
  layoutText: string;
  width: number;
  height: number;
};

const stills = new Map<string, RoomStill>();
/** Session the stills belong to: another account may not see the same private rooms. */
let stillsToken = "";

function rememberStill(roomId: string, still: RoomStill): void {
  stills.delete(roomId);
  stills.set(roomId, still);
  if (stills.size > STILL_CACHE_MAX) {
    stills.delete(stills.keys().next().value as string);
  }
}

/** One WebGL renderer shared by every room preview; creating one per room was slow. */
let shared: { game: Game; host: HTMLElement; canvas: HTMLElement } | null = null;
let sharedDisposeTimer = 0;

function disposeSharedRenderer(): void {
  window.clearTimeout(sharedDisposeTimer);
  shared?.game.dispose();
  shared?.canvas.remove();
  shared = null;
}

function acquireRenderer(host: HTMLElement): { game: Game; canvas: HTMLElement } {
  window.clearTimeout(sharedDisposeTimer);
  if (shared && shared.host !== host) disposeSharedRenderer();
  if (!shared) {
    const game = new Game(host);
    const canvas = host.lastElementChild as HTMLElement;
    shared = { game, host, canvas };
  }
  return shared;
}

async function fetchPreviewLayout(
  url: string,
  token: string
): Promise<
  | { kind: "ok"; text: string }
  | { kind: "unauthorized" }
  | { kind: "error" }
> {
  const r = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    // Revalidates every time; an unchanged room comes back as a bodyless 304.
    cache: "no-cache",
  });
  if (r.status === 401 || r.status === 403) return { kind: "unauthorized" };
  if (!r.ok) return { kind: "error" };
  return { kind: "ok", text: await r.text() };
}

function waitForHostLayout(hostEl: HTMLElement, gen: number, loadGen: () => number): Promise<boolean> {
  return new Promise((resolve) => {
    let attempts = 0;
    const tick = (): void => {
      if (gen !== loadGen()) {
        resolve(false);
        return;
      }
      const w = hostEl.clientWidth;
      const h = hostEl.clientHeight;
      if (w >= 2 && h >= 2) {
        resolve(true);
        return;
      }
      attempts += 1;
      if (attempts >= 60) {
        resolve(false);
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function rgbToCss(colorRgb: number): string {
  return `#${(colorRgb & 0xffffff).toString(16).padStart(6, "0")}`;
}

export function mountRoomCatalogPreview(
  hostEl: HTMLElement,
  statusEl: HTMLElement,
  opts: { apiBase: string; token: string }
): RoomCatalogPreviewHandle {
  const base = opts.apiBase.replace(/\/$/, "");
  if (stillsToken !== opts.token) {
    stills.clear();
    stillsToken = opts.token;
  }
  let disposed = false;
  let loadGen = 0;
  /** Room currently drawn live by the shared renderer. */
  let live: { roomId: string; game: Game; layoutText: string } | null = null;
  let raf = 0;
  let resizeObserver: ResizeObserver | null = null;
  let rasterImage: HTMLImageElement | null = null;

  const clearPreview = (): void => {
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (live) {
      // Keep the finished picture (textures included) for the next visit.
      const image = live.game.captureStill();
      if (image) {
        rememberStill(live.roomId, {
          image,
          layoutText: live.layoutText,
          width: hostEl.clientWidth,
          height: hostEl.clientHeight,
        });
      }
      live = null;
    }
    if (rasterImage) {
      rasterImage.onload = null;
      rasterImage.onerror = null;
      rasterImage = null;
    }
  };

  /**
   * Spatial rooms (Pixel) show the whole live board raster (`/pixels.png`) top-down -
   * the 3D floor is intentionally empty for these rooms.
   */
  const mountSpatialRaster = (data: PreviewLayout, gen: number): void => {
    // Fills the pane around the board. `roomBackgroundNeutral` is loosely typed on
    // the Game snapshot, so derive the fill from the hue alone.
    const bg = roomSceneBackgroundToRgb({
      hueDeg: data.roomBackgroundHueDeg ?? null,
    });

    const canvas = document.createElement("canvas");
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";

    const img = new Image();
    rasterImage = img;

    const draw = (): void => {
      if (gen !== loadGen || disposed) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio, 2);
      const cw = Math.max(1, Math.floor(hostEl.clientWidth * dpr));
      const ch = Math.max(1, Math.floor(hostEl.clientHeight * dpr));
      canvas.width = cw;
      canvas.height = ch;
      ctx.fillStyle = rgbToCss(bg);
      ctx.fillRect(0, 0, cw, ch);

      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      if (nw < 1 || nh < 1) return;

      const scale = Math.min(cw / nw, ch / nh) * 0.94;
      // Crisp pixels when enlarging, averaged ones when shrinking.
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.imageSmoothingQuality = "high";
      const dw = nw * scale;
      const dh = nh * scale;
      ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
    };

    img.onload = (): void => {
      if (gen !== loadGen || disposed) return;
      statusEl.hidden = true;
      hostEl.replaceChildren(canvas);
      draw();
      resizeObserver = new ResizeObserver(() => draw());
      resizeObserver.observe(hostEl);
    };
    img.onerror = (): void => {
      if (gen !== loadGen || disposed) return;
      statusEl.hidden = false;
      statusEl.textContent = "Could not load room preview.";
    };
    img.src = `${base}/pixels.png`;
  };

  const showStill = (still: RoomStill): void => {
    still.image.style.cssText = "display:block;width:100%;height:100%";
    hostEl.replaceChildren(still.image);
    statusEl.hidden = true;
  };

  const selectRoom = (roomId: string | null): void => {
    void (async (): Promise<void> => {
      const gen = ++loadGen;
      clearPreview();
      const showStatus = (text: string): void => {
        hostEl.replaceChildren();
        statusEl.hidden = false;
        statusEl.textContent = text;
      };
      if (!roomId) {
        showStatus("Select a room to preview.");
        return;
      }
      let still = stills.get(roomId);
      if (
        still &&
        (still.width !== hostEl.clientWidth || still.height !== hostEl.clientHeight)
      ) {
        still = undefined;
      }
      if (still) showStill(still);
      else showStatus("Loading room…");

      const layoutUrl = `${base}/api/rooms/${encodeURIComponent(roomId)}/preview`;
      let snapshot: Awaited<ReturnType<typeof fetchPreviewLayout>>;
      try {
        snapshot = await fetchPreviewLayout(layoutUrl, opts.token);
      } catch {
        if (gen !== loadGen || disposed) return;
        showStatus("Could not load room preview.");
        return;
      }
      if (gen !== loadGen || disposed) return;
      if (snapshot.kind === "unauthorized") {
        stills.delete(roomId);
        showStatus("Not authorized to preview this room.");
        return;
      }
      if (snapshot.kind === "error") {
        showStatus("Could not load room preview.");
        return;
      }

      const laidOut = await waitForHostLayout(hostEl, gen, () => loadGen);
      if (!laidOut || gen !== loadGen || disposed) return;
      try {
        if (still?.layoutText === snapshot.text) {
          // Nothing changed: the still is the preview, until the pane is resized.
          resizeObserver = new ResizeObserver(() => {
            if (
              hostEl.clientWidth !== still.width ||
              hostEl.clientHeight !== still.height
            ) {
              selectRoom(roomId);
            }
          });
          resizeObserver.observe(hostEl);
          return;
        }
        const data = JSON.parse(snapshot.text) as PreviewLayout;

        // Spatial rooms omit floor tiles, so render the 2D board raster instead of
        // an empty 3D scene. Only Pixel exposes a raster today.
        if (data.spatial) {
          if (normalizeRoomId(data.roomId) === PIXEL_ROOM_ID) {
            mountSpatialRaster(data, gen);
          } else {
            showStatus("Preview not available for this room.");
          }
          return;
        }

        const { game, canvas } = acquireRenderer(hostEl);
        game.applyRoomLayoutSnapshot(data, { catalogPreview: true });
        // Draw before swapping it in, so the previous room never flashes up.
        game.tick(0);
        hostEl.replaceChildren(canvas);
        statusEl.hidden = true;
        live = { roomId, game, layoutText: snapshot.text };
        resizeObserver = new ResizeObserver(() => game.resize());
        resizeObserver.observe(hostEl);
      } catch (err) {
        if (gen !== loadGen || disposed) return;
        showStatus(
          err instanceof Error ? err.message : "Could not open room preview."
        );
        return;
      }
      let last = performance.now();
      const loop = (now: number): void => {
        if (disposed || !live || gen !== loadGen) return;
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        live.game.tick(dt);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    })();
  };

  // Set the renderer up while the player is still looking at the list.
  const warmTimer = window.setTimeout(() => {
    if (disposed || shared || hostEl.clientWidth < 2) return;
    void acquireRenderer(hostEl).game.warmCatalogPreview().catch(() => {});
    if (!live) shared!.canvas.remove();
  }, 150);

  const dispose = (): void => {
    disposed = true;
    window.clearTimeout(warmTimer);
    loadGen += 1;
    clearPreview();
    hostEl.replaceChildren();
    window.clearTimeout(sharedDisposeTimer);
    sharedDisposeTimer = window.setTimeout(disposeSharedRenderer, RENDERER_KEEP_WARM_MS);
  };

  return { selectRoom, dispose };
}
