import { mountDayNight } from "../dayNight/index.js";
import type { DayNightState } from "../dayNight/sky.js";
import { Game, prefersReducedMotion, type SceneView } from "../game/Game.js";
import { ARCADE_MAX_ZOOM_FRUSTUM, CHAMBER_MAX_ZOOM_FRUSTUM, normalizeRoomId } from "../game/roomLayouts.js";
import { mountHolidayDressing } from "../holiday/index.js";
import type { HolidayState } from "../holiday/theme.js";
import { addonBanner, hallBanner, hallTitle, isHallBanner } from "../communityGames/hallBanners.js";
import { GameBanners } from "../communityGames/banner.js";
import { localized, type AddonListEntry } from "../communityGames/types.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { getSharedTranslator } from "@nspace/i18n";
import type { FaceTurn } from "../guest/faceTurn.js";
import { Gateway } from "../guest/gateway.js";
import { isArcadeRoom } from "../guest/session.js";
import { apiUrl } from "../net/apiBase.js";

/**
 * The room behind the card, as it is right now: its blocks, time of day and season. The Hub for whoever
 * signs in, the Arcade for guests. On the way into the game the view glides to where the player stands (see `enterCurtain.ts`).
 */
export type LoginScene = {
  /** Fills its parent; empty and transparent until the room is drawn. */
  el: HTMLElement;
  /** True once this room is on screen, so the game can take over from it. */
  shows: (roomId: string) => boolean;
  /** Move the view to `target`, which is read every frame because the player may be moving. */
  glideTo: (target: () => SceneView | null, ms: number) => Promise<void>;
  /** Clouds and stars, for the game's own sky to carry on from. */
  sky: ReturnType<typeof mountDayNight> | null;
  dispose: () => void;
  /** It has the frame of the game already, with the same bars beside it: nothing is continued over the window. */
  framed?: boolean;
  /** Something lies over all of it. It stands still until that is gone. */
  covered?: boolean;
  /** The player's face turns from the guest's to their own. */
  turn?: FaceTurn;
};

type LoginSceneBody = {
  room: Parameters<Game["applyRoomLayoutSnapshot"]>[0] & { spawn: { x: number; z: number } };
  dayNight: DayNightState | null;
  holiday: HolidayState | null;
  /** What is behind the banners of games. */
  games?: AddonListEntry[];
};

/**
 * What a view of `canvas` looks like when continued over the whole window: same scale, same place.
 */
export function viewAcrossWindow(
  v: SceneView,
  canvas: { left: number; top: number; width: number; height: number },
  win: { width: number; height: number }
): SceneView {
  const perPxX = (v.right - v.left) / Math.max(1, canvas.width);
  const perPxY = (v.top - v.bottom) / Math.max(1, canvas.height);
  return {
    ...v,
    left: v.left - canvas.left * perPxX,
    right: v.right + (win.width - canvas.left - canvas.width) * perPxX,
    top: v.top + canvas.top * perPxY,
    bottom: v.bottom - (win.height - canvas.top - canvas.height) * perPxY,
  };
}

