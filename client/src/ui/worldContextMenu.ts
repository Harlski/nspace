/**
 * Single floating context-menu host for in-world UI (gates, chat lines, …).
 * Escape, the back button, click-outside, and Tab wrap apply while open. Player avatar menu keeps
 * its own DOM (`other-player-ctx` with multi-picker) but shares positioning
 * and listeners via {@link WorldContextMenuOpenOwned}.
 */

import { layerOpened } from "./window.js";

export type WorldContextMenuItem = {
  id: string;
  label: string;
  /** Plain-text suffix (e.g. timing hint); shown after `label` with `suffixClass`. */
  labelSuffix?: string;
  suffixClass?: string;
  icon?: string;
  destructive?: boolean;
  disabled?: boolean;
  /** Nested row (e.g. chat “More → Copy / Translate”). Omit when `children` is set. */
  onSelect?: () => void;
  children?: WorldContextMenuItem[];
};

export type WorldContextMenuOpenItems = {
  kind: "items";
  clientX: number;
  clientY: number;
  ariaLabel: string;
  items: WorldContextMenuItem[];
  /** Default "first". Chat menu historically focused Translate (last row). */
  initialFocus?: "first" | "last" | "none";
};

export type WorldContextMenuOpenOwned = {
  kind: "owned";
  clientX: number;
  clientY: number;
  ariaLabel: string;
  /** Existing panel (e.g. avatar `other-player-ctx`); stays in the DOM. */
  element: HTMLElement;
  /** Reset DOM / state when the coordinator closes this panel. */
  onOwnedClose: () => void;
  /** One step back inside the panel; false or nothing: it closes. */
  onBack?: () => boolean;
  /** Optional `querySelector` relative to `element` after layout. */
  focusSelector?: string;
};

export type WorldContextMenuOpenOptions =
  | WorldContextMenuOpenItems
  | WorldContextMenuOpenOwned;

export type WorldContextMenu = {
  open(opts: WorldContextMenuOpenOptions): void;
  close(): void;
  /** Close only when the open owned surface is `el` (keeps items-mode chat menu open). */
  closeIfActiveOwnedElement(el: HTMLElement): boolean;
  isOpen(): boolean;
};

/** At the pointer, and all of it inside `area`, the picture of the game. */
function clampMenuPosition(
  el: HTMLElement,
  clientX: number,
  clientY: number,
  area: DOMRect
): void {
  const w = el.offsetWidth || 160;
  const h = el.offsetHeight || 44;
  const pad = 8;
  const box = area.width > 1 ? area : new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  const x = Math.max(box.left + pad, Math.min(clientX, box.right - w - pad));
  const y = Math.max(box.top + pad, Math.min(clientY, box.bottom - h - pad));
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.position = "fixed";
}

