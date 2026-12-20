/**
 * Full-screen prefab library: pick which placeable designs appear in the build dock strip.
 * Selection is persisted per wallet in localStorage.
 */
import { normalizeWalletKey } from "../game/grid.js";
import type { DesignWire } from "../net/ws.js";
import { walletDisplayName } from "../walletDisplayName.js";
import {
  createWorldContextMenu,
  type WorldContextMenu,
} from "./worldContextMenu.js";

function designVisibilityLabel(v: DesignWire["visibility"]): string {
  return v === "public" ? "Public" : "Private";
}

function isOwnDesign(d: DesignWire, wallet: string): boolean {
  if (!wallet.trim()) return false;
  return normalizeWalletKey(d.creatorWallet) === normalizeWalletKey(wallet);
}

const STORAGE_KEY = "nspace-prefab-dock-v1";

function walletStorageKey(wallet: string): string {
  return `${STORAGE_KEY}:${wallet.replace(/\s+/g, "").trim().toUpperCase()}`;
}

/** `null` = legacy default (show entire catalog in the dock). */
export function loadPrefabDockIds(wallet: string): string[] | null {
  if (!wallet.trim()) return null;
  try {
    const raw = localStorage.getItem(walletStorageKey(wallet));
    if (raw == null) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((x): x is string => typeof x === "string");
  } catch {
    return null;
  }
}

export function savePrefabDockIds(wallet: string, ids: string[]): void {
  if (!wallet.trim()) return;
  try {
    localStorage.setItem(walletStorageKey(wallet), JSON.stringify(ids));
  } catch {
    /* quota */
  }
}

export function getPrefabDockDesigns(
  all: readonly DesignWire[],
  wallet: string
): DesignWire[] {
  const saved = loadPrefabDockIds(wallet);
  if (saved === null) return [...all];
  const allowed = new Set(saved);
  return all.filter((d) => allowed.has(d.id));
}

function footprintFilterKey(w: number, d: number): string {
  return `${w}x${d}`;
}

function footprintFilterLabel(w: number, d: number): string {
  return `${w}×${d}`;
}

/** Unique footprint sizes present in the catalog, sorted by area then width. */
export function footprintSizeFilterOptions(
  designs: readonly DesignWire[]
): { key: string; label: string; w: number; d: number }[] {
  const seen = new Map<string, { w: number; d: number }>();
  for (const design of designs) {
    const w = Math.max(1, Math.floor(design.footprintW));
    const d = Math.max(1, Math.floor(design.footprintD));
    const key = footprintFilterKey(w, d);
    if (!seen.has(key)) seen.set(key, { w, d });
  }
  return [...seen.entries()]
    .map(([key, { w, d }]) => ({
      key,
      label: footprintFilterLabel(w, d),
      w,
      d,
    }))
    .sort((a, b) => a.w * a.d - b.w * b.d || a.w - b.w || a.d - b.d);
}

export type PrefabDesignManageAction = "delete" | "toggleVisibility";

export type PrefabDockPickerUi = {
  root: HTMLElement;
  setWallet: (address: string) => void;
  getWallet: () => string;
  open: (opts: {
    designs: readonly DesignWire[];
    applyThumb?: (entries: { id: string; img: HTMLImageElement }[]) => void;
  }) => void;
  refreshCatalog: (designs: readonly DesignWire[]) => void;
  close: () => void;
  isOpen: () => boolean;
  getDockDesigns: (all: readonly DesignWire[]) => DesignWire[];
  onDockSelectionChange: (cb: (() => void) | null) => void;
  onDesignManage: (
    cb: ((action: PrefabDesignManageAction, design: DesignWire) => void) | null
  ) => void;
  onCreatorProfileOpen: (
    cb: ((wallet: string, kind: "self" | "other") => void) | null
  ) => void;
};

