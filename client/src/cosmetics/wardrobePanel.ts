import {
  fetchWardrobe,
  lastKnownWardrobe,
  updateLoadoutSlot,
  type ShopEntry,
  type WardrobeLoadout,
  type WardrobeResponse,
} from "./api.js";
import { runCosmeticUnlockCheckout } from "./unlockCheckout.js";
import { loadCachedSession } from "../auth/session.js";
import {
  createPresetSwatch,
  loadoutSkuKey,
  PASSIVE_SLOTS,
  SLOT_LABELS,
  type PassiveSlotId,
} from "./presetSwatch.js";
import {
  isShaperReachable,
  isShopPubliclyOpen,
  SHOP_COMING_SOON_HEADING,
} from "./shopAccess.js";
import { shopPriceNim, shopRefreshLabel, shopRotatesDaily } from "./shopShelf.js";
import { nimiqIconUseMarkup } from "../ui/nimiqIcons.js";
import { paged } from "../ui/pages.js";
import { quietRefresh, whenFree } from "../ui/quietRefresh.js";

/** The panel could not get the current state: how long until it asks again while it is open. */
const RETRY_MS = 5_000;
/** Shown for a price, and for what is owned or equipped, until the server has confirmed it. */
const NOT_YET = "…";

function isPassiveSlotId(slot: string): slot is PassiveSlotId {
  return (PASSIVE_SLOTS as readonly string[]).includes(slot);
}

function shopSlotLabel(slot: string): string {
  if (isPassiveSlotId(slot)) return SLOT_LABELS[slot];
  if (slot === "deployable") return "Usable";
  return slot;
}

