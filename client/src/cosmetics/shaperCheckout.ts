/**
 * The Shaper checkout: the screen a player sees from "Buy" to "It's yours!".
 *
 * One controller runs the purchase (review → wallet → confirming → unlocked, or failed) and the
 * Reveal screen draws it: a dark full-screen stage where the item stands as a silhouette under
 * a spotlight until the payment confirms, then flashes into colour. One wide gold action, with
 * the way out as a text link underneath.
 *
 * "Pay with your phone" swaps the item for a QR code: a standard `nimiq:` payment link (amount +
 * the intent memo as message) that Nimiq Pay's scanner pays directly; this screen keeps watching
 * the same intent until the server confirms it.
 */
import { isNimiqPayMiniApp } from "../auth/nimiq.js";
import { holdReload } from "../clientRefresh/safety.js";
import type { UnlockIntentWire, UnlockPhonePayWire } from "./api.js";
import {
  createCosmeticUnlockIntent,
  payCosmeticUnlockIntent,
  waitForCosmeticUnlock,
  type CosmeticUnlockFailure,
} from "./unlockCheckout.js";

export type CheckoutPhase = "review" | "wallet" | "qr" | "confirming" | "unlocked" | "failed";

export type CheckoutItem = {
  cosmeticSku: string;
  presetId: string;
  slot: string;
  slotLabel: string;
  displayName: string;
  rarity: string;
  priceLabel: string;
  /** Daily Deal: the normal price, shown struck through next to `priceLabel`. */
  listPriceLabel?: string;
  dealPct?: number;
  /** Builds a fresh thumbnail element (image, swatch or emoji). */
  thumb: () => HTMLElement;
  /** False for usables (they live in Items, nothing to equip). */
  equippable: boolean;
};

export type CheckoutHost = {
  vendorName: string;
  vendorFaceUrl: string;
  /** Short label of the wallet the item unlocks for, e.g. "NQ07 … 0001". */
  payerLabel?: string;
  equip: (item: CheckoutItem) => Promise<void>;
  onUnlocked: (item: CheckoutItem) => void;
  onClosed?: () => void;
};

type State = {
  phase: CheckoutPhase;
  item: CheckoutItem;
  intent: UnlockIntentWire | null;
  phonePay: UnlockPhonePayWire | null;
  /** Rendered QR (kept across re-renders; null while it is being drawn). */
  qrEl: HTMLElement | null;
  /** Hidden when already inside Nimiq Pay: the wallet is right here. */
  phoneOption: boolean;
  payerLabel: string;
  confirmStartedAt: number;
  failure: CosmeticUnlockFailure | null;
  equipped: boolean;
  equipping: boolean;
};

type Actions = {
  pay: () => void;
  payWithPhone: () => void;
  payHere: () => void;
  close: () => void;
  checkAgain: () => void;
  equip: () => void;
};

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
  if (s.phase === "qr") return button(cls, "Cancel", a.close);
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

// ---- Reveal --------------------------------------------------------------------------------

const RARITY_COLOR: Record<string, string> = {
  legendary: "#fbbf24",
  epic: "#c084fc",
  rare: "#38bdf8",
  common: "#cbd5e1",
};

const PROGRESS: Record<CheckoutPhase, number> = {
  review: 0,
  wallet: 30,
  qr: 30,
  confirming: 70,
  unlocked: 100,
  failed: 0,
};

