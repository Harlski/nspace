/**
 * The Shaper checkout: the screen a player sees from "Buy" to "It's yours!".
 *
 * One controller runs the purchase (review → wallet → confirming → unlocked, or failed) and the
 * Reveal screen draws it: a dark full-screen stage where the item is hidden until the payment
 * confirms. Five reveal variations are switchable in dev builds while one is picked, plus a
 * "Simulate" toggle that walks the screens without paying.
 *
 * 1 Spotlight  silhouette under a spotlight, revealed in colour with turning rays
 * 2 Vault      sealed in a hexagon vault whose halves split open
 * 3 Curtain    behind stage curtains that part
 * 4 Card       a face-down Shaper card that flips over
 * 5 Aura       a ring in the item's rarity colour fills, then bursts
 */
import type { UnlockIntentWire } from "./api.js";
import {
  createCosmeticUnlockIntent,
  payCosmeticUnlockIntent,
  waitForCosmeticUnlock,
  type CosmeticUnlockFailure,
} from "./unlockCheckout.js";

export const CHECKOUT_DESIGNS = ["spotlight", "vault", "curtain", "card", "aura"] as const;
export type CheckoutDesign = (typeof CHECKOUT_DESIGNS)[number];
const DESIGN_LABEL: Record<CheckoutDesign, string> = {
  spotlight: "1 Spotlight",
  vault: "2 Vault",
  curtain: "3 Curtain",
  card: "4 Card",
  aura: "5 Aura",
};

export type CheckoutPhase = "review" | "wallet" | "confirming" | "unlocked" | "failed";

export type CheckoutItem = {
  cosmeticSku: string;
  presetId: string;
  slot: string;
  slotLabel: string;
  displayName: string;
  rarity: string;
  priceLabel: string;
  /** Builds a fresh thumbnail element (image, swatch or emoji). */
  thumb: () => HTMLElement;
  /** False for usables (they live in Items, nothing to equip). */
  equippable: boolean;
};

export type CheckoutHost = {
  vendorName: string;
  vendorFaceUrl: string;
  /** Short payer label, e.g. "NQ07 …0001". */
  payerLabel?: string;
  equip: (item: CheckoutItem) => Promise<void>;
  onUnlocked: (item: CheckoutItem) => void;
  onClosed?: () => void;
};

type State = {
  phase: CheckoutPhase;
  item: CheckoutItem;
  intent: UnlockIntentWire | null;
  confirmStartedAt: number;
  failure: CosmeticUnlockFailure | null;
  equipped: boolean;
  equipping: boolean;
};

type Actions = {
  pay: () => void;
  close: () => void;
  checkAgain: () => void;
  equip: () => void;
};

const DESIGN_KEY = "nspace.shaperCheckoutDesign";
const SIMULATE_KEY = "nspace.shaperCheckoutSimulate";

function readDesign(): CheckoutDesign {
  try {
    const v = localStorage.getItem(DESIGN_KEY);
    if (v && (CHECKOUT_DESIGNS as readonly string[]).includes(v)) return v as CheckoutDesign;
  } catch {
    /* ignore */
  }
  return "spotlight";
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

function button(cls: string, text: string, onClick: () => void, disabled = false): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  b.disabled = disabled;
  b.addEventListener("click", onClick);
  return b;
}

/** Live "12s" counter while confirming (updated in place, not by re-render). */
function elapsed(state: State, prefix = ""): HTMLElement {
  const s = el("span", "shaper-co__elapsed");
  s.dataset.since = String(state.confirmStartedAt);
  s.dataset.prefix = prefix;
  s.textContent = `${prefix}0s`;
  return s;
}

function primaryFor(s: State, a: Actions, cls: string): HTMLElement | null {
  switch (s.phase) {
    case "review":
      return button(cls, `Pay ${s.item.priceLabel} NIM`, a.pay);
    case "unlocked":
      if (!s.item.equippable) return button(cls, "Done", a.close);
      if (s.equipped) return button(cls, "Wearing it ✓", a.close);
      return button(cls, s.equipping ? "Putting it on…" : "Wear it now", a.equip, s.equipping);
    case "failed":
      if (s.failure?.reason === "timeout") return button(cls, "Check again", a.checkAgain);
      return button(cls, "Try again", a.pay);
    default:
      return null;
  }
}

function secondaryFor(s: State, a: Actions, cls: string): HTMLElement | null {
  if (s.phase === "review") return button(cls, "Not now", a.close);
  if (s.phase === "unlocked") return s.item.equippable ? button(cls, "Keep browsing", a.close) : null;
  if (s.phase === "failed") return button(cls, "Close", a.close);
  if (s.phase === "confirming") return button(cls, "Close (it'll still unlock)", a.close);
  return null;
}

function failureHeadline(s: State): string {
  if (s.failure?.reason === "cancelled") return "Payment cancelled";
  if (s.failure?.reason === "timeout") return "Still confirming";
  return "Something went wrong";
}

// ---- Reveal (five variations) ---------------------------------------------------------------

const RARITY_COLOR: Record<string, string> = {
  legendary: "#fbbf24",
  epic: "#c084fc",
  rare: "#38bdf8",
  common: "#cbd5e1",
};

