import { getSharedTranslator, t } from "@nspace/i18n";
import type { OnlinePlayerWire } from "../net/ws.js";
import { hasBlocked } from "./blockedPeople.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { quietRefresh } from "./quietRefresh.js";
import { gameWindow } from "./window.js";

const REFRESH_MS = 5000;
/** How old a list may be to be shown while the current one is on its way. */
const KNOWN_MS = 30_000;
/** Height of a row (`windows.css`). */
const ROW_PX = 48;

export type OnlinePlayersMenu = {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  /** The player is about to open it. */
  soon: () => void;
  /** `visitsLeft`: trips left today; undefined when there is no limit. */
  setPlayers: (players: OnlinePlayerWire[], visitsLeft?: number) => void;
};

/** Who is online, with a button to go to a player's room. The server decides who can be followed. */
export function createOnlinePlayersMenu(
  parent: HTMLElement,
  opts: {
    requestPlayers: () => void;
    goToPlayer: (address: string) => void;
    /** `usedUp`: they pressed Go with no trips left. */
    openMembership: (usedUp: boolean) => void;
    loadIdenticon: (img: HTMLImageElement, address: string) => void;
    /** Players online as far as we know: the room to leave for a list that is not here yet. */
    onlineCount?: () => number;
  }
): OnlinePlayersMenu {
  const { root, head, body, foot, pages } = gameWindow({ parent, id: "online", className: "online-menu", onClose: close });
  const list = document.createElement("ul");
  list.className = "online-menu__list";
  body.append(list);

  // Without a membership: trips left today, and the way to have no limit.
  const limit = document.createElement("div");
  limit.className = "online-menu__limit";
  limit.hidden = true;
  const limitText = document.createElement("span");
  const limitBtn = document.createElement("button");
  limitBtn.type = "button";
  limitBtn.className = "online-menu__limit-link";
  limit.append(limitText, limitBtn);

  foot.append(limit);

  let players: OnlinePlayerWire[] | null = null;
  let visits: number | undefined;
  let askedAt = 0;
  let answeredAt = 0;
  /** The list is an answer of this opening. Before, nobody can be followed: they may have moved on. */
  let fresh = false;
  let refreshTimer: ReturnType<typeof setInterval> | null = null;
  let returnFocus: HTMLElement | null = null;

  function rowEl(p: OnlinePlayerWire): HTMLLIElement {
    const li = document.createElement("li");
    li.className = "online-menu__row";
    li.dataset.key = p.address || p.displayName;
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
    room.textContent = hasBlocked(p.address) ? t("block.label") : (p.roomName ?? (p.here ? "" : t("online.private")));
    text.append(name, room);
    li.append(face, text);
    if (p.canJoin) {
      const go = document.createElement("button");
      go.type = "button";
      go.className = "gw__btn gw__btn--primary online-menu__go";
      go.textContent = t("online.go");
      go.setAttribute("aria-label", `${t("online.go")}: ${p.displayName}`);
      go.disabled = !fresh;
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

  /** `quietly`: a newer list for the page they are looking at. */
  function render(quietly = false): void {
    head.title.textContent = players && fresh ? `${t("online.title")} · ${players.length}` : t("online.title");
    limit.hidden = visits === undefined;
    if (visits !== undefined) {
      limitText.textContent = fresh ? t("online.visitsLeft", { count: visits }) : "…";
      limitBtn.textContent = t("online.member");
    }
    const rows = (players ?? []).map(rowEl);
    if (quietly) quietRefresh(list, rows, { scroller: body });
    else list.replaceChildren(...rows);
    list.style.minHeight = players ? "" : `${(opts.onlineCount?.() ?? 0) * ROW_PX}px`;
    list.setAttribute("aria-busy", String(!fresh));
  }

  function ask(): void {
    // Asked a moment ago, when the pointer came near: that answer is on its way.
    if (Date.now() - askedAt < REFRESH_MS - 500) return;
    askedAt = Date.now();
    opts.requestPlayers();
  }

  function onKeydown(e: KeyboardEvent): void {
    if (e.key === "ArrowLeft") pages.go(pages.page() - 1);
    else if (e.key === "ArrowRight") pages.go(pages.page() + 1);
    // The game behind must not walk or open chat.
    if (e.key !== "Tab" && e.key !== "Enter" && e.key !== " ") e.preventDefault();
    e.stopPropagation();
  }

  function close(): void {
    if (root.hidden) return;
    root.hidden = true;
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = null;
    windowClosed("online");
    returnFocus?.focus({ preventScroll: true });
  }

  function open(): void {
    if (!root.hidden) return;
    windowOpened("online", close);
    if (Date.now() - answeredAt > KNOWN_MS) players = null;
    fresh = Date.now() - answeredAt < REFRESH_MS;
    returnFocus = document.activeElement as HTMLElement | null;
    root.hidden = false;
    render();
    pages.first();
    head.close.focus();
    ask();
    refreshTimer = setInterval(ask, REFRESH_MS);
  }

  root.addEventListener("keydown", onKeydown);
  limitBtn.addEventListener("click", () => {
    close();
    opts.openMembership(false);
  });
  getSharedTranslator().subscribe(() => {
    if (!root.hidden) render();
  });

  return {
    open,
    close,
    isOpen: () => !root.hidden,
    soon() {
      if (root.hidden) ask();
    },
    setPlayers(next, visitsLeft) {
      const filling = !players;
      players = next;
      visits = visitsLeft;
      answeredAt = Date.now();
      fresh = true;
      if (!root.hidden) render(!filling);
    },
  };
}
