import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const contexts: unknown[] = [];
vi.mock("three", async (importOriginal) => {
  const THREE = await importOriginal<typeof import("three")>();
  class MockWebGLRenderer {
    domElement = document.createElement("canvas");
    shadowMap = {};
    capabilities = { getMaxAnisotropy: () => 1 };
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setClearColor = vi.fn();
    setRenderTarget = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
    forceContextLoss = vi.fn();
    constructor(opts?: { canvas?: HTMLCanvasElement }) {
      if (opts?.canvas) contexts.push(opts.canvas);
    }
  }
  return { ...THREE, WebGLRenderer: MockWebGLRenderer };
});

import { Game } from "./Game.js";

/** What the browser does when a canvas gets or loses its size. */
const watchers = new Set<{ el: Element | null; told: () => void }>();
class FakeResizeObserver {
  private readonly me: { el: Element | null; told: () => void };
  constructor(told: () => void) {
    this.me = { el: null, told };
  }
  observe(el: Element): void {
    this.me.el = el;
    watchers.add(this.me);
  }
  unobserve(): void {}
  disconnect(): void {
    watchers.delete(this.me);
  }
}

describe("tile preview WebGL context", () => {
  let game: Game;
  let canvas: HTMLCanvasElement;
  const showAt = (width: number): void => {
    Object.defineProperty(canvas, "clientWidth", { value: width, configurable: true });
    for (const w of [...watchers]) if (w.el === canvas) w.told();
  };
  const made = (): number => contexts.filter((c) => c === canvas).length;

  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const host = document.createElement("div");
    document.body.appendChild(host);
    game = new Game(host);
    canvas = document.createElement("canvas");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    watchers.clear();
    contexts.length = 0;
    document.body.innerHTML = "";
  });

  it("waits until the canvas can be seen, and is made once", () => {
    showAt(0);
    game.bindInspectorTilePreviewCanvas("placement", canvas);
    expect(made()).toBe(0);
    showAt(0);
    expect(made()).toBe(0);
    showAt(64);
    expect(made()).toBe(1);
    showAt(0);
    showAt(80);
    expect(made()).toBe(1);
  });

  it("is made at once for a canvas that is already on screen", () => {
    showAt(64);
    game.bindInspectorTilePreviewCanvas("selection", canvas);
    expect(made()).toBe(1);
  });

  it("is never made for a canvas that was let go while hidden", () => {
    showAt(0);
    game.bindInspectorTilePreviewCanvas("selection", canvas);
    game.bindInspectorTilePreviewCanvas("selection", null);
    showAt(64);
    expect(made()).toBe(0);
  });
});
