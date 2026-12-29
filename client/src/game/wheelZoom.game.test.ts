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

const ZOOM = 14;
const FRAME = 1 / 60;
const NOTCH = Math.exp(100 * 0.0015);

describe("zooming with the wheel", () => {
  let host: HTMLElement | null = null;
  afterEach(() => {
    host?.remove();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  function mount(): Game {
    host = document.createElement("div");
    document.body.appendChild(host);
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
  const wheel = (game: Game, deltaY: number, ctrlKey = false): void => {
    const event = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true });
    Object.defineProperty(event, "ctrlKey", { value: ctrlKey });
    game["renderer"].domElement.dispatchEvent(event);
  };
  /** Zoom after every frame until it stands still. */
  const frames = (game: Game): number[] => {
    const out: number[] = [];
    while (game["wheelZoomTarget"] !== null && out.length < 200) {
      game["stepWheelZoom"](FRAME);
      out.push(game["frustumSize"]);
    }
    return out;
  };

  it("glides one notch, and ends where the jump used to end", () => {
    const game = mount();
    wheel(game, 100);
    const seen = frames(game);
    expect(seen.length).toBeGreaterThan(8);
    expect(seen.length).toBeLessThan(25);
    let before = ZOOM;
    for (const zoom of seen) {
      expect(zoom).toBeGreaterThan(before);
      expect(zoom / before).toBeLessThan(1.045);
      before = zoom;
    }
    expect(before).toBeCloseTo(ZOOM * NOTCH, 5);
    expect(Number(localStorage.getItem("nspace_zoom_frustum"))).toBeCloseTo(before, 5);
  });

  it("adds up notches that come faster than it glides", () => {
    const game = mount();
    wheel(game, -100);
    game["stepWheelZoom"](FRAME);
    wheel(game, -100);
    wheel(game, -30);
    expect(frames(game).at(-1)).toBeCloseTo(ZOOM * Math.exp(-230 * 0.0015), 5);
  });

  it("stops at the limit, also when the limit moves on the way", () => {
    const game = mount();
    for (let i = 0; i < 8; i++) wheel(game, 100);
    expect(frames(game).at(-1)).toBeCloseTo(game.getZoomBounds().max, 5);
    wheel(game, -100);
    wheel(game, -100);
    game["stepWheelZoom"](FRAME);
    game.setZoomBounds(game["frustumSize"], 23);
    expect(frames(game).length).toBeLessThan(3);
    expect(game["wheelZoomTarget"]).toBeNull();
  });

  it("follows a trackpad pinch one to one, at once", () => {
    const game = mount();
    for (let i = 0; i < 20; i++) wheel(game, (-100 * Math.log(2)) / 20, true);
    expect(game["frustumSize"]).toBeCloseTo(ZOOM / 2, 5);
    expect(game["wheelZoomTarget"]).toBeNull();
  });

  it("treats Ctrl and a mouse wheel as a normal notch", () => {
    const game = mount();
    wheel(game, 100, true);
    expect(frames(game).at(-1)).toBeCloseTo(ZOOM * NOTCH, 5);
  });

  it("keeps small scroll steps as they were", () => {
    const game = mount();
    wheel(game, 6);
    expect(game["frustumSize"]).toBeCloseTo(ZOOM * Math.exp(6 * 0.0015), 5);
  });

  it("does not glide with reduced motion", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    const game = mount();
    wheel(game, 100);
    expect(game["wheelZoomTarget"]).toBeNull();
    expect(game["frustumSize"]).toBeCloseTo(ZOOM * NOTCH, 5);
  });

  it("gives way to other zooming", () => {
    const game = mount();
    wheel(game, 100);
    game["stepWheelZoom"](FRAME);
    game.setZoomFrustumSize(10);
    game["stepWheelZoom"](FRAME);
    expect(game["frustumSize"]).toBe(10);
    wheel(game, 100);
    game.animateZoomFrustumTo(12, 200);
    expect(game["wheelZoomTarget"]).toBeNull();
  });
});