const PROGRESS: Record<CheckoutPhase, number> = {
  review: 0,
  wallet: 30,
  confirming: 70,
  unlocked: 100,
  failed: 0,
};

/** The item plus whatever hides it until unlocked, per variation. */
function revealItem(s: State, variant: CheckoutDesign): HTMLElement {
  const item = el("div", "shaper-co-reveal__item");
  if (variant === "card") {
    const card = el("div", "rv-cardface");
    const inner = el("div", "rv-card__inner");
    const back = el("div", "rv-card__back");
    back.append(el("span", "rv-card__mark", "✦"), el("span", "rv-card__brand", "THE SHAPER"));
    const front = el("div", "rv-card__front");
    const art = el("div", "rv-card__art");
    art.append(s.item.thumb());
    front.append(el("div", "rv-card__rarity", s.item.rarity), art, el("div", "rv-card__label", s.item.displayName));
    inner.append(back, front);
    card.append(inner, el("div", "rv-card__shine"));
    item.append(card);
    return item;
  }
  const art = el("div", "shaper-co-reveal__art");
  art.append(s.item.thumb());
  item.append(art);
  if (variant === "vault") {
    item.append(el("div", "rv-vault__half rv-vault__half--l"), el("div", "rv-vault__half rv-vault__half--r"), el("div", "rv-vault__seam"));
  } else if (variant === "curtain") {
    item.append(el("div", "rv-drape rv-drape--l"), el("div", "rv-drape rv-drape--r"), el("div", "rv-drape__valance"));
  } else if (variant === "aura") {
    const ring = el("div", "rv-ring");
    ring.style.setProperty("--p", `${PROGRESS[s.phase]}`);
    item.prepend(ring);
    if (s.phase === "unlocked") item.append(el("div", "rv-ring__burst"));
  }
  return item;
}

function renderReveal(s: State, a: Actions, variant: CheckoutDesign): HTMLElement {
  const stage = el("div", `shaper-co-reveal rv-${variant} is-${s.phase}`);
  stage.style.setProperty("--rarity", RARITY_COLOR[s.item.rarity] ?? RARITY_COLOR.common!);
  stage.append(el("div", "shaper-co-reveal__rays"), el("div", "shaper-co-reveal__spot"));
  const banner = el(
    "div",
    "shaper-co-reveal__banner",
    s.phase === "unlocked"
      ? variant === "aura"
        ? `${s.item.rarity.toUpperCase()} UNLOCKED`
        : "UNLOCKED"
      : s.phase === "failed"
        ? failureHeadline(s).toUpperCase()
        : s.item.rarity.toUpperCase()
  );
  const name = el("div", "shaper-co-reveal__name", s.item.displayName);
  const sub = el(
    "div",
    "shaper-co-reveal__sub",
    s.phase === "review"
      ? `${s.item.slotLabel} · ${s.item.priceLabel} NIM`
      : s.phase === "wallet"
        ? "Approve the payment in your wallet"
        : s.phase === "confirming"
          ? "Revealing once the network confirms"
          : s.phase === "unlocked"
            ? "Added to your Wardrobe"
            : s.failure?.message ?? ""
  );
  if (s.phase === "confirming") sub.append(" · ", elapsed(s));
  const progress = el("div", "shaper-co-reveal__progress");
  const fill = el("div", "shaper-co-reveal__fill");
  fill.style.width = `${PROGRESS[s.phase]}%`;
  progress.append(fill);
  const actions = el("div", "shaper-co-reveal__actions");
  const sec = secondaryFor(s, a, "shaper-co-reveal__btn");
  const pri = primaryFor(s, a, "shaper-co-reveal__btn shaper-co-reveal__btn--primary");
  if (sec) actions.append(sec);
  if (pri) actions.append(pri);
  stage.append(banner, revealItem(s, variant), name, sub, progress, actions);
  return stage;
}

// ---- Controller ----------------------------------------------------------------------------

export type ShaperCheckout = {
  /** Dev / screenshots: jump straight to a phase with fake data. */
  showPhase: (phase: CheckoutPhase, failure?: CosmeticUnlockFailure["reason"]) => void;
  close: () => void;
  isOpenFor: (cosmeticSku: string) => boolean;
};

let current: { sku: string; close: () => void } | null = null;

export function isShaperCheckoutOpenFor(cosmeticSku: string): boolean {
  return current?.sku.toLowerCase() === cosmeticSku.toLowerCase();
}

