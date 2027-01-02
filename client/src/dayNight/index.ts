import * as THREE from "three";
import type { Game } from "../game/Game.js";
import type { SkyLayer } from "./layer.js";
import { mixLooks, phaseAfter, skyAt, skyPreviewOverride, type DayNightState, type SkyLook } from "./sky.js";

/** From the colors of one room to those of the next. */
const CHANGE_MS = 1200;

/**
 * Day and night behind a room. Built to be removable, like Holiday Dressing: it reads the
 * room through `Game.overlayView()` and draws around it, the drawing code is only downloaded
 * when it is on, and any error switches it off and leaves the game running.
 */
export function mountDayNight(game: Game): {
  /** What the server says about the room the player is in. */
  show: (fromServer: DayNightState | null | undefined) => Promise<void>;
  /** Take over the clouds and stars of another sky, as they are when this one next draws. */
  continueFrom: (other: { layer: () => SkyLayer | null }) => void;
  /** The sky is there at once, and does not turn into it from another one: something else is about to fade away over it. */
  startWhole: () => void;
  layer: () => SkyLayer | null;
  destroy: () => void;
} {
  const override = skyPreviewOverride(location.search);
  const overrideAtMs = performance.now();
  let wanted: { state: DayNightState; atMs: number } | null = null;
  let layer: SkyLayer | null = null;
  let roomId = "";
  /** The new room has no sky of its own, but the old one is still warping away. */
  let leaving = false;
  let nextFrameMs = 0;
  /** The colors on screen, and those the sky had before it got others. */
  let shown: { look: SkyLook; of: DayNightState["look"] } | null = null;
  let changed: { from: SkyLook; at: number } | null = null;
  let before: { layer: () => SkyLayer | null } | null = null;
  let whole = false;
  let loading: Promise<void> | null = null;
  let broken = false;
  let unhook = (): void => {};

  function remove(): void {
    unhook();
    unhook = () => {};
    leaving = false;
    shown = changed = null;
    const l = layer;
    layer = null;
    try {
      l?.dispose();
    } catch {
      /* already off */
    }
    game.overlayView().requestFrame();
  }

  function fail(e: unknown): void {
    console.warn("[dayNight] sky off after an error", e);
    broken = true;
    remove();
  }

  function frame(dtSec: number, nowMs: number): boolean {
    if (!layer || !wanted) return false;
    try {
      const v = game.overlayView();
      if (v.roomId !== roomId) {
        roomId = v.roomId;
        if (game.isRoomWarping()) layer.recenter(v.lookAt);
        else layer.restart();
      }
      const from = before?.layer();
      before = null;
      if (from) layer.continueFrom(from);
      else if (whole) {
        layer.appear();
        shown = changed = null;
      }
      whole = false;
      const { state } = wanted;
      if (shown && shown.of !== state.look) changed = { from: shown.look, at: nowMs };
      const now = skyAt(phaseAfter(state, nowMs - wanted.atMs), state.look);
      const look = changed ? mixLooks(changed.from, now, (nowMs - changed.at) / CHANGE_MS) : now;
      if (look === now) changed = null;
      shown = { look, of: state.look };
      const moving = layer.update({
        dtSec,
        camera: v.camera,
        center: v.lookAt,
        bufferHeight: v.bufferHeight,
        look,
        background: v.scene.background instanceof THREE.Color ? v.scene.background : BLACK,
        reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true,
        leaving,
      });
      if (leaving && layer.faded) {
        wanted = null;
        remove();
        return false;
      }
      if (moving) {
        v.requestAmbientFrame();
      } else if (wanted.state.cycleMs && nowMs >= nextFrameMs) {
        nextFrameMs = nowMs + 1000;
        v.requestFrame();
      }
    } catch (e) {
      fail(e);
    }
    return false;
  }

  async function load(): Promise<void> {
    try {
      const mod = await import("./layer.js");
      if (!wanted || broken) return;
      layer = new mod.SkyLayer();
      game.overlayView().scene.add(layer.group);
      unhook = game.addFrameHook(frame, { afterCamera: true });
    } catch (e) {
      fail(e);
    } finally {
      loading = null;
    }
  }

  return {
    show(fromServer) {
      // `undefined` = a room with its own sky; the address can't change that.
      const state = fromServer === undefined ? null : override === undefined ? fromServer : override;
      if (!state && wanted && layer && !broken && game.isRoomWarping()) {
        leaving = true;
        return Promise.resolve();
      }
      leaving = false;
      wanted = state && { state, atMs: override === undefined ? performance.now() : overrideAtMs };
      if (broken) return Promise.resolve();
      if (!wanted) remove();
      else if (layer) game.overlayView().requestFrame();
      else return (loading ??= load());
      return Promise.resolve();
    },
    continueFrom(other) {
      before = other;
      if (layer) game.overlayView().requestFrame();
    },
    startWhole() {
      whole = true;
      if (layer) game.overlayView().requestFrame();
    },
    layer: () => layer,
    destroy() {
      wanted = null;
      remove();
    },
  };
}

const BLACK = new THREE.Color(0x000000);
