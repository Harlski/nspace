import { getSharedTranslator, t } from "@nspace/i18n";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { getSoundSettings, setSoundChannel, type SoundChannel } from "./settings.js";

export type SoundModal = { root: HTMLElement; open: () => void; close: () => void; isOpen: () => boolean };

const CHANNELS: readonly { id: SoundChannel; labelKey: string }[] = [
  { id: "music", labelKey: "sound.music" },
  { id: "effects", labelKey: "sound.effects" },
];

/** Player menu > Sound: a switch and a volume for music and for effects. */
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
    dialog.append(row);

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

  const actions = document.createElement("div");
  actions.className = "external-visit-confirm__actions";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "external-visit-confirm__btn external-visit-confirm__btn--cancel";
  actions.append(closeBtn);
  dialog.append(actions);
  root.append(backdrop, dialog);
  parent.append(root);

  function sync(): void {
    title.textContent = t("sound.title");
    closeBtn.textContent = t("common.close");
    for (const r of rows) r.sync();
  }
  function onKeydown(e: KeyboardEvent): void {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    close();
  }
  function close(): void {
    root.hidden = true;
    windowClosed("sound");
    window.removeEventListener("keydown", onKeydown, true);
  }
  function open(): void {
    windowOpened("sound", close);
    sync();
    root.hidden = false;
    window.addEventListener("keydown", onKeydown, true);
    closeBtn.focus();
  }
  backdrop.addEventListener("click", close);
  closeBtn.addEventListener("click", close);
  getSharedTranslator().subscribe(() => {
    if (!root.hidden) sync();
  });
  return { root, open, close, isOpen: () => !root.hidden };
}
