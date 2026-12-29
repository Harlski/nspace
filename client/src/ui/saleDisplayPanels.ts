/**
 * Sale Display admin bind modal + player try/buy panel.
 * Binder source: GET /api/cosmetics/shop (Published, shop-listable).
 */
import {
  fetchPublishedShop,
  fetchWardrobe,
  updateLoadoutSlot,
  type ShopEntry,
  type WardrobeResponse,
} from "../cosmetics/api.js";
import { runCosmeticUnlockCheckout } from "../cosmetics/unlockCheckout.js";
import type { SaleDisplayWire } from "../cosmetics/saleDisplayTypes.js";
import { isShopPubliclyOpen } from "../cosmetics/shopAccess.js";
import {
  PASSIVE_SLOTS,
  loadoutSkuKey,
  type PassiveSlotId,
} from "../cosmetics/presetSwatch.js";
import { loadCachedSession } from "../auth/session.js";
import { notes } from "./notes.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

function nimPriceLabel(priceLuna: string): string {
  const luna = Number(priceLuna);
  if (!Number.isFinite(luna) || luna <= 0) return "Free";
  const nim = luna / 100_000;
  if (Number.isInteger(nim)) return `${nim} NIM`;
  return `${nim.toFixed(2)} NIM`;
}

function isPassiveSlot(slot: string | undefined): slot is PassiveSlotId {
  return (
    slot === "aura" ||
    slot === "nameplate" ||
    slot === "chatBubble" ||
    slot === "trail"
  );
}

/** Self loadout presets with one Slot overridden by the item being bought. */
export function purchasePreviewPresets(
  wardrobe: WardrobeResponse,
  purchase: { slot: string; presetId: string }
): Partial<Record<PassiveSlotId, string | null>> {
  const bySku = new Map(wardrobe.shop.map((s) => [s.cosmeticSku, s]));
  const out: Partial<Record<PassiveSlotId, string | null>> = {};
  for (const slot of PASSIVE_SLOTS) {
    const sku = wardrobe.loadout[loadoutSkuKey(slot)];
    out[slot] = sku ? bySku.get(sku)?.presetId ?? null : null;
  }
  if (isPassiveSlot(purchase.slot) && purchase.presetId) {
    out[purchase.slot] = purchase.presetId;
  }
  return out;
}

export type SaleDisplayEditHandlers = {
  onBind: (id: string, cosmeticSku: string) => void;
  onClear: (id: string) => void;
  onDelete: (id: string) => void;
  onBeginMove: (id: string, x: number, z: number) => void;
  onSetWalk?: (
    id: string,
    walk: { enabled: boolean; tiles: { x: number; z: number }[] }
  ) => void;
  onBeginSetPath?: (
    id: string,
    draft: {
      enabled: boolean;
      tiles: { x: number; z: number }[];
      x: number;
      z: number;
    }
  ) => void;
};

export type SaleDisplayBuyHandlers = {
  onPreview: (slot: string, presetId: string) => void;
  onPreviewCanvas?: (canvas: HTMLCanvasElement | null, wallet: string) => void;
  onPreviewCosmeticsChange?: (
    presets: Partial<Record<PassiveSlotId, string | null>>
  ) => void;
  onEquipped?: () => void;
};

export type SaleDisplayPathPickBarHandlers = {
  onConfirm: () => void;
  onCancel: () => void;
};

