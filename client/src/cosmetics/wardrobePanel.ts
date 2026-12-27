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
  isShaperReachable,
  isShopPubliclyOpen,
  SHOP_COMING_SOON_HEADING,
} from "./shopAccess.js";
import { shopPriceNim, shopRefreshLabel, shopRotatesDaily } from "./shopShelf.js";
import { nimiqIconUseMarkup } from "../ui/nimiqIcons.js";

function isPassiveSlotId(slot: string): slot is PassiveSlotId {
  return (PASSIVE_SLOTS as readonly string[]).includes(slot);
}

function shopSlotLabel(slot: string): string {
  if (isPassiveSlotId(slot)) return SLOT_LABELS[slot];
  if (slot === "deployable") return "Usable";
  return slot;
}

const SLOT_COMING_SOON = new Set<PassiveSlotId>([]);

export const WARDROBE_SLOT_EMPTY_COPY = "Nothing to unlock yet";

export type WardrobeSlotStatusInput = {
  slot: PassiveSlotId;
  presetName: string;
  ownedSelectableCount: number;
};

export function wardrobeSlotShowsEmptyIcon(input: WardrobeSlotStatusInput): boolean {
  if (input.presetName !== "None") return false;
  return SLOT_COMING_SOON.has(input.slot) && input.ownedSelectableCount === 0;
}