function listFocusableIn(root: HTMLElement): HTMLElement[] {
  const nodes = root.querySelectorAll<HTMLElement>(
    'button:not([disabled]), a[href]:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  const out: HTMLElement[] = [];
  for (const el of nodes) {
    if (el.tabIndex === -1) continue;
    if (el.hasAttribute("disabled")) continue;
    if (el.getAttribute("aria-hidden") === "true") continue;
    const st = window.getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden") continue;
    out.push(el);
  }
  return out;
}

export function createWorldContextMenu(opts: {
  /** Where the items-mode root node is appended (e.g. HUD letterbox). */
  parent: HTMLElement;
}): WorldContextMenu {
  const itemsRoot = document.createElement("div");
  itemsRoot.className = "other-player-ctx world-context-menu";
  itemsRoot.hidden = true;
  itemsRoot.setAttribute("role", "menu");
  opts.parent.appendChild(itemsRoot);

  let mode: "idle" | "items" | "owned" = "idle";
  let ownedElement: HTMLElement | null = null;
  let ownedOnClose: (() => void) | null = null;

  let pointerBound = false;
  let keydownBound = false;
  /** Takes the menu off the back button again. */
  let layerClosed: (() => void) | null = null;
  let ownedOnBack: (() => boolean) | null = null;
  /** Where it was opened: it goes on fitting there when it grows, such as on its next level. */
  let openedAt = { x: 0, y: 0 };
  const grown =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => place());

  function place(): void {
    const surf = activeSurface();
    if (surf && !surf.hidden) {
      clampMenuPosition(surf, openedAt.x, openedAt.y, opts.parent.getBoundingClientRect());
    }
  }

  /** The phone's back button and Escape. */
  function back(): boolean {
    if (ownedOnBack?.()) return true;
    close();
    return false;
  }

  function activeSurface(): HTMLElement | null {
    if (mode === "items") return itemsRoot;
    if (mode === "owned") return ownedElement;
    return null;
  }

  function detachGlobalListeners(): void {
    if (pointerBound) {
      window.removeEventListener("pointerdown", onPointerDownCapture, true);
      pointerBound = false;
    }
    if (keydownBound) {
      window.removeEventListener("keydown", onKeyDown, true);
      keydownBound = false;
    }
  }

  function onPointerDownCapture(ev: PointerEvent): void {
    const surf = activeSurface();
    if (!surf || surf.hidden) return;
    if (surf.contains(ev.target as Node)) return;
    close();
  }

  function onKeyDown(ev: KeyboardEvent): void {
    const surf = activeSurface();
    if (!surf || surf.hidden) return;
    if (ev.key !== "Tab") return;
    const focusables = listFocusableIn(surf);
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (ev.shiftKey) {
      if (document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  function attachGlobalListeners(): void {
    if (!pointerBound) {
      window.addEventListener("pointerdown", onPointerDownCapture, true);
      pointerBound = true;
    }
    if (!keydownBound) {
      window.addEventListener("keydown", onKeyDown, true);
      keydownBound = true;
    }
    layerClosed ??= layerOpened("context-menu", back);
    const surf = activeSurface();
    if (surf) grown?.observe(surf);
  }

  function close(): void {
    detachGlobalListeners();
    layerClosed?.();
    layerClosed = null;
    grown?.disconnect();
    ownedOnBack = null;
    const wasOwned = mode === "owned";
    const wasItems = mode === "items";
    if (wasOwned && ownedOnClose) {
      ownedOnClose();
      ownedOnClose = null;
      ownedElement = null;
    }
    if (wasItems) {
      itemsRoot.replaceChildren();
    }
    mode = "idle";
    itemsRoot.hidden = true;
  }

  function applyMenuItemLabel(
    btn: HTMLButtonElement,
    it: WorldContextMenuItem
  ): void {
    if (it.labelSuffix && it.suffixClass) {
      btn.textContent = "";
      btn.appendChild(document.createTextNode(it.label));
      const suf = document.createElement("span");
      suf.className = it.suffixClass;
      suf.textContent = it.labelSuffix;
      btn.appendChild(suf);
    } else {
      btn.textContent = it.label;
    }
  }

  function createLeafMenuButton(
    it: WorldContextMenuItem,
    onActivate: () => void
  ): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "other-player-ctx__item";
    if (it.destructive) {
      btn.classList.add("other-player-ctx__item--destructive");
    }
    btn.setAttribute("role", "menuitem");
    applyMenuItemLabel(btn, it);
    btn.disabled = it.disabled === true;
    btn.addEventListener("click", () => {
      if (it.disabled) return;
      onActivate();
    });
    return btn;
  }

  function positionSubmenuPanel(
    trigger: HTMLElement,
    panel: HTMLElement
  ): void {
    const pad = 8;
    const tr = trigger.getBoundingClientRect();
    panel.hidden = false;
    const pw = panel.offsetWidth || 160;
    const ph = panel.offsetHeight || 44;
    let left = tr.right - 2;
    if (left + pw > window.innerWidth - pad) {
      left = tr.left - pw + 2;
    }
    let top = tr.top;
    if (top + ph > window.innerHeight - pad) {
      top = Math.max(pad, window.innerHeight - ph - pad);
    }
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  function appendContextMenuItem(
    parent: HTMLElement,
    it: WorldContextMenuItem
  ): void {
    const children = it.children;
    if (children && children.length > 0) {
      const wrap = document.createElement("div");
      wrap.className = "other-player-ctx__submenu-wrap";

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className =
        "other-player-ctx__item other-player-ctx__item--submenu-trigger";
      if (it.destructive) {
        trigger.classList.add("other-player-ctx__item--destructive");
      }
      trigger.setAttribute("role", "menuitem");
      trigger.setAttribute("aria-haspopup", "menu");
      trigger.setAttribute("aria-expanded", "false");
      trigger.disabled = it.disabled === true;
      applyMenuItemLabel(trigger, it);
      const chevron = document.createElement("span");
      chevron.className = "other-player-ctx__submenu-chevron";
      chevron.setAttribute("aria-hidden", "true");
      chevron.textContent = "›";
      trigger.appendChild(chevron);

      const panel = document.createElement("div");
      panel.className = "other-player-ctx__submenu";
      panel.setAttribute("role", "menu");
      panel.hidden = true;
      for (const child of children) {
        panel.appendChild(
          createLeafMenuButton(child, () => {
            close();
            child.onSelect?.();
          })
        );
      }

      let hideTimer: ReturnType<typeof setTimeout> | null = null;
      const showPanel = (): void => {
        if (hideTimer) {
          clearTimeout(hideTimer);
          hideTimer = null;
        }
        trigger.setAttribute("aria-expanded", "true");
        positionSubmenuPanel(trigger, panel);
      };
      const hidePanel = (): void => {
        trigger.setAttribute("aria-expanded", "false");
        panel.hidden = true;
      };
      const scheduleHide = (): void => {
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          hideTimer = null;
          hidePanel();
        }, 120);
      };

      wrap.addEventListener("mouseenter", showPanel);
      wrap.addEventListener("mouseleave", scheduleHide);
      trigger.addEventListener("focus", showPanel);
      trigger.addEventListener("blur", scheduleHide);
      trigger.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (it.disabled) return;
        if (panel.hidden) showPanel();
        else hidePanel();
      });
      trigger.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowRight") {
          ev.preventDefault();
          showPanel();
          const first = panel.querySelector<HTMLElement>(
            ".other-player-ctx__item"
          );
          first?.focus();
        }
      });

      wrap.append(trigger, panel);
      parent.appendChild(wrap);
      return;
    }

    parent.appendChild(
      createLeafMenuButton(it, () => {
        close();
        it.onSelect?.();
      })
    );
  }

  function openItems(o: WorldContextMenuOpenItems): void {
    close();
    mode = "items";
    itemsRoot.setAttribute("aria-label", o.ariaLabel);
    itemsRoot.replaceChildren();
    for (const it of o.items) {
      appendContextMenuItem(itemsRoot, it);
    }
    itemsRoot.hidden = false;
    requestAnimationFrame(() => {
      if (mode !== "items") return;
      openedAt = { x: o.clientX, y: o.clientY };
      place();
      attachGlobalListeners();
      const focusables = listFocusableIn(itemsRoot);
      if (focusables.length === 0 || o.initialFocus === "none") return;
      const pick =
        o.initialFocus === "last"
          ? focusables[focusables.length - 1]!
          : focusables[0]!;
      pick.focus();
    });
  }

  function openOwned(o: WorldContextMenuOpenOwned): void {
    close();
    mode = "owned";
    ownedElement = o.element;
    ownedOnClose = o.onOwnedClose;
    ownedOnBack = o.onBack ?? null;
    o.element.setAttribute("aria-label", o.ariaLabel);
    o.element.hidden = false;
    o.element.style.position = "fixed";
    requestAnimationFrame(() => {
      if (mode !== "owned" || ownedElement !== o.element) return;
      openedAt = { x: o.clientX, y: o.clientY };
      place();
      attachGlobalListeners();
      if (o.focusSelector) {
        const t = o.element.querySelector<HTMLElement>(o.focusSelector);
        t?.focus();
      } else {
        const focusables = listFocusableIn(o.element);
        focusables[0]?.focus();
      }
    });
  }

  return {
    open(opts: WorldContextMenuOpenOptions): void {
      if (opts.kind === "items") openItems(opts);
      else openOwned(opts);
    },
    close,
    closeIfActiveOwnedElement(el: HTMLElement): boolean {
      if (mode === "owned" && ownedElement === el) {
        close();
        return true;
      }
      return false;
    },
    isOpen(): boolean {
      return mode !== "idle";
    },
  };
}
