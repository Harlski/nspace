/** Who may open a gate: the owner, and up to `max` others from this room. */
import { t } from "@nspace/i18n";
import type { PlayerState } from "../types.js";
import { formatWalletAddressGap4 } from "../formatWalletAddress.js";
import { normalizeWalletKey as key } from "../game/grid.js";
import { walletDisplayName } from "../walletDisplayName.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

export type GateWindow = {
  open(o: { adminAddress: string; addresses: readonly string[]; players: readonly PlayerState[]; onSave: (addresses: string[]) => void }): void;
  close(): void;
};

export function createGateWindow(o: { parent: HTMLElement; max: number }): GateWindow {
  let owner = "";
  let allowed: string[] = [];
  let players: readonly PlayerState[] = [];
  let onSave: (addresses: string[]) => void = () => {};

  const w = gameWindow({ parent: o.parent, id: "gate", className: "gate-window", onClose: close });
  const save = document.createElement("button");
  save.type = "button";
  save.className = "gw__btn gw__btn--primary";
  save.addEventListener("click", () => {
    const next = [...allowed];
    close();
    onSave(next);
  });
  w.foot.append(save);

  const nameOf = (address: string): string => {
    const p = players.find((x) => key(x.address) === address);
    return p ? p.displayName.trim() || walletDisplayName(p.address) : formatWalletAddressGap4(address);
  };

  function person(address: string, action: HTMLElement | null): HTMLElement {
    const row = document.createElement("div");
    row.className = "person-row";
    const face = document.createElement("img");
    face.alt = "";
    face.width = face.height = 28;
    void import("../game/identiconTexture.js")
      .then(({ identiconDataUrl }) => identiconDataUrl(address))
      .then((url) => (face.src = url))
      .catch(() => {});
    const name = document.createElement("span");
    name.className = "person-row__name";
    name.textContent = nameOf(address);
    row.append(face, name);
    if (action) row.append(action);
    return row;
  }

  function button(label: string, run: () => void): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gw__btn";
    b.textContent = label;
    b.addEventListener("click", () => {
      run();
      render();
    });
    return b;
  }

  function heading(text: string): HTMLElement {
    const h = document.createElement("h3");
    h.className = "gw__heading";
    h.dataset.pageHeading = "";
    h.textContent = text;
    return h;
  }

  function render(): void {
    const page = w.pages.page();
    const ownerMark = document.createElement("span");
    ownerMark.className = "person-row__note";
    ownerMark.textContent = t("gate.owner");
    const others = players.filter((p) => !allowed.includes(key(p.address)));
    w.body.replaceChildren(
      ...allowed.map((a) => person(a, a === owner ? ownerMark : button(t("gate.remove"), () => (allowed = allowed.filter((x) => x !== a)))))
    );
    const none = document.createElement("p");
    none.className = "gw__text";
    if (allowed.length >= o.max) none.textContent = t("gate.full", { count: o.max });
    else if (!others.length) none.textContent = t("gate.nobody");
    w.body.append(heading(t("gate.here")));
    if (none.textContent) w.body.append(none);
    else w.body.append(...others.map((p) => person(key(p.address), button(t("gate.add"), () => allowed.push(key(p.address))))));
    w.pages.go(page);
  }

  function close(): void {
    if (w.root.hidden) return;
    windowClosed("gate");
    w.root.hidden = true;
  }

  return {
    open(next) {
      windowOpened("gate", close);
      owner = key(next.adminAddress);
      players = next.players;
      onSave = next.onSave;
      allowed = [...new Set([owner, ...next.addresses.map(key).filter(Boolean)])].slice(0, o.max);
      w.head.title.textContent = t("gate.title");
      save.textContent = t("common.save");
      render();
      w.pages.first();
      w.root.hidden = false;
    },
    close,
  };
}