export function wardrobeSlotStatusLabel(input: WardrobeSlotStatusInput): string {
  if (input.presetName !== "None") return input.presetName;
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
  /** Switch the host profile to its Achievements tab. */
  onOpenAchievements?: () => void;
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
  /** Shop shelf tile tried on by the mini doll. */
  let selectedShopSku: string | null = null;
  /** Cosmetic Unlock in progress; blocks a second checkout until it settles. */
  let buyingSku: string | null = null;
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

  async function equipSku(
    slot: PassiveSlotId,
    sku: string | null,
    equipOpts?: { quiet?: boolean }
  ): Promise<void> {
    if (!loadCachedSession()?.token) return;
    try {
      await updateLoadoutSlot(slot, sku);
      slotPreview.delete(slot);
      opts.onPreviewSlot?.(slot, undefined);
      await refresh();
      opts.onLoadoutChanged?.();
      if (!equipOpts?.quiet) showNote(sku ? "Equipped." : "Unequipped.");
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
    layout.setAttribute("aria-label", "Shop loading");
    const grid = document.createElement("div");
    grid.className = "wardrobe-shop__grid";
    for (let i = 0; i < 6; i++) {
      const block = document.createElement("div");
      block.className = "wardrobe-shop__skeleton-block";
      block.setAttribute("aria-hidden", "true");
      grid.appendChild(block);
    }
    layout.appendChild(grid);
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
  bagRoot.setAttribute("aria-label", "Owned");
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
    title.textContent = "Owned";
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
    return data?.featured ?? [];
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
    body.querySelectorAll<HTMLElement>(".wardrobe-shop__tile[data-sku]").forEach((el) => {
      const on = el.dataset.sku === selectedShopSku;
      el.classList.toggle("is-selected", on);
      el.setAttribute("aria-pressed", String(on));
    });
    syncShopDetail();
  }

  function shopTileStatus(entry: ShopEntry): HTMLElement {
    const status = document.createElement("span");
    status.className = "wardrobe-shop__tile-status";
    if (isShopEntryEquipped(entry)) {
      status.classList.add("wardrobe-shop__tile-status--equipped");
      status.textContent = "Equipped";
    } else if (entry.owned) {
      status.classList.add("wardrobe-shop__tile-status--owned");
      status.innerHTML = nimiqIconUseMarkup("nq-checkmark-small", { width: 11, height: 11 });
      status.append("Owned");
    } else {
      const price = shopPriceNim(entry.priceLuna);
      if (price) {
        status.innerHTML = nimiqIconUseMarkup("nq-hexagon", {
          width: 13,
          height: 12,
          class: "wardrobe-shop__nim",
        });
      }
      status.append(price ?? "-");
    }
    return status;
  }

  function renderShopTile(entry: ShopEntry): HTMLButtonElement {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "wardrobe-shop__tile";
    tile.dataset.sku = entry.cosmeticSku;
    const swatchHost = document.createElement("span");
    swatchHost.className = "wardrobe-slot wardrobe-shop__tile-swatch";
    swatchHost.appendChild(createPresetSwatch(entry.presetId, entry.slot));
    if (entry.dealPct && !entry.owned) {
      const deal = document.createElement("span");
      deal.className = "wardrobe-shop__deal";
      deal.textContent = `-${entry.dealPct}%`;
      swatchHost.appendChild(deal);
    }
    tile.append(swatchHost, shopTileStatus(entry));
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
      `${entry.displayName}, ${shopSlotLabel(entry.slot)}, ${status}`
    );
    tile.title = entry.displayName;
    tile.onclick = () => selectShopEntry(entry);
    return tile;
  }

  function renderShopAction(entry: ShopEntry): HTMLElement {
    if (entry.owned && !isPassiveSlotId(entry.slot)) {
      const hint = document.createElement("span");
      hint.className = "wardrobe-shop__slot";
      hint.textContent = "Use from your Bag (I)";
      return hint;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wardrobe-shop__action";
    if (isShopEntryEquipped(entry)) {
      btn.classList.add("wardrobe-shop__action--equipped");
      btn.disabled = true;
      btn.textContent = "Equipped";
      return btn;
    }
    if (entry.owned) {
      btn.classList.add("wardrobe-shop__action--equip");
      btn.textContent = "Equip";
      btn.onclick = () => {
        btn.disabled = true;
        void equipSku(entry.slot as PassiveSlotId, entry.cosmeticSku, {
          quiet: true,
        }).finally(syncShopDetail);
      };
      return btn;
    }
    const price = shopPriceNim(entry.priceLuna);
    if (!price) {
      btn.disabled = true;
      btn.textContent = "Unavailable";
      return btn;
    }
    if (buyingSku === entry.cosmeticSku) {
      btn.disabled = true;
      btn.textContent = "Waiting for payment…";
      return btn;
    }
    btn.disabled = buyingSku !== null;
    btn.append("Buy");
    btn.insertAdjacentHTML(
      "beforeend",
      nimiqIconUseMarkup("nq-hexagon", {
        width: 16,
        height: 14,
        class: "wardrobe-shop__nim",
      })
    );
    btn.append(`${price} NIM`);
    btn.onclick = () => void buyEntry(entry);
    return btn;
  }

  /** Repaint only the name + button, so the WebGL doll and tiles stay mounted. */
  function syncShopDetail(): void {
    const host = body.querySelector(".wardrobe-shop__detail-info");
    const entry = featuredEntries().find((e) => e.cosmeticSku === selectedShopSku);
    if (!host || !entry) return;
    const name = document.createElement("div");
    name.className = "wardrobe-shop__name";
    name.textContent = entry.displayName;
    const slot = document.createElement("div");
    slot.className = "wardrobe-shop__slot";
    slot.textContent = shopSlotLabel(entry.slot);
    const was = entry.dealPct && !entry.owned ? shopPriceNim(entry.listPriceLuna ?? "") : null;
    if (was) {
      const old = document.createElement("s");
      old.textContent = `${was} NIM`;
      slot.append(" · ", old);
    }
    host.replaceChildren(name, slot, renderShopAction(entry));
  }

  function renderShopRefreshClock(): HTMLElement {
    const clock = document.createElement("span");
    clock.className = "wardrobe-shop__clock";
    clock.innerHTML = nimiqIconUseMarkup("nq-stopwatch", { width: 13, height: 13 });
    clock.append(shopRefreshLabel());
    return clock;
  }

  function renderShopShelf(layout: HTMLElement, featured: ShopEntry[]): void {
    const rotates = shopRotatesDaily(data?.shop ?? [], featured);
    const head = document.createElement("div");
    head.className = "wardrobe-shop__head";
    const heading = document.createElement("h3");
    heading.className = "wardrobe-shop__heading";
    heading.textContent = rotates ? "Today" : "Shop";
    head.appendChild(heading);
    if (rotates) head.appendChild(renderShopRefreshClock());

    const grid = document.createElement("div");
    grid.className = "wardrobe-shop__grid";
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Cosmetics on sale");
    for (const entry of featured) grid.appendChild(renderShopTile(entry));
    if (rotates) {
      const more = document.createElement("div");
      more.className = "wardrobe-shop__tile wardrobe-shop__tile--more";
      more.textContent = "More tomorrow";
      grid.appendChild(more);
    }

    const detail = document.createElement("div");
    detail.className = "wardrobe-shop__detail";
    const dollHost = document.createElement("div");
    dollHost.className = "wardrobe-shop__preview";
    const info = document.createElement("div");
    info.className = "wardrobe-shop__detail-info";
    detail.append(dollHost, info);
    layout.append(head, grid, detail);
  }

  function renderShopEmpty(layout: HTMLElement, headingText: string): void {
    const empty = document.createElement("div");
    empty.className = "wardrobe-shop__empty";
    const dollHost = document.createElement("div");
    dollHost.className = "wardrobe-shop__preview";
    const heading = document.createElement("h3");
    heading.className = "wardrobe-shop__heading";
    heading.textContent = headingText;
    empty.append(dollHost, heading);
    if (opts.onOpenAchievements) {
      const earn = document.createElement("button");
      earn.type = "button";
      earn.className = "wardrobe-shop__action wardrobe-shop__action--earn";
      earn.textContent = "Earn free styles";
      earn.onclick = () => opts.onOpenAchievements?.();
      empty.appendChild(earn);
    }
    layout.appendChild(empty);
  }

  function renderShaperLink(layout: HTMLElement): void {
    if (!opts.onVisitCosmeticShop || !isShaperReachable()) return;
    const link = document.createElement("button");
    link.type = "button";
    link.className = "wardrobe-shop__shaper";
    const label = document.createElement("span");
    label.textContent = "Visit The Shaper";
    link.appendChild(label);
    link.insertAdjacentHTML(
      "beforeend",
      nimiqIconUseMarkup("nq-arrow-right-small", { width: 12, height: 12 })
    );
    link.onclick = () => opts.onVisitCosmeticShop?.();
    layout.appendChild(link);
  }

  function renderShopTab(): void {
    clearBagHost();
    const layout = document.createElement("div");
    layout.className = "wardrobe-shop";
    const open = isShopPubliclyOpen();
    const featured = open ? featuredEntries() : [];
    const selected =
      featured.find((e) => e.cosmeticSku === selectedShopSku) ??
      featured.find((e) => !e.owned) ??
      featured[0];

    if (selected) {
      renderShopShelf(layout, featured);
    } else {
      revertAllPreview();
      renderShopEmpty(layout, open ? "Nothing on sale today" : SHOP_COMING_SOON_HEADING);
    }
    renderShaperLink(layout);
    body.replaceChildren(layout);
    renderDollPreview(layout.querySelector<HTMLElement>(".wardrobe-shop__preview")!, true);
    if (!selected) return;
    // A refresh can land after the profile closed; do not dress the in-world avatar then.
    if (container.hidden) {
      selectedShopSku = selected.cosmeticSku;
      syncShopDetail();
    } else {
      selectShopEntry(selected);
    }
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
    // Shop try-ons must not read as equipped items on the Wardrobe doll.
    if (view === "shop" && next !== "shop") revertAllPreview();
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
