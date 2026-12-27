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

function thumb(entry: ShopEntry, size: "sm" | "lg"): HTMLElement {
  const url = cosmeticThumbnailDataUrl(entry.presetId);
  if (url) {
    const img = el("img", `shaper-vendor__thumb shaper-vendor__thumb--${size}`);
    img.src = url;
    img.alt = "";
    return img;
  }
  const ph = el("div", `shaper-vendor__thumb shaper-vendor__thumb--${size} shaper-vendor__thumb--ph`);
  if (entry.slot === "deployable") {
    ph.textContent = deployableEmoji(entry.presetId);
  } else {
    // Older (achievement) Presets: reuse the Wardrobe swatch art.
    ph.append(createPresetSwatch(entry.presetId, entry.slot));
  }
  return ph;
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
  let root: HTMLElement | null = null;
  let tab: AtelierTab = "featured";
  let selected: string | null = null;
  let shop: ShopEntry[] = [];
  let featured: ShopEntry[] = [];
  let owned = new Set<string>();
  let loadout: WardrobeLoadout | null = null;
  let signedIn = true;
  let freeItems = 0;
  let busy = false;
  let loadSeq = 0;

  let sayEl: HTMLElement;
  let tabsEl: HTMLElement;
  let gridEl: HTMLElement;
  let detailEl: HTMLElement;

  function say(text: string, inWorld = false): void {
    if (sayEl) sayEl.textContent = text;
    if (inWorld) api.npcSay?.(text);
  }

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
    gridEl.replaceChildren(el("div", "shaper-vendor__empty", "Hexley is fetching the racks…"));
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
        gridEl.replaceChildren(
          el("div", "shaper-vendor__empty", `Couldn't load the shop (${String((e as Error).message ?? e)}).`)
        );
        return;
      }
    }
    render();
  }

  function render(): void {
    if (!root) return;
    tabsEl.replaceChildren(
      ...TABS.map((t) => {
        const b = el("button", "shaper-vendor__tab", t.label);
        b.type = "button";
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(t.id === tab));
        b.addEventListener("click", () => {
          root?.classList.remove("shaper-vendor--direct");
          gridEl.scrollTop = 0;
          tab = t.id;
          selected = null;
          say(LINES[tab]);
          render();
        });
        return b;
      })
    );
    const list = rows();
    if (!list.some((r) => r.presetId === selected)) {
      // A showcase must never substitute the first item while the rack is loading.
      if (root.classList.contains("shaper-vendor--direct")) {
        gridEl.replaceChildren(el("div", "shaper-vendor__empty", "This look is unavailable."));
        renderDetail(null);
        return;
      }
      selected = list[0]?.presetId ?? null;
    }
    if (!list.length) {
      gridEl.replaceChildren(el("div", "shaper-vendor__empty", "Nothing on this rack yet."));
    } else {
      gridEl.replaceChildren(
        ...list.map((r) => {
          const b = el("button", `shaper-vendor__item shaper-vendor__item--${r.rarity ?? "common"}`);
          b.type = "button";
          b.setAttribute("aria-pressed", String(r.presetId === selected));
          if (r.dealPct) b.classList.add("shaper-vendor__item--deal");
          b.append(thumb(r, "sm"), el("b", "", r.displayName));
          const own = owned.has(r.cosmeticSku);
          const price = formatLunaAsNimLabel(r.priceLuna);
          const small = el(
            "small",
            own ? "shaper-vendor__owned" : "",
            own ? "Owned" : isEarnedEntry(r) ? "Achievement" : price ? `${price} NIM` : "Free"
          );
          if (!own && r.listPriceLuna) {
            small.prepend(el("s", "shaper-vendor__was", formatLunaAsNimLabel(r.listPriceLuna)), " ");
          }
          b.append(small);
          b.addEventListener("click", () => {
            selected = r.presetId;
            render();
          });
          return b;
        })
      );
    }
    renderDetail(list.find((r) => r.presetId === selected) ?? null);
  }

  function renderDetail(it: ShopEntry | null): void {
    detailEl.replaceChildren();
    if (!it) return;
    const slot = it.slot as CosmeticGallerySlot;
    const own = owned.has(it.cosmeticSku);
    const earned = isEarnedEntry(it);
    const price = formatLunaAsNimLabel(it.priceLuna);
    const rarity = earned ? "earned" : it.rarity ?? "common";
    const meta = el("div", "shaper-vendor__meta");
    meta.append(
      el("span", `shaper-vendor__rarity shaper-vendor__rarity--${rarity}`, cap(rarity)),
      el("span", "", ` · ${SLOT_LABEL[it.slot] ?? it.slot}`)
    );
    detailEl.append(thumb(it, "lg"), el("h3", "", it.displayName), meta);
    if (it.listPriceLuna && !own) {
      const deal = el("div", "shaper-vendor__deal");
      deal.append(el("s", "", formatLunaAsNimLabel(it.listPriceLuna)), ` ${price} NIM`);
      detailEl.append(deal);
    }
    if (it.description) detailEl.append(el("p", "shaper-vendor__desc", it.description));

    const triedOn = api.isTriedOn(slot, it.presetId);
    const tryBtn = el(
      "button",
      "shaper-vendor__btn shaper-vendor__btn--try",
      triedOn ? "Take off" : slot === "deployable" ? "Preview on me" : "Try on"
    );
    tryBtn.type = "button";
    tryBtn.addEventListener("click", () => {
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
      render();
    });
    detailEl.append(tryBtn);

    const main = el("button", "shaper-vendor__btn shaper-vendor__btn--buy");
    main.type = "button";
    if (earned && !own) {
      main.textContent = "Unlock via Achievements";
      main.disabled = true;
    } else if (own && slot === "deployable") {
      main.textContent = "Owned · use from Items";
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
    detailEl.append(main);
    if (freeItems > 0 && signedIn && !own && !earned && price) {
      const free = el("button", "shaper-vendor__btn shaper-vendor__btn--free", `${tr("membership.useFreeItem")} (${freeItems})`);
      free.type = "button";
      free.disabled = busy;
      free.addEventListener("click", () => void takeFree(it));
      detailEl.append(free);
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
        thumb: () => thumb(it, "lg"),
        equippable: slot !== "deployable",
      },
      {
        vendorName: api.npcName?.() || "Hexley",
        vendorFaceUrl: ATELIER_NPC_FACE_URL,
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

  function onKey(e: KeyboardEvent): void {
    if (e.key === "Escape" && root) {
      e.stopPropagation();
      close();
    }
  }

  function build(): void {
    root = el("div", "shaper-vendor");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "The Shaper: Hexley's shop");
    const card = el("div", "shaper-vendor__card");

    const head = el("div", "shaper-vendor__npc");
    const face = el("img", "shaper-vendor__face");
    face.src = ATELIER_NPC_FACE_URL;
    face.alt = "";
    const who = el("div", "shaper-vendor__who");
    const name = api.npcName?.() || "Hexley";
    root.setAttribute("aria-label", `The Shaper: ${name}'s shop`);
    who.append(el("h2", "", name), el("div", "shaper-vendor__role", "Keeper of The Shaper"));
    const closeBtn = el("button", "shaper-vendor__close", "✕");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.addEventListener("click", close);
    sayEl = el("div", "shaper-vendor__say", LINES[tab]);
    head.append(face, who, closeBtn, sayEl);

    tabsEl = el("div", "shaper-vendor__tabs");
    tabsEl.setAttribute("role", "tablist");
    gridEl = el("div", "shaper-vendor__grid");
    detailEl = el("div", "shaper-vendor__detail");
    const body = el("div", "shaper-vendor__body");
    body.append(gridEl, detailEl);
    card.append(head, tabsEl, body);
    root.append(card);
    // Keep clicks inside the panel from reaching the game canvas (walk-to-tap).
    for (const ev of ["pointerdown", "mousedown", "click", "wheel", "touchstart"] as const) {
      root.addEventListener(ev, (e) => e.stopPropagation());
    }
    host.appendChild(root);
    document.addEventListener("keydown", onKey, true);
  }

  function open(nextTab: AtelierTab = "featured", presetId?: string): void {
    if (!root) build();
    root?.classList.toggle("shaper-vendor--direct", !!presetId);
    tab = nextTab;
    selected = presetId ?? null;
    say(LINES[tab]);
    render();
    void load();
  }

  function close(): void {
    if (!root) return;
    document.removeEventListener("keydown", onKey, true);
    root.remove();
    root = null;
    loadSeq++;
  }

  return { open, close, isOpen: () => root !== null };
}