export function mixViews(a: SceneView, b: SceneView, t: number): SceneView {
  const out = { ...b };
  for (const k of Object.keys(out) as (keyof SceneView)[]) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

/** Whether going from one view to the other would be seen at all. */
export function sameView(a: SceneView, b: SceneView): boolean {
  const slack = (a.right - a.left) * 0.004;
  return (Object.keys(a) as (keyof SceneView)[]).every((k) => Math.abs(a[k] - b[k]) <= (k === "yaw" ? 0.002 : slack));
}

/** As in `front.css`. */
const CARD_BESIDE = "(min-width: 900px), (max-height: 480px) and (min-width: 480px) and (orientation: landscape)";

/** A frame slower than this counts against the device... */
const SLOW_FRAME_MS = 45;
/** ...and after this many the Hub becomes a still picture: loading the game needs the machine more. */
const SLOW_FRAMES = 6;
/** Then the room is there as it will be seen. */
const DRAWN = 90;

export function mountLoginScene(room: string): LoginScene {
  const el = document.createElement("div");
  el.className = "login-scene";
  el.setAttribute("aria-hidden", "true");

  let game: Game | null = null;
  let banners: GameBanners | null = null;
  let gateway: Gateway | null = null;
  let holiday: ReturnType<typeof mountHolidayDressing> | null = null;
  let roomId = "";
  let raf = 0;
  let disposed = false;
  let slowFrames = 0;
  let drawn = 0;
  let still = false;
  let glide: { from: SceneView; to: () => SceneView | null; startMs: number; ms: number; done: () => void } | null = null;

  const scene: LoginScene = {
    el,
    sky: null,
    shows: (id) => roomId !== "" && normalizeRoomId(id) === roomId,
    glideTo(to, ms) {
      if (!game || still) return Promise.resolve();
      const from = game.sceneView();
      const target = to();
      if (target && sameView(from, target)) ms = 0;
      return new Promise((done) => {
        glide = { from, to, startMs: performance.now(), ms: prefersReducedMotion() ? 0 : ms, done };
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", aim);
      glide?.done();
      glide = null;
      roomId = "";
      holiday?.destroy();
      banners?.dispose();
      gateway?.dispose();
      scene.sky?.destroy();
      game?.dispose();
      game = null;
      el.remove();
    },
  };

  let spawn = { x: 0, z: 0 };
  /** The room as the game frames it for someone who just arrived. */
  function aim(): void {
    if (!game || glide) return;
    const aspect = el.clientWidth / Math.max(1, el.clientHeight);
    const halfH = (isArcadeRoom(room) ? ARCADE_MAX_ZOOM_FRUSTUM : CHAMBER_MAX_ZOOM_FRUSTUM) / 2;
    const halfW = halfH * aspect;
    // The card is below the middle, or beside it where that is wide enough: the room stays in view.
    const beside = matchMedia(CARD_BESIDE).matches;
    const right = beside ? halfW * (el.clientWidth < 900 ? 0.5 : 0.32) : 0;
    const up = !beside ? halfH * 0.12 : 0;
    game.setSceneView({
      x: spawn.x, y: 0, z: spawn.z, yaw: 0,
      left: right - halfW, right: right + halfW, top: up + halfH, bottom: up - halfH,
    });
    if (still) game.tick(0);
  }

  function frame(last: number): void {
    raf = requestAnimationFrame((now) => {
      if (disposed || !game) return;
      const g = glide;
      if (scene.covered && !g && drawn > DRAWN) return frame(now);
      drawn++;
      if (!g) {
        slowFrames = now - last > SLOW_FRAME_MS ? slowFrames + 1 : Math.max(0, slowFrames - 1);
        if (slowFrames >= SLOW_FRAMES) {
          still = true;
          return;
        }
      }
      if (g) {
        const t = g.ms > 0 ? Math.min(1, (performance.now() - g.startMs) / g.ms) : 1;
        const to = g.to();
        if (to) game.setSceneView(mixViews(g.from, to, t * t * (3 - 2 * t)));
        // Keeps following until it is taken down: the picture on top must not lag behind.
        if (t >= 1) g.done();
      }
      game.tick(Math.min(0.05, Math.max(0, (now - last) / 1000)));
      frame(now);
    });
  }

  async function load(): Promise<void> {
    const res = await fetch(apiUrl(`/api/login-scene?room=${encodeURIComponent(room)}`), { credentials: "omit" });
    if (!res.ok) return;
    const body = (await res.json()) as LoginSceneBody;
    if (disposed) return;
    game = new Game(el);
    banners = showBanners(game, body.games ?? []);
    if (isArcadeRoom(room)) gateway = new Gateway(game, {});
    game.applyRoomLayoutSnapshot(body.room, { catalogPreview: true });
    spawn = body.room.spawn;
    window.addEventListener("resize", aim);
    aim();
    holiday = mountHolidayDressing(game);
    holiday.show(body.holiday);
    scene.sky = mountDayNight(game);
    await scene.sky.show(body.dayNight);
    if (disposed) return;
    frame(performance.now());
    // Two frames in, the picture is there.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (disposed) return;
        roomId = normalizeRoomId(body.room.roomId);
        el.classList.add("login-scene--on");
        el.closest(".main-menu")?.classList.add("main-menu--scene");
      })
    );
  }

  // After the card has been painted: building the Hub takes a moment.
  setTimeout(() => {
    if (disposed) return;
    load().catch((e: unknown) => {
      // Decoration: the plain backdrop stays.
      console.warn("[loginScene] not shown", e);
      scene.dispose();
    });
  }, 60);

  return scene;
}

/** The banners of games as they stand in the room. Nobody can go through them from here. */
function showBanners(game: Game, games: readonly AddonListEntry[]): GameBanners {
  const addon = (id: string): AddonListEntry | undefined => games.find((g) => g.id === id);
  const banners = new GameBanners({
    game,
    entry: (id) => (isHallBanner(id) ? hallBanner(id) : addon(id) && addonBanner(addon(id)!)),
    playable: () => false,
    title: (id) => (isHallBanner(id) ? hallTitle(id) : localized(addon(id)?.titles ?? {}, getSharedTranslator().getLocale()) ?? id),
    picture: identiconDataUrl,
  });
  game.setGameBannerDrawer({ mount: (id, gameId, root) => banners.mount(id, gameId, root), tapped: () => false });
  return banners;
}
