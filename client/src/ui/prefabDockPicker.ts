/**
 * Prefab library: pick which placeable designs appear in the build dock strip.
 * Selection is persisted per wallet in localStorage.
 */
import { normalizeWalletKey } from "../game/grid.js";
import type { DesignWire } from "../net/ws.js";
import { walletDisplayName } from "../walletDisplayName.js";
import {
  createWorldContextMenu,
  type WorldContextMenu,
} from "./worldContextMenu.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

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

export function createPrefabDockPickerUi(parent: HTMLElement): PrefabDockPickerUi {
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

  const w = gameWindow({ parent, id: "prefabs", className: "prefab-lib", onClose: persistAndClose });
  w.head.title.textContent = "Prefab library";
  const cardCtx: WorldContextMenu = createWorldContextMenu({ parent: w.root });

  const toolbarEl = document.createElement("div");
  toolbarEl.className = "gw__tabs prefab-lib__toolbar";
  const scopeBtn = (scope: "all" | "mine", label: string): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gw__tab";
    b.textContent = label;
    b.addEventListener("click", () => {
      if (scopeFilter === scope) return;
      scopeFilter = scope;
      syncScopeButtons();
      refreshGrid();
    });
    return b;
  };
  const scopeAllBtn = scopeBtn("all", "All");
  const scopeMineBtn = scopeBtn("mine", "Mine");
  const sizeFilterEl = document.createElement("select");
  sizeFilterEl.className = "gw__input prefab-lib__size";
  sizeFilterEl.setAttribute("aria-label", "Size on the floor");
  sizeFilterEl.addEventListener("change", () => {
    sizeFilterKey = sizeFilterEl.value;
    refreshGrid();
  });
  toolbarEl.append(scopeAllBtn, scopeMineBtn, sizeFilterEl);
  w.head.root.after(toolbarEl);

  const emptyEl = document.createElement("p");
  emptyEl.className = "gw__text";
  const gridEl = document.createElement("div");
  gridEl.className = "prefab-lib__grid";
  w.body.append(emptyEl, gridEl);
  const countEl = document.createElement("span");
  countEl.className = "prefab-lib__count";
  w.foot.append(countEl);

  function syncCount(): void {
    countEl.textContent = catalogDesigns.length ? `${workingIds.size} in build bar` : "";
    countEl.hidden = !catalogDesigns.length;
  }

  function syncScopeButtons(): void {
    scopeAllBtn.setAttribute("aria-selected", String(scopeFilter === "all"));
    scopeMineBtn.setAttribute("aria-selected", String(scopeFilter === "mine"));
  }

  function designsForScope(): DesignWire[] {
    if (scopeFilter === "mine") {
      return catalogDesigns.filter((d) => isOwnDesign(d, wallet));
    }
    return [...catalogDesigns];
  }

  function syncSizeFilterOptions(designs: readonly DesignWire[]): void {
    const options = footprintSizeFilterOptions(designs);
    if (!options.some((o) => o.key === sizeFilterKey)) sizeFilterKey = "all";
    sizeFilterEl.replaceChildren(new Option("Any size", "all"), ...options.map((o) => new Option(o.label, o.key)));
    sizeFilterEl.value = sizeFilterKey;
    sizeFilterEl.hidden = options.length < 2;
    toolbarEl.hidden = designs.length === 0;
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
        "No prefabs yet. Press + under Prefabs in the build bar to make one from blocks in your room.";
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
    if (w.root.hidden) return;
    cardCtx.close();
    windowClosed("prefabs");
    if (wallet.trim()) {
      savePrefabDockIds(wallet, [...workingIds]);
    }
    w.root.hidden = true;
    thumbApply = null;
    dockChangeCb?.();
  }

  function manage(d: DesignWire, clientX: number, clientY: number): void {
    cardCtx.open({
      kind: "items",
      clientX,
      clientY,
      ariaLabel: `Prefab: ${d.name}`,
      items: [
        {
          id: "visibility",
          label: d.visibility === "public" ? "Make private" : "Make public",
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
  }

  function renderGrid(designs: readonly DesignWire[]): void {
    gridEl.replaceChildren();
    gridEl.hidden = !designs.length;
    const thumbRows: { id: string; img: HTMLImageElement }[] = [];

    for (const d of designs) {
      const card = document.createElement("div");
      card.className = "prefab-picker-card";
      card.dataset.designId = d.id;
      const pick = document.createElement("button");
      pick.type = "button";
      pick.className = "prefab-picker-card__pick";
      pick.setAttribute("aria-label", `${d.name}, ${d.visibility}`);
      const sync = (): void => pick.setAttribute("aria-pressed", String(workingIds.has(d.id)));
      sync();
      pick.addEventListener("click", () => {
        if (!workingIds.delete(d.id)) workingIds.add(d.id);
        sync();
        syncCount();
      });

      const check = document.createElement("span");
      check.className = "prefab-picker-card__check";
      check.setAttribute("aria-hidden", "true");
      check.innerHTML =
        '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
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
      const nameEl = document.createElement("span");
      nameEl.className = "prefab-picker-card__name";
      nameEl.textContent = d.name;
      const visEl = document.createElement("span");
      visEl.className = `prefab-picker-card__vis prefab-picker-card__vis--${d.visibility}`;
      visEl.textContent = designVisibilityLabel(d.visibility);
      pick.append(check, wrap, nameEl, visEl);

      const creatorBtn = document.createElement("button");
      creatorBtn.type = "button";
      creatorBtn.className = "prefab-picker-card__creator";
      creatorBtn.setAttribute(
        "aria-label",
        `View profile of ${walletDisplayName(d.creatorWallet)}`
      );
      const creatorImg = document.createElement("img");
      creatorImg.width = 24;
      creatorImg.height = 24;
      creatorImg.decoding = "async";
      creatorImg.draggable = false;
      creatorBtn.appendChild(creatorImg);
      bindCreatorIdenticon(creatorBtn, creatorImg, d.creatorWallet);
      creatorBtn.addEventListener("click", () => {
        const w = d.creatorWallet.trim();
        if (!w || !creatorProfileCb) return;
        creatorProfileCb(
          w,
          isOwnDesign(d, wallet) ? "self" : "other"
        );
      });
      card.append(pick, creatorBtn);

      if (isOwnDesign(d, wallet)) {
        const more = document.createElement("button");
        more.type = "button";
        more.className = "prefab-picker-card__more";
        more.setAttribute("aria-label", `Manage ${d.name}`);
        more.textContent = "⋯";
        more.addEventListener("click", (e) => {
          e.stopPropagation();
          const at = more.getBoundingClientRect();
          manage(d, at.left, at.bottom + 4);
        });
        card.append(more);
        card.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          e.stopPropagation();
          manage(d, e.clientX, e.clientY);
        });
      }

      gridEl.appendChild(card);
      thumbRows.push({ id: d.id, img });
    }

    thumbApply?.(thumbRows);
  }

  function openWorkingSet(designs: readonly DesignWire[]): void {
    const saved = loadPrefabDockIds(wallet);
    const valid = new Set(designs.map((d) => d.id));
    workingIds = saved === null ? valid : new Set(saved.filter((id) => valid.has(id)));
  }

  return {
    setWallet(address: string) {
      wallet = address.replace(/\s+/g, "").trim();
    },
    getWallet: () => wallet,
    open(opts) {
      windowOpened("prefabs", persistAndClose);
      thumbApply = opts.applyThumb ?? null;
      catalogDesigns = opts.designs;
      sizeFilterKey = "all";
      scopeFilter = "all";
      syncScopeButtons();
      openWorkingSet(opts.designs);
      syncSizeFilterOptions(opts.designs);
      refreshGrid();
      w.pages.first();
      w.root.hidden = false;
    },
    refreshCatalog(designs) {
      if (w.root.hidden) return;
      catalogDesigns = designs;
      const valid = new Set(designs.map((d) => d.id));
      for (const id of workingIds) {
        if (!valid.has(id)) workingIds.delete(id);
      }
      syncSizeFilterOptions(designsForScope());
      refreshGrid();
    },
    close: persistAndClose,
    isOpen: () => !w.root.hidden,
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
