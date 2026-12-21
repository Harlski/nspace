import {
  fetchWardrobe,
  updateLoadoutSlot,
  type ShopEntry,
  type WardrobeResponse,
} from "./api.js";
import { runCosmeticUnlockCheckout } from "./unlockCheckout.js";
import { loadCachedSession } from "../auth/session.js";
import {
  createPresetSwatch,
  createUnavailableSwatch,
  loadoutSkuKey,
  PASSIVE_SLOTS,
  SLOT_LABELS,
  type PassiveSlotId,
} from "./presetSwatch.js";
import {
  bindWardrobeSlotTooltip,
  createWardrobeSlotTooltip,
  slotAriaLabel,
} from "./wardrobeSlotTip.js";
import {
  isShopPubliclyOpen,
  SHOP_COMING_SOON_BODY,
  SHOP_COMING_SOON_HEADING,
} from "./shopAccess.js";

function isPassiveSlotId(slot: string): slot is PassiveSlotId {
  return (PASSIVE_SLOTS as readonly string[]).includes(slot);
}

function nimPriceLabel(priceLuna: string): string {
  const n = Number(priceLuna);
  if (!Number.isFinite(n) || n <= 0) return "Free";
  return `${(n / 100_000).toFixed(2)} NIM`;
}

function shopSlotLabel(slot: string): string {
  if (isPassiveSlotId(slot)) return SLOT_LABELS[slot];
  if (slot === "deployable") return "Deployable";
  return slot;
}

const SLOT_COMING_SOON = new Set<PassiveSlotId>([]);

export const WARDROBE_SLOT_EMPTY_COPY = "Nothing to unlock yet";

export const SHOP_ACHIEVEMENTS_ONLY_COPY =
  "Earn cosmetics through Achievements - more styles coming soon.";

export type WardrobeSlotStatusInput = {
  slot: PassiveSlotId | "deployable";
  presetName: string;
  ownedSelectableCount: number;
  ownedDeployableCount?: number;
};

export function wardrobeSlotShowsEmptyIcon(input: WardrobeSlotStatusInput): boolean {
  if (input.presetName !== "None") return false;
  if (input.slot === "deployable") {
    return (input.ownedDeployableCount ?? 0) === 0;
  }
  return SLOT_COMING_SOON.has(input.slot) && input.ownedSelectableCount === 0;
}

export function wardrobeSlotStatusLabel(input: WardrobeSlotStatusInput): string {
  if (input.presetName !== "None") return input.presetName;
  if (wardrobeSlotShowsEmptyIcon(input)) return "None";
  if (input.slot === "deployable") {
    const count = input.ownedDeployableCount ?? 0;
    return count > 0 ? `${count} owned` : "";
  }
  return "None";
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
  /** Hide the panel's own Wardrobe/Shop tab strip (the host drives view via `setView`). */
  hideTabs?: boolean;
  /** Separate window for the Bag (owned items). Without one, the Bag renders under the character. */
  bagHost?: HTMLElement;
  /** Skip the mount-time fetch when the host already has wardrobe data cached. */
  initialData?: WardrobeResponse;
};

type SlotRow = {
  cosmeticSku: string | null;
  presetId: string | null;
  displayName: string;
  owned: boolean;
  shopEntry?: ShopEntry;
};

/** Character panel: a tall preview with a rail of slot icons beside it (CSS grid areas). */
function createCharacterPanel(): HTMLElement {
  const character = document.createElement("div");
  character.className = "wardrobe-character";
  return character;
}

function slotCellText(label: string, name: HTMLElement): HTMLElement {
  const text = document.createElement("div");
  text.className = "wardrobe-slot-cell__text";
  const kind = document.createElement("span");
  kind.className = "wardrobe-slot__label";
  kind.textContent = label;
  text.append(kind, name);
  return text;
}

function appendWardrobeSkeletonSlot(host: HTMLElement, slot: string, label: string): void {
  const cell = document.createElement("div");
  cell.className = "wardrobe-slot-cell wardrobe-slot-cell--skeleton";
  cell.dataset.slot = slot;
  const tipHost = document.createElement("div");
  tipHost.className = "wardrobe-slot-tip-host";
  const chip = document.createElement("span");
  chip.className = "wardrobe-slot wardrobe-slot--skeleton";
  chip.setAttribute("aria-hidden", "true");
  const swatch = document.createElement("span");
  swatch.className = "wardrobe-swatch wardrobe-swatch--skeleton";
  chip.appendChild(swatch);
  tipHost.appendChild(chip);
  const name = document.createElement("span");
  name.className = "wardrobe-slot__name wardrobe-slot__name--skeleton";
  name.textContent = "None";
  cell.append(tipHost, slotCellText(label, name));
  host.appendChild(cell);
}

