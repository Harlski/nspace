import {
  getSharedTranslator,
  LOCALE_FLAG_CODE,
  t,
  type SupportedLocale,
} from "@nspace/i18n";
import type { WorldFeatures, WorldPanel } from "../connected/shared.js";
import { createFlagImg } from "./flags.js";
import { hudBarIcon } from "./hudBarIcons.js";
import { createLanguageModal } from "./languageModal.js";
import { closeWindows } from "./oneWindow.js";
import { paged } from "./pages.js";
import { createPrivacyModal } from "./privacyModal.js";
import { createBlockedModal } from "./blockedModal.js";
import { blockedPeople, onBlockedPeople } from "./blockedPeople.js";
import { onFeedbackHint, showFeedbackHint } from "../sound/feedbackApi.js";
import { createSoundModal } from "../sound/soundModal.js";
import { CLOSE_ICON, layerOpened } from "./window.js";

export type PlayerMenuItemId =
  | Exclude<WorldPanel, "hall">
  | "profile"
  | "wardrobe"
  | "shop"
  | "bag"
  | "achievements"
  | "rooms"
  | "membership"
  | "forum"
  | "finish-tutorial"
  | "reset-tutorial"
  | "return-from-shaper"
  | "return-to-hub"
  | "logout"
  | "get-wallet"
  | "leave"
  | "sound"
  | "language"
  | "privacy"
  | "blocked";

export type PlayerMenuConfirmKind = "logout" | "leave";

/**
 * How much of the menu fits in the Bottom Bar. `full`: destinations with labels. `icons`: the same
 * without labels. `compact` (phones): only the Bag and the identicon; the rest is in the drawer.
 */
export type PlayerMenuDensity = "full" | "icons" | "compact";

/** Destinations that sit in the bar itself, in order. Forum brings its own button (unread count). */
const BAR_ITEMS = ["rooms", "forum", "bag", "wardrobe", "shop", "achievements"] as const;
type BarItemId = (typeof BAR_ITEMS)[number];

function isBarItem(id: PlayerMenuItemId): id is BarItemId {
  return (BAR_ITEMS as readonly string[]).includes(id);
}

const PLAYER_MENU_LONG_PRESS_MS = 480;
const PLAYER_MENU_LONG_PRESS_MOVE_PX = 14;

type ItemDef = {
  id: PlayerMenuItemId;
  labelKey: string;
  guestOnly?: boolean;
  fullOnly?: boolean;
  destructive?: boolean;
  /** Hidden while already in the Hub (chamber id). */
  returnToHub?: boolean;
  /** Only shown while the player is inside The Shaper. */
  shaperOnly?: boolean;
  /** Hidden unless incomplete Nimiq Pay tutorial. */
  finishTutorial?: boolean;
  /** Reset tutorial progress to Mine (Player Menu / testing). */
  resetTutorial?: boolean;
  /** Hidden while Tag Room Lock is on (cannot change Room). */
  roomNav?: boolean;
  /** Hidden while membership is not on sale and this player has none. */
  membership?: boolean;
  /** Hidden while all of these are closed to this player. */
  world?: readonly WorldPanel[];
  /** Only there while somebody is blocked. */
  blocked?: boolean;
};

const FULL_PLAYER_ITEMS: ItemDef[] = [
  { id: "finish-tutorial", labelKey: "playerMenu.finishTutorial", finishTutorial: true },
  { id: "reset-tutorial", labelKey: "playerMenu.resetTutorial", resetTutorial: true },
  { id: "return-from-shaper", labelKey: "playerMenu.leaveShaper", shaperOnly: true, roomNav: true },
  { id: "wardrobe", labelKey: "playerMenu.wardrobe" },
  { id: "shop", labelKey: "playerMenu.shop" },
  { id: "bag", labelKey: "playerMenu.bag" },
  { id: "achievements", labelKey: "playerMenu.achievements" },
  { id: "rooms", labelKey: "playerMenu.rooms", roomNav: true },
  { id: "friends", labelKey: "world.friends", world: ["friends"] },
  { id: "homes", labelKey: "world.myHome", roomNav: true, world: ["homes"] },
  { id: "atlas", labelKey: "world.map", roomNav: true, world: ["atlas"] },
  { id: "courses", labelKey: "world.experiences", roomNav: true, world: ["hall", "courses"] },
  { id: "membership", labelKey: "playerMenu.membership", membership: true },
  { id: "forum", labelKey: "forum.title" },
  { id: "sound", labelKey: "sound.title" },
  { id: "language", labelKey: "playerMenu.language" },
  { id: "privacy", labelKey: "privacy.title" },
  { id: "blocked", labelKey: "block.title", blocked: true },
  { id: "return-to-hub", labelKey: "playerMenu.returnToHub", returnToHub: true, roomNav: true },
  { id: "logout", labelKey: "playerMenu.logout", destructive: true },
];

