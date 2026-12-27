/**
 * The client's `measure` addon. Opening the game with `?measure` in the address loads this module
 * and starts it; without it the module is never downloaded. Read the numbers in the browser
 * console with `nspaceMeasure.snapshot()` and start over with `nspaceMeasure.reset()`.
 * Nothing is sent anywhere, and memory is fixed.
 */

/** One minute at 60 frames per second. */
const FRAMES_KEPT = 3600;

type Totals = { count: number; totalMs: number; maxMs: number };

export type ClientMeasure = { snapshot(): unknown; reset(): void; stop(): void };

/** `long-animation-frame` is too new for the DOM types. */
type LongFrame = PerformanceEntry & { styleAndLayoutStart: number };

function add(totals: Totals, ms: number): void {
  totals.count++;
  totals.totalMs += ms;
  totals.maxMs = Math.max(totals.maxMs, ms);
}

function rounded(totals: Totals): Totals {
  return { count: totals.count, totalMs: Math.round(totals.totalMs), maxMs: Math.round(totals.maxMs) };
}

export function startMeasure(): ClientMeasure {
  const frames = new Float32Array(FRAMES_KEPT);
  let frameCount = 0;
  let previous = 0;
  let since = 0;
  let longTasks: Totals;
  let longFrameStyle: Totals;

  const reset = (): void => {
    frameCount = 0;
    previous = 0;
    since = performance.now();
    longTasks = { count: 0, totalMs: 0, maxMs: 0 };
    longFrameStyle = { count: 0, totalMs: 0, maxMs: 0 };
  };
  reset();

  const onFrame = (now: number): void => {
    // A hidden tab stops frames; the gap is not a slow frame.
    if (previous > 0 && !document.hidden) frames[frameCount++ % FRAMES_KEPT] = now - previous;
    previous = document.hidden ? 0 : now;
    raf = requestAnimationFrame(onFrame);
  };
  const onVisibility = (): void => {
    previous = 0;
  };
  let raf = requestAnimationFrame(onFrame);
  document.addEventListener("visibilitychange", onVisibility);

  const supported = PerformanceObserver.supportedEntryTypes ?? [];
  const observe = (type: string, onEntry: (entry: PerformanceEntry) => void): PerformanceObserver | null => {
    if (!supported.includes(type)) return null;
    const observer = new PerformanceObserver((list) => list.getEntries().forEach(onEntry));
    observer.observe({ type });
    return observer;
  };
  const observers = [
    observe("longtask", (e) => add(longTasks, e.duration)),
    observe("long-animation-frame", (e) => {
      const { styleAndLayoutStart, startTime, duration } = e as LongFrame;
      if (styleAndLayoutStart > 0) add(longFrameStyle, startTime + duration - styleAndLayoutStart);
    }),
  ];

  return {
    reset,
    snapshot() {
      const kept = frames.slice(0, Math.min(frameCount, FRAMES_KEPT)).sort();
      const at = (p: number): number => Math.round((kept[Math.floor((kept.length - 1) * p)] ?? 0) * 10) / 10;
      return {
        seconds: Math.round((performance.now() - since) / 100) / 10,
        /** Time between frames, over at most the last 3600. */
        frameMs: { count: kept.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) },
        /** Null where the browser does not report them (Safari, Firefox). */
        longTasks: observers[0] ? rounded(longTasks) : null,
        /** Style, layout and paint inside frames longer than 50 ms. */
        longFrameStyle: observers[1] ? rounded(longFrameStyle) : null,
      };
    },
    stop() {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      for (const observer of observers) observer?.disconnect();
    },
  };
}