function buildWardrobeLayoutSkeleton(): HTMLElement {
  const layout = document.createElement("div");
  layout.className = "wardrobe-layout wardrobe-layout--skeleton";
  const character = createCharacterPanel();
  const preview = document.createElement("div");
  preview.className = "wardrobe-character__preview";
  const dollWrapSkeleton = document.createElement("div");
  dollWrapSkeleton.className = "wardrobe-doll wardrobe-doll--interactive wardrobe-doll--skeleton";
  const canvasSkeleton = document.createElement("div");
  canvasSkeleton.className = "wardrobe-doll__canvas wardrobe-doll__canvas--skeleton";
  canvasSkeleton.setAttribute("aria-label", "Avatar preview loading");
  dollWrapSkeleton.appendChild(canvasSkeleton);
  preview.appendChild(dollWrapSkeleton);
  character.appendChild(preview);
  for (const slot of PASSIVE_SLOTS) appendWardrobeSkeletonSlot(character, slot, SLOT_LABELS[slot]);
  appendWardrobeSkeletonSlot(character, "deployable", "Deployable");
  layout.appendChild(character);
  return layout;
}

/** Reserve profile / panel space before wardrobe data and WebGL preview are ready. */
export function mountWardrobePanelSkeleton(container: HTMLElement): void {
  container.classList.add("wardrobe-panel");
  container.replaceChildren();
  const body = document.createElement("div");
  body.className = "wardrobe-panel__body";
  body.appendChild(buildWardrobeLayoutSkeleton());
  container.appendChild(body);
}

