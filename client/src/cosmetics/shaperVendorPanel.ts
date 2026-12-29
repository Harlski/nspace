/**
 * The Shaper vendor menu: Hexley's panel in The Shaper. One place to browse every slot, try a
 * Look on yourself (local preview), buy it (Cosmetic Unlock checkout) and equip it.
 */
import {
  fetchPublishedShop,
  fetchWardrobe,
  invalidateWardrobeCache,
  updateLoadoutSlot,
  type ShopEntry,
  type WardrobeLoadout,
} from "./api.js";
import type { AtelierTab, CosmeticGallerySlot } from "./galleryTypes.js";
import { cosmeticThumbnailDataUrl } from "./cosmeticThumbnail.js";
import { deployableEmoji } from "./cosmeticLooks.js";
import { createPresetSwatch } from "./presetSwatch.js";
import { claimFreeItem } from "../membership/api.js";
import { t as tr } from "@nspace/i18n";
import { openShaperCheckout } from "./shaperCheckout.js";
import { loadCachedSession } from "../auth/session.js";
import { formatWalletAddressGap4 } from "../formatWalletAddress.js";
import { formatLunaAsNimLabel } from "../unlockPad/nimLuna.js";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { gameWindow } from "../ui/window.js";
import "./shaper.css";

/** Portrait of Hexley, The Shaper's vendor (menu header + in-world avatar). */
export const ATELIER_NPC_FACE_URL = "/assets/shaper/vendor-face.png";

export type ShaperVendorHost = {
  /** Vendor display name from the room wire (defaults to "Hexley"). */
  npcName?: () => string | null;
  tryOn: (slot: CosmeticGallerySlot, presetId: string, label: string) => void;
  isTriedOn: (slot: CosmeticGallerySlot, presetId: string) => boolean;
  takeOff: (slot: CosmeticGallerySlot) => void;
  /** Hexley speaks in the world too (chat bubble over his head). */
  npcSay?: (text: string) => void;
  onLoadoutChanged?: () => void;
};

const TABS: ReadonlyArray<{ id: AtelierTab; label: string }> = [
  { id: "featured", label: "Featured" },
  { id: "aura", label: "Auras" },
  { id: "trail", label: "Trails" },
  { id: "nameplate", label: "Nameplates" },
  { id: "chatBubble", label: "Bubbles" },
  { id: "deployable", label: "Usables" },
  { id: "earned", label: "Earned" },
];

const LINES: Record<AtelierTab, string> = {
  featured: "Welcome in! Today's deal is up front at half price. It changes every day.",
  aura: "Auras glow at your feet wherever you go.",
  trail: "Trails only show while you're moving. Take a lap!",
  nameplate: "Your name, framed. Everyone sees it above you.",
  chatBubble: "Changes how your messages look, in the world and in chat.",
  deployable: "Use these from the Action Wheel, under Items. They're just for fun.",
  earned: "These can't be bought. Earn them through Achievements!",
};

const SLOT_LABEL: Record<string, string> = {
  aura: "Aura",
  trail: "Trail",
  nameplate: "Nameplate",
  chatBubble: "Chat bubble",
  deployable: "Usable",
};

const LOADOUT_KEY: Record<string, keyof WardrobeLoadout> = {
  aura: "auraSku",
  nameplate: "nameplateSku",
  chatBubble: "chatBubbleSku",
  trail: "trailSku",
};

const RARITY_ORDER = { legendary: 0, epic: 1, rare: 2, common: 3 } as const;

function isEarnedEntry(e: ShopEntry): boolean {
  return e.collection.trim().toLowerCase() === "achievements";
}

