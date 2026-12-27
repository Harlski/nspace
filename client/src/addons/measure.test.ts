import { afterEach, expect, it, vi } from "vitest";
import { startMeasure } from "./measure.js";

afterEach(() => vi.unstubAllGlobals());

it("reports frame times from a bounded window, and stops", () => {
  let next: FrameRequestCallback | null = null;
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => ((next = cb), 1));
  vi.stubGlobal("cancelAnimationFrame", () => (next = null));
  vi.stubGlobal("PerformanceObserver", { supportedEntryTypes: [] });
  const measure = startMeasure();
  let now = 1;
  const frame = (ms: number): void => next!((now += ms));

  frame(0);
  for (let i = 0; i < 98; i++) frame(16);
  frame(200);
  frame(16);
  expect(measure.snapshot()).toMatchObject({
    frameMs: { count: 100, p50: 16, max: 200 },
    longTasks: null,
    longFrameStyle: null,
  });

  for (let i = 0; i < 5000; i++) frame(20);
  expect(measure.snapshot()).toMatchObject({ frameMs: { count: 3600, max: 20 } });
  measure.reset();
  expect(measure.snapshot()).toMatchObject({ frameMs: { count: 0, max: 0 } });
  measure.stop();
  expect(next).toBeNull();
});