export function mountWardrobePanel(
  container: HTMLElement,
  walletAddress: string,
  opts: PreviewHandlers = {}
): {
  refresh: (opts?: { force?: boolean }) => Promise<void>;
  revertAllPreview: () => void;
  disposePreviewCanvas: () => void;
  setView: (next: "wardrobe" | "shop") => void;
  getData: () => WardrobeResponse | null;
  notifyShopAccessChanged: () => void;
} {
  container.classList.add("wardrobe-panel");
  const tabs = document.createElement("div");
  tabs.className = "wardrobe-panel__tabs";
  const wardrobeTab = document.createElement("button");
  wardrobeTab.type = "button";
  wardrobeTab.className = "wardrobe-panel__tab is-active";
  wardrobeTab.textContent = "Wardrobe";
  const shopTab = document.createElement("button");
  shopTab.type = "button";
  shopTab.className = "wardrobe-panel__tab";
  shopTab.textContent = "Shop";
  tabs.append(wardrobeTab, shopTab);

  const body = document.createElement("div");
  body.className = "wardrobe-panel__body";
  const note = document.createElement("p");
  note.className = "wardrobe-panel__note";
  note.hidden = true;
  container.replaceChildren(...(opts.hideTabs ? [body, note] : [tabs, body, note]));

  let data: WardrobeResponse | null = null;
  let view: "wardrobe" | "shop" = "wardrobe";
  /** Slot of the Bag item being previewed (its preview is reverted on cancel / tab switch). */
  let openSlot: PassiveSlotId | null = null;
  /** Bag filter: one slot, or every owned item. */
  let bagFilter: PassiveSlotId | "all" = "all";
  /** Bag item picked for preview / equip. */
  let selectedBagSku: string | null = null;
  /** Per-slot preview override; missing key = use saved loadout. */
  const slotPreview = new Map<PassiveSlotId, string | null>();
  /** Featured shop card selected for Wardrobe Preview on the mini doll. */
  let selectedShopSku: string | null = null;
  let previewCanvas: HTMLCanvasElement | null = null;
  // The avatar preview is an expensive WebGL canvas. We keep the SAME element across wardrobe
  // re-renders (e.g. opening/closing a slot dropdown) so its renderer/scene is never torn down
  // and rebuilt - re-parenting a canvas in the DOM preserves its WebGL context, so there is no
  // visible re-render flicker. It is only disposed when leaving the Wardrobe tab or unmounting.
  let dollWrap: HTMLDivElement | null = null;

  function disposePreviewCanvas(): void {
    if (!previewCanvas) return;
    opts.onPreviewCanvas?.(null, walletAddress);
    previewCanvas = null;
    dollWrap = null;
  }

  function syncPreviewWebGl(): void {
    opts.onPreviewCosmeticsChange?.(effectivePresets());
  }

  function showNote(text: string, isErr = false): void {
    note.hidden = false;
    note.textContent = text;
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
    selectedBagSku = null;
    selectedShopSku = null;
    syncPreviewWebGl();
  }

  function setSlotPreview(slot: PassiveSlotId, presetId: string | null): void {
    slotPreview.set(slot, presetId);
    opts.onPreviewSlot?.(slot, presetId);
    syncPreviewWebGl();
  }

  function closeDropdown(revertUncommitted = true): void {
    if (openSlot && revertUncommitted) revertSlotPreview(openSlot);
    openSlot = null;
    selectedBagSku = null;
  }

  function rowsForSlot(slot: PassiveSlotId): SlotRow[] {
    if (!data) return [];
    const shop = data.shop.filter((s) => s.slot === slot);
    const rows: SlotRow[] = [
      {
        cosmeticSku: null,
        presetId: null,
        displayName: "None (unequip)",
        owned: true,
      },
    ];
    for (const ent of data.entitlements) {
      const meta = shop.find((s) => s.cosmeticSku === ent.cosmeticSku);
      if (!meta || meta.slot !== slot) continue;
      rows.push({
        cosmeticSku: ent.cosmeticSku,
        presetId: meta.presetId,
        displayName: meta.displayName,
        owned: true,
        shopEntry: meta,
      });
    }
    return rows;
  }

  async function equipSku(slot: PassiveSlotId, sku: string | null): Promise<void> {
    if (!loadCachedSession()?.token) return;
    try {
      await updateLoadoutSlot(slot, sku);
      slotPreview.delete(slot);
      opts.onPreviewSlot?.(slot, undefined);
      await refresh();
      opts.onLoadoutChanged?.();
      showNote(sku ? "Equipped." : "Unequipped.");
    } catch (e) {
      showNote(String(e), true);
    }
  }

  function renderDollPreview(parent: HTMLElement, compact = false): void {
    // Reuse the existing canvas if we already have one: just re-attach it without re-binding
    // the WebGL renderer, so toggling slot dropdowns doesn't rebuild the avatar preview.
    if (dollWrap && previewCanvas) {
      parent.appendChild(dollWrap);
      syncPreviewWebGl();
      if (previewCanvas.clientWidth < 2) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => syncPreviewWebGl());
        });
      }
      return;
    }
    const wrap = document.createElement("div");
    wrap.className = compact
      ? "wardrobe-doll wardrobe-doll--mini"
      : "wardrobe-doll wardrobe-doll--interactive";
    const canvas = document.createElement("canvas");
    canvas.className = "wardrobe-doll__canvas";
    canvas.width = compact ? 112 : 168;
    canvas.height = compact ? 112 : 168;
    canvas.setAttribute("aria-label", "Avatar preview — click to cycle background");
    wrap.appendChild(canvas);
    parent.appendChild(wrap);
    previewCanvas = canvas;
    dollWrap = wrap;
    opts.onPreviewCanvas?.(canvas, walletAddress);
    syncPreviewWebGl();
    if (canvas.clientWidth < 2) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => syncPreviewWebGl());
      });
    }
  }

  function cosmeticNameForPreset(slot: PassiveSlotId, preset: string | null): string {
    if (!preset) return "None";
    const entry = data?.shop.find((s) => s.slot === slot && s.presetId === preset);
    return entry?.displayName ?? humanizePresetId(preset);
  }

  function ownedDeployableCount(): number {
    if (!data) return 0;
    const owned = new Set(data.entitlements.map((e) => e.cosmeticSku));
    return data.shop.filter(
      (entry) => entry.slot === "deployable" && owned.has(entry.cosmeticSku)
    ).length;
  }

  function fillSlotNameLabel(el: HTMLSpanElement, input: WardrobeSlotStatusInput): string {
    const label = wardrobeSlotStatusLabel(input);
    if (wardrobeSlotShowsEmptyIcon(input)) {
      el.className = "wardrobe-slot__name";
      el.setAttribute("aria-label", WARDROBE_SLOT_EMPTY_COPY);
      el.textContent = "None";
      return "None";
    }
    el.className = "wardrobe-slot__name";
    el.removeAttribute("aria-label");
    el.textContent = label;
    return label || "None";
  }

  function renderSlotButton(slot: PassiveSlotId, host: HTMLElement): void {
    if (!data) return;
    const skuKey = loadoutSkuKey(slot);
    const equippedSku = data.loadout[skuKey];
    const preset = effectivePreset(slot);
    const presetName = cosmeticNameForPreset(slot, preset);
    const statusInput: WardrobeSlotStatusInput = {
      slot,
      presetName,
      ownedSelectableCount: Math.max(0, rowsForSlot(slot).length - 1),
    };
    const ariaStatus = wardrobeSlotShowsEmptyIcon(statusInput)
      ? WARDROBE_SLOT_EMPTY_COPY
      : wardrobeSlotStatusLabel(statusInput) || "None";
    const tipHost = document.createElement("div");
    tipHost.className = "wardrobe-slot-tip-host";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wardrobe-slot";
    btn.dataset.slot = slot;
    btn.setAttribute("aria-label", slotAriaLabel(SLOT_LABELS[slot], ariaStatus));
    if (equippedSku) btn.classList.add("wardrobe-slot--equipped");
    const filtering = bagFilter === slot;
    if (filtering) btn.classList.add("wardrobe-slot--open");
    btn.setAttribute("aria-pressed", filtering ? "true" : "false");
    const swatch = wardrobeSlotShowsEmptyIcon(statusInput)
      ? createUnavailableSwatch()
      : createPresetSwatch(preset, slot);
    btn.appendChild(swatch);
    tipHost.append(btn, createWardrobeSlotTooltip(SLOT_LABELS[slot]));
    bindWardrobeSlotTooltip(tipHost, btn, { editable: true });
    // A slot filters the Bag to its items; clicking it again shows everything.
    btn.onclick = () => setBagFilter(bagFilter === slot ? "all" : slot);
    const name = document.createElement("span");
    fillSlotNameLabel(name, statusInput);
    const cell = document.createElement("div");
    cell.className = "wardrobe-slot-cell";
    cell.dataset.slot = slot;
    if (filtering) cell.classList.add("is-filtering");
    cell.append(tipHost, slotCellText(SLOT_LABELS[slot], name));
    host.appendChild(cell);
  }

  function renderDeployableSlot(host: HTMLElement): void {
    const count = ownedDeployableCount();
    const statusInput: WardrobeSlotStatusInput = {
      slot: "deployable",
      presetName: "None",
      ownedSelectableCount: 0,
      ownedDeployableCount: count,
    };
    const ariaStatus = wardrobeSlotShowsEmptyIcon(statusInput)
      ? WARDROBE_SLOT_EMPTY_COPY
      : wardrobeSlotStatusLabel(statusInput) || "None";
    const tipHost = document.createElement("div");
    tipHost.className = "wardrobe-slot-tip-host";
    const chip = document.createElement("span");
    chip.className = `wardrobe-slot wardrobe-slot--readonly${
      count > 0 ? " wardrobe-slot--equipped" : ""
    }`;
    chip.setAttribute("aria-label", slotAriaLabel("Deployable", ariaStatus));
    chip.tabIndex = 0;
    const swatch = wardrobeSlotShowsEmptyIcon(statusInput)
      ? createUnavailableSwatch()
      : createPresetSwatch(null);
    chip.appendChild(swatch);
    tipHost.append(chip, createWardrobeSlotTooltip("Deployable"));
    bindWardrobeSlotTooltip(tipHost, chip);
    const name = document.createElement("span");
    fillSlotNameLabel(name, statusInput);
    const cell = document.createElement("div");
    cell.className = "wardrobe-slot-cell wardrobe-slot-cell--deployable";
    cell.dataset.slot = "deployable";
    cell.append(tipHost, slotCellText("Deployable", name));
    host.appendChild(cell);
  }

  function renderWardrobeSkeleton(): void {
    clearBagHost();
    body.replaceChildren();
    body.appendChild(buildWardrobeLayoutSkeleton());
  }

  function renderShopSkeleton(): void {
    clearBagHost();
    body.replaceChildren();
    const layout = document.createElement("div");
    layout.className = "wardrobe-shop wardrobe-shop--skeleton";
    const heading = document.createElement("h3");
    heading.className = "wardrobe-shop__heading";
    heading.textContent = "Shop";
    const block = document.createElement("div");
    block.className = "wardrobe-shop__skeleton-block";
    block.setAttribute("aria-hidden", "true");
    layout.append(heading, block);
    body.appendChild(layout);
  }

  function renderWardrobeTab(): void {
    if (!data) return;
    // NB: do NOT dispose the preview canvas here - `renderDollPreview` reuses it so re-renders
    // (slot dropdown open/close, equip refresh) don't tear down and rebuild the WebGL avatar.
    body.replaceChildren();
    const layout = document.createElement("div");
    layout.className = "wardrobe-layout";
    const character = createCharacterPanel();
    const preview = document.createElement("div");
    preview.className = "wardrobe-character__preview";
    renderDollPreview(preview);
    character.appendChild(preview);
    for (const slot of PASSIVE_SLOTS) renderSlotButton(slot, character);
    renderDeployableSlot(character);
    layout.appendChild(character);

    body.appendChild(layout);
    renderBag(opts.bagHost ?? layout);
  }

  type BagItem = { entry: ShopEntry; slot: PassiveSlotId; equipped: boolean };

  /** Every owned passive cosmetic, in shop order. */
  function bagItems(): BagItem[] {
    if (!data) return [];
    const owned = new Set(data.entitlements.map((e) => e.cosmeticSku));
    const out: BagItem[] = [];
    for (const entry of data.shop) {
      if (!owned.has(entry.cosmeticSku) || !isPassiveSlotId(entry.slot)) continue;
      out.push({
        entry,
        slot: entry.slot,
        equipped: data.loadout[loadoutSkuKey(entry.slot)] === entry.cosmeticSku,
      });
    }
    const order = (slot: PassiveSlotId): number => PASSIVE_SLOTS.indexOf(slot);
    return out.sort((a, b) => order(a.slot) - order(b.slot));
  }

  function setBagFilter(next: PassiveSlotId | "all"): void {
    if (bagFilter === next) return;
    bagFilter = next;
    bagPage = 0;
    const sel = bagItems().find((i) => i.entry.cosmeticSku === selectedBagSku);
    if (sel && next !== "all" && sel.slot !== next) closeDropdown(true);
    render();
  }

  function pickBagItem(item: BagItem): void {
    if (openSlot && openSlot !== item.slot) revertSlotPreview(openSlot);
    openSlot = item.slot;
    selectedBagSku = item.entry.cosmeticSku;
    setSlotPreview(item.slot, item.entry.presetId);
    render();
  }

  /** Short filter labels so all five fit on one line. */
  const BAG_FILTER_LABEL: Record<PassiveSlotId | "all", string> = {
    all: "All",
    nameplate: "Name",
    aura: "Aura",
    chatBubble: "Bubble",
    trail: "Trail",
  };
  /** Tiles that fit the Bag grid without scrolling; measured after layout (see bagResize). */
  let bagCapacity = 12;
  let bagPage = 0;
  const bagRoot = document.createElement("section");
  bagRoot.className = "wardrobe-bag";
  bagRoot.setAttribute("aria-label", "Bag");
  let bagGrid: HTMLElement | null = null;
  const BAG_TILE_REM = 2.75;
  const BAG_GAP_REM = 0.35;

  /** Columns, rows and tile size that fill the grid exactly (tiles shrink up to 20% / grow up to 15% around 2.75rem). */
  let bagFit = { cols: 4, rows: 3, tile: 44 };

  function measureBagFit(): { cols: number; rows: number; tile: number } {
    if (!bagGrid) return bagFit;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const tile = BAG_TILE_REM * rem;
    const gap = BAG_GAP_REM * rem;
    const w = bagGrid.clientWidth;
    const h = bagGrid.clientHeight;
    const minTile = tile * 0.8;
    const cols = Math.max(1, Math.floor((w + gap) / (minTile + gap)));
    const rows = Math.max(1, Math.floor((h + gap) / (minTile + gap)));
    const fit = Math.min((w - (cols - 1) * gap) / cols, (h - (rows - 1) * gap) / rows, tile * 1.15);
    return { cols, rows, tile: Math.max(16, Math.floor(fit)) };
  }

  function applyBagFit(grid: HTMLElement): void {
    grid.style.setProperty("--bag-tile", `${bagFit.tile}px`);
    grid.style.gridTemplateColumns = `repeat(${bagFit.cols}, ${bagFit.tile}px)`;
    grid.style.gridAutoRows = `${bagFit.tile}px`;
  }

  const bagResize =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          const next = measureBagFit();
          if (
            next.cols !== bagFit.cols ||
            next.rows !== bagFit.rows ||
            next.tile !== bagFit.tile
          ) {
            bagFit = next;
            bagCapacity = next.cols * next.rows;
            if (view === "wardrobe" && data) renderBagContents();
          }
        })
      : null;

  /** The Bag: a paged icon grid of everything the wallet owns, filterable by slot. */
  function renderBag(host: HTMLElement): void {
    if (bagRoot.parentElement !== host) host.appendChild(bagRoot);
    renderBagContents();
  }

  function renderBagContents(): void {
    const all = bagItems();
    const items = bagFilter === "all" ? all : all.filter((i) => i.slot === bagFilter);
    const selected = all.find((i) => i.entry.cosmeticSku === selectedBagSku) ?? null;
    const pageCount = Math.max(1, Math.ceil(items.length / bagCapacity));
    bagPage = Math.min(bagPage, pageCount - 1);
    const pageItems = items.slice(bagPage * bagCapacity, (bagPage + 1) * bagCapacity);

    const header = document.createElement("div");
    header.className = "wardrobe-bag__header";
    const title = document.createElement("span");
    title.className = "wardrobe-bag__title";
    title.textContent = "Bag";
    const count = document.createElement("span");
    count.className = "wardrobe-bag__count";
    count.textContent =
      bagFilter === "all"
        ? `${all.length} owned`
        : `${items.length} ${SLOT_LABELS[bagFilter].toLowerCase()}${items.length === 1 ? "" : "s"}`;
    header.append(title, count);

    const filters = document.createElement("div");
    filters.className = "wardrobe-bag__filters";
    filters.setAttribute("role", "tablist");
    const filterIds: Array<PassiveSlotId | "all"> = ["all", ...PASSIVE_SLOTS];
    for (const id of filterIds) {
      const n = id === "all" ? all.length : all.filter((i) => i.slot === id).length;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "wardrobe-bag__filter";
      chip.setAttribute("role", "tab");
      chip.setAttribute("aria-selected", bagFilter === id ? "true" : "false");
      chip.setAttribute("aria-label", `${id === "all" ? "All" : SLOT_LABELS[id]}: ${n}`);
      chip.title = id === "all" ? "All" : SLOT_LABELS[id];
      if (bagFilter === id) chip.classList.add("is-active");
      const label = document.createElement("span");
      label.className = "wardrobe-bag__filter-label";
      label.textContent = BAG_FILTER_LABEL[id];
      chip.append(label);
      chip.onclick = () => setBagFilter(id);
      filters.appendChild(chip);
    }

    const grid = document.createElement("div");
    grid.className = "wardrobe-bag__grid";
    applyBagFit(grid);
    grid.setAttribute("role", "listbox");
    grid.setAttribute("aria-label", "Owned cosmetics");
    for (const item of pageItems) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "wardrobe-bag__tile";
      tile.setAttribute("role", "option");
      tile.setAttribute("aria-selected", item === selected ? "true" : "false");
      tile.setAttribute(
        "aria-label",
        `${item.entry.displayName}, ${SLOT_LABELS[item.slot]}${item.equipped ? ", equipped" : ""}`
      );
      tile.title = item.entry.displayName;
      if (item.entry.cosmeticSku === selectedBagSku) tile.classList.add("is-selected");
      if (item.equipped) tile.classList.add("is-equipped");
      tile.appendChild(createPresetSwatch(item.entry.presetId, item.slot));
      tile.onclick = () => pickBagItem(item);
      grid.appendChild(tile);
    }
    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "wardrobe-bag__empty";
      const what = bagFilter === "all" ? "cosmetics" : `${SLOT_LABELS[bagFilter].toLowerCase()} items`;
      empty.textContent = `No ${what} yet. Earn them in Achievements or buy them in the Shop.`;
      grid.appendChild(empty);
    }

    // Selected item's name (tap a tile to see it), then pages + actions.
    const caption = document.createElement("div");
    caption.className = "wardrobe-bag__caption";
    if (selected) {
      const nm = document.createElement("span");
      nm.className = "wardrobe-bag__caption-name";
      nm.textContent = selected.entry.displayName;
      const meta = document.createElement("span");
      meta.className = "wardrobe-bag__caption-meta";
      meta.textContent = `${SLOT_LABELS[selected.slot]}${selected.equipped ? " · equipped" : ""}`;
      caption.append(nm, meta);
    } else {
      caption.textContent = "Tap an item to try it on";
      caption.classList.add("is-hint");
    }

    const footer = document.createElement("div");
    footer.className = "wardrobe-bag__footer";
    const pager = document.createElement("div");
    pager.className = "wardrobe-bag__pager";
    if (pageCount > 1) {
      const prev = document.createElement("button");
      prev.type = "button";
      prev.className = "wardrobe-dropdown__pager-btn";
      prev.textContent = "‹";
      prev.setAttribute("aria-label", "Previous Bag page");
      prev.disabled = bagPage <= 0;
      prev.onclick = () => {
        bagPage -= 1;
        renderBagContents();
      };
      const label = document.createElement("span");
      label.className = "wardrobe-dropdown__pager-label";
      label.textContent = `${bagPage + 1} / ${pageCount}`;
      const next = document.createElement("button");
      next.type = "button";
      next.className = "wardrobe-dropdown__pager-btn";
      next.textContent = "›";
      next.setAttribute("aria-label", "Next Bag page");
      next.disabled = bagPage >= pageCount - 1;
      next.onclick = () => {
        bagPage += 1;
        renderBagContents();
      };
      pager.append(prev, label, next);
    }
    const actions = document.createElement("div");
    actions.className = "wardrobe-bag__actions";
    const equipBtn = document.createElement("button");
    equipBtn.type = "button";
    equipBtn.className = "wardrobe-panel__btn wardrobe-panel__btn--accent";
    equipBtn.textContent = selected?.equipped ? "Unequip" : "Equip";
    equipBtn.disabled = !selected;
    equipBtn.onclick = () => {
      if (!selected) return;
      const sku = selected.equipped ? null : selected.entry.cosmeticSku;
      void equipSku(selected.slot, sku).then(() => {
        openSlot = null;
        render();
      });
    };
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "wardrobe-panel__btn wardrobe-panel__btn--ghost";
    cancelBtn.textContent = "Cancel";
    cancelBtn.disabled = !selected;
    cancelBtn.onclick = () => {
      closeDropdown(true);
      render();
    };
    actions.append(equipBtn, cancelBtn);
    footer.append(pager, actions);

    bagRoot.replaceChildren(header, filters, grid, caption, footer);
    if (bagGrid !== grid) {
      if (bagGrid) bagResize?.unobserve(bagGrid);
      bagGrid = grid;
      bagResize?.observe(grid);
    }
  }

  function clearBagHost(): void {
    bagRoot.remove();
    opts.bagHost?.replaceChildren();
  }

  async function buyEntry(entry: ShopEntry, btn: HTMLButtonElement): Promise<void> {
    if (!loadCachedSession()?.token) {
      showNote("Sign in with your wallet to buy.", true);
      return;
    }
    previewShopEntry(entry);
    const original = btn.textContent;
    try {
      btn.disabled = true;
      const result = await runCosmeticUnlockCheckout(entry.cosmeticSku, (msg) =>
        showNote(msg)
      );
      if (result.ok) {
        showNote(`Unlocked ${entry.displayName}!`);
        await refresh();
        return;
      }
      showNote(result.message, true);
    } catch (e) {
      showNote(String(e), true);
    } finally {
      btn.disabled = false;
      if (original !== null) btn.textContent = original;
    }
  }

  function previewShopEntry(entry: ShopEntry): void {
    selectedShopSku = entry.cosmeticSku;
    if (isPassiveSlotId(entry.slot)) {
      setSlotPreview(entry.slot, entry.presetId);
    } else {
      syncPreviewWebGl();
    }
    syncShopRowPreviewHighlight();
  }

  function syncShopRowPreviewHighlight(): void {
    body.querySelectorAll(".wardrobe-shop__row").forEach((el) => {
      el.classList.toggle(
        "is-previewing",
        (el as HTMLElement).dataset.sku === selectedShopSku
      );
    });
  }

  function renderShopRowMeta(entry: ShopEntry, host: HTMLElement): void {
    if (!entry.owned) {
      const price = document.createElement("span");
      price.className = "wardrobe-shop__row-price";
      price.textContent = nimPriceLabel(entry.priceLuna);
      host.appendChild(price);
      return;
    }
    const tag = document.createElement("span");
    tag.className = "wardrobe-panel__tag wardrobe-shop__row-owned";
    tag.textContent = "Owned";
    host.appendChild(tag);
    if (entry.slot === "deployable") {
      const hint = document.createElement("span");
      hint.className = "wardrobe-shop__hint wardrobe-shop__row-hint";
      hint.textContent = "Action Wheel → Items";
      host.appendChild(hint);
    }
  }

  function renderShopRowActions(
    entry: ShopEntry,
    previewCol: HTMLElement,
    primaryCol: HTMLElement
  ): void {
    const isDeployable = entry.slot === "deployable";
    if (isPassiveSlotId(entry.slot)) {
      const previewBtn = document.createElement("button");
      previewBtn.type = "button";
      previewBtn.className =
        "wardrobe-panel__btn wardrobe-panel__btn--ghost wardrobe-shop__row-btn";
      previewBtn.textContent = "Preview";
      previewBtn.onclick = () => previewShopEntry(entry);
      previewCol.appendChild(previewBtn);
    } else {
      previewCol.setAttribute("aria-hidden", "true");
    }

    if (!entry.owned) {
      const buyBtn = document.createElement("button");
      buyBtn.type = "button";
      buyBtn.className =
        "wardrobe-panel__btn wardrobe-panel__btn--buy wardrobe-shop__row-btn";
      buyBtn.textContent = "Buy";
      buyBtn.onclick = () => void buyEntry(entry, buyBtn);
      primaryCol.appendChild(buyBtn);
      return;
    }
    if (isDeployable) return;
    if (isPassiveSlotId(entry.slot)) {
      const equipBtn = document.createElement("button");
      equipBtn.type = "button";
      equipBtn.className =
        "wardrobe-panel__btn wardrobe-panel__btn--accent wardrobe-shop__row-btn";
      equipBtn.textContent = "Equip";
      equipBtn.onclick = () => {
        void equipSku(entry.slot as PassiveSlotId, entry.cosmeticSku).then(() => {
          selectedShopSku = entry.cosmeticSku;
          render();
        });
      };
      primaryCol.appendChild(equipBtn);
    }
  }

  function renderShopRow(entry: ShopEntry): HTMLElement {
    const row = document.createElement("div");
    row.className = "wardrobe-shop__row";
    row.dataset.sku = entry.cosmeticSku;
    if (selectedShopSku === entry.cosmeticSku) row.classList.add("is-previewing");

    const card = document.createElement("div");
    card.className = "wardrobe-shop__row-card";

    const label = document.createElement("div");
    label.className = "wardrobe-shop__row-label";
    const name = document.createElement("span");
    name.className = "wardrobe-shop__row-name";
    name.textContent = entry.displayName;
    const sep = document.createElement("span");
    sep.className = "wardrobe-shop__row-sep";
    sep.textContent = "-";
    sep.setAttribute("aria-hidden", "true");
    const slot = document.createElement("em");
    slot.className = "wardrobe-shop__row-slot";
    slot.textContent = shopSlotLabel(entry.slot);
    label.append(name, sep, slot);

    const meta = document.createElement("div");
    meta.className = "wardrobe-shop__row-meta";
    renderShopRowMeta(entry, meta);

    card.append(label, meta);

    const actions = document.createElement("div");
    actions.className = "wardrobe-shop__row-actions";
    const previewCol = document.createElement("div");
    previewCol.className =
      "wardrobe-shop__row-action-col wardrobe-shop__row-action-col--preview";
    const primaryCol = document.createElement("div");
    primaryCol.className =
      "wardrobe-shop__row-action-col wardrobe-shop__row-action-col--primary";
    renderShopRowActions(entry, previewCol, primaryCol);
    actions.append(previewCol, primaryCol);

    row.append(card, actions);
    return row;
  }

  function renderShopTab(): void {
    clearBagHost();
    body.replaceChildren();
    const layout = document.createElement("div");
    layout.className = "wardrobe-shop";

    const heading = document.createElement("h3");
    heading.className = "wardrobe-shop__heading";
    heading.textContent = "Shop";
    layout.appendChild(heading);

    if (!isShopPubliclyOpen()) {
      disposePreviewCanvas();
      const soon = document.createElement("p");
      soon.className = "wardrobe-shop__coming-soon";
      soon.textContent = SHOP_COMING_SOON_HEADING;
      layout.appendChild(soon);
      const detail = document.createElement("p");
      detail.className = "wardrobe-shop__desc wardrobe-shop__desc--achievements";
      detail.textContent = SHOP_COMING_SOON_BODY;
      layout.appendChild(detail);
      body.appendChild(layout);
      return;
    }

    const intro = document.createElement("p");
    intro.className = "wardrobe-shop__desc wardrobe-shop__desc--achievements";
    intro.textContent = SHOP_ACHIEVEMENTS_ONLY_COPY;
    layout.appendChild(intro);

    const dollHost = document.createElement("div");
    dollHost.className = "wardrobe-shop__preview";
    layout.appendChild(dollHost);
    renderDollPreview(dollHost, true);

    const featured = data?.featured ?? [];
    if (featured.length === 0) {
      selectedShopSku = null;
    } else {
      const featuredHeading = document.createElement("h4");
      featuredHeading.className = "wardrobe-shop__subheading";
      featuredHeading.textContent = "Featured today";
      layout.appendChild(featuredHeading);
      if (selectedShopSku && !featured.some((e) => e.cosmeticSku === selectedShopSku)) {
        selectedShopSku = null;
      }
      const list = document.createElement("div");
      list.className = "wardrobe-shop__list";
      list.setAttribute("role", "list");
      list.setAttribute("aria-label", "Featured cosmetics");
      for (const entry of featured) list.appendChild(renderShopRow(entry));
      layout.appendChild(list);
      if (selectedShopSku) {
        const sel = featured.find((e) => e.cosmeticSku === selectedShopSku);
        if (sel && isPassiveSlotId(sel.slot)) {
          setSlotPreview(sel.slot, sel.presetId);
        }
      }
    }

    const shaper = document.createElement("div");
    shaper.className = "wardrobe-shop__shaper";
    const shaperCopy = document.createElement("p");
    shaperCopy.className = "wardrobe-shop__desc";
    shaperCopy.textContent =
      "Want to try a look before you buy? Preview above, or visit The Shaper in-world.";
    const goBtn = document.createElement("button");
    goBtn.type = "button";
    goBtn.className = "wardrobe-panel__btn wardrobe-panel__btn--ghost wardrobe-shop__go";
    goBtn.textContent = "Go to The Shaper";
    goBtn.onclick = () => opts.onVisitCosmeticShop?.();
    shaper.append(shaperCopy, goBtn);
    layout.appendChild(shaper);

    body.appendChild(layout);
  }

  function render(): void {
    note.hidden = true;
    if (view === "wardrobe") {
      if (!data) renderWardrobeSkeleton();
      else renderWardrobeTab();
    } else if (!data) {
      renderShopSkeleton();
    } else {
      renderShopTab();
    }
  }

  function setView(next: "wardrobe" | "shop"): void {
    view = next;
    wardrobeTab.classList.toggle("is-active", next === "wardrobe");
    shopTab.classList.toggle("is-active", next === "shop");
    closeDropdown(true);
    render();
  }
  wardrobeTab.onclick = () => setView("wardrobe");
  shopTab.onclick = () => setView("shop");

  function wardrobeDataFingerprint(next: WardrobeResponse): string {
    return JSON.stringify(next);
  }

  async function refresh(opts?: { force?: boolean }): Promise<void> {
    const token = loadCachedSession()?.token;
    if (!token) {
      showNote("Sign in with your wallet to use Wardrobe.");
      return;
    }
    note.hidden = true;
    const next = await fetchWardrobe({ force: opts?.force });
    if (data && wardrobeDataFingerprint(data) === wardrobeDataFingerprint(next)) {
      return;
    }
    data = next;
    render();
  }

  if (opts.initialData) {
    data = opts.initialData;
  }
  render();
  return {
    refresh,
    revertAllPreview,
    disposePreviewCanvas,
    setView,
    getData: () => data,
    notifyShopAccessChanged: () => {
      if (view === "shop") render();
    },
  };
}

