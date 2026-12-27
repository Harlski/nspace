import { getSharedTranslator, t } from "@nspace/i18n";
import type { OnlinePlayerWire } from "../net/ws.js";

const ROW_PX = 48;
const MAX_ROWS = 8;
const REFRESH_MS = 5000;

/** Rows that fit without scrolling, given the height left for the list. */
export function onlineRowsPerPage(availablePx: number): number {
  return Math.min(MAX_ROWS, Math.max(1, Math.floor(availablePx / ROW_PX)));
}

export type OnlinePlayersMenu = {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  /** `visitsLeft`: trips left today; undefined when there is no limit. */
  setPlayers: (players: OnlinePlayerWire[], visitsLeft?: number) => void;
};

/**
 * Who is online, in pages sized to the screen (never scrolls), with a button to
 * go to a player's room. The server decides who can be followed.
 */
export function createOnlinePlayersMenu(
  parent: HTMLElement,
  opts: {
    requestPlayers: () => void;
    goToPlayer: (address: string) => void;
    /** `usedUp`: they pressed Go with no trips left. */
    openMembership: (usedUp: boolean) => void;
    loadIdenticon: (img: HTMLImageElement, address: string) => void;
    onOpenChange?: (open: boolean) => void;
  }
): OnlinePlayersMenu {
  const root = document.createElement("div");
  root.className = "external-visit-confirm online-menu";
  root.hidden = true;

  const backdrop = document.createElement("div");
  backdrop.className = "external-visit-confirm__backdrop";

  const dialog = document.createElement("div");
  dialog.className = "external-visit-confirm__dialog online-menu__dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "online-menu-title");

  const head = document.createElement("div");
  head.className = "online-menu__head";
  const title = document.createElement("h2");
  title.className = "external-visit-confirm__title online-menu__title";
  title.id = "online-menu-title";
  const button = (className: string, text: string): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `external-visit-confirm__btn external-visit-confirm__btn--cancel ${className}`;
    b.textContent = text;
    return b;
  };
  const closeBtn = button("online-menu__icon-btn", "×");
  head.append(title, closeBtn);

  const list = document.createElement("ul");
  list.className = "online-menu__list";

  const pager = document.createElement("div");
  pager.className = "online-menu__pager";
  const prevBtn = button("online-menu__icon-btn", "‹");
  const pageLabel = document.createElement("span");
  const nextBtn = button("online-menu__icon-btn", "›");
  pager.append(prevBtn, pageLabel, nextBtn);

  // Without a membership: trips left today, and the way to have no limit.
  const limit = document.createElement("div");
  limit.className = "online-menu__limit";
  limit.hidden = true;
  const limitText = document.createElement("span");
  const limitBtn = document.createElement("button");
  limitBtn.type = "button";
  limitBtn.className = "online-menu__limit-link";
  limit.append(limitText, limitBtn);

  dialog.append(head, list, pager, limit);
  root.append(backdrop, dialog);
  parent.appendChild(root);

  let players: OnlinePlayerWire[] | null = null;
  let visits: number | undefined;
  let page = 0;
  let refreshTimer: ReturnType<typeof setInterval> | null = null;
  let returnFocus: HTMLElement | null = null;

  function rowEl(p: OnlinePlayerWire): HTMLLIElement {
    const li = document.createElement("li");
    li.className = "online-menu__row";
    const face = document.createElement("img");
    face.className = "online-menu__face";
    face.alt = "";
    if (p.address) opts.loadIdenticon(face, p.address);
    const text = document.createElement("div");
    text.className = "online-menu__text";
    const name = document.createElement("span");
    name.className = "online-menu__name";
    name.textContent = p.displayName;
    const room = document.createElement("span");
    room.className = "online-menu__room";
    room.textContent = p.roomName ?? (p.here ? "" : t("online.private"));
    text.append(name, room);
    li.append(face, text);
    if (p.canJoin) {
      const go = document.createElement("button");
      go.type = "button";
      go.className = "external-visit-confirm__btn external-visit-confirm__btn--confirm online-menu__go";
      go.textContent = t("online.go");
      go.setAttribute("aria-label", `${t("online.go")}: ${p.displayName}`);
      go.dataset.address = p.address;
      go.addEventListener("click", () => {
        close();
        if (visits === 0) opts.openMembership(true);
        else opts.goToPlayer(p.address);
      });
      li.append(go);
    } else if (p.self || p.here) {
      const tag = document.createElement("span");
      tag.className = "online-menu__tag";
      tag.textContent = t(p.self ? "online.you" : "online.here");
      li.append(tag);
    }
    return li;
  }

  function render(): void {
    title.textContent = players ? `${t("online.title")} · ${players.length}` : t("online.title");
    closeBtn.setAttribute("aria-label", t("common.close"));
    prevBtn.setAttribute("aria-label", t("online.prev"));
    nextBtn.setAttribute("aria-label", t("online.next"));
    const all = players ?? [];
    // Everything in the dialog except the list: padding, heading, pager, and the overlay's margins.
    limit.hidden = visits === undefined;
    if (visits !== undefined) {
      limitText.textContent = t("online.visitsLeft", { count: visits });
      limitBtn.textContent = t("online.member");
    }
    const perPage = onlineRowsPerPage(root.clientHeight - (limit.hidden ? 170 : 206));
    const pages = Math.max(1, Math.ceil(all.length / perPage));
    page = Math.min(page, pages - 1);
    const focused = document.activeElement as HTMLElement | null;
    const focusAddress = focused && list.contains(focused) ? focused.dataset.address : undefined;
    list.replaceChildren(...all.slice(page * perPage, (page + 1) * perPage).map(rowEl));
    // Full pages keep the same height, so the buttons stay put while paging.
    list.style.minHeight = pages > 1 ? `${perPage * ROW_PX}px` : "";
    pager.hidden = pages <= 1;
    pageLabel.textContent = `${page + 1} / ${pages}`;
    prevBtn.disabled = page === 0;
    nextBtn.disabled = page >= pages - 1;
    if (focusAddress !== undefined) {
      const again = [...list.querySelectorAll<HTMLElement>("[data-address]")].find(
        (el) => el.dataset.address === focusAddress
      );
      (again ?? closeBtn).focus();
    }
  }

  function onKeydown(e: KeyboardEvent): void {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowLeft" && page > 0) {
      page -= 1;
      render();
    } else if (e.key === "ArrowRight" && !nextBtn.disabled) {
      page += 1;
      render();
    } else if (e.key === "Tab") {
      const stops = [...dialog.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")].filter(
        (b) => b.offsetParent !== null
      );
      const at = stops.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault();
      stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
    }
    // The game behind must not walk or open chat.
    e.stopPropagation();
  }

  function close(): void {
    if (root.hidden) return;
    root.hidden = true;
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = null;
    window.removeEventListener("keydown", onKeydown, true);
    window.removeEventListener("resize", render);
    returnFocus?.focus({ preventScroll: true });
    opts.onOpenChange?.(false);
  }

  function open(): void {
    if (!root.hidden) return;
    players = null;
    page = 0;
    returnFocus = document.activeElement as HTMLElement | null;
    root.hidden = false;
    render();
    closeBtn.focus();
    window.addEventListener("keydown", onKeydown, true);
    window.addEventListener("resize", render);
    opts.requestPlayers();
    refreshTimer = setInterval(opts.requestPlayers, REFRESH_MS);
    opts.onOpenChange?.(true);
  }

  backdrop.addEventListener("click", close);
  closeBtn.addEventListener("click", close);
  limitBtn.addEventListener("click", () => {
    close();
    opts.openMembership(false);
  });
  prevBtn.addEventListener("click", () => {
    page -= 1;
    render();
  });
  nextBtn.addEventListener("click", () => {
    page += 1;
    render();
  });
  getSharedTranslator().subscribe(() => {
    if (!root.hidden) render();
  });

  return {
    open,
    close,
    isOpen: () => !root.hidden,
    setPlayers(next, visitsLeft) {
      if (root.hidden) return;
      players = next;
      visits = visitsLeft;
      render();
    },
  };
}
