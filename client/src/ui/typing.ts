/** Whether keys go into a text here. Sliders and checkboxes are no text. */
export function isTextField(target: unknown): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      (target instanceof HTMLInputElement && !["range", "checkbox"].includes(target.type)))
  );
}
