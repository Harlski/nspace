import { vi } from "vitest";

/**
 * For tests: a history that works as in a browser. `go` returns at once, and the step is taken a
 * little later from wherever the history is then. `vi.unstubAllGlobals()` ends it.
 */
export function fakeHistory(): { depth(): number; left(): boolean } {
  let entries: unknown[] = [null];
  let index = 0;
  let left = false;
  const go = (n: number): void => {
    setTimeout(() => {
      if (index + n < 0) {
        left = true;
        return;
      }
      index = Math.min(entries.length - 1, index + n);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, 5);
  };
  vi.stubGlobal("history", {
    pushState(state: unknown) {
      entries = [...entries.slice(0, ++index), state];
    },
    replaceState(state: unknown) {
      entries[index] = state;
    },
    go,
    back: () => go(-1),
    forward: () => go(1),
    get state() {
      return entries[index];
    },
  });
  return { depth: () => index, left: () => left };
}
