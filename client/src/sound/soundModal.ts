import { getSharedTranslator, t } from "@nspace/i18n";
import { feedbackFound, showFeedbackHint } from "./feedbackApi.js";
import { createSoundFeedbackView } from "./feedbackView.js";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { gameWindow } from "../ui/window.js";
import { getSoundSettings, setSoundChannel, type SoundChannel } from "./settings.js";

export type SoundModal = { root: HTMLElement; open: () => void; close: () => void; isOpen: () => boolean };

const CHANNELS: readonly { id: SoundChannel; labelKey: string }[] = [
  { id: "music", labelKey: "sound.music" },
  { id: "effects", labelKey: "sound.effects" },
];

/** Player menu > Sound: a switch and a volume for music and for effects, and feedback on each sound. */
export function createSoundModal(parent: HTMLElement): SoundModal {
  const { root, head, body, pages } = gameWindow({ parent, id: "sound", className: "sound-modal", onClose: close, onBack });

  const settings = document.createElement("div");
  const feedback = createSoundFeedbackView(() => {
    sync();
    pages.first();
  });
  feedback.root.hidden = true;
  body.append(settings, feedback.root);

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

  function sync(): void {
    const rating = !feedback.root.hidden;
    head.title.textContent = (rating && feedback.title()) || t(rating ? "sound.feedback.title" : "sound.title");
    feedbackBtn.textContent = t("sound.feedback.open");
    feedbackBtn.classList.toggle("sound-modal__feedback--new", showFeedbackHint());
    head.back.hidden = !rating;
    for (const r of rows) r.sync();
  }
  function showFeedback(on: boolean): void {
    feedback.root.hidden = !on;
    settings.hidden = on;
    if (on) feedback.show();
    else feedback.hide();
    sync();
    pages.first();
  }
  function onBack(): boolean {
    if (feedback.root.hidden) return false;
    if (feedback.back()) return true;
    showFeedback(false);
    feedbackBtn.focus();
    return true;
  }
  function close(): void {
    feedback.hide();
    root.hidden = true;
    windowClosed("sound");
  }
  function open(): void {
    windowOpened("sound", close);
    showFeedback(false);
    root.hidden = false;
    head.close.focus();
  }
  feedbackBtn.addEventListener("click", () => {
    feedbackFound();
    showFeedback(true);
    head.back.focus();
  });
  getSharedTranslator().subscribe(() => {
    if (root.hidden) return;
    sync();
    if (!feedback.root.hidden) feedback.show();
  });
  return { root, open, close, isOpen: () => !root.hidden };
}