export function mountWardrobeReadOnly(
  container: HTMLElement,
  walletAddress: string,
  loadout: Partial<Record<PassiveSlotId, string | null>>,
  _deployables: Array<{ presetId: string; displayName: string }>,
  opts: Pick<PreviewHandlers, "onPreviewCanvas" | "onPreviewCosmeticsChange"> = {}
): { disposePreviewCanvas: () => void } {
  container.classList.add("wardrobe-panel", "wardrobe-panel--readonly");
  container.replaceChildren();

  let previewCanvas: HTMLCanvasElement | null = null;
  function disposePreviewCanvas(): void {
    if (!previewCanvas) return;
    opts.onPreviewCanvas?.(null, walletAddress);
    previewCanvas = null;
  }

  const layout = document.createElement("div");
  layout.className = "wardrobe-layout";

  const grid = document.createElement("div");
  grid.className = "wardrobe-doll__grid";
  const colLeft = document.createElement("div");
  colLeft.className = "wardrobe-doll__col wardrobe-doll__col--left";
  const center = document.createElement("div");
  center.className = "wardrobe-doll__slot wardrobe-doll__slot--center";
  const colRight = document.createElement("div");
  colRight.className = "wardrobe-doll__col wardrobe-doll__col--right";

  for (const [slot, host] of [
    ["nameplate", colLeft],
    ["aura", colLeft],
    ["chatBubble", colRight],
    ["trail", colRight],
  ] as const) {
    const preset = loadout[slot] ?? null;
    const presetName = preset ? humanizePresetId(preset) : "None";
    const tipHost = document.createElement("div");
    tipHost.className = "wardrobe-slot-tip-host";
    const chip = document.createElement("span");
    chip.className = `wardrobe-slot wardrobe-slot--readonly${
      preset ? " wardrobe-slot--equipped" : ""
    }`;
    chip.setAttribute("aria-label", slotAriaLabel(SLOT_LABELS[slot], presetName));
    chip.tabIndex = 0;
    const swatch = createPresetSwatch(preset, slot);
    chip.appendChild(swatch);
    tipHost.append(chip, createWardrobeSlotTooltip(SLOT_LABELS[slot]));
    bindWardrobeSlotTooltip(tipHost, chip);
    const name = document.createElement("span");
    name.className = "wardrobe-slot__name";
    name.textContent = presetName;
    const cell = document.createElement("div");
    cell.className = "wardrobe-slot-cell";
    cell.append(tipHost, name);
    host.appendChild(cell);
  }

  const dollWrap = document.createElement("div");
  dollWrap.className = "wardrobe-doll wardrobe-doll--interactive";
  const canvas = document.createElement("canvas");
  canvas.className = "wardrobe-doll__canvas";
  canvas.width = 168;
  canvas.height = 168;
  canvas.setAttribute("aria-label", "Equipped cosmetics preview — click to cycle background");
  dollWrap.appendChild(canvas);
  center.appendChild(dollWrap);
  previewCanvas = canvas;
  opts.onPreviewCanvas?.(canvas, walletAddress);
  opts.onPreviewCosmeticsChange?.({
    aura: loadout.aura ?? null,
    nameplate: loadout.nameplate ?? null,
    chatBubble: loadout.chatBubble ?? null,
    trail: loadout.trail ?? null,
  });

  grid.append(colLeft, center, colRight);
  layout.appendChild(grid);

  container.appendChild(layout);
  return { disposePreviewCanvas };
}
