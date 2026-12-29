/**
 * Tells whether the player moves the focus with Tab, until the next use of a mouse or finger. A
 * clicked button keeps the focus too, but its player expects Enter to open the chat.
 * `:focus-visible` cannot tell the two apart: browsers also report it for a clicked button as soon
 * as any key follows.
 *
 * `data-focus` on the root element lets the style sheet show the focus ring for the keyboard only.
 */
export function trackKeyboardFocus(signal: AbortSignal): {
  inUse: () => boolean;
  /** A control has the focus, so Enter and Space belong to it. */
  onControl: () => boolean;
} {
  const root = document.documentElement;
  const opts = { capture: true, signal };
  let lastKeyWasTab = false;
  let byKeyboard = false;
  const set = (on: boolean): void => {
    byKeyboard = on;
    root.dataset.focus = on ? "keyboard" : "pointer";
  };
  set(false);
  window.addEventListener("keydown", (e) => (lastKeyWasTab = e.key === "Tab"), opts);
  window.addEventListener(
    "pointerdown",
    () => {
      lastKeyWasTab = false;
      set(false);
    },
    opts
  );
  // Not on the key itself: Tab also opens the build options, without moving the focus.
  window.addEventListener("focusin", () => lastKeyWasTab && set(true), opts);
  signal.addEventListener("abort", () => delete root.dataset.focus);
  return {
    inUse: () => byKeyboard,
    onControl: () =>
      byKeyboard && document.activeElement !== null && document.activeElement !== document.body,
  };
}