export function createSaleDisplayPanels(host: HTMLElement): {
  promptEdit: (wire: SaleDisplayWire, handlers: SaleDisplayEditHandlers) => void;
  promptBuy: (wire: SaleDisplayWire, handlers: SaleDisplayBuyHandlers) => void;
  showPathPickBar: (
    opts: { tileCount: number; handlers: SaleDisplayPathPickBarHandlers }
  ) => void;
  updatePathPickBar: (tileCount: number) => void;
  hidePathPickBar: () => void;
  closeAll: () => void;
  destroy: () => void;
} {
  const edit = gameWindow({ parent: host, id: "sale-edit", className: "sale-window", onClose: closeEdit });
  edit.head.title.textContent = "Sale Display";
  edit.body.innerHTML = `
    <p class="gw__text" id="sale-display-edit-hint"></p>
    <div class="sale-window__row">
      <button type="button" class="gw__btn" data-act="move">Move</button>
      <button type="button" class="gw__btn" data-act="clear">Clear</button>
      <button type="button" class="gw__btn gw__btn--danger" data-act="delete">Remove</button>
    </div>
    <div class="sale-window__walk" id="sale-display-edit-walk" hidden>
      <label class="sale-window__check">
        <input type="checkbox" id="sale-display-edit-walk-enabled" />
        <span>Mannequin walks</span>
      </label>
      <p class="gw__text" id="sale-display-edit-walk-meta"></p>
      <div class="sale-window__row">
        <button type="button" class="gw__btn" data-act="set-path">Set path</button>
        <button type="button" class="gw__btn" data-act="clear-path">Clear path</button>
        <button type="button" class="gw__btn" data-act="save-walk">Save walk</button>
      </div>
    </div>
    <p class="gw__note" id="sale-display-edit-status" role="status" hidden></p>
    <h3 class="gw__heading" data-page-heading>Published Catalog Entry</h3>
    <div class="sale-window__list" id="sale-display-edit-sku" role="radiogroup" aria-label="Published Catalog Entry"></div>
  `;
  const bindBtn = document.createElement("button");
  bindBtn.type = "button";
  bindBtn.className = "gw__btn gw__btn--primary";
  bindBtn.dataset.act = "bind";
  bindBtn.textContent = "Bind";
  edit.foot.append(bindBtn);

  const buy = gameWindow({ parent: host, id: "sale-buy", className: "sale-window", onClose: closeBuy });
  buy.body.innerHTML = `
    <p class="gw__text" id="sale-display-buy-meta"></p>
    <div class="sale-window__preview" id="sale-display-buy-preview" hidden>
      <div class="wardrobe-doll wardrobe-doll--mini sale-window__doll"></div>
    </div>
    <p class="gw__note" id="sale-display-buy-status" role="status" hidden></p>
  `;
  const buyActions = document.createElement("div");
  buyActions.className = "sale-window__actions";
  buy.foot.append(buyActions);

  const pathBar = document.createElement("div");
  pathBar.className = "sale-display-path-bar";
  pathBar.hidden = true;
  pathBar.innerHTML = `
    <div class="sale-display-path-bar__inner" role="region" aria-label="Mannequin walk path">
      <p class="sale-display-path-bar__title">Sale Display walk path</p>
      <p class="sale-display-path-bar__meta" id="sale-display-path-bar-meta"></p>
      <div class="sale-display-path-bar__actions">
        <button type="button" class="gw__btn" data-path-act="cancel">Cancel</button>
        <button type="button" class="gw__btn gw__btn--primary" data-path-act="confirm">Confirm path</button>
      </div>
    </div>
  `;
  notes(host).append(pathBar);

  const pathBarMeta = pathBar.querySelector(
    "#sale-display-path-bar-meta"
  ) as HTMLElement;
  let pathBarHandlers: SaleDisplayPathPickBarHandlers | null = null;

  function setPathBarMeta(tileCount: number): void {
    pathBarMeta.textContent =
      tileCount === 0
        ? "Click tiles to add. Click a selected tile to undo from there. Needs ≥2 tiles to walk."
        : tileCount === 1
          ? "1 tile selected — add another, or Cancel. Needs ≥2 to walk."
          : `${tileCount} tiles selected — Confirm to save, or Cancel to discard.`;
  }

  function hidePathPickBar(): void {
    pathBar.hidden = true;
    pathBarHandlers = null;
  }

  function updatePathPickBar(tileCount: number): void {
    if (pathBar.hidden) return;
    setPathBarMeta(tileCount);
  }

  function showPathPickBar(opts: {
    tileCount: number;
    handlers: SaleDisplayPathPickBarHandlers;
  }): void {
    pathBarHandlers = opts.handlers;
    setPathBarMeta(opts.tileCount);
    pathBar.hidden = false;
  }

  pathBar.querySelectorAll("[data-path-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const act = (btn as HTMLElement).dataset.pathAct;
      if (act === "confirm") pathBarHandlers?.onConfirm();
      if (act === "cancel") pathBarHandlers?.onCancel();
    });
  });

  const skuList = edit.body.querySelector("#sale-display-edit-sku") as HTMLElement;
  let pickedSku = "";
  const editHint = edit.body.querySelector(
    "#sale-display-edit-hint"
  ) as HTMLElement;
  const editStatus = edit.body.querySelector(
    "#sale-display-edit-status"
  ) as HTMLElement;
  const walkSection = edit.body.querySelector(
    "#sale-display-edit-walk"
  ) as HTMLElement;
  const walkEnabledInput = edit.body.querySelector(
    "#sale-display-edit-walk-enabled"
  ) as HTMLInputElement;
  const walkMeta = edit.body.querySelector(
    "#sale-display-edit-walk-meta"
  ) as HTMLElement;
  const buyMeta = buy.body.querySelector(
    "#sale-display-buy-meta"
  ) as HTMLElement;
  const buyPreviewHost = buy.body.querySelector(
    "#sale-display-buy-preview"
  ) as HTMLElement;
  const buyStatus = buy.body.querySelector(
    "#sale-display-buy-status"
  ) as HTMLElement;
  let editHandlers: SaleDisplayEditHandlers | null = null;
  let editWire: SaleDisplayWire | null = null;
  let shopEntries: ShopEntry[] = [];
  let buyHandlers: SaleDisplayBuyHandlers | null = null;
  let buyPreviewBound = false;
  let editWalkTiles: { x: number; z: number }[] = [];

  /** Live canvas only — dispose recycles WebGL surfaces after forceContextLoss. */
  function buyPreviewCanvasEl(): HTMLCanvasElement {
    let canvas = buyPreviewHost.querySelector("canvas");
    if (canvas instanceof HTMLCanvasElement) return canvas;
    const doll = buyPreviewHost.querySelector(".sale-window__doll");
    canvas = document.createElement("canvas");
    canvas.className = "wardrobe-doll__canvas";
    canvas.width = 112;
    canvas.height = 112;
    canvas.setAttribute(
      "aria-label",
      "You with this cosmetic — click to cycle background"
    );
    (doll ?? buyPreviewHost).appendChild(canvas);
    return canvas;
  }

  function refreshWalkMeta(): void {
    const n = editWalkTiles.length;
    walkMeta.textContent =
      n === 0
        ? "No path set. Need at least 2 tiles to walk."
        : n === 1
          ? "1 tile selected — add one more for walking."
          : `${n} path tiles (walk when enabled).`;
  }

  function setEditStatus(text: string | null): void {
    if (!text) {
      editStatus.hidden = true;
      editStatus.textContent = "";
      return;
    }
    editStatus.hidden = false;
    editStatus.textContent = text;
  }

  function setBuyStatus(text: string | null, error = false): void {
    if (!text) {
      buyStatus.hidden = true;
      buyStatus.textContent = "";
      buyStatus.classList.remove("gw__note--error");
      return;
    }
    buyStatus.hidden = false;
    buyStatus.textContent = text;
    buyStatus.classList.toggle("gw__note--error", error);
  }

  function closeEdit(): void {
    if (edit.root.hidden) return;
    windowClosed("sale-display");
    edit.root.hidden = true;
    editHandlers = null;
    editWire = null;
  }

  function releaseBuyPreview(): void {
    if (!buyPreviewBound) return;
    const wallet = loadCachedSession()?.address ?? "";
    buyHandlers?.onPreviewCanvas?.(null, wallet);
    buyPreviewBound = false;
    buyPreviewHost.hidden = true;
  }

  function closeBuy(): void {
    if (buy.root.hidden) return;
    releaseBuyPreview();
    windowClosed("sale-display");
    buy.root.hidden = true;
    buyActions.replaceChildren();
    buyHandlers = null;
  }

  async function bindBuyPreview(
    handlers: SaleDisplayBuyHandlers,
    entry: ShopEntry
  ): Promise<void> {
    if (!isPassiveSlot(entry.slot) || !entry.presetId) {
      releaseBuyPreview();
      return;
    }
    const session = loadCachedSession();
    if (!session?.token || !session.address) {
      releaseBuyPreview();
      return;
    }
    try {
      const wardrobe = await fetchWardrobe();
      const presets = purchasePreviewPresets(wardrobe, {
        slot: entry.slot,
        presetId: entry.presetId,
      });
      buyPreviewHost.hidden = false;
      if (!buyPreviewBound) {
        const canvas = buyPreviewCanvasEl();
        handlers.onPreviewCanvas?.(canvas, session.address);
        buyPreviewBound = true;
      }
      handlers.onPreviewCosmeticsChange?.(presets);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          handlers.onPreviewCosmeticsChange?.(presets);
        });
      });
    } catch {
      releaseBuyPreview();
    }
  }

  async function populateShopList(selectedSku: string | null): Promise<void> {
    skuList.replaceChildren();
    pickedSku = selectedSku ?? "";
    setEditStatus("Loading catalog…");
    try {
      shopEntries = await fetchPublishedShop();
      shopEntries.sort((a, b) =>
        a.displayName.localeCompare(b.displayName, undefined, {
          sensitivity: "base",
        })
      );
      if (!shopEntries.length) skuList.textContent = "No Published shop entries";
      for (const e of shopEntries) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "sale-window__entry";
        row.setAttribute("role", "radio");
        row.textContent = `${e.displayName} (${e.slot}) · ${nimPriceLabel(e.priceLuna)}`;
        row.setAttribute("aria-checked", String(e.cosmeticSku === pickedSku));
        row.addEventListener("click", () => {
          pickedSku = e.cosmeticSku;
          for (const other of skuList.children) other.setAttribute("aria-checked", String(other === row));
          bindBtn.disabled = false;
        });
        skuList.appendChild(row);
      }
      bindBtn.disabled = !pickedSku;
      setEditStatus(null);
    } catch (err) {
      setEditStatus(`Failed to load shop: ${String(err)}`);
    }
  }

  edit.panel.querySelectorAll("[data-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const act = (btn as HTMLElement).dataset.act;
      if (!editWire || !editHandlers) return;
      if (act === "bind") {
        const sku = pickedSku.trim();
        if (!sku) {
          setEditStatus("Pick a Published Catalog Entry first.");
          return;
        }
        editHandlers.onBind(editWire.id, sku);
        closeEdit();
        return;
      }
      if (act === "clear") {
        editHandlers.onClear(editWire.id);
        closeEdit();
        return;
      }
      if (act === "move") {
        editHandlers.onBeginMove(editWire.id, editWire.x, editWire.z);
        closeEdit();
        return;
      }
      if (act === "delete") {
        editHandlers.onDelete(editWire.id);
        closeEdit();
        return;
      }
      if (act === "set-path") {
        editHandlers.onBeginSetPath?.(editWire.id, {
          enabled: walkEnabledInput.checked,
          tiles: editWalkTiles.map((t) => ({ x: t.x, z: t.z })),
          x: editWire.x,
          z: editWire.z,
        });
        closeEdit();
        return;
      }
      if (act === "clear-path") {
        editWalkTiles = [];
        refreshWalkMeta();
        return;
      }
      if (act === "save-walk") {
        editHandlers.onSetWalk?.(editWire.id, {
          enabled: walkEnabledInput.checked,
          tiles: editWalkTiles,
        });
        setEditStatus(
          walkEnabledInput.checked && editWalkTiles.length < 2
            ? "Saved — walking needs ≥2 tiles (stays put until then)."
            : "Walk settings saved."
        );
      }
    });
  });

  function promptEdit(
    wire: SaleDisplayWire,
    handlers: SaleDisplayEditHandlers
  ): void {
    closeBuy();
    windowOpened("sale-display", closeEdit);
    editWire = wire;
    editHandlers = handlers;
    editWalkTiles = (wire.walkTiles ?? []).map((t) => ({ x: t.x, z: t.z }));
    walkEnabledInput.checked = wire.walkEnabled === true;
    const showWalk =
      wire.kind === "mannequin" ||
      (Boolean(wire.cosmeticSku) && !wire.bindInactive && wire.kind !== "floor");
    walkSection.hidden = !showWalk;
    refreshWalkMeta();
    const bound = wire.cosmeticSku
      ? wire.bindInactive
        ? `Bound SKU inactive for players: ${wire.cosmeticSku}`
        : `Currently bound: ${wire.label ?? wire.cosmeticSku}`
      : "Unbound — players cannot see this fixture.";
    editHint.textContent = bound;
    edit.root.hidden = false;
    edit.pages.first();
    void populateShopList(wire.cosmeticSku);
  }

  async function promptBuy(
    wire: SaleDisplayWire,
    handlers: SaleDisplayBuyHandlers
  ): Promise<void> {
    closeEdit();
    windowOpened("sale-display", closeBuy);
    releaseBuyPreview();
    buy.root.hidden = false;
    buyHandlers = handlers;
    buyActions.replaceChildren();
    setBuyStatus(null);
    buy.head.title.textContent = wire.label?.trim() || "Cosmetic";
    buyMeta.textContent = wire.slot
      ? `${wire.slot}${wire.kind ? ` · ${wire.kind}` : ""}`
      : "";

    if (!wire.cosmeticSku || !wire.presetId || wire.bindInactive) {
      setBuyStatus("This display is not available.", true);
      return;
    }

    if (!isShopPubliclyOpen()) {
      setBuyStatus("The shop is closed right now.", true);
      return;
    }

    let entry: ShopEntry | null = null;
    let owned = false;
    try {
      if (loadCachedSession()?.token) {
        const wardrobe = await fetchWardrobe();
        entry =
          wardrobe.shop.find((s) => s.cosmeticSku === wire.cosmeticSku) ?? null;
        owned = Boolean(entry?.owned);
      } else {
        const shop = await fetchPublishedShop();
        entry = shop.find((s) => s.cosmeticSku === wire.cosmeticSku) ?? null;
      }
    } catch {
      entry = {
        cosmeticSku: wire.cosmeticSku,
        presetId: wire.presetId,
        slot: wire.slot ?? "aura",
        displayName: wire.label ?? wire.cosmeticSku,
        description: "",
        collection: "",
        priceLuna: "0",
      };
    }

    if (!entry) {
      entry = {
        cosmeticSku: wire.cosmeticSku,
        presetId: wire.presetId,
        slot: wire.slot ?? "aura",
        displayName: wire.label ?? wire.cosmeticSku,
        description: "",
        collection: "",
        priceLuna: "0",
      };
    }

    if (buy.root.hidden || buyHandlers !== handlers) return;
    buyMeta.textContent = owned
      ? `${entry.slot} · Owned`
      : `${entry.slot} · ${nimPriceLabel(entry.priceLuna)}`;

    void bindBuyPreview(handlers, entry);

    if (isPassiveSlot(entry.slot) && entry.presetId) {
      const previewBtn = document.createElement("button");
      previewBtn.type = "button";
      previewBtn.className =
        "gw__btn";
      previewBtn.textContent = "Try on";
      previewBtn.onclick = () => handlers.onPreview(entry!.slot, entry!.presetId);
      buyActions.appendChild(previewBtn);
    }

    if (!owned) {
      const buyBtn = document.createElement("button");
      buyBtn.type = "button";
      buyBtn.className = "gw__btn gw__btn--primary";
      buyBtn.textContent = "Buy";
      buyBtn.onclick = () => {
        void (async () => {
          if (!loadCachedSession()?.token) {
            setBuyStatus("Sign in with your wallet to buy.", true);
            return;
          }
          const original = buyBtn.textContent;
          try {
            buyBtn.disabled = true;
            const result = await runCosmeticUnlockCheckout(
              entry!.cosmeticSku,
              (msg) => setBuyStatus(msg)
            );
            if (result.ok) {
              setBuyStatus(`Unlocked ${entry!.displayName}!`);
              closeBuy();
              void promptBuy(wire, handlers);
              return;
            }
            setBuyStatus(result.message, true);
          } catch (e) {
            setBuyStatus(String(e), true);
          } finally {
            buyBtn.disabled = false;
            if (original !== null) buyBtn.textContent = original;
          }
        })();
      };
      buyActions.appendChild(buyBtn);
    } else if (isPassiveSlot(entry.slot)) {
      const equipBtn = document.createElement("button");
      equipBtn.type = "button";
      equipBtn.className = "gw__btn gw__btn--primary";
      equipBtn.textContent = "Equip";
      equipBtn.onclick = () => {
        void updateLoadoutSlot(entry!.slot, entry!.cosmeticSku)
          .then(() => {
            setBuyStatus("Equipped.");
            handlers.onEquipped?.();
            void bindBuyPreview(handlers, entry!);
          })
          .catch((e) => setBuyStatus(String(e), true));
      };
      buyActions.appendChild(equipBtn);
    } else if (entry.slot === "deployable") {
      setBuyStatus("Owned — use Action Wheel → Items to place.");
    }

  }

  function closeAll(): void {
    closeEdit();
    closeBuy();
    hidePathPickBar();
  }

  return {
    promptEdit,
    promptBuy: (wire, handlers) => {
      void promptBuy(wire, handlers);
    },
    showPathPickBar,
    updatePathPickBar,
    hidePathPickBar,
    closeAll,
    destroy: () => {
      closeAll();
      edit.root.remove();
      buy.root.remove();
      pathBar.remove();
    },
  };
}
