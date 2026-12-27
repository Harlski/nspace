/** Vibration, where the device has it (Android; phones and tablets only). */
export type Buzz = number | number[];

export const BUZZ = {
  tap: 12,
  /** Down you go: a hard knock, and the thud after it. */
  knockout: [60, 90, 190] as number[],
  caught: 28,
  pop: [30, 25, 130] as number[],
  landed: 45,
} as const;

/** Stuck in the portal: a rattle for `ms`, longer strokes and shorter gaps the harder it pulls. */
export function rattle(force: number, ms: number): number[] {
  const on = Math.round(8 + 16 * force);
  const off = Math.round(44 - 24 * force);
  return Array.from({ length: Math.max(1, Math.floor(ms / (on + off))) }, () => [on, off]).flat();
}

export function buzz(what: Buzz): void {
  if (window.matchMedia?.("(pointer: coarse)")?.matches !== true) return;
  try {
    navigator.vibrate?.(what);
  } catch {
    /* not allowed here */
  }
}
