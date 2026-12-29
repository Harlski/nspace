/** A mouse that only passes by is not on its way to press. */
const REST_MS = 80;
/** However often somebody goes back and forth over a button, its panel is asked for once in this time. */
const AGAIN_MS = 5_000;

/**
 * Tells which panel is about to be opened, while the mouse rests on its button or the press begins,
 * so that its content can already be on its way. Only for fetching what can be fetched twice: the
 * player has not opened anything yet.
 */
export function createPanelIntent(soon: (panel: string) => void) {
  const told = new Map<string, number>();
  let rest: ReturnType<typeof setTimeout> | undefined;

  /** `panelOf`: the panel that this button of `root` opens. */
  return function watch(root: HTMLElement, panelOf: (button: HTMLElement) => string | undefined): void {
    const tell = (at: EventTarget | null): void => {
      const button = (at as Element).closest<HTMLElement>("button, [role=button]");
      const panel = button && root.contains(button) ? panelOf(button) : undefined;
      // The button of an open panel closes it.
      if (!panel || button!.getAttribute("aria-expanded") === "true") return;
      if (Date.now() - (told.get(panel) ?? -Infinity) < AGAIN_MS) return;
      told.set(panel, Date.now());
      soon(panel);
    };
    root.addEventListener("pointerover", (e) => {
      clearTimeout(rest);
      if (e.pointerType === "mouse") rest = setTimeout(() => tell(e.target), REST_MS);
    });
    root.addEventListener("pointerleave", () => clearTimeout(rest));
    root.addEventListener("pointerdown", (e) => tell(e.target), { capture: true });
  };
}
