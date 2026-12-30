/**
 * A button over a game that is being played. A finger that steers takes the click away from every other finger, and
 * whoever is in a hurry lets go a little beside it. So here a press counts by itself, whatever else touches the screen.
 */
/** So far beside the button a finger may be let go. */
const SLACK = 26;
/** The click of the same press comes right after it. */
const CLICK_MS = 500;

export function pressAnyhow(b: HTMLElement, press: () => void): void {
  let id: number | null = null;
  let pressedAt = -Infinity;
  b.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    id = e.pointerId;
    try {
      b.setPointerCapture(e.pointerId);
    } catch {
      /* it is gone already */
    }
  });
  b.addEventListener("pointercancel", () => (id = null));
  b.addEventListener("pointerup", (e) => {
    if (e.pointerId !== id) return;
    id = null;
    const r = b.getBoundingClientRect();
    if (e.clientX < r.left - SLACK || e.clientX > r.right + SLACK || e.clientY < r.top - SLACK || e.clientY > r.bottom + SLACK) return;
    pressedAt = performance.now();
    press();
  });
  b.addEventListener("click", (e) => {
    if (performance.now() - pressedAt < CLICK_MS) return void e.stopImmediatePropagation();
    press();
  });
}