function humanizePresetId(presetId: string): string {
  return presetId
    .split("-")
    .map((part) => (part ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join(" ");
}

type PreviewHandlers = {
  onPreviewSlot?: (slot: PassiveSlotId, presetId: string | null | undefined) => void;
  onLoadoutChanged?: () => void;
  onPreviewCanvas?: (canvas: HTMLCanvasElement | null, wallet: string) => void;
  onPreviewCosmeticsChange?: (
    presets: Partial<Record<PassiveSlotId, string | null>>
  ) => void;
  /** Navigate to the in-world cosmetic shop (Shaper room). */
  onVisitCosmeticShop?: () => void;
  /** Show what can be earned. */
  onOpenAchievements?: () => void;
  /** What was known stays up, and the current state could not be had. */
  onRefreshFailed?: () => void;
};

function div(className: string, ...children: (Node | string)[]): HTMLDivElement {
  const el = document.createElement("div");
  el.className = className;
  el.append(...children);
  return el;
}

function text(className: string, value: string): HTMLSpanElement {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = value;
  return el;
}

function button(className: string, label: string, run: () => void): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = className;
  el.append(label);
  el.addEventListener("click", run);
  return el;
}

/** The avatar next to what belongs to it: the four slots, or the thing for sale. */
function createLook(): { root: HTMLElement; doll: HTMLElement; side: HTMLElement } {
  const doll = div("wardrobe-look__doll");
  const side = div("wardrobe-look__side");
  return { root: div("wardrobe-look", doll, side), doll, side };
}

function createDollCanvas(label: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.className = "wardrobe-look__canvas";
  canvas.width = canvas.height = 168;
  canvas.setAttribute("aria-label", `${label}. Click to cycle background`);
  return canvas;
}

/** What a slot is and what is in it, next to its picture. */
function fillSlot(cell: HTMLElement, slot: PassiveSlotId, preset: string | null, name: string): void {
  cell.classList.add("wardrobe-look__slot");
  cell.classList.toggle("is-empty", !preset);
  cell.setAttribute("aria-label", `${SLOT_LABELS[slot]}: ${name}`);
  cell.replaceChildren(
    createPresetSwatch(preset, slot),
    text("wardrobe-look__kind", slot === "chatBubble" ? "Bubble" : SLOT_LABELS[slot]),
    text("wardrobe-look__name", name)
  );
}

export function mountWardrobePanel(
  container: HTMLElement,
  walletAddress: string,
  opts: PreviewHandlers = {}
): {
  /** Call before showing it again. */
  opened: () => void;
  refresh: (opts?: { force?: boolean }) => Promise<void>;
  revertAllPreview: () => void;
  disposePreviewCanvas: () => void;
  setView: (next: "wardrobe" | "shop") => void;
  notifyShopAccessChanged: () => void;
} {
  container.classList.add("wardrobe-panel");
  // Both views share these: the avatar with its side, a line, a shelf with pages, and the foot.
  const look = createLook();
  const line = div("wardrobe-line");
  /** Name of what is being tried on. */
  const picked = text("wardrobe-line__picked", "");
  const grid = div("wardrobe-shelf");
  const note = document.createElement("p");
  note.className = "wardrobe-panel__note";
  note.setAttribute("role", "status");
  note.hidden = true;
  const actions = div("wardrobe-panel__actions");
  const foot = div("gw__foot", actions);
  container.replaceChildren(look.root, line, grid, note, foot);
  const pages = paged(grid, { slot: foot });

  let data: WardrobeResponse | null = null;
  /** `data` was confirmed by the server since the panel opened. Before, nothing can be bought or equipped. */
  let fresh = false;
  let view: "wardrobe" | "shop" = "wardrobe";
  /** Slot of the owned item being tried on (its preview is reverted on cancel / tab switch). */
  let openSlot: PassiveSlotId | null = null;
  /** One slot, or every owned item. */
  let filter: PassiveSlotId | "all" = "all";
  /** Owned item picked to try on / equip. */
  let selectedOwnedSku: string | null = null;
  /** Per-slot preview override; missing key = use saved loadout. */
  const slotPreview = new Map<PassiveSlotId, string | null>();
  /** Shop tile tried on by the avatar. */
  let selectedShopSku: string | null = null;
  /** Cosmetic Unlock in progress; blocks a second checkout until it settles. */
  let buyingSku: string | null = null;
  // The avatar preview is an expensive WebGL canvas: the same one stays from the first look until
  // the window closes.
  let previewCanvas: HTMLCanvasElement | null = null;

  /** False once another panel has taken its place, which can be before the answer to a choice. */
  function isUp(): boolean {
    return container.contains(look.root);
  }

  function disposePreviewCanvas(): void {
    if (!previewCanvas) return;
    opts.onPreviewCanvas?.(null, walletAddress);
    previewCanvas.remove();
    previewCanvas = null;
  }

  function syncPreviewWebGl(): void {
    opts.onPreviewCosmeticsChange?.(effectivePresets());
  }

  function ensurePreviewCanvas(): void {
    if (!previewCanvas) {
      previewCanvas = createDollCanvas("Avatar preview");
      look.doll.replaceChildren(previewCanvas);
      opts.onPreviewCanvas?.(previewCanvas, walletAddress);
    }
    syncPreviewWebGl();
    if (previewCanvas.clientWidth < 2) {
      requestAnimationFrame(() => requestAnimationFrame(() => previewCanvas && syncPreviewWebGl()));
    }
  }

  function showNote(message: string, isErr = false): void {
    note.hidden = false;
    note.textContent = message;
    note.classList.toggle("wardrobe-panel__note--err", isErr);
  }

  function shopBySku(): Map<string, ShopEntry> {
    return new Map((data?.shop ?? []).map((s) => [s.cosmeticSku, s]));
  }

  function presetForLoadoutSlot(slot: PassiveSlotId): string | null {
    if (!data) return null;
    const sku = data.loadout[loadoutSkuKey(slot)];
    if (!sku) return null;
    return shopBySku().get(sku)?.presetId ?? null;
  }

  function effectivePreset(slot: PassiveSlotId): string | null {
    if (slotPreview.has(slot)) return slotPreview.get(slot) ?? null;
    return presetForLoadoutSlot(slot);
  }

  function effectivePresets(): Partial<Record<PassiveSlotId, string | null>> {
    const out: Partial<Record<PassiveSlotId, string | null>> = {};
    for (const slot of PASSIVE_SLOTS) out[slot] = effectivePreset(slot);
    return out;
  }

  function revertSlotPreview(slot: PassiveSlotId): void {
    if (!slotPreview.has(slot)) return;
    slotPreview.delete(slot);
    opts.onPreviewSlot?.(slot, undefined);
    syncPreviewWebGl();
  }

  function revertAllPreview(): void {
    for (const slot of [...slotPreview.keys()]) revertSlotPreview(slot);
    slotPreview.clear();
    openSlot = null;
    selectedOwnedSku = null;
    selectedShopSku = null;
    syncPreviewWebGl();
  }

  function setSlotPreview(slot: PassiveSlotId, presetId: string | null): void {
    slotPreview.set(slot, presetId);
    opts.onPreviewSlot?.(slot, presetId);
    syncPreviewWebGl();
  }

  /** Put back what the picked owned item covered up. */
  function dropOwnedSelection(): void {
    if (openSlot) revertSlotPreview(openSlot);
    openSlot = null;
    selectedOwnedSku = null;
  }

  /** Choices the server has not answered yet. They show at once. */
  let openChoices = 0;
  /** What the server has equipped, while the panel shows open choices. */
  let savedLoadout: WardrobeLoadout | null = null;

  function wear(loadout: WardrobeLoadout): void {
    if (!data) return;
    // A copy: the session cache holds the same object, and only what the server said belongs there.
    data = { ...data, loadout };
    render();
  }

  async function equipSku(
    slot: PassiveSlotId,
    sku: string | null,
    equipOpts?: { quiet?: boolean }
  ): Promise<void> {
    if (!loadCachedSession()?.token || !data) return;
    savedLoadout ??= data.loadout;
    openChoices += 1;
    slotPreview.delete(slot);
    if (!sku) opts.onPreviewSlot?.(slot, null);
    wear({ ...data.loadout, [loadoutSkuKey(slot)]: sku });
    const answer = updateLoadoutSlot(slot, sku);
    let problem: unknown = null;
    try {
      savedLoadout = (await answer).loadout;
    } catch (e) {
      problem = e;
    }
    openChoices -= 1;
    // Unless something else was tried on in this slot meanwhile.
    if (!slotPreview.has(slot)) opts.onPreviewSlot?.(slot, undefined);
    if (openChoices === 0) {
      wear(savedLoadout);
      savedLoadout = null;
      try {
        // Refused, or done with the answer lost on the way back: ask, not the cache.
        await refresh({ force: problem !== null });
        if (!problem) opts.onLoadoutChanged?.();
      } catch (e) {
        problem ??= e;
      }
    }
    if (problem) showNote(String(problem), true);
    else if (!equipOpts?.quiet) showNote(sku ? "Equipped." : "Unequipped.");
  }

  function cosmeticNameForPreset(slot: PassiveSlotId, preset: string | null): string {
    if (!preset) return "None";
    const entry = data?.shop.find((s) => s.slot === slot && s.presetId === preset);
    return entry?.displayName ?? humanizePresetId(preset);
  }

  // --- What you own ---------------------------------------------------------------------------

  type OwnedItem = { entry: ShopEntry; slot: PassiveSlotId; equipped: boolean };

  /** Every owned passive cosmetic, in shop order. */
  function ownedItems(): OwnedItem[] {
    if (!data) return [];
    const owned = new Set(data.entitlements.map((e) => e.cosmeticSku));
    const out: OwnedItem[] = [];
    for (const entry of data.shop) {
      if (!owned.has(entry.cosmeticSku) || !isPassiveSlotId(entry.slot)) continue;
      out.push({
        entry,
        slot: entry.slot,
        equipped: fresh && data.loadout[loadoutSkuKey(entry.slot)] === entry.cosmeticSku,
      });
    }
    const order = (slot: PassiveSlotId): number => PASSIVE_SLOTS.indexOf(slot);
    return out.sort((a, b) => order(a.slot) - order(b.slot));
  }

  function selectedOwned(): OwnedItem | null {
    return ownedItems().find((i) => i.entry.cosmeticSku === selectedOwnedSku) ?? null;
  }

  function setFilter(next: PassiveSlotId | "all"): void {
    if (filter === next) return;
    filter = next;
    if (next !== "all" && openSlot !== next) dropOwnedSelection();
    pages.first();
    renderWardrobe();
  }

  /** The four slots: what is in them, and a press shows only what fits in that one. */
  function slotCells(): HTMLElement[] {
    return PASSIVE_SLOTS.map((slot) => {
      const preset = effectivePreset(slot);
      const cell = button("", "", () => setFilter(filter === slot ? "all" : slot));
      cell.dataset.key = slot;
      // Nothing tried on here: the name would be that of what is equipped.
      const waiting = !fresh && !slotPreview.has(slot);
      fillSlot(cell, slot, preset, waiting ? NOT_YET : cosmeticNameForPreset(slot, preset));
      cell.setAttribute("aria-pressed", String(filter === slot));
      return cell;
    });
  }

  function renderSlots(): void {
    look.side.className = "wardrobe-look__side wardrobe-look__side--slots";
    look.side.replaceChildren(...slotCells());
  }

  /** The line above the shelf. */
  function renderOwnedLine(count: number): void {
    const title = filter === "all" ? "Owned" : SLOT_LABELS[filter];
    line.replaceChildren(
      text("wardrobe-line__title", title),
      text("wardrobe-line__count", fresh ? String(count) : NOT_YET),
      picked
    );
    if (filter !== "all") {
      line.append(button("wardrobe-line__btn", "Show all", () => setFilter("all")));
    }
    grid.setAttribute("aria-label", `${title} cosmetics`);
    grid.setAttribute("aria-busy", String(!fresh));
  }

  function shownItems(): OwnedItem[] {
    const all = ownedItems();
    return filter === "all" ? all : all.filter((i) => i.slot === filter);
  }

  function ownedTiles(items: OwnedItem[]): HTMLElement[] {
    if (items.length === 0 && fresh) {
      const empty = document.createElement("p");
      empty.className = "wardrobe-shelf__empty";
      empty.textContent = `Nothing here yet. Earn ${filter === "all" ? "styles" : "it"} in Achievements or look in the Shop.`;
      return [empty];
    }
    return items.map((item) => {
      const sku = item.entry.cosmeticSku;
      const tile = button("wardrobe-shelf__tile", "", () => pickOwned(sku));
      tile.dataset.sku = tile.dataset.key = sku;
      tile.setAttribute("role", "option");
      tile.setAttribute("aria-selected", String(sku === selectedOwnedSku));
      tile.setAttribute(
        "aria-label",
        `${item.entry.displayName}, ${SLOT_LABELS[item.slot]}${item.equipped ? ", equipped" : ""}`
      );
      tile.title = item.entry.displayName;
      tile.classList.toggle("is-equipped", item.equipped);
      tile.append(createPresetSwatch(item.entry.presetId, item.slot));
      return tile;
    });
  }

  function renderOwnedShelf(): void {
    const items = shownItems();
    renderOwnedLine(items.length);
    grid.className = "wardrobe-shelf paged";
    grid.setAttribute("role", "listbox");
    grid.replaceChildren(...ownedTiles(items));
    syncOwnedSelection();
  }

  /** Only what a press changes, so that the shelf stays where it is. */
  function syncOwnedSelection(): void {
    for (const tile of grid.querySelectorAll<HTMLElement>("[data-sku]")) {
      tile.setAttribute("aria-selected", String(tile.dataset.sku === selectedOwnedSku));
    }
    const item = selectedOwned();
    picked.textContent = item?.entry.displayName ?? "";
    if (!item) {
      actions.replaceChildren(
        ...(ownedItems().length ? [text("wardrobe-panel__hint", "Tap one to try it on")] : [])
      );
      actions.hidden = !actions.childElementCount;
      return;
    }
    actions.hidden = false;
    const equip = button("gw__btn gw__btn--primary", item.equipped ? "Unequip" : "Equip", () => {
      openSlot = null;
      selectedOwnedSku = null;
      void equipSku(item.slot, item.equipped ? null : item.entry.cosmeticSku);
    });
    equip.disabled = !fresh;
    actions.replaceChildren(
      button("gw__btn", "Cancel", () => {
        dropOwnedSelection();
        renderSlots();
        syncOwnedSelection();
      }),
      equip
    );
  }

  function pickOwned(sku: string): void {
    const item = ownedItems().find((i) => i.entry.cosmeticSku === sku);
    if (!item) return;
    if (openSlot && openSlot !== item.slot) revertSlotPreview(openSlot);
    openSlot = item.slot;
    selectedOwnedSku = item.entry.cosmeticSku;
    note.hidden = true;
    setSlotPreview(item.slot, item.entry.presetId);
    renderSlots();
    syncOwnedSelection();
  }

  function renderWardrobe(): void {
    ensurePreviewCanvas();
    renderSlots();
    renderOwnedShelf();
  }

  // --- The shop -------------------------------------------------------------------------------

  async function buyEntry(entry: ShopEntry): Promise<void> {
    if (buyingSku) return;
    if (!loadCachedSession()?.token) {
      showNote("Sign in with your wallet to buy.", true);
      return;
    }
    buyingSku = entry.cosmeticSku;
    syncShopDetail();
    try {
      const result = await runCosmeticUnlockCheckout(entry.cosmeticSku, (msg) =>
        showNote(msg)
      );
      if (result.ok) {
        await refresh();
        showNote(`Unlocked ${entry.displayName}!`);
        return;
      }
      showNote(result.message, true);
    } catch (e) {
      showNote(String(e), true);
    } finally {
      buyingSku = null;
      syncShopDetail();
    }
  }

  function featuredEntries(): ShopEntry[] {
    return isShopPubliclyOpen() ? (data?.featured ?? []) : [];
  }

  function isShopEntryEquipped(entry: ShopEntry): boolean {
    if (!data || !isPassiveSlotId(entry.slot)) return false;
    return data.loadout[loadoutSkuKey(entry.slot)] === entry.cosmeticSku;
  }

  /** Try on one shelf item over the saved loadout; drops the previous try-on. */
  function selectShopEntry(entry: ShopEntry): void {
    selectedShopSku = entry.cosmeticSku;
    for (const slot of [...slotPreview.keys()]) {
      if (slot !== entry.slot) revertSlotPreview(slot);
    }
    if (isPassiveSlotId(entry.slot)) setSlotPreview(entry.slot, entry.presetId);
    grid.querySelectorAll<HTMLElement>("[data-sku]").forEach((el) => {
      el.setAttribute("aria-pressed", String(el.dataset.sku === selectedShopSku));
    });
    syncShopDetail();
  }

  function shopTileStatus(entry: ShopEntry): HTMLElement {
    const status = document.createElement("span");
    status.className = "wardrobe-shelf__status";
    if (!fresh) {
      status.textContent = NOT_YET;
    } else if (isShopEntryEquipped(entry)) {
      status.classList.add("wardrobe-shelf__status--equipped");
      status.textContent = "Equipped";
    } else if (entry.owned) {
      status.classList.add("wardrobe-shelf__status--owned");
      status.innerHTML = nimiqIconUseMarkup("nq-checkmark-small", { width: 11, height: 11 });
      status.append("Owned");
    } else {
      const price = shopPriceNim(entry.priceLuna);
      if (price) {
        status.innerHTML = nimiqIconUseMarkup("nq-hexagon", {
          width: 12,
          height: 11,
          class: "wardrobe-shop__nim",
        });
      }
      status.append(price ?? "-");
    }
    return status;
  }

  function renderShopTile(entry: ShopEntry): HTMLButtonElement {
    const tile = button("wardrobe-shelf__tile wardrobe-shelf__tile--shop", "", () =>
      selectShopEntry(entry)
    );
    tile.dataset.sku = entry.cosmeticSku;
    tile.append(createPresetSwatch(entry.presetId, entry.slot));
    tile.title = entry.displayName;
    syncShopTile(tile, entry);
    return tile;
  }

  /** What the server decides about a tile: price, discount, owned, equipped. */
  function syncShopTile(tile: HTMLElement, entry: ShopEntry): void {
    tile.querySelector(".wardrobe-shop__deal")?.remove();
    tile.querySelector(".wardrobe-shelf__status")?.remove();
    if (fresh && entry.dealPct && !entry.owned) {
      tile.append(text("wardrobe-shop__deal", `-${entry.dealPct}%`));
    }
    tile.append(shopTileStatus(entry));
    const price = shopPriceNim(entry.priceLuna);
    const status = isShopEntryEquipped(entry)
      ? "equipped"
      : entry.owned
        ? "owned"
        : price
          ? `${price} NIM${entry.dealPct ? `, ${entry.dealPct}% off` : ""}`
          : "unavailable";
    tile.setAttribute(
      "aria-label",
      `${entry.displayName}, ${shopSlotLabel(entry.slot)}${fresh ? `, ${status}` : ""}`
    );
  }

  function renderShopAction(entry: ShopEntry): HTMLElement {
    if (!fresh) {
      const wait = button("gw__btn gw__btn--primary wardrobe-shop__buy", NOT_YET, () => {});
      wait.disabled = true;
      return wait;
    }
    if (entry.owned && !isPassiveSlotId(entry.slot)) {
      return text("wardrobe-shop__slot", "It is in your Bag");
    }
    if (isShopEntryEquipped(entry)) {
      return text("wardrobe-shelf__status wardrobe-shelf__status--equipped", "Equipped");
    }
    if (entry.owned) {
      const equip = button("gw__btn gw__btn--primary", "Equip", () => {
        equip.disabled = true;
        void equipSku(entry.slot as PassiveSlotId, entry.cosmeticSku, {
          quiet: true,
        }).finally(syncShopDetail);
      });
      return equip;
    }
    const price = shopPriceNim(entry.priceLuna);
    const buy = button("gw__btn gw__btn--primary wardrobe-shop__buy", "", () => void buyEntry(entry));
    if (!price || buyingSku) {
      buy.disabled = true;
      buy.append(!price ? "Unavailable" : buyingSku === entry.cosmeticSku ? "Waiting for payment…" : "Buy");
      return buy;
    }
    buy.append("Buy");
    buy.insertAdjacentHTML(
      "beforeend",
      nimiqIconUseMarkup("nq-hexagon", { width: 16, height: 14, class: "wardrobe-shop__nim" })
    );
    buy.append(`${price} NIM`);
    return buy;
  }

  /** Repaint only what is next to the avatar. */
  function syncShopDetail(): void {
    const entry = featuredEntries().find((e) => e.cosmeticSku === selectedShopSku);
    if (view !== "shop" || !entry) return;
    const slot = text("wardrobe-shop__slot", shopSlotLabel(entry.slot));
    const was = fresh && entry.dealPct && !entry.owned ? shopPriceNim(entry.listPriceLuna ?? "") : null;
    if (was) {
      const old = document.createElement("s");
      old.textContent = `${was} NIM`;
      slot.append(" · ", old);
    }
    look.side.replaceChildren(
      text("wardrobe-shop__name", entry.displayName),
      slot,
      renderShopAction(entry)
    );
  }

  function renderShop(): void {
    ensurePreviewCanvas();
    look.side.className = "wardrobe-look__side";
    const open = isShopPubliclyOpen();
    const featured = featuredEntries();
    const selected =
      featured.find((e) => e.cosmeticSku === selectedShopSku) ??
      featured.find((e) => !e.owned) ??
      featured[0];
    const visit = opts.onVisitCosmeticShop && isShaperReachable()
      ? [button("gw__btn", "Visit The Shaper", () => opts.onVisitCosmeticShop?.())]
      : [];
    actions.replaceChildren(...visit);
    actions.hidden = !visit.length;
    line.hidden = grid.hidden = !selected;
    if (!selected) {
      revertAllPreview();
      grid.replaceChildren();
      look.side.replaceChildren(
        text("wardrobe-shop__name", open ? "Nothing on sale today" : SHOP_COMING_SOON_HEADING)
      );
      if (opts.onOpenAchievements) {
        look.side.append(button("gw__btn", "Earn free styles", () => opts.onOpenAchievements?.()));
      }
      return;
    }
    const rotates = shopRotatesDaily(data?.shop ?? [], featured);
    line.replaceChildren(text("wardrobe-line__title", rotates ? "Today" : "Shop"));
    if (rotates) {
      const clock = text("wardrobe-line__count", "");
      clock.innerHTML = nimiqIconUseMarkup("nq-stopwatch", { width: 13, height: 13 });
      clock.append(shopRefreshLabel());
      line.append(clock);
    }
    grid.className = "wardrobe-shelf wardrobe-shelf--shop paged";
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Cosmetics on sale");
    grid.setAttribute("aria-busy", String(!fresh));
    grid.replaceChildren(...featured.map(renderShopTile));
    // A refresh can land after the profile closed; do not dress the in-world avatar then.
    if (container.hidden) {
      selectedShopSku = selected.cosmeticSku;
      syncShopDetail();
    } else {
      selectShopEntry(selected);
    }
  }

  function renderLoading(): void {
    look.side.replaceChildren();
    line.replaceChildren();
    actions.replaceChildren();
    actions.hidden = true;
    grid.className = "wardrobe-shelf paged";
    grid.replaceChildren(
      ...Array.from({ length: 6 }, () => {
        const tile = div("wardrobe-shelf__tile wardrobe-shelf__tile--loading");
        tile.setAttribute("aria-hidden", "true");
        return tile;
      })
    );
  }

  /** "Nothing on sale" is for the server to say. */
  const shopUnknown = (): boolean => !fresh && isShopPubliclyOpen() && !data?.featured.length;

  function render(): void {
    if (!isUp()) return;
    note.hidden = true;
    line.hidden = grid.hidden = false;
    if (!data || (view === "shop" && shopUnknown())) renderLoading();
    else if (view === "wardrobe") renderWardrobe();
    else renderShop();
  }

  function setView(next: "wardrobe" | "shop"): void {
    // Shop try-ons must not read as equipped items on the Wardrobe doll.
    if (view === "shop" && next !== "shop") revertAllPreview();
    if (view !== next) pages.first();
    view = next;
    dropOwnedSelection();
    render();
    void load();
  }

  /** Newer data for the view that is already up: only what differs changes, in place. */
  function update(): void {
    if (view === "wardrobe") {
      syncPreviewWebGl();
      quietRefresh(look.side, slotCells());
      const items = shownItems();
      renderOwnedLine(items.length);
      quietRefresh(grid, ownedTiles(items), { drawn: syncOwnedSelection });
      syncOwnedSelection();
      return;
    }
    if (grid.querySelector(".wardrobe-shelf__tile--loading")) {
      render();
      return;
    }
    const shelf = featuredEntries();
    const tiles = [...grid.querySelectorAll<HTMLElement>("[data-sku]")];
    for (const tile of tiles) {
      const entry = shelf.find((e) => e.cosmeticSku === tile.dataset.sku);
      if (entry) syncShopTile(tile, entry);
    }
    syncShopDetail();
    grid.setAttribute("aria-busy", String(!fresh));
    if (tiles.map((t) => t.dataset.sku).join() !== shelf.map((e) => e.cosmeticSku).join()) {
      whenFree(grid, renderShop);
    }
  }

  async function refresh(opts?: { force?: boolean }): Promise<void> {
    const token = loadCachedSession()?.token;
    if (!token) {
      showNote("Sign in with your wallet to use Wardrobe.");
      return;
    }
    note.hidden = true;
    const next = await fetchWardrobe({ fresh: true, force: opts?.force });
    // It may be from before the last choice, which asks again when it is done.
    if (openChoices > 0) return;
    const known = data;
    const same = fresh && known === next;
    data = next;
    fresh = true;
    // Closed, or another tab: drawn when it is shown again.
    if (same || container.hidden || !isUp()) return;
    if (known) update();
    else render();
  }

  let loading = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let toldFailed = false;
  async function load(): Promise<void> {
    if (loading) return;
    loading = true;
    clearTimeout(retry);
    try {
      await refresh();
      toldFailed = false;
    } catch {
      if (container.hidden) return;
      if (data && !toldFailed) opts.onRefreshFailed?.();
      toldFailed = true;
      retry = setTimeout(() => {
        if (!container.hidden) void load();
      }, RETRY_MS);
    } finally {
      loading = false;
    }
  }

  function opened(): void {
    const known = lastKnownWardrobe();
    data = known?.data ?? null;
    fresh = known?.fresh === true;
    toldFailed = false;
  }

  opened();
  render();
  return {
    opened,
    refresh,
    revertAllPreview,
    disposePreviewCanvas,
    setView,
    notifyShopAccessChanged: () => {
      if (view === "shop") render();
    },
  };
}

/** Somebody else's look: their avatar and what is in the four slots. */
export function mountWardrobeReadOnly(
  container: HTMLElement,
  walletAddress: string,
  loadout: Partial<Record<PassiveSlotId, string | null>>,
  opts: Pick<PreviewHandlers, "onPreviewCanvas" | "onPreviewCosmeticsChange"> = {}
): { disposePreviewCanvas: () => void } {
  const look = createLook();
  let previewCanvas: HTMLCanvasElement | null = createDollCanvas("Equipped cosmetics preview");
  look.doll.append(previewCanvas);
  look.side.classList.add("wardrobe-look__side--slots");
  for (const slot of PASSIVE_SLOTS) {
    const preset = loadout[slot] ?? null;
    const cell = div("");
    cell.setAttribute("role", "img");
    fillSlot(cell, slot, preset, preset ? humanizePresetId(preset) : "None");
    look.side.append(cell);
  }
  container.replaceChildren(look.root);
  opts.onPreviewCanvas?.(previewCanvas, walletAddress);
  opts.onPreviewCosmeticsChange?.({
    aura: loadout.aura ?? null,
    nameplate: loadout.nameplate ?? null,
    chatBubble: loadout.chatBubble ?? null,
    trail: loadout.trail ?? null,
  });
  return {
    disposePreviewCanvas() {
      if (!previewCanvas) return;
      opts.onPreviewCanvas?.(null, walletAddress);
      previewCanvas = null;
    },
  };
}
