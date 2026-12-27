/** Everyone who is a Patron now, opened from the Patrons board. */
import { t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { currentPatrons, refreshPatrons } from "./patronList.js";

export type PatronsDialog = { close: () => void };

/** `onMembership`: only when this player can open the Membership window. */
export function openPatronsDialog(
  parent: HTMLElement,
  opts: { onMembership?: () => void; onClose: () => void }
): PatronsDialog {
  const back = document.activeElement as HTMLElement | null;
  let closed = false;

  const root = document.createElement("div");
  root.className = "external-visit-confirm membership";
  root.innerHTML = `
    <div class="external-visit-confirm__backdrop"></div>
    <div class="external-visit-confirm__dialog membership__dialog" role="dialog" aria-modal="true" tabindex="-1">
      <div class="membership__head"><h2></h2><button type="button" class="membership__close">×</button></div>
      <ul class="patrons__list"></ul>
      <p class="patrons__empty" hidden></p>
    </div>`;
  const dialog = root.querySelector<HTMLElement>(".membership__dialog")!;
  const list = root.querySelector<HTMLElement>(".patrons__list")!;
  const empty = root.querySelector<HTMLElement>(".patrons__empty")!;
  const cross = root.querySelector<HTMLElement>(".membership__close")!;
  dialog.setAttribute("aria-label", t("patrons.title"));
  root.querySelector("h2")!.textContent = t("patrons.title");
  cross.setAttribute("aria-label", t("common.close"));
  if (opts.onMembership) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "membership__pay";
    b.textContent = t("membership.title");
    b.addEventListener("click", opts.onMembership);
    dialog.append(b);
  }

  function fill(): void {
    const patrons = currentPatrons();
    list.hidden = !patrons?.length;
    empty.hidden = !list.hidden;
    empty.textContent = patrons ? t("patrons.beFirst") : "…";
    list.replaceChildren(
      ...(patrons ?? []).map((p) => {
        const row = document.createElement("li");
        const img = document.createElement("img");
        img.alt = "";
        img.width = img.height = 36;
        void identiconDataUrl(p.wallet).then((url) => (img.src = url));
        const name = document.createElement("span");
        name.textContent = p.name;
        row.append(img, name);
        return row;
      })
    );
  }

  function close(): void {
    if (closed) return;
    closed = true;
    window.removeEventListener("keydown", onKey, true);
    root.remove();
    back?.focus({ preventScroll: true });
    opts.onClose();
  }
  function onKey(e: KeyboardEvent): void {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      const stops = [...dialog.querySelectorAll<HTMLElement>("button")];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
    }
    // The game behind must not walk or open chat.
    e.stopPropagation();
  }

  cross.addEventListener("click", close);
  root.querySelector(".external-visit-confirm__backdrop")!.addEventListener("click", close);
  window.addEventListener("keydown", onKey, true);
  fill();
  parent.append(root);
  dialog.focus();
  void refreshPatrons().then(() => !closed && fill());
  return { close };
}