const GUEST_ITEMS: ItemDef[] = [
  { id: "profile", labelKey: "playerMenu.profile" },
  { id: "get-wallet", labelKey: "playerMenu.getWallet", guestOnly: true },
  { id: "sound", labelKey: "sound.title" },
  { id: "language", labelKey: "playerMenu.language" },
  { id: "blocked", labelKey: "block.title", blocked: true },
  { id: "return-to-hub", labelKey: "playerMenu.returnToHub", returnToHub: true, roomNav: true },
  { id: "leave", labelKey: "playerMenu.leave", destructive: true, guestOnly: true },
];

/** In the Arcade: what is in there needs no more than this. */
const VISITOR_ITEMS: ItemDef[] = [
  { id: "get-wallet", labelKey: "guest.signIn", guestOnly: true },
  { id: "sound", labelKey: "sound.title" },
  { id: "language", labelKey: "playerMenu.language" },
  { id: "blocked", labelKey: "block.title", blocked: true },
];
export type PlayerMenu = {
  root: HTMLElement;
  trigger: HTMLButtonElement;
  /** Holds the telescope and Build buttons: in the bar, or floating above it when compact. */
  tools: HTMLElement;
  /** Where the Forum puts its button and nudge. */
  forumSlot: HTMLElement;
  setDensity: (density: PlayerMenuDensity) => void;
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  /** `arcade`: they play without an account, and are not in somebody's Play Space. */
  setGuestMode: (guest: boolean, arcade?: boolean) => void;
  setReturnToHubVisible: (visible: boolean) => void;
  setReturnToLastRoom: (lastRoom: boolean) => void;
  /** Hide Rooms / Return to Hub / Leave the Shaper (Tag Room Lock). */
  setRoomNavLocked: (locked: boolean) => void;
  /** Toggle the in-Shaper "Leave the Shaper" entry (full players only). */
  setInShaper: (inShaper: boolean) => void;
  /** Toggle Finish tutorial (Nimiq Pay incomplete lesson). */
  setFinishTutorialVisible: (visible: boolean) => void;
  /** Toggle Reset tutorial while in the Tutorial Room. */
  setResetTutorialVisible: (visible: boolean) => void;
  setMembershipVisible: (visible: boolean) => void;
  setWorldFeatures: (features: WorldFeatures) => void;
  /** Display name shown in the pill left of the identicon (hidden when empty). */
  setName: (name: string) => void;
  /** Copy identicon src/hidden state from the top player bar image. */
  syncIdenticonFromBar: (barIdenticon: HTMLImageElement) => void;
  /** Dot on the Forum menu entry, and on the identicon while Forum is inside the drawer. */
  setForumUnread: (hasUnread: boolean) => void;
  setFriendRequests: (count: number) => void;
  /** The window that is open; its button in the bar is marked. */
  setOpenWindow: (id: string | null) => void;
  onAction: (fn: (id: PlayerMenuItemId) => void) => void;
  onConfirm: (fn: (kind: PlayerMenuConfirmKind) => void) => void;
  /** Long-press on the identicon/name pill; used to open the avatar-centred Action Wheel. */
  onLongPress: (fn: () => void) => void;
  /** Drop an in-flight long-press gesture (e.g. before opening the Action Wheel). */
  abortLongPressGesture: () => void;
};

