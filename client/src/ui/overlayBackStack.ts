/**
 * The state of an entry pushed by {@link createOverlayBackStack}. `depth` is 0 for the trap and
 * counts the open overlays above it; `visit` tells them from entries before a reload.
 */
export type NspaceHistoryState = {
  nspace: ({ trap: true } | { overlay: string }) & { visit: string; depth: number };
};

/** Return `true` when the overlay handled back without closing (history will be re-pushed). */
export type OverlayPopHandler = () => boolean | void;

export type OverlayBackStackOptions = {
  /**
   * When the overlay stack is empty and the user presses back.
   * Return `true` to allow leaving (do not re-trap history).
   */
  onEmptyBack?: () => boolean | Promise<boolean>;
};

export type OverlayBackStack = {
  push(id: string, onPop: OverlayPopHandler): void;
  /** User closed the overlay via UI - sync browser history without running `onPop`. */
  dismiss(id: string): void;
  isOpen(id: string): boolean;
  /** What the back button closes next. */
  top(): string | null;
  install(): () => void;
};

function pushHistoryState(state: NspaceHistoryState): void {
  try {
    history.pushState(state, "", location.href);
  } catch {
    /* ignore */
  }
}

function isNspaceOverlayState(
  state: unknown,
  id?: string
): state is { nspace: { overlay: string } } {
  if (!state || typeof state !== "object") return false;
  const overlay = (state as Partial<NspaceHistoryState>).nspace;
  if (!overlay || typeof overlay !== "object" || !("overlay" in overlay)) return false;
  const overlayId = (overlay as { overlay: string }).overlay;
  return typeof overlayId === "string" && (id === undefined || overlayId === id);
}

/** A step back arrives within a few milliseconds. */
const STEP_MS = 1500;

/**
 * One history entry for every open overlay, above a trap that keeps the back button in the game.
 *
 * Browsers step back later, not at once, and an entry added in the meantime is lost with it: the
 * next step back would then leave the game. So nothing here touches the history while a step is on
 * its way, and every entry says how deep it is. `align` does the rest once the step has arrived.
 */
export function createOverlayBackStack(
  opts?: OverlayBackStackOptions
): OverlayBackStack {
  const stack: Array<{ id: string; onPop: OverlayPopHandler }> = [];
  const visit = Math.random().toString(36).slice(2);
  /** Where the history is: 0 on the trap, -1 before it. */
  let depth = -1;
  /** Where a step back is on its way to. */
  let target: { depth: number } | null = null;
  let closing = false;
  let onPopState: (() => void) | null = null;

  const depthOf = (state: unknown): number => {
    const own = (state as Partial<NspaceHistoryState> | null)?.nspace;
    return own?.visit === visit ? own.depth : -1;
  };

  /** Brings the history in line with what is open. */
  const align = (): void => {
    if (!onPopState || closing || target !== null) return;
    if (depth > stack.length) {
      const step = (target = { depth: stack.length });
      try {
        history.go(step.depth - depth);
      } catch {
        target = null;
        return;
      }
      setTimeout(() => {
        if (target !== step) return;
        // It never arrived: it went to a page inside of the game, such as a community game.
        target = null;
        depth = depthOf(history.state);
        align();
      }, STEP_MS);
      return;
    }
    if (depth < 0) pushHistoryState({ nspace: { trap: true, visit, depth: (depth = 0) } });
    while (depth < stack.length) {
      const { id } = stack[depth]!;
      pushHistoryState({ nspace: { overlay: id, visit, depth: ++depth } });
    }
  };

  const push = (id: string, onPop: OverlayPopHandler): void => {
    if (stack.some((entry) => entry.id === id)) return;
    stack.push({ id, onPop });
    if (depth !== stack.length || target !== null) return align();
    // One overlay replaces another: it takes over the entry.
    try {
      history.replaceState({ nspace: { overlay: id, visit, depth } }, "", location.href);
    } catch {
      /* ignore */
    }
  };

  const dismiss = (id: string): void => {
    const at = stack.findIndex((entry) => entry.id === id);
    if (at < 0) return;
    stack.splice(at, 1);
    // Not at once: the next overlay often opens in the same moment.
    setTimeout(align);
  };

  const isOpen = (id: string): boolean => stack.some((entry) => entry.id === id);

  const goBack = async (): Promise<void> => {
    const entry = stack.at(-1);
    if (entry) {
      // It counts as open until it is done, and may open the next one itself.
      closing = true;
      let stays: boolean | void;
      try {
        stays = entry.onPop();
      } finally {
        closing = false;
      }
      const at = stack.indexOf(entry);
      if (stays !== true && at >= 0) stack.splice(at, 1);
    } else if (depth < 0 && (await opts?.onEmptyBack?.()) === true) {
      return;
    }
    align();
  };

  const install = (): (() => void) => {
    if (onPopState) return () => {};
    onPopState = () => {
      const before = depth;
      depth = depthOf(history.state);
      if (target !== null) {
        // The player pressed back too, and that step came first.
        if (depth > target.depth) return;
        target = null;
        align();
      } else if (depth < before) {
        void goBack();
      } else {
        // The forward button: closed overlays stay closed.
        align();
      }
    };
    window.addEventListener("popstate", onPopState);
    align();
    return () => {
      if (!onPopState) return;
      align();
      window.removeEventListener("popstate", onPopState);
      onPopState = null;
      stack.length = 0;
      depth = -1;
      target = null;
    };
  };

  const top = (): string | null => stack.at(-1)?.id ?? null;

  return { push, dismiss, isOpen, top, install };
}

export { isNspaceOverlayState };