export function createPrefabDockPickerUi(): PrefabDockPickerUi {
  let wallet = "";
  let workingIds = new Set<string>();
  let catalogDesigns: readonly DesignWire[] = [];
  let sizeFilterKey = "all";
  let scopeFilter: "all" | "mine" = "all";
  let dockChangeCb: (() => void) | null = null;
  let designManageCb:
    | ((action: PrefabDesignManageAction, design: DesignWire) => void)
    | null = null;
  let creatorProfileCb:
    | ((wallet: string, kind: "self" | "other") => void)
    | null = null;
  let thumbApply: ((entries: { id: string; img: HTMLImageElement }[]) => void) | null =
    null;

  function bindCreatorIdenticon(
    btn: HTMLButtonElement,
    img: HTMLImageElement,
    creatorWallet: string
  ): void {
    const w = creatorWallet.trim();
    if (!w) {
      btn.hidden = true;
      return;
    }
    btn.hidden = false;
    btn.title = walletDisplayName(w);
    img.alt = btn.title;
    img.dataset.address = w;
    void (async (): Promise<void> => {
      try {
        const { identiconDataUrl } = await import("../game/identiconTexture.js");
        const url = await identiconDataUrl(w);
        if (img.dataset.address !== w) return;
        img.src = url;
      } catch {
        if (img.dataset.address === w) btn.hidden = true;
      }
    })();
  }

  const overlay = document.createElement("div");
  overlay.className = "signpost-overlay prefab-picker-overlay prefab-lib";
  overlay.hidden = true;
  overlay.setAttribute("role", "presentation");

  const dialog = document.createElement("div");
  dialog.className = "prefab-picker-overlay__dialog prefab-lib__card";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "prefab-picker-title");

  dialog.innerHTML = `
    <div class="prefab-lib__head">
      <span class="prefab-lib__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>
      </span>
      <div class="prefab-lib__heading">
        <span class="prefab-lib__title" id="prefab-picker-title">Prefab library</span>
        <span class="prefab-lib__subtitle">Pick which prefabs appear in your build bar.</span>
      </div>
      <button type="button" class="prefab-lib__close" data-prefab-picker-close aria-label="Close">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
    <div class="prefab-picker-overlay__toolbar prefab-lib__toolbar" data-prefab-picker-toolbar hidden>
      <div class="prefab-lib__seg" role="group" aria-label="Show prefabs">
        <button type="button" class="prefab-picker-scope__btn prefab-lib__chip prefab-picker-scope__btn--active" data-prefab-scope-all>All</button>
        <button type="button" class="prefab-picker-scope__btn prefab-lib__chip" data-prefab-scope-mine>Mine</button>
      </div>
      <div class="prefab-lib__sizes" role="group" aria-label="Filter by footprint size" data-prefab-picker-size-chips></div>
      <select
        id="prefab-picker-size-filter"
        class="prefab-picker-overlay__filter-select"
        data-prefab-picker-size-filter
        aria-hidden="true"
        tabindex="-1"
        hidden
      >
        <option value="all">All</option>
      </select>
    </div>
    <p class="prefab-picker-overlay__empty prefab-lib__empty" data-prefab-picker-empty hidden>No placeable prefabs yet.</p>
    <div class="prefab-picker-overlay__grid prefab-lib__grid" data-prefab-picker-grid></div>
    <div class="prefab-lib__foot">
      <span class="prefab-lib__count" data-prefab-picker-count></span>
      <span class="prefab-lib__hint">Right-click your own prefabs to manage them</span>
      <button type="button" class="prefab-lib__done" data-prefab-picker-done>Done</button>
    </div>
  `;


  overlay.appendChild(dialog);

  const cardCtx: WorldContextMenu = createWorldContextMenu({ parent: overlay });

  const doneBtn = dialog.querySelector(
    "[data-prefab-picker-done]"
  ) as HTMLButtonElement;
  const gridEl = dialog.querySelector(
    "[data-prefab-picker-grid]"
  ) as HTMLDivElement;
  const emptyEl = dialog.querySelector(
    "[data-prefab-picker-empty]"
  ) as HTMLParagraphElement;
  const toolbarEl = dialog.querySelector(
    "[data-prefab-picker-toolbar]"
  ) as HTMLDivElement;
  const sizeFilterEl = dialog.querySelector(
    "[data-prefab-picker-size-filter]"
  ) as HTMLSelectElement;
  const scopeAllBtn = dialog.querySelector(
    "[data-prefab-scope-all]"
  ) as HTMLButtonElement;
  const scopeMineBtn = dialog.querySelector(
    "[data-prefab-scope-mine]"
  ) as HTMLButtonElement;
  const sizeChipsEl = dialog.querySelector(
    "[data-prefab-picker-size-chips]"
  ) as HTMLDivElement;
  const countEl = dialog.querySelector(
    "[data-prefab-picker-count]"
  ) as HTMLSpanElement;
  dialog
    .querySelector("[data-prefab-picker-close]")
    ?.addEventListener("click", (e) => {
      e.preventDefault();
      persistAndClose();
    });

  function syncCount(): void {
    const n = workingIds.size;
    countEl.textContent =
      catalogDesigns.length === 0 ? "" : `${n} in build bar`;
  }

  /** Size filter as chips (the hidden <select> stays the state holder). */
  function renderSizeChips(): void {
    sizeChipsEl.replaceChildren();
    const opts = Array.from(sizeFilterEl.options);
    sizeChipsEl.hidden = opts.length <= 2;
    for (const o of opts) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "prefab-lib__chip";
      const on = o.value === sizeFilterKey;
      chip.classList.toggle("prefab-lib__chip--on", on);
      chip.setAttribute("aria-pressed", on ? "true" : "false");
      chip.textContent = o.value === "all" ? "Any size" : o.textContent ?? o.value;
      chip.addEventListener("click", (e) => {
        e.preventDefault();
        sizeFilterEl.value = o.value;
        sizeFilterEl.dispatchEvent(new Event("change"));
        renderSizeChips();
      });
      sizeChipsEl.appendChild(chip);
    }
  }

  function syncScopeButtons(): void {
    scopeAllBtn.classList.toggle(
      "prefab-picker-scope__btn--active",
      scopeFilter === "all"
    );
    scopeMineBtn.classList.toggle(
      "prefab-picker-scope__btn--active",
      scopeFilter === "mine"
    );
    scopeAllBtn.setAttribute("aria-pressed", scopeFilter === "all" ? "true" : "false");
    scopeMineBtn.setAttribute("aria-pressed", scopeFilter === "mine" ? "true" : "false");
  }

  function designsForScope(): DesignWire[] {
    if (scopeFilter === "mine") {
      return catalogDesigns.filter((d) => isOwnDesign(d, wallet));
    }
    return [...catalogDesigns];
  }

  function syncSizeFilterOptions(designs: readonly DesignWire[]): void {
    const options = footprintSizeFilterOptions(designs);
    sizeFilterEl.replaceChildren();
    const allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "All";
    sizeFilterEl.appendChild(allOpt);
    for (const opt of options) {
      const el = document.createElement("option");
      el.value = opt.key;
      el.textContent = opt.label;
      sizeFilterEl.appendChild(el);
    }
    toolbarEl.hidden = designs.length === 0;
    const validKeys = new Set(options.map((o) => o.key));
    if (sizeFilterKey !== "all" && !validKeys.has(sizeFilterKey)) {
      sizeFilterKey = "all";
    }
    sizeFilterEl.value = sizeFilterKey;
    renderSizeChips();
    sizeFilterEl.value = sizeFilterKey;
  }

  function designsForCurrentFilter(): DesignWire[] {
    const scoped = designsForScope();
    if (sizeFilterKey === "all") return scoped;
    return scoped.filter(
      (d) =>
        footprintFilterKey(
          Math.max(1, Math.floor(d.footprintW)),
          Math.max(1, Math.floor(d.footprintD))
        ) === sizeFilterKey
    );
  }

  function refreshGrid(): void {
    const scoped = designsForScope();
    const filtered = designsForCurrentFilter();
    if (catalogDesigns.length === 0) {
      emptyEl.textContent =
        "No placeable prefabs yet. Use + in the Prefabs bar to capture one from blocks in your room.";
      emptyEl.hidden = false;
    } else if (scopeFilter === "mine" && scoped.length === 0) {
      emptyEl.textContent = "You have not published any prefabs yet.";
      emptyEl.hidden = false;
    } else if (filtered.length === 0) {
      const opt = footprintSizeFilterOptions(scoped).find(
        (o) => o.key === sizeFilterKey
      );
      emptyEl.textContent = opt
        ? `No prefabs with footprint ${opt.label}.`
        : "No prefabs in this filter.";
      emptyEl.hidden = false;
    } else {
      emptyEl.hidden = true;
    }
    renderGrid(filtered);
    syncCount();
  }

  function persistAndClose(): void {
    cardCtx.close();
    if (wallet.trim()) {
      savePrefabDockIds(wallet, [...workingIds]);
    }
    overlay.hidden = true;
    thumbApply = null;
    dockChangeCb?.();
  }

  function syncCardSelected(card: HTMLElement, selected: boolean): void {
    card.classList.toggle("prefab-picker-card--selected", selected);
    card.setAttribute("aria-pressed", selected ? "true" : "false");
    const check = card.querySelector(".prefab-picker-card__check");
    if (check) check.hidden = !selected;
  }

  function renderGrid(designs: readonly DesignWire[]): void {
    gridEl.replaceChildren();
    const thumbRows: { id: string; img: HTMLImageElement }[] = [];

    for (const d of designs) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "prefab-picker-card";
      card.dataset.designId = d.id;
      const selected = workingIds.has(d.id);
      if (selected) card.classList.add("prefab-picker-card--selected");
      card.setAttribute("aria-pressed", selected ? "true" : "false");
      card.setAttribute("aria-label", `${d.name}, ${d.visibility}`);

      const check = document.createElement("span");
      check.className = "prefab-picker-card__check";
      check.setAttribute("aria-hidden", "true");
      check.innerHTML =
        '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
      check.hidden = !selected;
      card.appendChild(check);

      const wrap = document.createElement("span");
      wrap.className = "prefab-picker-card__preview";
      const img = document.createElement("img");
      img.className = "prefab-picker-card__thumb";
      img.width = 128;
      img.height = 128;
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      wrap.appendChild(img);
      card.appendChild(wrap);

      const meta = document.createElement("div");
      meta.className = "prefab-picker-card__meta";
      const metaText = document.createElement("div");
      metaText.className = "prefab-picker-card__meta-text";
      const nameEl = document.createElement("span");
      nameEl.className = "prefab-picker-card__name";
      nameEl.textContent = d.name;
      const visEl = document.createElement("span");
      visEl.className = `prefab-picker-card__vis prefab-picker-card__vis--${d.visibility}`;
      visEl.textContent = designVisibilityLabel(d.visibility);
      metaText.append(nameEl, visEl);
      const creatorBtn = document.createElement("button");
      creatorBtn.type = "button";
      creatorBtn.className = "prefab-picker-card__creator";
      creatorBtn.setAttribute(
        "aria-label",
        `View profile of ${walletDisplayName(d.creatorWallet)}`
      );
      const creatorImg = document.createElement("img");
      creatorImg.className = "prefab-picker-card__creator-img";
      creatorImg.width = 22;
      creatorImg.height = 22;
      creatorImg.decoding = "async";
      creatorImg.draggable = false;
      creatorBtn.appendChild(creatorImg);
      bindCreatorIdenticon(creatorBtn, creatorImg, d.creatorWallet);
      creatorBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const w = d.creatorWallet.trim();
        if (!w || !creatorProfileCb) return;
        creatorProfileCb(
          w,
          isOwnDesign(d, wallet) ? "self" : "other"
        );
      });
      meta.append(metaText, creatorBtn);
      card.appendChild(meta);

      card.addEventListener("click", (e) => {
        e.preventDefault();
        if (workingIds.has(d.id)) {
          workingIds.delete(d.id);
        } else {
          workingIds.add(d.id);
        }
        syncCardSelected(card, workingIds.has(d.id));
        syncCount();
      });

      if (isOwnDesign(d, wallet)) {
        card.classList.add("prefab-picker-card--own");
        card.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const vis = d.visibility === "public" ? "public" : "private";
          cardCtx.open({
            kind: "items",
            clientX: e.clientX,
            clientY: e.clientY,
            ariaLabel: `Prefab: ${d.name}`,
            items: [
              {
                id: "visibility",
                label: vis === "public" ? "Make private" : "Make public",
                onSelect: () => designManageCb?.("toggleVisibility", d),
              },
              {
                id: "delete",
                label: "Delete prefab",
                destructive: true,
                onSelect: () => designManageCb?.("delete", d),
              },
            ],
          });
        });
      }

      gridEl.appendChild(card);
      thumbRows.push({ id: d.id, img });
    }

    thumbApply?.(thumbRows);
  }

  function openWorkingSet(designs: readonly DesignWire[]): void {
    const saved = loadPrefabDockIds(wallet);
    if (saved === null) {
      workingIds = new Set(designs.map((d) => d.id));
    } else {
      const valid = new Set(designs.map((d) => d.id));
      workingIds = new Set(saved.filter((id) => valid.has(id)));
    }
  }

  scopeAllBtn.addEventListener("click", (e) => {
    e.preventDefault();
    if (scopeFilter === "all") return;
    scopeFilter = "all";
    syncScopeButtons();
    refreshGrid();
  });

  scopeMineBtn.addEventListener("click", (e) => {
    e.preventDefault();
    if (scopeFilter === "mine") return;
    scopeFilter = "mine";
    syncScopeButtons();
    refreshGrid();
  });

  sizeFilterEl.addEventListener("change", () => {
    sizeFilterKey = sizeFilterEl.value;
    refreshGrid();
  });

  doneBtn.addEventListener("click", (e) => {
    e.preventDefault();
    persistAndClose();
  });

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) persistAndClose();
  });

  dialog.addEventListener("click", (e) => e.stopPropagation());

  window.addEventListener(
    "keydown",
    (e) => {
      if (overlay.hidden || e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      persistAndClose();
    },
    true
  );

  return {
    root: overlay,
    setWallet(address: string) {
      wallet = address.replace(/\s+/g, "").trim();
    },
    getWallet: () => wallet,
    open(opts) {
      thumbApply = opts.applyThumb ?? null;
      catalogDesigns = opts.designs;
      sizeFilterKey = "all";
      scopeFilter = "all";
      syncScopeButtons();
      openWorkingSet(opts.designs);
      syncSizeFilterOptions(opts.designs);
      refreshGrid();
      overlay.hidden = false;
      doneBtn.focus();
    },
    refreshCatalog(designs) {
      if (overlay.hidden) return;
      catalogDesigns = designs;
      const valid = new Set(designs.map((d) => d.id));
      for (const id of workingIds) {
        if (!valid.has(id)) workingIds.delete(id);
      }
      syncSizeFilterOptions(designsForScope());
      refreshGrid();
    },
    close() {
      cardCtx.close();
      overlay.hidden = true;
      thumbApply = null;
      catalogDesigns = [];
    },
    isOpen: () => !overlay.hidden,
    getDockDesigns(all) {
      return getPrefabDockDesigns(all, wallet);
    },
    onDockSelectionChange(cb) {
      dockChangeCb = cb;
    },
    onDesignManage(cb) {
      designManageCb = cb;
    },
    onCreatorProfileOpen(cb) {
      creatorProfileCb = cb;
    },
  };
}
