import { ReplayError, saveMoment, type NewMoment } from "./api.js";
import { el } from "./dom.js";
import { field, openPanel, RangeField } from "./panel.js";

const MAX_MS = 10 * 60_000;

/** "Mark this moment": what to call it, and from when to when. */
export function openMarkPanel(opts: {
  range: { t0: number; t1: number };
  start: number;
  title: string;
  now: () => number;
  seek: (t: number) => void;
  /** Everything about the Moment that is not typed in. */
  about: () => Omit<NewMoment, "title" | "note" | "t0" | "t1">;
}): void {
  const title = el("input", { maxLength: 80, required: true, value: opts.title, placeholder: "Two after the same block" });
  const note = el("textarea", { maxLength: 500, rows: 3 });
  const range = new RangeField(opts.range, { start: opts.start, now: opts.now, seek: opts.seek, maxMs: MAX_MS });
  const save = el("button", { type: "submit", className: "rp-go", textContent: "Save" });
  const said = el("p", { className: "rp-said" });
  const form = el("form", {}, field("Title", title), field("Note", note), range.root, save, said);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    save.disabled = true;
    said.textContent = "";
    try {
      const m = await saveMoment({ ...opts.about(), ...range.value, title: title.value, note: note.value });
      said.replaceChildren(
        m.recorded ? "Saved, with its part of the recording. " : "Saved. The room was not recorded then, so no Clip can be made of it. ",
        el("a", { href: `/replay.html?moment=${m.id}`, textContent: m.recorded ? "Open it to make a Clip" : "Open it" })
      );
      save.hidden = true;
    } catch (err) {
      said.textContent = err instanceof ReplayError ? err.message : "Could not save this.";
      save.disabled = false;
    }
  });
  openPanel("Mark this moment", [form]);
  // On a phone the keyboard would hide the rest of it.
  if (matchMedia("(hover: hover)").matches) title.focus();
}
