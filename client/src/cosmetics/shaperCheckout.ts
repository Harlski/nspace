/**
 * The Shaper checkout: the window a player sees from "Buy" to "It's yours!".
 *
 * One controller runs the purchase (review → wallet → confirming → unlocked, or failed) and the
 * window draws it: the item stands as a silhouette under a spotlight until the payment confirms,
 * then it flashes into colour.
 *
 * "Pay with your phone" swaps the item for a QR code: a standard `nimiq:` payment link (amount +
 * the intent memo as message) that Nimiq Pay's scanner pays directly; this window keeps watching
 * the same intent until the server confirms it.
 */
import { isNimiqPayMiniApp } from "../auth/nimiq.js";
import { holdReload } from "../clientRefresh/safety.js";
import { windowClosed, windowOpened, type WindowId } from "../ui/oneWindow.js";
import { gameWindow } from "../ui/window.js";
import type { UnlockIntentWire, UnlockPhonePayWire } from "./api.js";
import {
  createCosmeticUnlockIntent,
  payCosmeticUnlockIntent,
  waitForCosmeticUnlock,
  type CosmeticUnlockFailure,
} from "./unlockCheckout.js";
import "./shaper.css";

export type CheckoutPhase = "review" | "wallet" | "qr" | "confirming" | "unlocked" | "failed";

export type CheckoutItem = {
  cosmeticSku: string;
  presetId: string;
  slot: string;
  slotLabel: string;
  displayName: string;
  rarity: string;
  priceLabel: string;
  /** Daily Deal and members: the normal price, shown struck through next to `priceLabel`. */
  listPriceLabel?: string;
  /** Builds a fresh thumbnail element (image, swatch or emoji). */
  thumb: () => HTMLElement;
  /** False for usables (they live in Items, nothing to equip). */
  equippable: boolean;
};

export type CheckoutHost = {
  parent: HTMLElement;
  /** The window it was opened from stays open underneath. */
  over?: WindowId;
  /** Short label of the wallet the item unlocks for, e.g. "NQ07 … 0001". */
  payerLabel?: string;
  equip: (item: CheckoutItem) => Promise<void>;
  onUnlocked: (item: CheckoutItem) => void;
  onClosed?: () => void;
};

