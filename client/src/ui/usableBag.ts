/**
 * The Bag: a docked, non-modal panel listing the player's owned Deployables (usable items).
 * Clicking an item uses it at once (it plays centred on the player). Equippable cosmetics stay
 * in the Wardrobe; the Bag holds only things you use.
 *
 * Layout (CSS in `style.css`, `.usable-bag`): a right-edge rail on desktop; on narrow or short
 * viewports an icon-only column on the right edge, vertically centred, so the world view and
 * the bottom HUD (chat, player menu, build dock) stay clear.
 */

export type UsableBagItem = {
  sku: string;
  label: string;
  glyph: string;
  description?: string;
};

export type UsableBag = {
  root: HTMLElement;
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: () => boolean;
  /** `null` = still loading. */
  setItems: (items: UsableBagItem[] | null) => void;
  setLoadError: (message: string | null) => void;
  /** Room owner turned Deployables off here: items stay listed but disabled. */
  setRoomAllowsUse: (allowed: boolean) => void;
  /** Self cooldown from the server's deploy broadcast. */
  setCooldown: (sku: string, endsAtMs: number) => void;
  onUse: (fn: (sku: string) => void) => void;
  onOpenChange: (fn: (open: boolean) => void) => void;
  onOpenShop: (fn: () => void) => void;
};

