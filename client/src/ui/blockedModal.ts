/** Player menu > Blocked players: everybody you blocked, newest first, with "Unblock". */
import { getSharedTranslator, t } from "@nspace/i18n";
import { blockedPeople, blockPending, onBlockedPeople, unblockPerson } from "./blockedPeople.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

export type BlockedModal = { root: HTMLElement; open: () => void; close: () => void; isOpen: () => boolean };

async function loadFace(img: HTMLImageElement, address: string): Promise<void> {
  const { identiconDataUrl } = await import("../game/identiconTexture.js");
  img.src = await identiconDataUrl(address);
}

export function createBlockedModal(parent: HTMLElement): BlockedModal {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] => {
    const el = document.createElement(tag);
    el.className = className;
    return el;
  };
  const { root, head, body, pages } = gameWindow({ parent, id: "blocked", className: "blocked-window", onClose: close });
  const list = make("ul", "blocked-window__list");
  const none = make("p", "gw__text");
  body.append(list, none);

  /** The rows stay while the list changes, so that it does not jump or lose the focus. */
  const rows = new Map<string, { li: HTMLLIElement; name: HTMLElement; button: HTMLButtonElement }>();

  function rowOf(address: string): { li: HTMLLIElement; name: HTMLElement; button: HTMLButtonElement } {
    let row = rows.get(address);
    if (row) return row;
    const li = make("li", "blocked-window__row");
    const face = make("img", "online-menu__face");
    face.alt = "";
    void loadFace(face, address).catch(() => {});
    const name = make("span", "blocked-window__name");
    const button = make("button", "gw__btn");
    button.type = "button";
    button.addEventListener("click", () => unblockPerson(address, name.textContent ?? ""));
    li.append(face, name, button);
    rows.set(address, (row = { li, name, button }));
    return row;
  }

  function sync(): void {
    head.title.textContent = t("block.title");
    none.textContent = t("block.none");
    const people = blockedPeople();
    // The connection was lost: what was there stays, but can't be pressed until the new list is here.
    if (people) {
      const focused = [...rows.values()].find((r) => r.button === document.activeElement);
      const here = new Set(people.map((p) => p.address));
      for (const [address, row] of rows) {
        if (here.has(address)) continue;
        row.li.remove();
        rows.delete(address);
      }
      people.forEach((p, i) => {
        const row = rowOf(p.address);
        row.name.textContent = p.name;
        if (list.children[i] !== row.li) list.insertBefore(row.li, list.children[i] ?? null);
      });
      if (focused && !focused.li.isConnected) head.close.focus();
    }
    for (const [address, { name, button }] of rows) {
      button.textContent = t("block.unblock");
      button.setAttribute("aria-label", `${t("block.unblock")}: ${name.textContent}`);
      button.disabled = people === null || blockPending(address);
    }
    list.hidden = rows.size === 0;
    none.hidden = rows.size > 0;
  }

  let stop: (() => void) | null = null;
  function close(): void {
    if (root.hidden) return;
    root.hidden = true;
    stop?.();
    stop = null;
    windowClosed("blocked");
  }
  function open(): void {
    windowOpened("blocked", close);
    root.hidden = false;
    stop?.();
    stop = onBlockedPeople(sync);
    sync();
    pages.first();
    head.close.focus();
  }
  getSharedTranslator().subscribe(() => {
    if (!root.hidden) sync();
  });
  return { root, open, close, isOpen: () => !root.hidden };
}