export function createPlayerMenu(parent: HTMLElement): PlayerMenu {
  const root = document.createElement("div");
  root.className = "player-menu";

  const panel = document.createElement("div");
  panel.className = "player-menu__panel";
  panel.id = "playerMenuPanel";
  panel.setAttribute("role", "menu");
  panel.hidden = true;

  const list = document.createElement("div");
  list.className = "player-menu__list";

  const confirm = document.createElement("div");
  confirm.className = "player-menu__confirm";
  confirm.hidden = true;

  const confirmMsg = document.createElement("p");
  confirmMsg.className = "player-menu__confirm-msg";
  confirmMsg.id = "playerMenuConfirmLabel";

  const confirmActions = document.createElement("div");
  confirmActions.className = "player-menu__confirm-actions";

  const confirmCancel = document.createElement("button");
  confirmCancel.type = "button";
  confirmCancel.className =
    "player-menu__confirm-btn player-menu__confirm-btn--cancel";
  confirmCancel.textContent = t("common.cancel");

  const confirmOk = document.createElement("button");
  confirmOk.type = "button";
  confirmOk.className =
    "player-menu__confirm-btn player-menu__confirm-btn--confirm";
  confirmOk.textContent = t("playerMenu.confirm.return");

  confirmActions.append(confirmCancel, confirmOk);
  confirm.append(confirmMsg, confirmActions);
  panel.append(list, confirm);
  const pages = paged(list);

  /** Dims the room behind the phone drawer and catches the tap that closes it. */
  const scrim = document.createElement("div");
  scrim.className = "player-menu__scrim";

  const tools = document.createElement("div");
  tools.className = "player-menu__tools";

  const bar = document.createElement("div");
  bar.className = "player-menu__bar";
  const forumSlot = document.createElement("div");
  forumSlot.className = "player-menu__forum-slot";
  const barButtons = new Map<BarItemId, { btn: HTMLButtonElement; label: HTMLElement }>();
  for (const id of BAR_ITEMS) {
    if (id === "forum") {
      bar.append(forumSlot);
      continue;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hud-bar-btn";
    btn.dataset.playerMenuBarItem = id;
    const label = document.createElement("span");
    label.className = "hud-bar-btn__label";
    btn.append(hudBarIcon(id), label);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeMenu();
      actionHandler(id);
    });
    barButtons.set(id, { btn, label });
    bar.append(btn);
  }

  const triggerRow = document.createElement("div");
  triggerRow.className = "player-menu__trigger-row";

  const namePill = document.createElement("button");
  namePill.type = "button";
  namePill.className = "player-menu__name";
  namePill.setAttribute("aria-haspopup", "menu");
  namePill.setAttribute("aria-expanded", "false");
  namePill.setAttribute("aria-controls", "playerMenuPanel");
  namePill.hidden = true;

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "player-menu__trigger";
  trigger.setAttribute("aria-haspopup", "menu");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", "playerMenuPanel");
  trigger.setAttribute("aria-label", t("playerMenu.ariaLabel"));

  const triggerIdent = document.createElement("img");
  triggerIdent.className = "player-menu__identicon";
  triggerIdent.alt = "";
  triggerIdent.width = 44;
  triggerIdent.height = 44;
  triggerIdent.decoding = "async";
  triggerIdent.hidden = true;

  // While the menu is open its button closes it, and says so.
  const triggerClose = document.createElement("span");
  triggerClose.className = "player-menu__trigger-close";
  triggerClose.innerHTML = CLOSE_ICON;

  trigger.append(triggerIdent, triggerClose);
  triggerRow.append(trigger, namePill);
  root.append(scrim, panel, tools, bar, triggerRow);
  parent.appendChild(root);

  const languageModal = createLanguageModal(parent);
  const soundModal = createSoundModal(parent);
  const privacyModal = createPrivacyModal(parent);
  const blockedModal = createBlockedModal(parent);
  onBlockedPeople(() => {
    if (open && !confirmKind) renderList();
  });

  let density: PlayerMenuDensity = "compact";
  let guestMode = false;
  let arcadeGuest = false;
  let returnToHubVisible = true;
  let returnToLastRoom = false;
  let roomNavLocked = false;
  let inShaper = false;
  let finishTutorialVisible = false;
  let resetTutorialVisible = false;
  let membershipVisible = false;
  let world: WorldFeatures = { friends: false, homes: false, atlas: false, courses: false, hall: false };
  let forumUnread = false;
  let friendRequests = 0;
  let open = false;
  let confirmKind: PlayerMenuConfirmKind | null = null;
  let actionHandler: (id: PlayerMenuItemId) => void = () => {};
  let confirmHandler: (kind: PlayerMenuConfirmKind) => void = () => {};
  let longPressHandler: () => void = () => {};
  let outsideBound = false;
  let suppressNextClick = false;
  let longPressSession:
    | {
        pointerId: number;
        captureEl: HTMLButtonElement;
        startX: number;
        startY: number;
        fired: boolean;
        timer: ReturnType<typeof setTimeout>;
      }
    | null = null;

  function visibleItems(): ItemDef[] {
    const base = arcadeGuest ? VISITOR_ITEMS : guestMode ? GUEST_ITEMS : FULL_PLAYER_ITEMS;
    return base.filter((item) => {
      if (item.returnToHub && !returnToHubVisible) return false;
      if (item.roomNav && roomNavLocked) return false;
      if (item.shaperOnly && !inShaper) return false;
      if (item.finishTutorial && !finishTutorialVisible) return false;
      if (item.resetTutorial && !resetTutorialVisible) return false;
      if (item.membership && !membershipVisible) return false;
      if (item.world && !item.world.some((panel) => world[panel])) return false;
      if (item.blocked && !blockedPeople()?.length) return false;
      return true;
    });
  }

  /** What the opened menu lists: everything the bar does not already show. */
  function menuItems(): ItemDef[] {
    return visibleItems().filter((item) =>
      density === "compact" ? item.id !== "bag" : !isBarItem(item.id)
    );
  }

  function syncBar(): void {
    const shown = new Set(visibleItems().map((item) => item.id));
    for (const [id, { btn, label }] of barButtons) {
      btn.hidden = !shown.has(id) || (density === "compact" && id !== "bag");
      const text = t(`playerMenu.${id}`);
      label.textContent = text;
      btn.title = id === "bag" ? `${text} (I)` : text;
      btn.setAttribute("aria-label", text);
    }
  }

  /** Room overlays outside the HUD (Wilds, land) step aside while the phone drawer is open. */
  function syncDrawerClass(): void {
    document.documentElement.classList.toggle(
      "nspace-player-drawer-open",
      open && density === "compact"
    );
  }

  function applyDensity(next: PlayerMenuDensity): void {
    density = next;
    for (const d of ["full", "icons", "compact"] as const) {
      root.classList.toggle(`player-menu--${d}`, d === next);
    }
    syncDrawerClass();
  }

  function applyChromeCopy(): void {
    trigger.setAttribute("aria-label", t(open ? "common.close" : "playerMenu.ariaLabel"));
    confirmCancel.textContent = t("common.cancel");
  }

  function appendLanguageFlag(btn: HTMLButtonElement): void {
    const locale = getSharedTranslator().getLocale() as SupportedLocale;
    const flag =
      createFlagImg(LOCALE_FLAG_CODE[locale], {
        className: "player-menu__item-flag",
        size: "16px",
        title: t("playerMenu.language"),
      }) ?? document.createElement("span");
    if (!(flag instanceof HTMLImageElement)) {
      flag.className = "player-menu__item-flag player-menu__item-flag--fallback";
      flag.textContent = LOCALE_FLAG_CODE[locale];
    }
    const label = document.createElement("span");
    label.className = "player-menu__item-label";
    label.textContent = t("playerMenu.language");
    btn.replaceChildren(flag, label);
  }

  function renderList(): void {
    syncBar();
    const soundHint = !guestMode && showFeedbackHint();
    root.classList.toggle("player-menu--sound-hint", soundHint);
    root.classList.toggle("player-menu--requests", !guestMode && friendRequests > 0);
    // Opening builds the list: a room change alone changes it about ten times.
    if (!open) return;
    list.replaceChildren();
    for (const item of menuItems()) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "player-menu__item";
      btn.setAttribute("role", "menuitem");
      btn.dataset.playerMenuItem = item.id;
      if (item.id === "language") {
        btn.classList.add("player-menu__item--with-flag");
        appendLanguageFlag(btn);
      } else {
        const label = document.createElement("span");
        label.className = "player-menu__item-label";
        label.textContent = t(
          item.returnToHub && returnToLastRoom
            ? "playerMenu.returnToLastRoom"
            : item.labelKey
        );
        if (item.id === "friends" && friendRequests > 0) label.textContent += ` (${friendRequests})`;
        btn.append(hudBarIcon(item.id), label);
      }
      if (item.destructive) {
        btn.classList.add("player-menu__item--destructive");
      }
      if (item.id === "forum" && forumUnread) {
        btn.classList.add("player-menu__item--unread");
        btn.setAttribute("aria-label", t("forum.menuUnread"));
        btn.title = t("forum.menuUnread");
      }
      if (item.id === "sound" && soundHint) {
        btn.classList.add("player-menu__item--hint");
        btn.title = t("sound.feedback.hint");
        btn.setAttribute("aria-label", btn.title);
      }
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (item.id === "logout" || item.id === "leave") {
          showConfirm(item.id === "leave" ? "leave" : "logout");
          return;
        }
        if (item.id === "language") {
          closeMenu();
          languageModal.open();
          return;
        }
        closeMenu();
        if (item.id === "sound") {
          soundModal.open();
          return;
        }
        if (item.id === "privacy") {
          privacyModal.open();
          return;
        }
        if (item.id === "blocked") {
          blockedModal.open();
          return;
        }
        actionHandler(item.id);
      });
      list.appendChild(btn);
    }
  }

  function showConfirm(kind: PlayerMenuConfirmKind): void {
    confirmKind = kind;
    confirmMsg.textContent =
      kind === "leave"
        ? t("playerMenu.confirm.leave")
        : t("playerMenu.confirm.logout");
    confirmOk.textContent =
      kind === "leave"
        ? t("playerMenu.confirm.leaveBtn")
        : t("playerMenu.confirm.return");
    list.hidden = true;
    confirm.hidden = false;
  }

  function hideConfirm(): void {
    confirmKind = null;
    confirm.hidden = true;
    list.hidden = false;
  }

  let layerClosed: (() => void) | null = null;

  function setOpen(next: boolean): void {
    if (next && !open) {
      closeWindows();
      layerClosed = layerOpened("player-menu", () => {
        const asking = confirmKind !== null;
        if (asking) hideConfirm();
        else closeMenu();
        return asking;
      });
    } else if (!next) {
      layerClosed?.();
      layerClosed = null;
    }
    open = next;
    applyChromeCopy();
    trigger.setAttribute("aria-expanded", next ? "true" : "false");
    namePill.setAttribute("aria-expanded", next ? "true" : "false");
    panel.hidden = !next;
    root.classList.toggle("player-menu--open", next);
    syncDrawerClass();
    if (!next) {
      hideConfirm();
    }
    if (next) {
      pages.first();
      bindOutside();
    } else {
      unbindOutside();
    }
  }

  function closeMenu(): void {
    if (!open) return;
    setOpen(false);
  }

  function onOutsidePointerDown(e: PointerEvent): void {
    const t = e.target;
    if (!(t instanceof Node)) return;
    if (root.contains(t)) return;
    closeMenu();
  }

  function bindOutside(): void {
    if (outsideBound) return;
    outsideBound = true;
    window.addEventListener("pointerdown", onOutsidePointerDown, {
      capture: true,
    });
  }

  function unbindOutside(): void {
    if (!outsideBound) return;
    outsideBound = false;
    window.removeEventListener("pointerdown", onOutsidePointerDown, {
      capture: true,
    });
  }

  function toggleFromTrigger(e: Event): void {
    e.stopPropagation();
    if (open) {
      closeMenu();
      return;
    }
    openMenu();
  }

  function openMenu(): void {
    hideConfirm();
    renderList();
    setOpen(true);
    renderList();
  }

  let windowLongPressListenersBound = false;

  function releaseLongPressCapture(): void {
    if (!longPressSession) return;
    try {
      longPressSession.captureEl.releasePointerCapture(longPressSession.pointerId);
    } catch {
      /* pointer capture is best-effort */
    }
  }

  function unbindWindowLongPressListeners(): void {
    if (!windowLongPressListenersBound) return;
    windowLongPressListenersBound = false;
    window.removeEventListener("pointerup", onWindowLongPressPointerEnd, true);
    window.removeEventListener("pointercancel", onWindowLongPressPointerEnd, true);
  }

  function onWindowLongPressPointerEnd(e: PointerEvent): void {
    if (!longPressSession || longPressSession.pointerId !== e.pointerId) return;
    finishLongPressSession();
  }

  function bindWindowLongPressListeners(): void {
    if (windowLongPressListenersBound) return;
    windowLongPressListenersBound = true;
    window.addEventListener("pointerup", onWindowLongPressPointerEnd, true);
    window.addEventListener("pointercancel", onWindowLongPressPointerEnd, true);
  }

  function clearLongPressSession(): void {
    if (!longPressSession) return;
    clearTimeout(longPressSession.timer);
    releaseLongPressCapture();
    longPressSession = null;
    unbindWindowLongPressListeners();
  }

  /** End the active long-press gesture; keep suppressNextClick when the timer already fired. */
  function finishLongPressSession(): void {
    const hadFired = longPressSession?.fired === true;
    clearLongPressSession();
    // Pay WebView often skips the synthetic click after a long press; do not leave
    // suppressNextClick stuck across the next gesture.
    if (hadFired) {
      window.setTimeout(() => {
        suppressNextClick = false;
      }, 400);
    }
  }

  function bindLongPress(el: HTMLButtonElement): void {
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || longPressSession) return;
      longPressSession = {
        pointerId: e.pointerId,
        captureEl: el,
        startX: e.clientX,
        startY: e.clientY,
        fired: false,
        timer: setTimeout(() => {
          if (!longPressSession || longPressSession.pointerId !== e.pointerId) return;
          longPressSession.fired = true;
          suppressNextClick = true;
          // Release capture so the Action Wheel (and the rest of the HUD) can receive
          // the finger still held after the long-press threshold.
          releaseLongPressCapture();
          closeMenu();
          longPressHandler();
          // Pay WebView often never delivers pointerup for the long-press gesture - end
          // the session now so the next open/close cycle is not blocked.
          finishLongPressSession();
        }, PLAYER_MENU_LONG_PRESS_MS),
      };
      bindWindowLongPressListeners();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* pointer capture is best-effort */
      }
    });

    el.addEventListener("pointermove", (e) => {
      if (!longPressSession || longPressSession.pointerId !== e.pointerId) return;
      if (longPressSession.fired) return;
      const dx = e.clientX - longPressSession.startX;
      const dy = e.clientY - longPressSession.startY;
      if (Math.hypot(dx, dy) > PLAYER_MENU_LONG_PRESS_MOVE_PX) {
        clearLongPressSession();
      }
    });

    el.addEventListener("pointerup", (e) => {
      if (!longPressSession || longPressSession.pointerId !== e.pointerId) return;
      finishLongPressSession();
    });

    el.addEventListener("pointercancel", (e) => {
      if (!longPressSession || longPressSession.pointerId !== e.pointerId) return;
      finishLongPressSession();
    });

    el.addEventListener("lostpointercapture", () => {
      if (!longPressSession) return;
      finishLongPressSession();
    });
  }

  root.addEventListener(
    "click",
    (e) => {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      longPressSession = null;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    { capture: true }
  );

  scrim.addEventListener("click", (e) => {
    e.stopPropagation();
    closeMenu();
  });
  trigger.addEventListener("click", toggleFromTrigger);
  namePill.addEventListener("click", toggleFromTrigger);
  bindLongPress(trigger);
  bindLongPress(namePill);

  panel.addEventListener("click", (e) => e.stopPropagation());

  confirmCancel.addEventListener("click", (e) => {
    e.stopPropagation();
    hideConfirm();
  });

  confirmOk.addEventListener("click", (e) => {
    e.stopPropagation();
    const kind = confirmKind;
    closeMenu();
    if (kind) confirmHandler(kind);
  });

  applyDensity(density);
  applyChromeCopy();
  renderList();

  onFeedbackHint(renderList);
  getSharedTranslator().subscribe(() => {
    applyChromeCopy();
    syncBar();
    if (open && !confirmKind) renderList();
    if (confirmKind) showConfirm(confirmKind);
  });

  return {
    root,
    trigger,
    tools,
    forumSlot,
    setDensity(next: PlayerMenuDensity) {
      if (next === density) return;
      applyDensity(next);
      renderList();
    },
    open: openMenu,
    close: closeMenu,
    /** Drop an in-flight long-press gesture (e.g. before opening the Action Wheel). */
    abortLongPressGesture: finishLongPressSession,
    isOpen: () => open,
    setGuestMode(guest: boolean, arcade = false) {
      guestMode = guest;
      arcadeGuest = arcade;
      renderList();
    },
    setMembershipVisible(visible: boolean) {
      membershipVisible = visible;
      if (open && !confirmKind) renderList();
    },
    setWorldFeatures(features: WorldFeatures) {
      world = features;
      if (!features.friends) friendRequests = 0;
      renderList();
    },
    setReturnToHubVisible(visible: boolean) {
      returnToHubVisible = visible;
      renderList();
    },
    setReturnToLastRoom(lastRoom: boolean) {
      returnToLastRoom = lastRoom;
      renderList();
    },
    setRoomNavLocked(locked: boolean) {
      roomNavLocked = locked;
      renderList();
    },
    setInShaper(next: boolean) {
      inShaper = next;
      renderList();
    },
    setFinishTutorialVisible(visible: boolean) {
      finishTutorialVisible = visible;
      renderList();
    },
    setResetTutorialVisible(visible: boolean) {
      resetTutorialVisible = visible;
      renderList();
    },
    setName(name: string) {
      const trimmed = name.trim();
      namePill.textContent = trimmed;
      namePill.hidden = trimmed.length === 0;
      namePill.title = trimmed;
    },
    syncIdenticonFromBar(barIdenticon: HTMLImageElement) {
      triggerIdent.hidden = barIdenticon.hidden;
      const src = barIdenticon.getAttribute("src");
      if (src) {
        triggerIdent.src = src;
      } else {
        triggerIdent.removeAttribute("src");
      }
    },
    setFriendRequests(count: number) {
      if (count === friendRequests) return;
      friendRequests = count;
      renderList();
    },
    setForumUnread(hasUnread: boolean) {
      forumUnread = hasUnread;
      root.classList.toggle("player-menu--unread", hasUnread);
      renderList();
    },
    setOpenWindow(open: string | null) {
      for (const [id, { btn }] of barButtons) btn.setAttribute("aria-expanded", String(id === open));
    },
    onAction(fn: (id: PlayerMenuItemId) => void) {
      actionHandler = fn;
    },
    onConfirm(fn: (kind: PlayerMenuConfirmKind) => void) {
      confirmHandler = fn;
    },
    onLongPress(fn: () => void) {
      longPressHandler = fn;
    },
  };
}

/** Items shown for the current mode (test helper). */
export function playerMenuItemLabelsForMode(
  guest: boolean,
  returnToHubVisible = true,
  inShaper = false,
  finishTutorialVisible = false,
  resetTutorialVisible = false,
  roomNavLocked = false,
  returnToLastRoom = false
): string[] {
  const base = guest ? GUEST_ITEMS : FULL_PLAYER_ITEMS;
  return base
    .filter((item) => {
      if (item.returnToHub && !returnToHubVisible) return false;
      if (item.roomNav && roomNavLocked) return false;
      if (item.shaperOnly && !inShaper) return false;
      if (item.finishTutorial && !finishTutorialVisible) return false;
      if (item.resetTutorial && !resetTutorialVisible) return false;
      if (item.membership || item.world || item.blocked) return false;
      return true;
    })
    .map((item) =>
      t(
        item.returnToHub && returnToLastRoom
          ? "playerMenu.returnToLastRoom"
          : item.labelKey
      )
    );
}
