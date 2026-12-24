import type { Game } from "../game/Game.js";
import type { HolidayController } from "./controller.js";
import { holidayPreviewOverride, type HolidayState } from "./theme.js";

/**
 * Holiday Dressing: temporary seasonal decorations over the room's own blocks.
 *
 * Built to be removable. The game does not know it exists: this module reads the room
 * through `Game.overlayView()` and draws on top. The drawing code is only downloaded when
 * there is something to show, and any error switches the decorations off and leaves the
 * game running. See docs/holiday-dressing.md for how to take it out.
 */
export function mountHolidayDressing(game: Game): {
  /** What the server says about the room the player is in. */
  show: (fromServer: HolidayState | null | undefined) => void;
  destroy: () => void;
} {
  const override = holidayPreviewOverride(location.search);
  let wanted: HolidayState | null = null;
  let controller: HolidayController | null = null;
  let loading = false;
  let broken = false;
  let unhook = (): void => {};

  function fail(e: unknown): void {
    console.warn("[holiday] decorations off after an error", e);
    broken = true;
    destroy();
  }

  function destroy(): void {
    unhook();
    unhook = () => {};
    const c = controller;
    controller = null;
    try {
      c?.dispose();
    } catch {
      /* already off */
    }
  }

  async function load(): Promise<void> {
    loading = true;
    try {
      const mod = await import("./controller.js");
      if (!wanted || broken) return;
      controller = new mod.HolidayController(() => game.overlayView());
      controller.setState(wanted);
      unhook = game.addFrameHook(
        (dtSec, nowMs) => {
          try {
            controller?.update(dtSec, nowMs);
            if (!wanted && !controller?.isLeaving()) destroy();
          } catch (e) {
            fail(e);
          }
          return false;
        },
        { afterCamera: true }
      );
    } catch (e) {
      fail(e);
    } finally {
      loading = false;
    }
  }

  return {
    show(fromServer) {
      // `undefined` = a room that never dresses up; the address can't change that.
      wanted = fromServer === undefined ? null : override === undefined ? fromServer : override;
      if (broken) return;
      if (!wanted && !game.overlayView().warp) destroy();
      else if (controller) controller.setState(wanted);
      else if (wanted && !loading) void load();
    },
    destroy() {
      wanted = null;
      destroy();
    },
  };
}