const PHONE_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/></svg>`;

function phoneLink(a: Actions): HTMLElement {
  const b = button("shaper-co-reveal__btn shaper-co-reveal__btn--phone", "", a.payWithPhone);
  b.innerHTML = `${PHONE_ICON}<span>Pay with Nimiq Pay on your phone</span>`;
  return b;
}

/** Nimiq payment link when the server sends one (older servers: the mini-app deep link). */
function qrTextFor(p: UnlockPhonePayWire): string {
  return p.requestLink || p.payDeepLink;
}

/** QR card shown in place of the item while waiting for the phone. */
function revealQr(s: State): HTMLElement {
  const wrap = el("div", "shaper-co-reveal__qr");
  const card = el("div", "shaper-co-reveal__qrcard");
  if (s.qrEl) card.append(s.qrEl);
  else card.append(el("div", "shaper-co-reveal__qrwait", "Making your code…"));
  const badge = el("div", "shaper-co-reveal__qrbadge");
  badge.append(s.item.thumb());
  wrap.append(card, badge);
  return wrap;
}

function revealItem(s: State): HTMLElement {
  if (s.phase === "qr") return revealQr(s);
  const item = el("div", "shaper-co-reveal__item");
  const art = el("div", "shaper-co-reveal__art");
  art.append(s.item.thumb());
  item.append(art);
  return item;
}

function renderReveal(s: State, a: Actions): HTMLElement {
  const stage = el("div", `shaper-co-reveal is-${s.phase}`);
  stage.style.setProperty("--rarity", RARITY_COLOR[s.item.rarity] ?? RARITY_COLOR.common!);
  stage.append(el("div", "shaper-co-reveal__rays"), el("div", "shaper-co-reveal__spot"));
  const banner = el(
    "div",
    "shaper-co-reveal__banner",
    s.phase === "unlocked"
      ? "UNLOCKED"
      : s.phase === "failed"
        ? failureHeadline(s).toUpperCase()
        : s.phase === "qr"
          ? "SCAN TO PAY"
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
        : s.phase === "qr"
          ? `Open Nimiq Pay on your phone, tap Scan, and pay ${s.item.priceLabel} NIM`
        : s.phase === "confirming"
          ? "Revealing once the network confirms"
          : s.phase === "unlocked"
            ? "Added to your Wardrobe"
            : s.failure?.message ?? ""
  );
  if (s.phase === "review" && s.item.dealPct && s.item.listPriceLabel) {
    // Deal: "<slot> · <s>list</s> price NIM".
    sub.replaceChildren(
      `${s.item.slotLabel} · `,
      el("s", "shaper-co-reveal__was", s.item.listPriceLabel),
      ` ${s.item.priceLabel} NIM`
    );
  }
  if (s.phase === "confirming") sub.append(" · ", elapsed(s));
  let note: HTMLElement | null = null;
  if (s.phase === "qr") {
    note = el("div", "shaper-co-reveal__note");
    note.append("Waiting for your phone · ", elapsed(s));
    note.append(
      el("br"),
      s.payerLabel
        ? `Any wallet can pay. It unlocks for ${s.payerLabel}. Don't change the amount or message.`
        : "Any wallet can pay. Don't change the amount or message."
    );
  }
  const progress = el("div", "shaper-co-reveal__progress");
  const fill = el("div", "shaper-co-reveal__fill");
  fill.style.width = `${PROGRESS[s.phase]}%`;
  progress.append(fill);
  const actions = el("div", "shaper-co-reveal__actions");
  const sec = secondaryFor(s, a, "shaper-co-reveal__btn");
  const pri = primaryFor(s, a, "shaper-co-reveal__btn shaper-co-reveal__btn--primary");
  // Stacked bottom-up (column-reverse): gold action on top, way out last.
  if (sec) actions.append(sec);
  if (s.phase === "review" && s.phoneOption) actions.append(phoneLink(a));
  if (s.phase === "qr") {
    actions.append(button("shaper-co-reveal__btn", "Pay on this computer instead", a.payHere));
  }
  if (pri) actions.append(pri);
  stage.append(banner, revealItem(s), name, sub);
  if (note) stage.append(note);
  stage.append(progress, actions);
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
  const state: State = {
    phase: "review",
    item,
    intent: null,
    phonePay: null,
    qrEl: null,
    phoneOption: !isNimiqPayMiniApp(),
    payerLabel: host.payerLabel ?? "",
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

  const tick = window.setInterval(() => {
    for (const n of overlay.querySelectorAll<HTMLElement>(".shaper-co__elapsed")) {
      const since = Number(n.dataset.since ?? Date.now());
      n.textContent = `${n.dataset.prefix ?? ""}${Math.max(0, Math.round((Date.now() - since) / 1000))}s`;
    }
  }, 1000);

  const actions: Actions = {
    pay: () => void pay(),
    payWithPhone: () => void payWithPhone(),
    payHere: () => void payHere(),
    close: () => close(),
    checkAgain: () => void confirm(),
    equip: () => void equip(),
  };

  function render(): void {
    if (closed) return;
    overlay.className = `shaper-co shaper-co--reveal is-${state.phase}`;
    body.replaceChildren(renderReveal(state, actions));
  }

  function set(patch: Partial<State>): void {
    Object.assign(state, patch);
    render();
  }

  async function pay(): Promise<void> {
    set({ phase: "wallet", failure: null, intent: null });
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
    const r = await waitForCosmeticUnlock(intent.intentId, item.cosmeticSku, { signal: abort.signal });
    if (closed) return;
    finish(r);
  }

  function finish(r: Awaited<ReturnType<typeof waitForCosmeticUnlock>>): void {
    if (r.ok) {
      set({ phase: "unlocked" });
      host.onUnlocked(item);
    } else if (r.reason !== "cancelled") {
      set({ phase: "failed", failure: r });
    }
  }

  /** Show a QR for the phone checkout page and watch the same intent until it confirms. */
  async function payWithPhone(): Promise<void> {
    abort?.abort();
    set({ phase: "qr", failure: null, intent: null, phonePay: null, qrEl: null, confirmStartedAt: Date.now() });
    const created = await createCosmeticUnlockIntent(item.cosmeticSku);
    if (closed || state.phase !== "qr") return;
    if (!created.ok) return set({ phase: "failed", failure: created });
    if (!created.phonePay) {
      return set({
        phase: "failed",
        failure: { ok: false, reason: "error", message: "Paying by phone isn't available on this server." },
      });
    }
    set({ intent: created.intent, phonePay: created.phonePay });
    void drawQr(qrTextFor(created.phonePay));
    abort = new AbortController();
    // Watch for as long as the intent lives: the phone may take a while to scan and confirm.
    const left = Date.parse(created.intent.expiresAt ?? "") - Date.now();
    const timeoutMs = Number.isFinite(left)
      ? Math.min(Math.max(left + 60_000, 180_000), 30 * 60_000)
      : 15 * 60_000;
    const r = await waitForCosmeticUnlock(created.intent.intentId, item.cosmeticSku, {
      signal: abort.signal,
      timeoutMs,
    });
    if (closed || state.phase !== "qr") return;
    finish(r);
  }

  async function drawQr(text: string): Promise<void> {
    try {
      const { default: QrCreator } = await import("qr-creator");
      const node = el("div", "shaper-co-reveal__qrcode");
      QrCreator.render({ text, radius: 0.35, ecLevel: "M", fill: "#111", background: "#fff", size: 220 }, node);
      if (!closed && state.phonePay && qrTextFor(state.phonePay) === text) set({ qrEl: node });
    } catch {
      if (!closed && state.phase === "qr") {
        set({
          phase: "failed",
          failure: { ok: false, reason: "error", message: "Couldn't draw the QR code. Pay on this computer instead." },
        });
      }
    }
  }

  /** From the QR screen: pay the same intent with this device's wallet instead. */
  async function payHere(): Promise<void> {
    const intent = state.intent;
    if (!intent) return void pay();
    abort?.abort();
    set({ phase: "wallet", failure: null });
    const paid = await payCosmeticUnlockIntent(intent);
    if (closed) return;
    if (!paid.ok) return set({ phase: "failed", failure: paid });
    void confirm();
  }

  async function equip(): Promise<void> {
    set({ equipping: true });
    try {
      await host.equip(item);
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
    allowReload();
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    if (current?.close === close) current = null;
    host.onClosed?.();
  }

  document.addEventListener("keydown", onKey, true);
  const allowReload = holdReload("payment");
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
      if (phase === "qr") {
        const spaUrl = `${location.origin}/pay/shaper/pi_8f3a2c91d0e4`;
        set({
          phonePay: {
            spaUrl,
            payDeepLink: `nimiqpay://miniapp?url=${spaUrl}`,
            requestLink: "nimiq:NQ0700000000000000000000000000000000?amount=0.001&message=NSPACE%3Api%3A8f3a2c91-d0e4-4b6a-9c1e-2f7d3a5b8c90",
          },
          qrEl: null,
        });
        void drawQr(qrTextFor(state.phonePay!));
      }
    },
    close,
    isOpenFor: (sku) => !closed && sku.toLowerCase() === item.cosmeticSku.toLowerCase(),
  };
}