export function openShaperCheckout(item: CheckoutItem, host: CheckoutHost): ShaperCheckout {
  current?.close();
  let design = readDesign();
  let simulate = false;
  try {
    simulate = import.meta.env.DEV && localStorage.getItem(SIMULATE_KEY) === "1";
  } catch {
    /* ignore */
  }
  const state: State = {
    phase: "review",
    item,
    intent: null,
    confirmStartedAt: Date.now(),
    failure: null,
    equipped: false,
    equipping: false,
  };
  let abort: AbortController | null = null;
  let closed = false;

  const overlay = el("div", "shaper-co");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", `Checkout: ${item.displayName}`);
  const body = el("div", "shaper-co__body");
  overlay.append(body);
  overlay.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target === overlay && state.phase !== "wallet") close();
  });
  overlay.addEventListener("keydown", (e) => e.stopPropagation());

  let devBar: HTMLElement | null = null;
  if (import.meta.env.DEV) {
    devBar = el("div", "shaper-co__dev");
    overlay.append(devBar);
  }

  const tick = window.setInterval(() => {
    for (const n of overlay.querySelectorAll<HTMLElement>(".shaper-co__elapsed")) {
      const since = Number(n.dataset.since ?? Date.now());
      n.textContent = `${n.dataset.prefix ?? ""}${Math.max(0, Math.round((Date.now() - since) / 1000))}s`;
    }
  }, 1000);

  const actions: Actions = {
    pay: () => void pay(),
    close: () => close(),
    checkAgain: () => void confirm(),
    equip: () => void equip(),
  };

  function renderDev(): void {
    if (!devBar) return;
    devBar.replaceChildren(el("span", "", "Design"));
    for (const d of CHECKOUT_DESIGNS) {
      const b = button(`shaper-co__devbtn${d === design ? " is-on" : ""}`, DESIGN_LABEL[d], () => {
        design = d;
        try {
          localStorage.setItem(DESIGN_KEY, d);
        } catch {
          /* ignore */
        }
        render();
      });
      devBar.append(b);
    }
    const sim = button(`shaper-co__devbtn${simulate ? " is-on" : ""}`, simulate ? "Simulate ✓" : "Simulate", () => {
      simulate = !simulate;
      try {
        localStorage.setItem(SIMULATE_KEY, simulate ? "1" : "0");
      } catch {
        /* ignore */
      }
      render();
    });
    sim.title = "Walk through the screens without paying";
    devBar.append(sim);
  }

  function render(): void {
    if (closed) return;
    overlay.className = `shaper-co shaper-co--reveal is-${state.phase}`;
    const view = renderReveal(state, actions, design);
    body.replaceChildren(view);
    renderDev();
  }

  function set(patch: Partial<State>): void {
    Object.assign(state, patch);
    render();
  }

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function pay(): Promise<void> {
    set({ phase: "wallet", failure: null, intent: null });
    if (simulate) {
      await wait(1800);
      if (closed) return;
      set({ intent: { intentId: "pi_simulated_0001", amountLuna: "100", amountNimLabel: item.priceLabel, recipient: "", memo: "" } });
      return void confirm();
    }
    const created = await createCosmeticUnlockIntent(item.cosmeticSku);
    if (closed) return;
    if (!created.ok) return set({ phase: "failed", failure: created });
    set({ intent: created.intent });
    const paid = await payCosmeticUnlockIntent(created.intent);
    if (closed) return;
    if (!paid.ok) return set({ phase: "failed", failure: paid });
    void confirm();
  }

  async function confirm(): Promise<void> {
    const intent = state.intent;
    if (!intent) return;
    set({ phase: "confirming", failure: null, confirmStartedAt: Date.now() });
    abort?.abort();
    abort = new AbortController();
    if (simulate) {
      await wait(4500);
      if (closed) return;
      set({ phase: "unlocked" });
      return;
    }
    const r = await waitForCosmeticUnlock(intent.intentId, item.cosmeticSku, { signal: abort.signal });
    if (closed) return;
    if (r.ok) {
      set({ phase: "unlocked" });
      host.onUnlocked(item);
    } else if (r.reason !== "cancelled") {
      set({ phase: "failed", failure: r });
    }
  }

  async function equip(): Promise<void> {
    set({ equipping: true });
    try {
      if (!simulate) await host.equip(item);
      set({ equipping: false, equipped: true });
    } catch {
      set({ equipping: false });
    }
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key === "Escape" && state.phase !== "wallet") {
      e.stopPropagation();
      close();
    }
  }

  function close(): void {
    if (closed) return;
    closed = true;
    // Closing while confirming does not cancel anything: the server keeps watching the
    // payment and main.ts shows the unlock when it lands.
    abort?.abort();
    window.clearInterval(tick);
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    if (current?.close === close) current = null;
    host.onClosed?.();
  }

  document.addEventListener("keydown", onKey, true);
  document.body.append(overlay);
  current = { sku: item.cosmeticSku, close };
  render();

  return {
    showPhase: (phase, failure) => {
      set({
        phase,
        intent:
          phase === "review"
            ? null
            : { intentId: "pi_8f3a2c91d0e4", amountLuna: "100", amountNimLabel: item.priceLabel, recipient: "", memo: "" },
        confirmStartedAt: Date.now() - 7000,
        failure:
          phase === "failed"
            ? {
                ok: false,
                reason: failure ?? "timeout",
                message:
                  failure === "cancelled"
                    ? "Payment cancelled."
                    : "It will unlock as soon as the network confirms it.",
              }
            : null,
      });
    },
    close,
    isOpenFor: (sku) => !closed && sku.toLowerCase() === item.cosmeticSku.toLowerCase(),
  };
}
