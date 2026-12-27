/** Runs `jobs` in order, one per idle moment, until they are done or `wanted` says to stop. */
export function runJobsWhenIdle(
  jobs: readonly (() => void)[],
  wanted: () => boolean
): void {
  let at = 0;
  const run = (): void => {
    if (!wanted()) return;
    jobs[at++]?.();
    schedule();
  };
  const schedule = (): void => {
    if (at >= jobs.length) return;
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(run, { timeout: 1000 });
    } else {
      setTimeout(run, 50);
    }
  };
  schedule();
}
