import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("three", async (importOriginal) => {
  const THREE = await importOriginal<typeof import("three")>();
  class MockWebGLRenderer {
    domElement = document.createElement("canvas");
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setRenderTarget = vi.fn();
    render = vi.fn();
  }
  return { ...THREE, WebGLRenderer: MockWebGLRenderer };
});

import { Game } from "./Game.js";
import { HUB_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

const ZOOM = 15;
const TURN = Math.PI / 180;

describe("two fingers on the world", () => {
  let host: HTMLElement | null = null;
  afterEach(() => {
    host?.remove();
    localStorage.clear();
  });

  function mount(): Game {
    host = document.createElement("div");
    document.body.appendChild(host);
    Object.defineProperty(host, "clientWidth", { get: () => 390 });
    Object.defineProperty(host, "clientHeight", { get: () => 844 });
    const game = new Game(host);
    game.applyRoomFromWelcome({
      roomId: HUB_ROOM_ID,
      roomBounds: getRoomBaseBounds(HUB_ROOM_ID),
      doors: [],
    });
    game.setZoomBounds(6, 23);
    game.setZoomFrustumSize(ZOOM);
    return game;
  }

  /** Moves two fingers from one distance (px) and angle (degrees) to another in `steps` events per finger. */
  function gesture(
    game: Game,
    from: { d: number; deg: number },
    to: { d: number; deg: number },
    steps: number
  ): { mode: string | null; zoom: number; turned: number } {
    const canvas = game["renderer"].domElement;
    const yaw0 = game["cameraOrbitYawRad"];
    const fire = (type: string, id: number, x: number, y: number): void => {
      canvas.dispatchEvent(
        new PointerEvent(type, {
          pointerId: id, pointerType: "touch", clientX: x, clientY: y, button: 0, bubbles: true,
        })
      );
    };
    const both = (type: string, u: number): void => {
      const d = from.d + (to.d - from.d) * u;
      const a = (from.deg + (to.deg - from.deg) * u) * TURN;
      fire(type, 1, 150, 540);
      fire(type, 2, 150 + Math.cos(a) * d, 540 + Math.sin(a) * d);
    };
    both("pointerdown", 0);
    for (let i = 1; i <= steps; i++) both("pointermove", i / steps);
    const seen = {
      mode: game["touchTwoFingerMode"],
      zoom: game["frustumSize"],
      turned: Math.abs(game["cameraOrbitYawRad"] - yaw0) / TURN,
    };
    both("pointerup", 1);
    game["cameraOrbitEase"] = null;
    return seen;
  }

  it("zooms on a small pinch, however slow it is", () => {
    for (const steps of [12, 48, 144, 600]) {
      const seen = gesture(mount(), { d: 140, deg: -50 }, { d: 200, deg: -50 }, steps);
      expect(seen.mode, `${steps} events`).toBe("pinch");
      // Nearly all of the finger movement counts: 140 to 200 px is 1.43 times closer.
      expect(ZOOM / seen.zoom).toBeGreaterThan(1.3);
      expect(ZOOM / seen.zoom).toBeLessThan(1.45);
      expect(seen.turned).toBe(0);
    }
  });

  it("keeps zooming when the hand turns a little on the way", () => {
    for (const deg of [-12, 12]) {
      const seen = gesture(mount(), { d: 200, deg: 0 }, { d: 140, deg }, 144);
      expect(seen.mode).toBe("pinch");
      expect(seen.turned).toBe(0);
    }
  });

  it("turns the camera on a small twist, however slow it is", () => {
    for (const steps of [12, 48, 144, 600]) {
      const seen = gesture(mount(), { d: 180, deg: -50 }, { d: 190, deg: -30 }, steps);
      expect(seen.mode, `${steps} events`).toBe("rotate");
      expect(seen.turned).toBeGreaterThan(16);
      expect(seen.zoom).toBe(ZOOM);
    }
  });

  describe("a finger the phone never said was lifted", () => {
    const fire = (game: Game, type: string, id: number, at: number, y = 300, more: PointerEventInit = {}): void => {
      const e = new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: 150 + id * 40, clientY: y, button: 0, buttons: 1, bubbles: true, ...more });
      Object.defineProperty(e, "timeStamp", { value: at });
      game["renderer"].domElement.dispatchEvent(e);
    };
    /** Zooms with fingers 1 and 2. Only the first is lifted. */
    const pinch = (game: Game): void => {
      fire(game, "pointerdown", 1, 0, 300, { isPrimary: true });
      fire(game, "pointerdown", 2, 20, 400);
      for (let i = 1; i < 10; i++) fire(game, "pointermove", 2, 20 + i * 16, 400 + i * 10);
      expect(game["frustumSize"]).not.toBe(ZOOM);
      fire(game, "pointerup", 1, 200);
      expect(game["touchPointers"].size).toBe(1);
    };
    /** One finger that goes down the screen. */
    const swipe = (game: Game, from: number, more: PointerEventInit): number => {
      const zoom = game["frustumSize"];
      fire(game, "pointerdown", 3, from, 560, more);
      for (let i = 1; i < 10; i++) fire(game, "pointermove", 3, from + i * 16, 560 + i * 10, more);
      return game["frustumSize"] - zoom;
    };

    it("is gone when the next one is the first again", () => {
      const game = mount();
      pinch(game);
      expect(swipe(game, 260, { isPrimary: true })).toBe(0);
      expect(game["touchPointers"].ids()).toEqual([3]);
    });

    it("is gone after a while when the browser still counts it", () => {
      const game = mount();
      pinch(game);
      expect(swipe(game, 1200, {})).toBe(0);
      expect(game["touchPointers"].ids()).toEqual([3]);
    });

    it("is gone when the screen says that no finger is on it", () => {
      const game = mount();
      pinch(game);
      const end = new Event("touchend", { bubbles: true });
      Object.defineProperty(end, "touches", { value: [] });
      game["renderer"].domElement.dispatchEvent(end);
      expect(swipe(game, 260, {})).toBe(0);
    });

    it("still counts one that rested before the second one came", () => {
      const game = mount();
      fire(game, "pointerdown", 1, 0, 300, { isPrimary: true });
      fire(game, "pointerdown", 2, 3000);
      for (let i = 1; i < 10; i++) {
        fire(game, "pointermove", 1, 3000 + i * 16, 300 - i * 5);
        fire(game, "pointermove", 2, 3001 + i * 16, 300 + i * 5);
      }
      expect(game["touchTwoFingerMode"]).not.toBeNull();
      expect(game["pendingPrimaryWalk"]).toBeNull();
    });
  });

  it("does nothing for two fingers that only rest", () => {
    const game = mount();
    expect(gesture(game, { d: 180, deg: 0 }, { d: 183, deg: 1 }, 60)).toEqual({
      mode: null, zoom: ZOOM, turned: 0,
    });
    // The next two fingers are judged from where they land, not from the ones before.
    expect(gesture(game, { d: 90, deg: 40 }, { d: 92, deg: 41 }, 60).mode).toBeNull();
  });
});
