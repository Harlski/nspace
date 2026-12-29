import {
  getSharedTranslator,
  LOCALE_DISPLAY_NAME,
  LOCALE_FLAG_CODE,
  SUPPORTED_LOCALES,
  t,
  type SupportedLocale,
} from "@nspace/i18n";
import { setClientLocale } from "../i18n/bootstrap.js";
import { createFlagImg } from "./flags.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

export type LanguageModal = {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  root: HTMLElement;
};

/**
 * Language picker. Flags stay recognizable after a locale switch so players can find their way back.
 */
export function createLanguageModal(parent: HTMLElement): LanguageModal {
  const { root, head, body: list } = gameWindow({ parent, id: "language", className: "language-modal", onClose: closeModal });
  list.classList.add("language-modal__list");
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-labelledby", head.title.id);

  function applyCopy(): void {
    // Always with the English word too, so a switched locale still reads as "Language".
    const names = [getSharedTranslator().en("language.title") ?? "Language", t("language.title")];
    head.title.textContent = [...new Set(names)].join(" · ");
  }

  function renderChoices(): void {
    list.replaceChildren();
    const current = getSharedTranslator().getLocale();
    for (const loc of SUPPORTED_LOCALES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "language-modal__option";
      btn.setAttribute("role", "option");
      btn.dataset.locale = loc;
      btn.setAttribute(
        "aria-selected",
        loc === current ? "true" : "false"
      );
      if (loc === current) {
        btn.classList.add("language-modal__option--current");
      }

      const flag =
        createFlagImg(LOCALE_FLAG_CODE[loc], {
          className: "language-modal__flag",
          size: "28px",
          title: LOCALE_DISPLAY_NAME[loc],
        }) ?? document.createElement("span");
      if (!(flag instanceof HTMLImageElement)) {
        flag.className = "language-modal__flag language-modal__flag--fallback";
        flag.textContent = LOCALE_FLAG_CODE[loc];
      }

      const name = document.createElement("span");
      name.className = "language-modal__name";
      name.textContent = LOCALE_DISPLAY_NAME[loc];

      btn.append(flag, name);
      btn.addEventListener("click", () => {
        btn.disabled = true;
        setClientLocale(loc as SupportedLocale).then(closeModal, () => {
          // Offline: stay open in the current language, so that the player can try again.
          btn.disabled = false;
        });
      });
      list.appendChild(btn);
    }
  }

  function closeModal(): void {
    if (root.hidden) return;
    root.hidden = true;
    windowClosed("language");
  }

  function openModal(): void {
    applyCopy();
    renderChoices();
    windowOpened("language", closeModal);
    root.hidden = false;
    (list.querySelector<HTMLElement>(".language-modal__option--current") ?? head.close).focus();
  }

  getSharedTranslator().subscribe(() => {
    if (root.hidden) return;
    applyCopy();
    renderChoices();
  });

  return {
    root,
    open: openModal,
    close: closeModal,
    isOpen: () => !root.hidden,
  };
}
