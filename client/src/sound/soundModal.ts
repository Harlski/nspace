import { getSharedTranslator, t } from "@nspace/i18n";
import { feedbackFound, showFeedbackHint } from "./feedbackApi.js";
import { createSoundFeedbackView } from "./feedbackView.js";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { getSoundSettings, setSoundChannel, type SoundChannel } from "./settings.js";

export type SoundModal = { root: HTMLElement; open: () => void; close: () => void; isOpen: () => boolean };

const CHANNELS: readonly { id: SoundChannel; labelKey: string }[] = [
  { id: "music", labelKey: "sound.music" },
  { id: "effects", labelKey: "sound.effects" },
];

/** Player menu > Sound: a switch and a volume for music and for effects, and feedback on each sound. */
export function createSoundModal(parent: HTMLElement): SoundModal {
  const root = document.createElement("div");
  root.className = "external-visit-confirm sound-modal";
  root.hidden = true;

  const backdrop = document.createElement("div");
  backdrop.className = "external-visit-confirm__backdrop";
  backdrop.setAttribute("aria-hidden", "true");

  const dialog = document.createElement("div");
  dialog.className = "external-visit-confirm__dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "sound-modal-title");

  const title = document.createElement("h2");
  title.className = "external-visit-confirm__title";
  title.id = "sound-modal-title";
  dialog.append(title);

  const settings = document.createElement("div");
  const feedback = createSoundFeedbackView();
  feedback.root.hidden = true;
  dialog.append(settings, feedback.root);

  const rows = CHANNELS.map(({ id, labelKey }) => {
    const row = document.createElement("div");
    row.className = "sound-modal__row";
    const label = document.createElement("label");
    label.className = "sound-modal__label";
    const on = document.createElement("input");
    on.type = "checkbox";
    on.className = "sound-modal__switch";
    on.setAttribute("role", "switch");
    const name = document.createElement("span");
    label.append(on, name);
    const volume = document.createElement("input");
    volume.type = "range";
    volume.className = "sound-modal__volume";
    volume.min = "0";
    volume.max = "100";
    volume.step = "5";
    row.append(label, volume);
    settings.append(row);

    on.addEventListener("change", () => {
      // Switched on with the slider at zero would still be silent.
      const silent = on.checked && getSoundSettings()[id].volume === 0;
      setSoundChannel(id, silent ? { on: true, volume: 40 } : { on: on.checked });
      sync();
    });
    volume.addEventListener("input", () => {
      const v = Number(volume.value);
      setSoundChannel(id, { volume: v, on: v > 0 });
      sync();
    });
    return {
      sync(): void {
        const s = getSoundSettings()[id];
        name.textContent = t(labelKey);
        volume.setAttribute("aria-label", t("sound.volume", { name: t(labelKey) }));
        on.checked = s.on;
        volume.value = String(s.volume);
        row.classList.toggle("sound-modal__row--off", !s.on);
      },
    };
  });

  const feedbackBtn = document.createElement("button");
  feedbackBtn.type = "button";
  feedbackBtn.className = "sound-modal__feedback";
  settings.append(feedbackBtn);

  const actions = document.createElement("div");
  actions.className = "external-visit-confirm__actions";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "external-visit-confirm__btn external-visit-confirm__btn--cancel";
  const backBtn = document.createElement("button");
  backBtn.type = "button";
  backBtn.className = "external-visit-confirm__btn external-visit-confirm__btn--cancel sound-modal__back";
  actions.append(backBtn, closeBtn);
  dialog.append(actions);
  root.append(backdrop, dialog);
  parent.append(root);

  function sync(): void {
    const rating = !feedback.root.hidden;
    title.textContent = t(rating ? "sound.feedback.title" : "sound.title");
    feedbackBtn.textContent = t("sound.feedback.open");
    feedbackBtn.classList.toggle("sound-modal__feedback--new", showFeedbackHint());
    backBtn.textContent = t("common.back");
    backBtn.hidden = !rating;
    closeBtn.textContent = t("common.close");
    for (const r of rows) r.sync();
  }
  function showFeedback(on: boolean): void {
    feedback.root.hidden = !on;
    settings.hidden = on;
    dialog.classList.toggle("sound-modal__dialog--feedback", on);
    if (on) feedback.show();
    else feedback.hide();
    sync();
  }
  function onKeydown(e: KeyboardEvent): void {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    if (feedback.root.hidden) close();
    else back();
  }
  function back(): void {
    showFeedback(false);
    feedbackBtn.focus();
  }
  function close(): void {
    feedback.hide();
    root.hidden = true;
    windowClosed("sound");
    window.removeEventListener("keydown", onKeydown, true);
  }
  function open(): void {
    windowOpened("sound", close);
    showFeedback(false);
    root.hidden = false;
    window.addEventListener("keydown", onKeydown, true);
    closeBtn.focus();
  }
  feedbackBtn.addEventListener("click", () => {
    feedbackFound();
    showFeedback(true);
    backBtn.focus();
  });
  backBtn.addEventListener("click", back);
  backdrop.addEventListener("click", close);
  closeBtn.addEventListener("click", close);
  getSharedTranslator().subscribe(() => {
    if (root.hidden) return;
    sync();
    if (!feedback.root.hidden) feedback.show();
  });
  return { root, open, close, isOpen: () => !root.hidden };
}
