import { afterEach, describe, expect, it, vi } from "vitest";
import type { SceneView } from "../game/Game.js";
import { CARD_EXIT_MS, raiseEnterCurtain } from "./enterCurtain.js";
import { mixViews, sameView, viewAcrossWindow, type LoginScene } from "./loginScene.js";

const view: SceneView = { x: 4, y: 0, z: 2, yaw: 0, left: -10, right: 10, top: 5, bottom: -5 };

describe("login scene views", () => {
  it("continues the game's view over the whole window at the same scale", () => {
    const v = viewAcrossWindow(view, { left: 0, top: 100, width: 1000, height: 500 }, { width: 1000, height: 700 });
    expect(v).toEqual({ ...view, top: 7, bottom: -7 });
  });

  it("starts and ends on the two views", () => {
    const b = { ...view, x: 8, top: 9 };
    expect(mixViews(view, b, 0)).toEqual(view);
    expect(mixViews(view, b, 1)).toEqual(b);
    expect(mixViews(view, b, 0.5).x).toBe(6);
  });

  it("knows when moving would not be seen", () => {
    expect(sameView(view, { ...view, x: 4.01 })).toBe(true);
    expect(sameView(view, { ...view, x: 5 })).toBe(false);
  });
});

describe("enter curtain", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  function setup() {
    vi.useFakeTimers();
    const menu = document.createElement("div");
    menu.className = "main-menu";
    document.body.append(menu);
    const scene = {
      el: document.createElement("div"),
      shows: (id: string) => id === "chamber",
      glideTo: vi.fn(() => Promise.resolve()),
      sky: null,
      dispose: vi.fn(),
    } satisfies LoginScene;
    const onGone = vi.fn();
    return { menu, scene, onGone, curtain: raiseEnterCurtain({ menu, scene, onGone }) };
  }

  it("keeps the login screen up, unusable, until it is lowered", async () => {
    const { menu, scene, onGone, curtain } = setup();
    expect(menu.closest(".enter-curtain")).not.toBeNull();
    expect(menu.inert).toBe(true);
    await vi.advanceTimersByTimeAsync(CARD_EXIT_MS + 5000);
    expect(curtain.isUp()).toBe(true);

    const order: string[] = [];
    scene.glideTo.mockImplementation(async () => void order.push("glide"));
    const down = curtain.lower({ glideTo: () => view, onFadeStart: () => order.push("fade") });
    await vi.advanceTimersByTimeAsync(2000);
    await down;
    expect(order).toEqual(["glide", "fade"]);
    expect(curtain.isUp()).toBe(false);
    expect(document.querySelector(".enter-curtain")).toBeNull();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
    expect(onGone).toHaveBeenCalledTimes(1);
  });

  it("can be taken away halfway, once", async () => {
    const { scene, onGone, curtain } = setup();
    void curtain.lower();
    curtain.drop();
    await vi.advanceTimersByTimeAsync(2000);
    expect(curtain.shows("chamber")).toBe(false);
    expect(scene.dispose).toHaveBeenCalledTimes(1);
    expect(onGone).toHaveBeenCalledTimes(1);
  });
});
