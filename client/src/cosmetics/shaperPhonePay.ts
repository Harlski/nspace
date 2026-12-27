/**
 * Phone checkout page `/pay/shaper/:intentId`: the desktop Shaper Checkout shows a QR for this
 * page; scanning it opens the page inside Nimiq Pay, which sends the exact amount + memo the
 * server's Payment Intent watches for. The desktop keeps watching and plays the reveal.
 *
 * Any wallet may pay (the intent memo binds the payment); the item always unlocks for the
 * wallet the checkout was opened by, which the page names (masked).
 *
 * `/pay/membership/:intentId` is the same page for a membership.
 */
import { isNimiqPayMiniApp } from "../auth/nimiq.js";
import { sendBasicTransactionWithDataViaPay } from "../pay/sendBasicWithData.js";
import { fetchMembershipPayInfo } from "../membership/api.js";
import { fetchUnlockPayInfo } from "./api.js";
import { cosmeticThumbnailDataUrl } from "./cosmeticThumbnail.js";

export type PhonePayKind = "shaper" | "membership";
export type PhonePayTarget = { kind: PhonePayKind; intentId: string };

const PATH_RE = /^\/pay\/(shaper|membership)\/([A-Za-z0-9_-]{4,128})\/?$/;

export function parsePhonePayPath(pathname: string): PhonePayTarget | null {
  const m = PATH_RE.exec(pathname);
  return m ? { kind: m[1] as PhonePayKind, intentId: m[2]! } : null;
}

type PayInfo = {
  title: string;
  /** For the picture; a membership has none. */
  presetId?: string;
  amountLuna: string;
  amountNimLabel: string;
  recipient: string;
  memo: string;
  payerHint: string;
  status: "pending" | "granted" | "failed";
  expiresAt: string;
};

const KINDS: Record<
  PhonePayKind,
  {
    eyebrow: string;
    load: (intentId: string) => Promise<PayInfo>;
    ready: string;
    payer: string;
    sent: string;
    doneEyebrow: string;
    done: string;
    again: string;
  }
> = {
  shaper: {
    eyebrow: "The Shaper",
    load: async (id) => {
      const i = await fetchUnlockPayInfo(id);
      return { ...i, title: i.displayName };
    },
    ready: "Confirm in Nimiq Pay. Your computer unlocks it as soon as the network confirms.",
    payer: "Any wallet can pay. It unlocks for:",
    sent: "You can put your phone away. It unlocks on your computer.",
    doneEyebrow: "Unlocked ✓",
    done: "It's yours. Head back to your computer to wear it.",
    again: "Start a new checkout on your computer.",
  },
  membership: {
    eyebrow: "Membership",
    load: async (id) => {
      const i = await fetchMembershipPayInfo(id);
      const level = i.level[0]!.toUpperCase() + i.level.slice(1);
      return { ...i, title: `${level}, ${i.months === 1 ? "1 month" : `${i.months} months`}` };
    },
    ready: "Confirm in Nimiq Pay. The membership starts as soon as the network confirms.",
    payer: "Any wallet can pay. The membership is for:",
    sent: "You can go back to the game. The membership starts by itself.",
    doneEyebrow: "Active ✓",
    done: "Thank you! Go back to the game to see your badge.",
    again: "Start again from the game.",
  },
};

/** Same deep link the server puts in the QR, for a phone that opened this in a browser. */
export function phonePayDeepLink(origin: string, { kind, intentId }: PhonePayTarget): string {
  return `nimiqpay://miniapp?url=${origin}/pay/${kind}/${encodeURIComponent(intentId)}`;
}

function isUserCancel(msg: string): boolean {
  const m = msg.toLowerCase();
  return ["cancel", "abort", "denied", "reject", "dismiss", "closed"].some((w) => m.includes(w));
}

const POLL_MS = 4000;