export function createUsableBag(parent: HTMLElement): UsableBag {
  const root = document.createElement("section");
  root.className = "usable-bag";
  root.hidden = true;
  root.setAttribute("aria-label", "Bag");

  const header = document.createElement("header");
  header.className = "usable-bag__header";
  const title = document.createElement("h2");
  title.className = "usable-bag__title";
  title.textContent = "Bag";
  const keyHint = document.createElement("kbd");
  keyHint.className = "usable-bag__key";
  keyHint.textContent = "I";
  keyHint.title = "Press I to open or close the Bag";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "usable-bag__close";
  closeBtn.setAttribute("aria-label", "Close Bag");
  closeBtn.textContent = "×";
  header.append(title, keyHint, closeBtn);

  const notice = document.createElement("p");
  notice.className = "usable-bag__notice";
  notice.hidden = true;

  const grid = document.createElement("div");
  grid.className = "usable-bag__grid";
  grid.setAttribute("role", "list");

  const empty = document.createElement("div");
  empty.className = "usable-bag__empty";
  empty.hidden = true;
  const emptyText = document.createElement("p");
  emptyText.textContent = "No usable items yet.";
  const shopBtn = document.createElement("button");
  shopBtn.type = "button";
  shopBtn.className = "usable-bag__shop";
  shopBtn.textContent = "Open Shop";
  empty.append(emptyText, shopBtn);

  root.append(header, notice, grid, empty);
  parent.appendChild(root);

  /** Hover name tag; lives outside the scrolling grid so it is never clipped. */
  const tip = document.createElement("div");
  tip.className = "usable-bag__tip";
  tip.hidden = true;
  tip.setAttribute("aria-hidden", "true");
  parent.appendChild(tip);

  function showTip(btn: HTMLElement, name: string): void {
    tip.textContent = name;
    tip.hidden = false;
    const host = parent.getBoundingClientRect();
    const r = btn.getBoundingClientRect();
    // Left of the tile (the Bag hugs the right edge), vertically centred on it.
    tip.style.right = `${host.right - r.left + 8}px`;
    tip.style.top = `${r.top - host.top + r.height / 2}px`;
  }
  function hideTip(): void {
    tip.hidden = true;
  }

  let items: UsableBagItem[] | null = null;
  let loadError: string | null = null;
  let roomAllows = true;
  /** Self cooldowns: when each started (as seen here) and when it ends. */
  const cooldowns = new Map<string, { startMs: number; endMs: number }>();
  let rafId: number | null = null;
  let useHandler: ((sku: string) => void) | null = null;
  let openChangeHandler: ((open: boolean) => void) | null = null;
  let openShopHandler: (() => void) | null = null;
  const tileBySku = new Map<
    string,
    { btn: HTMLButtonElement; sweep: HTMLElement }
  >();

  function cooldownLeftMs(sku: string, now = Date.now()): number {
    return Math.max(0, (cooldowns.get(sku)?.endMs ?? 0) - now);
  }

  function syncNotice(): void {
    const msg = loadError
      ? loadError
      : !roomAllows
        ? "Items are turned off in this room."
        : "";
    notice.textContent = msg;
    notice.hidden = !msg;
  }

  function render(): void {
    syncNotice();
    grid.replaceChildren();
    tileBySku.clear();
    hideTip();
    if (items === null) {
      grid.setAttribute("aria-busy", "true");
      for (let i = 0; i < 3; i++) {
        const sk = document.createElement("div");
        sk.className = "usable-bag__tile usable-bag__tile--skeleton";
        grid.appendChild(sk);
      }
      empty.hidden = true;
      return;
    }
    grid.removeAttribute("aria-busy");
    empty.hidden = items.length > 0 || !!loadError;
    for (const item of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "usable-bag__tile";
      btn.setAttribute("role", "listitem");
      const glyph = document.createElement("span");
      glyph.className = "usable-bag__glyph";
      glyph.textContent = item.glyph;
      glyph.setAttribute("aria-hidden", "true");
      // Clock-style cooldown: the dark wedge shrinks clockwise from 12 o'clock.
      const sweep = document.createElement("span");
      sweep.className = "usable-bag__cooldown";
      sweep.setAttribute("aria-hidden", "true");
      btn.append(glyph, sweep);
      btn.addEventListener("click", () => {
        if (!roomAllows || cooldownLeftMs(item.sku) > 0) return;
        useHandler?.(item.sku);
      });
      btn.addEventListener("pointerenter", (e) => {
        if (e.pointerType !== "touch") showTip(btn, item.label);
      });
      btn.addEventListener("pointerleave", hideTip);
      btn.addEventListener("focus", () => showTip(btn, item.label));
      btn.addEventListener("blur", hideTip);
      grid.appendChild(btn);
      tileBySku.set(item.sku, { btn, sweep });
    }
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
    syncCooldowns();
  }

  function syncCooldowns(): void {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
    const now = Date.now();
    let anyActive = false;
    for (const item of items ?? []) {
      const tile = tileBySku.get(item.sku);
      if (!tile) continue;
      const left = cooldownLeftMs(item.sku, now);
      const cooling = left > 0;
      anyActive ||= cooling;
      tile.btn.classList.toggle("is-cooling", cooling);
      // Not `disabled`: a disabled button drops hover, and the name tag should still show.
      const unusable = !roomAllows || cooling;
      tile.btn.classList.toggle("is-unusable", unusable);
      tile.btn.setAttribute("aria-disabled", unusable ? "true" : "false");
      if (cooling) {
        const cd = cooldowns.get(item.sku)!;
        const total = Math.max(1, cd.endMs - cd.startMs);
        const elapsed = Math.min(1, Math.max(0, (now - cd.startMs) / total));
        tile.sweep.style.setProperty("--cd-elapsed", `${elapsed * 360}deg`);
      }
      tile.btn.setAttribute(
        "aria-label",
        cooling
          ? `${item.label}, cooling down`
          : roomAllows
            ? `Use ${item.label}`
            : `${item.label}, turned off in this room`
      );
    }
    // Smooth sweep while anything is cooling and the Bag is open; idle otherwise.
    if (anyActive && !root.hidden) {
      rafId = requestAnimationFrame(syncCooldowns);
    } else {
      rafId = null;
    }
  }

  function setOpen(next: boolean): void {
    if (next === !root.hidden) return;
    root.hidden = !next;
    if (next) render();
    else {
      hideTip();
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
    }
    openChangeHandler?.(next);
  }

  closeBtn.addEventListener("click", () => setOpen(false));
  shopBtn.addEventListener("click", () => openShopHandler?.());
  // Keep world input (walk / build clicks) from firing through the panel.
  for (const type of ["pointerdown", "pointerup", "click", "wheel"] as const) {
    root.addEventListener(type, (e) => e.stopPropagation());
  }

  return {
    root,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(root.hidden),
    isOpen: () => !root.hidden,
    setItems: (next) => {
      items = next;
      if (next) loadError = null;
      if (!root.hidden) render();
    },
    setLoadError: (message) => {
      loadError = message;
      if (message && items === null) items = [];
      if (!root.hidden) render();
    },
    setRoomAllowsUse: (allowed) => {
      roomAllows = allowed;
      if (!root.hidden) {
        syncNotice();
        syncCooldowns();
      }
    },
    setCooldown: (sku, endsAtMs) => {
      cooldowns.set(sku, { startMs: Date.now(), endMs: endsAtMs });
      if (!root.hidden && rafId === null) syncCooldowns();
    },
    onUse: (fn) => {
      useHandler = fn;
    },
    onOpenChange: (fn) => {
      openChangeHandler = fn;
    },
    onOpenShop: (fn) => {
      openShopHandler = fn;
    },
  };
}
