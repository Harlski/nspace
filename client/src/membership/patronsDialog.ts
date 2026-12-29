/** Everyone who is a Patron now, opened from the Patrons board. */
import { t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { gameWindow } from "../ui/window.js";
import "./membership.css";
import { currentPatrons, refreshPatrons } from "./patronList.js";

export type PatronsDialog = { close: () => void };

/** `onMembership`: only when this player can open the Membership window. */
export function openPatronsDialog(
  parent: HTMLElement,
  opts: { onMembership?: () => void; onClose: () => void }
): PatronsDialog {
  let closed = false;
  const { root, head, body, foot, pages } = gameWindow({ parent, id: "patrons", className: "membership", onClose: () => close() });
  head.title.textContent = t("patrons.title");
  const list = document.createElement("ul");
  list.className = "patrons__list";
  const empty = document.createElement("p");
  empty.className = "patrons__empty";
  empty.hidden = true;
  body.append(list, empty);
  if (opts.onMembership) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gw__btn gw__btn--primary";
    b.textContent = t("membership.title");
    b.addEventListener("click", opts.onMembership);
    foot.append(b);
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
    root.hidden = true;
    pages.destroy();
    root.remove();
    opts.onClose();
  }
  fill();
  root.hidden = false;
  void refreshPatrons().then(() => !closed && fill());
  return { close };
}
