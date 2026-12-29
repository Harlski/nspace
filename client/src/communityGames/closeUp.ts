/** The view goes closer to one point of the room, which stays where it is in the window, and back again. */
import type { Vector3 } from "three";
import type { Game } from "../game/Game.js";

type Box = { left: number; right: number; top: number; bottom: number };
const SIDES = ["left", "right", "top", "bottom"] as const;
const easeBoth = (k: number): number => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);

/** What an orthographic camera shows when it is `closer` times as close to the point (x, y) of its picture. */
export function closerBox(box: Box, x: number, y: number, closer: number): Box {
  return { left: x + (box.left - x) / closer, right: x + (box.right - x) / closer, top: y + (box.top - y) / closer, bottom: y + (box.bottom - y) / closer };
}

export type CloseUp = {
  /** `tall`: so many tiles from top to bottom are left in view. `ms` 0: at once. */
  on(point: () => Vector3 | null, tall: number, ms: number): void;
  off(ms: number): void;
  dispose(): void;
};

export function createCloseUp(game: Game): CloseUp {
  let point: () => Vector3 | null = () => null;
  let tall = 1;
  let [from, to, start, ms] = [0, 0, 0, 0];
  let stop: (() => void) | null = null;
  /** As the game had it, and as it was left here. */
  let base: Box | null = null;
  let mine: Box | null = null;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const share = (): number => from + (to - from) * easeBoth(ms > 0 ? Math.min(1, (performance.now() - start) / ms) : 1);

  function release(): void {
    const camera = game.overlayView().camera;
    if (base && mine && SIDES.every((s) => camera[s] === mine![s])) {
      Object.assign(camera, base);
      camera.updateProjectionMatrix();
    }
    base = mine = null;
    stop?.();
    stop = null;
  }

  function update(): boolean {
    const camera = game.overlayView().camera;
    // The window or the zoom changed: that is the new view to start from.
    if (!mine || SIDES.some((s) => camera[s] !== mine![s])) base = { left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom };
    const k = share();
    const at = point();
    if (!at || (k <= 0 && to === 0)) {
      release();
      return false;
    }
    const p = at.applyMatrix4(camera.matrixWorldInverse);
    const closer = Math.max(1, (base!.top - base!.bottom) / camera.zoom / tall);
    mine = closerBox(base!, p.x, p.y, 1 + (closer - 1) * k);
    Object.assign(camera, mine);
    camera.updateProjectionMatrix();
    return k !== to;
  }

  function go(goal: number, over: number): void {
    from = share();
    to = goal;
    start = performance.now();
    ms = over;
    stop ??= game.addFrameHook(update, { afterCamera: true });
    game.requestRenderFor(over + 200);
  }

  return {
    on(at, high, over) {
      if (calm) return;
      point = at;
      tall = high;
      go(1, over);
    },
    off: (over) => void (stop && go(0, over)),
    dispose: release,
  };
}