function cap(s: string): string {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function thumb(entry: ShopEntry): HTMLElement {
  const url = cosmeticThumbnailDataUrl(entry.presetId);
  if (url) {
    const img = el("img", "shaper-thumb");
    img.src = url;
    img.alt = "";
    return img;
  }
  const ph = el("div", "shaper-thumb shaper-thumb--ph");
  if (entry.slot === "deployable") {
    ph.textContent = deployableEmoji(entry.presetId);
  } else {
    // Older (achievement) Presets: reuse the Wardrobe swatch art.
    ph.append(createPresetSwatch(entry.presetId, entry.slot));
  }
  return ph;
}

function button(cls: string, label: string, run: () => void): HTMLButtonElement {
  const b = el("button", cls, label);
  b.type = "button";
  b.addEventListener("click", run);
  return b;
}

export type ShaperVendorPanel = {
  open: (tab?: AtelierTab, presetId?: string) => void;
  close: () => void;
  isOpen: () => boolean;
};

export function createShaperVendorPanel(
  host: HTMLElement,
  api: ShaperVendorHost
): ShaperVendorPanel {
  let tab: AtelierTab = "featured";
  let selected: string | null = null;
  /** Opened from a showcase: only this one item, until the player asks for the rest. */
  let direct = false;
  let shop: ShopEntry[] = [];
  let featured: ShopEntry[] = [];
  let owned = new Set<string>();
  let loadout: WardrobeLoadout | null = null;
  let signedIn = true;
  let freeItems = 0;
  let busy = false;
  let loadSeq = 0;

  // Beside the player: what they try on is on their own avatar.
  const w = gameWindow({ parent: host, id: "shaper", className: "shaper-shop", dock: true, onClose: close });
  const face = el("img", "shaper-shop__face");
  face.src = ATELIER_NPC_FACE_URL;
  face.alt = "";
  const racks = el("select", "gw__input shaper-shop__rack");
  racks.setAttribute("aria-label", "What to look at");
  for (const t of TABS) {
    const o = el("option", "", t.label);
    o.value = t.id;
    racks.append(o);
  }
  racks.addEventListener("change", () => {
    direct = false;
    tab = racks.value as AtelierTab;
    selected = null;
    say(LINES[tab]);
    render();
    w.pages.first();
  });
  w.head.title.before(face);
  w.head.close.before(racks);
  const lookEl = el("div", "shaper-shop__look");
  const sayEl = el("p", "shaper-shop__say");
  sayEl.setAttribute("role", "status");
  w.head.root.after(lookEl, sayEl);
  const gridEl = w.body;
  gridEl.classList.add("shaper-shop__grid");
  const actions = el("div", "shaper-shop__actions");
  w.foot.append(actions);

  function say(text: string, inWorld = false): void {
    sayEl.textContent = text;
    if (inWorld) api.npcSay?.(text);
  }

  const empty = (text: string): HTMLElement => el("p", "gw__text shaper-shop__empty", text);

  function rows(): ShopEntry[] {
    if (tab === "earned") return shop.filter(isEarnedEntry);
    const buyable = shop.filter((e) => !isEarnedEntry(e));
    if (tab === "featured") {
      if (featured.length) return featured;
      return [...buyable]
        .filter((e) => e.rarity === "legendary" || e.rarity === "epic")
        .slice(0, 6);
    }
    return buyable
      .filter((e) => e.slot === tab)
      .sort(
        (a, b) =>
          (RARITY_ORDER[a.rarity ?? "common"] ?? 4) - (RARITY_ORDER[b.rarity ?? "common"] ?? 4)
      );
  }

  async function load(): Promise<void> {
    const seq = ++loadSeq;
    if (!shop.length) gridEl.replaceChildren(empty("Hexley is fetching the racks…"));
    try {
      const w = await fetchWardrobe({ force: true });
      if (seq !== loadSeq) return;
      signedIn = true;
      shop = w.shop;
      featured = w.featured ?? [];
      owned = new Set(w.entitlements.map((e) => e.cosmeticSku));
      loadout = w.loadout;
      freeItems = w.freeItems ?? 0;
    } catch {
      try {
        const pub = await fetchPublishedShop();
        if (seq !== loadSeq) return;
        signedIn = false;
        shop = pub;
        featured = [];
        owned = new Set();
        loadout = null;
        freeItems = 0;
      } catch (e) {
        if (seq !== loadSeq) return;
        gridEl.replaceChildren(empty(`Couldn't load the shop (${String((e as Error).message ?? e)}).`));
        return;
      }
    }
    render();
  }

  function render(): void {
    if (w.root.hidden) return;
    racks.value = tab;
    const list = rows();
    if (!list.some((r) => r.presetId === selected)) {
      // A showcase must never substitute the first item while the rack is loading.
      if (direct) {
        gridEl.hidden = false;
        gridEl.replaceChildren(empty(shop.length ? "This look is unavailable." : "Hexley is fetching the racks…"));
        renderDetail(null);
        return;
      }
      selected = list[0]?.presetId ?? null;
    }
    gridEl.hidden = direct;
    gridEl.replaceChildren(...(list.length ? list.map(tile) : [empty("Nothing on this rack yet.")]));
    renderDetail(list.find((r) => r.presetId === selected) ?? null);
  }

  function tile(r: ShopEntry): HTMLElement {
    const b = button(`shaper-shop__tile shaper-shop__tile--${r.rarity ?? "common"}`, "", () => {
      selected = r.presetId;
      say(r.description || LINES[tab]);
      for (const other of gridEl.querySelectorAll<HTMLElement>("[data-preset]")) {
        other.setAttribute("aria-pressed", String(other.dataset.preset === selected));
      }
      renderDetail(r);
    });
    b.dataset.preset = r.presetId;
    b.setAttribute("aria-pressed", String(r.presetId === selected));
    b.title = r.displayName;
    const own = owned.has(r.cosmeticSku);
    const price = formatLunaAsNimLabel(r.priceLuna);
    const status = own ? "Owned" : isEarnedEntry(r) ? "Earn it" : price ? `${price} NIM` : "Free";
    b.setAttribute("aria-label", `${r.displayName}, ${SLOT_LABEL[r.slot] ?? r.slot}, ${status}`);
    b.append(thumb(r), el("small", own ? "shaper-shop__owned" : "", status));
    if (r.dealPct && !own) b.append(el("span", "shaper-shop__off", `-${r.dealPct}%`));
    return b;
  }

  function renderDetail(it: ShopEntry | null): void {
    lookEl.hidden = !it;
    if (!it) {
      lookEl.replaceChildren();
      actions.replaceChildren();
      return;
    }
    const slot = it.slot as CosmeticGallerySlot;
    const own = owned.has(it.cosmeticSku);
    const earned = isEarnedEntry(it);
    const price = formatLunaAsNimLabel(it.priceLuna);
    const rarity = earned ? "earned" : it.rarity ?? "common";
    const words = el("div", "shaper-shop__words");
    const meta = el("div", "shaper-shop__meta");
    meta.append(
      el("b", `shaper-shop__rarity shaper-shop__rarity--${rarity}`, cap(rarity)),
      ` · ${SLOT_LABEL[it.slot] ?? it.slot}`
    );
    words.append(el("h3", "shaper-shop__name", it.displayName), meta);
    if (it.listPriceLuna && !own) {
      const deal = el("div", "shaper-shop__deal");
      deal.append(el("s", "", formatLunaAsNimLabel(it.listPriceLuna)), ` ${price} NIM`);
      words.append(deal);
    }
    lookEl.replaceChildren(thumb(it), words);
    if (direct) {
      lookEl.append(
        button("gw__btn", "See all", () => {
          direct = false;
          render();
          const mine = gridEl.querySelector(`[data-preset="${CSS.escape(it.presetId)}"]`);
          if (mine) w.pages.show(mine);
        })
      );
    }

    const triedOn = api.isTriedOn(slot, it.presetId);
    const tryBtn = button("gw__btn", triedOn ? "Take off" : slot === "deployable" ? "Preview" : "Try on", () => {
      if (api.isTriedOn(slot, it.presetId)) {
        api.takeOff(slot);
        say("Back to your usual look.");
      } else {
        api.tryOn(slot, it.presetId, it.displayName);
        say(
          slot === "trail"
            ? "Take a few steps. Trails only show while you move!"
            : slot === "chatBubble"
              ? "Say something in chat to see it!"
              : "Have a look. That's how you'd look!"
        );
      }
      renderDetail(it);
    });

    const main = button("gw__btn shaper-shop__buy", "", () => {});
    if (earned && !own) {
      main.textContent = "Earn it";
      main.title = "Unlock it with Achievements";
      main.disabled = true;
    } else if (own && slot === "deployable") {
      main.textContent = "In your Bag";
      main.disabled = true;
    } else if (own) {
      const key = LOADOUT_KEY[slot];
      const equipped = key && loadout ? loadout[key] === it.cosmeticSku : false;
      main.textContent = equipped ? "Unequip" : "Equip";
      main.addEventListener("click", () => void equip(it, equipped ? null : it.cosmeticSku));
    } else if (!signedIn) {
      main.textContent = "Sign in to buy";
      main.disabled = true;
    } else {
      main.textContent = price ? `Buy · ${price} NIM` : "Get";
      main.addEventListener("click", () => buy(it));
    }
    if (busy) main.disabled = true;
    actions.replaceChildren(tryBtn, main);
    if (freeItems > 0 && signedIn && !own && !earned && price) {
      const free = button("gw__btn", `${tr("membership.useFreeItem")} (${freeItems})`, () => void takeFree(it));
      free.disabled = busy;
      actions.prepend(free);
    }
  }

  async function equip(it: ShopEntry, sku: string | null): Promise<void> {
    busy = true;
    render();
    try {
      const r = await updateLoadoutSlot(it.slot, sku);
      loadout = r.loadout;
      api.takeOff(it.slot as CosmeticGallerySlot);
      api.onLoadoutChanged?.();
      say(sku ? `Done! You're wearing ${it.displayName}.` : "Unequipped.", Boolean(sku));
    } catch (e) {
      say(`Hmm, that didn't work: ${String((e as Error).message ?? e)}`);
    } finally {
      busy = false;
      render();
    }
  }

  async function takeFree(it: ShopEntry): Promise<void> {
    busy = true;
    render();
    try {
      await claimFreeItem(it.cosmeticSku);
      invalidateWardrobeCache();
      owned.add(it.cosmeticSku);
      freeItems--;
      say(`It's yours! ${it.displayName} is in your Wardrobe.`, true);
    } catch {
      say("Hmm, that didn't work. Try again in a moment.");
    } finally {
      busy = false;
      render();
    }
  }

  function buy(it: ShopEntry): void {
    const slot = it.slot as CosmeticGallerySlot;
    say("Excellent choice! Let's wrap it up.");
    openShaperCheckout(
      {
        cosmeticSku: it.cosmeticSku,
        presetId: it.presetId,
        slot: it.slot,
        slotLabel: SLOT_LABEL[it.slot] ?? it.slot,
        displayName: it.displayName,
        rarity: it.rarity ?? "common",
        priceLabel: formatLunaAsNimLabel(it.priceLuna),
        ...(it.listPriceLuna ? { listPriceLabel: formatLunaAsNimLabel(it.listPriceLuna) } : {}),
        thumb: () => thumb(it),
        equippable: slot !== "deployable",
      },
      {
        parent: host,
        over: "shaper",
        payerLabel: formatWalletAddressGap4(loadCachedSession()?.address ?? ""),
        equip: async () => {
          const r = await updateLoadoutSlot(it.slot, it.cosmeticSku);
          loadout = r.loadout;
          api.takeOff(slot);
          api.onLoadoutChanged?.();
          render();
        },
        onUnlocked: () => {
          invalidateWardrobeCache();
          owned.add(it.cosmeticSku);
          say(`It's yours! ${it.displayName} is in your Wardrobe.`, true);
          void load();
        },
      }
    );
  }

  function open(nextTab: AtelierTab = "featured", presetId?: string): void {
    direct = !!presetId;
    tab = nextTab;
    selected = presetId ?? null;
    say(LINES[tab]);
    w.head.title.textContent = api.npcName?.() || "Hexley";
    if (w.root.hidden) {
      windowOpened("shaper", close);
      w.root.hidden = false;
    }
    render();
    w.pages.first();
    void load();
  }

  function close(): void {
    if (w.root.hidden) return;
    w.root.hidden = true;
    windowClosed("shaper");
    loadSeq++;
  }

  return { open, close, isOpen: () => !w.root.hidden };
}