export function mountPhonePayPage(app: HTMLElement, target: PhonePayTarget): () => void {
  const { intentId } = target;
  const words = KINDS[target.kind];
  document.title = `Pay - ${words.eyebrow}`;
  app.innerHTML = "";
  const root = document.createElement("div");
  root.className = "qr-pay-login-phone shaper-phonepay";
  root.innerHTML = `
    <div class="qr-pay-login-phone__backdrop" aria-hidden="true"></div>
    <div class="qr-pay-login-phone__content">
      <header class="qr-pay-login-phone__brand">
        <p class="main-menu__title qr-pay-login-phone__brand-title">
          <span class="main-menu__title-nimiq">NIMIQ</span>
          <span class="main-menu__title-space">SPACE</span>
        </p>
      </header>
      <div class="qr-pay-login-phone__card">
        <p class="qr-pay-login-phone__eyebrow" data-k="eyebrow">${words.eyebrow}</p>
        <div class="shaper-phonepay__art" data-k="art" hidden><img alt="" data-k="img" /></div>
        <h1 class="qr-pay-login-phone__title" data-k="title">Loading…</h1>
        <p class="shaper-phonepay__price" data-k="price" hidden></p>
        <p class="qr-pay-login-phone__hint" data-k="hint"></p>
        <p class="shaper-phonepay__payer" data-k="payer" hidden></p>
        <p class="qr-pay-login-phone__status" data-k="status" hidden></p>
        <p class="qr-pay-login-phone__err" data-k="err" hidden></p>
        <div class="qr-pay-login-phone__actions" data-k="actions" hidden>
          <button type="button" class="qr-pay-login-phone__btn qr-pay-login-phone__btn--primary" data-k="pay" hidden></button>
          <button type="button" class="qr-pay-login-phone__btn qr-pay-login-phone__btn--secondary" data-k="open" hidden>Open in Nimiq Pay</button>
        </div>
      </div>
    </div>
  `;
  app.appendChild(root);
  const el = <T extends HTMLElement = HTMLElement>(k: string): T =>
    root.querySelector(`[data-k="${k}"]`) as T;
  const titleEl = el("title");
  const priceEl = el("price");
  const hintEl = el("hint");
  const payerEl = el("payer");
  const statusEl = el("status");
  const errEl = el("err");
  const actionsEl = el("actions");
  const payBtn = el<HTMLButtonElement>("pay");
  const openBtn = el<HTMLButtonElement>("open");

  const inPay = isNimiqPayMiniApp();
  let info: PayInfo | null = null;
  let phase: "loading" | "ready" | "sending" | "sent" | "granted" | "failed" | "expired" = "loading";
  let disposed = false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;

  const showErr = (msg: string): void => {
    errEl.hidden = !msg;
    errEl.textContent = msg;
  };

  const render = (): void => {
    root.dataset.phase = phase;
    showErr("");
    statusEl.hidden = true;
    payBtn.hidden = true;
    openBtn.hidden = true;
    payerEl.hidden = true;
    if (info) {
      const thumb = info.presetId ? cosmeticThumbnailDataUrl(info.presetId) : null;
      el("art").hidden = !thumb;
      if (thumb) el<HTMLImageElement>("img").src = thumb;
      titleEl.textContent = info.title;
      priceEl.hidden = false;
      priceEl.textContent = `${info.amountNimLabel} NIM`;
    }
    switch (phase) {
      case "loading":
        hintEl.textContent = "";
        break;
      case "ready":
        if (inPay) {
          hintEl.textContent = words.ready;
          payBtn.hidden = false;
          payBtn.disabled = false;
          payBtn.textContent = `Pay ${info?.amountNimLabel ?? ""} NIM`;
        } else {
          hintEl.textContent = "Open this page in Nimiq Pay to pay.";
          openBtn.hidden = false;
        }
        payerEl.hidden = false;
        payerEl.innerHTML = `${words.payer}<br><strong></strong>`;
        payerEl.querySelector("strong")!.textContent = info?.payerHint ?? "";
        break;
      case "sending":
        hintEl.textContent = "Confirm the payment in Nimiq Pay…";
        payBtn.hidden = false;
        payBtn.disabled = true;
        payBtn.textContent = "Waiting for Nimiq Pay…";
        break;
      case "sent":
        hintEl.textContent = "Payment sent. Waiting for the network to confirm it…";
        statusEl.hidden = false;
        statusEl.textContent = words.sent;
        break;
      case "granted":
        el("eyebrow").textContent = words.doneEyebrow;
        hintEl.textContent = words.done;
        break;
      case "failed":
        hintEl.textContent = `This payment didn't go through. ${words.again}`;
        break;
      case "expired":
        hintEl.textContent = `This checkout expired. ${words.again}`;
        break;
    }
    actionsEl.hidden = payBtn.hidden && openBtn.hidden;
  };

  const schedulePoll = (): void => {
    if (disposed || pollTimer) return;
    pollTimer = setTimeout(async () => {
      pollTimer = null;
      if (disposed) return;
      try {
        const next = await words.load(intentId);
        info = next;
        if (next.status === "granted") {
          phase = "granted";
          render();
          return;
        }
        if (next.status === "failed") {
          phase = "failed";
          render();
          return;
        }
      } catch {
        /* keep polling through blips */
      }
      schedulePoll();
    }, POLL_MS);
  };

  const pay = async (): Promise<void> => {
    if (!info || phase !== "ready") return;
    phase = "sending";
    render();
    try {
      await sendBasicTransactionWithDataViaPay({
        recipient: info.recipient,
        amountLuna: info.amountLuna,
        memo: info.memo,
      });
      phase = "sent";
      render();
      schedulePoll();
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      phase = "ready";
      render();
      showErr(isUserCancel(msg) ? "Payment cancelled." : `Couldn't send the payment (${msg}).`);
    }
  };

  payBtn.addEventListener("click", () => void pay());
  openBtn.addEventListener("click", () => {
    location.assign(phonePayDeepLink(location.origin, target));
  });

  void (async () => {
    try {
      info = await words.load(intentId);
      if (disposed) return;
      if (info.status === "granted") phase = "granted";
      else if (info.status === "failed") phase = "failed";
      else if (Date.parse(info.expiresAt) < Date.now()) phase = "expired";
      else phase = "ready";
      render();
      // Another device may pay (or the desktop wallet); keep the status live either way.
      if (phase === "ready") schedulePoll();
    } catch (e) {
      const code = String((e as Error)?.message ?? e);
      titleEl.textContent = "Checkout not found";
      phase = "failed";
      render();
      hintEl.textContent =
        code === "unknown_intent"
          ? `This checkout isn't valid any more. ${words.again}`
          : "Couldn't load this checkout. Check your connection and try again.";
    }
  })();

  render();
  return () => {
    disposed = true;
    if (pollTimer) clearTimeout(pollTimer);
    root.remove();
  };
}