type State = {
  phase: CheckoutPhase;
  intent: UnlockIntentWire | null;
  phonePay: UnlockPhonePayWire | null;
  confirmStartedAt: number;
  failure: CosmeticUnlockFailure | null;
  equipped: boolean;
  equipping: boolean;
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

const cap = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

const PROGRESS: Record<CheckoutPhase, number> = {
  review: 0,
  wallet: 30,
  qr: 30,
  confirming: 70,
  unlocked: 100,
  failed: 0,
};

/** Nimiq payment link when the server sends one (older servers: the mini-app deep link). */
function qrTextFor(p: UnlockPhonePayWire): string {
  return p.requestLink || p.payDeepLink;
}

function headline(s: State): string {
  switch (s.phase) {
    case "review":
      return "Buy";
    case "wallet":
      return "Approve it in your wallet";
    case "qr":
      return "Scan to pay";
    case "confirming":
      return "Almost yours";
    case "unlocked":
      return "It's yours!";
    case "failed":
      if (s.failure?.reason === "cancelled") return "Payment cancelled";
      if (s.failure?.reason === "timeout") return "Still confirming";
      return "Something went wrong";
  }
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
    intent: null,
    phonePay: null,
    confirmStartedAt: Date.now(),
    failure: null,
    equipped: false,
    equipping: false,
  };
  let abort: AbortController | null = null;
  let closed = false;

  const w = gameWindow({
    parent: host.parent,
    id: "checkout",
    className: "gw--over shaper-buy",
    onClose: () => close(),
    // While the wallet asks, a press on the back button is more likely meant for the wallet.
    onBack: () => state.phase === "wallet",
  });
  w.root.querySelector(".gw__shade")?.addEventListener(
    "click",
    (e) => {
      if (state.phase === "wallet") e.stopImmediatePropagation();
    },
    true
  );
  const row = el("div", "shaper-buy__row");
  row.dataset.pageKeep = "";
  const stage = el("div", "shaper-buy__stage");
  stage.setAttribute("aria-hidden", "true");
  const art = el("div", "shaper-buy__art");
  art.append(item.thumb());
  const qr = el("div", "shaper-buy__qr");
  stage.append(el("div", "shaper-buy__rays"), art, qr);
  const words = el("div", "shaper-buy__words");
  const kind = el("p", "shaper-buy__kind");
  kind.append(el("b", `shaper-shop__rarity shaper-shop__rarity--${item.rarity}`, cap(item.rarity)), ` · ${item.slotLabel}`);
  const say = el("p", "gw__text shaper-buy__say");
  say.setAttribute("role", "status");
  const since = el("p", "shaper-buy__since");
  words.append(el("h3", "shaper-shop__name", item.displayName), kind, say, since);
  row.append(stage, words);
  const progress = el("div", "shaper-buy__progress");
  const fill = el("div", "shaper-buy__fill");
  progress.append(fill);
  w.body.append(row, progress);

  const button = (cls: string, text: string, run: () => void, disabled = false): void => {
    const b = el("button", `gw__btn ${cls}`.trim(), text);
    b.type = "button";
    b.disabled = disabled;
    b.addEventListener("click", run);
    w.foot.append(b);
  };

  function lines(): (string | Node)[] {
    switch (state.phase) {
      case "review":
        return item.listPriceLabel
          ? [el("s", "", item.listPriceLabel), ` ${item.priceLabel} NIM`]
          : [`${item.priceLabel} NIM`];
      case "wallet":
        return ["Your wallet shows the payment."];
      case "qr":
        return [
          `Open Nimiq Pay on your phone and tap Scan. Leave the amount and the message as they are.${
            host.payerLabel ? ` It unlocks for ${host.payerLabel}.` : ""
          }`,
        ];
      case "confirming":
        return ["The network confirms the payment. You can close this, it will still unlock."];
      case "unlocked":
        if (state.equipped) return ["You're wearing it."];
        return [item.equippable ? "It is in your Wardrobe." : "It is in your Bag."];
      case "failed":
        return [state.failure?.message ?? ""];
    }
  }

  function showSince(): void {
    const waiting = state.phase === "qr" || state.phase === "confirming";
    since.hidden = !waiting;
    const s = Math.max(0, Math.round((Date.now() - state.confirmStartedAt) / 1000));
    since.textContent = `${state.phase === "qr" ? "Waiting for your phone" : "Waiting"} · ${s}s`;
  }
  const tick = window.setInterval(showSince, 1000);

  function render(): void {
    if (closed) return;
    w.head.title.textContent = headline(state);
    row.className = `shaper-buy__row is-${state.phase}`;
    qr.hidden = state.phase !== "qr";
    art.hidden = state.phase === "qr";
    say.replaceChildren(...lines());
    showSince();
    fill.style.width = `${PROGRESS[state.phase]}%`;
    for (const b of w.foot.querySelectorAll(".gw__btn")) b.remove();
    if (state.phase === "review") {
      // Inside Nimiq Pay the wallet is right here.
      if (!isNimiqPayMiniApp()) button("", "Pay by phone", () => void payWithPhone());
      button("shaper-shop__buy", `Pay ${item.priceLabel} NIM`, () => void pay());
    } else if (state.phase === "qr") {
      button("", "Pay on this device", () => void payHere());
    } else if (state.phase === "unlocked" && item.equippable && !state.equipped) {
      button("shaper-shop__buy", state.equipping ? "Putting it on…" : "Wear it now", () => void equip(), state.equipping);
    } else if (state.phase === "failed") {
      if (state.failure?.reason === "timeout") button("shaper-shop__buy", "Check again", () => void confirm());
      else button("shaper-shop__buy", "Try again", () => void pay());
    }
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
    qr.replaceChildren();
    set({ phase: "qr", failure: null, intent: null, phonePay: null, confirmStartedAt: Date.now() });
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
      if (closed || !state.phonePay || qrTextFor(state.phonePay) !== text) return;
      qr.replaceChildren();
      QrCreator.render({ text, radius: 0.35, ecLevel: "M", fill: "#111", background: "#fff", size: 320 }, qr);
    } catch {
      if (!closed && state.phase === "qr") {
        set({
          phase: "failed",
          failure: { ok: false, reason: "error", message: "Couldn't draw the QR code. Pay on this device instead." },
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

  function close(): void {
    if (closed) return;
    closed = true;
    // Closing while confirming does not cancel anything: the server keeps watching the
    // payment and main.ts shows the unlock when it lands.
    abort?.abort();
    window.clearInterval(tick);
    allowReload();
    w.root.hidden = true;
    windowClosed("checkout");
    w.pages.destroy();
    w.root.remove();
    if (current?.close === close) current = null;
    host.onClosed?.();
  }

  const allowReload = holdReload("payment");
  current = { sku: item.cosmeticSku, close };
  render();
  windowOpened("checkout", close, host.over);
  w.root.hidden = false;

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
        });
        void drawQr(qrTextFor(state.phonePay!));
      }
    },
    close,
    isOpenFor: (sku) => !closed && sku.toLowerCase() === item.cosmeticSku.toLowerCase(),
  };
}
