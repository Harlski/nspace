import { t } from "@nspace/i18n";
import { holdReloadWhile } from "../clientRefresh/safety.js";
import { gameWindow } from "../ui/window.js";
import "../ui/login-windows.css";
import { bindCopyToClipboardControl } from "../util/copyText.js";
import type { UsernamePromptStatus } from "./nimiq.js";
import {
  createQrPayLoginTicket,
  pollQrPayLoginTicket,
  type QrPayLoginCreated,
} from "./qrPayLoginApi.js";

export type QrPayLoginDesktopResult = {
  token: string;
  address: string;
  nimiqPay?: boolean;
  usernamePrompt?: UsernamePromptStatus;
  needsTutorial?: boolean;
};

/** Which wallet app the desktop QR should open on the phone. */
export type QrLoginClientMode = "pay" | "wallet";

const POLL_MS = 1500;

/**
 * Desktop Main Menu: QR login with Pay vs Wallet mode, poll until phone fulfills.
 * Pay QR uses an unencoded `nimiqpay://miniapp?url=…` deeplink. Wallet QR is the
 * plain spa URL so the phone browser can sign via Nimiq Hub / Wallet.
 */
export function runQrPayLoginDesktop(): Promise<QrPayLoginDesktopResult> {
  return holdReloadWhile("login", showQrPayLogin);
}

async function showQrPayLogin(): Promise<QrPayLoginDesktopResult> {
  const created = await createQrPayLoginTicket();
  return new Promise((resolve, reject) => {
    let settled = false;
    let pollTimer: number | null = null;
    let cancelled = false;
    let mode: QrLoginClientMode = "pay";
    let copyReset: number | null = null;

    const element = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ""): HTMLElementTagNameMap[K] => {
      const el = document.createElement(tag);
      el.className = cls;
      el.textContent = text;
      return el;
    };

    const spaBase = {
      ticketId: created.ticketId,
      origin: typeof location !== "undefined" ? location.origin : "",
      spaUrl: created.spaUrl,
    };

    const w = gameWindow({
      parent: document.body,
      id: "qr-login",
      className: "qr-login-window gw--page",
      onClose: () => fail(new Error("qr_login_cancelled")),
      onBack: () => {
        if (help.hidden) return false;
        showHelp(false);
        return true;
      },
    });

    const tabs = element("div", "gw__tabs");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", t("qrPayLogin.modeAria"));
    const modeTabs = (["pay", "wallet"] as const).map((id) => {
      const tab = element("button", "gw__tab", t(id === "pay" ? "qrPayLogin.modePay" : "qrPayLogin.modeWallet"));
      tab.type = "button";
      tab.setAttribute("role", "tab");
      tab.addEventListener("click", () => {
        mode = id;
        applyMode();
      });
      tabs.append(tab);
      return { id, tab };
    });
    w.head.root.after(tabs);

    const main = element("div", "qr-login");
    main.dataset.pageKeep = "";
    const code = element("div", "qr-login__code");
    code.setAttribute("aria-hidden", "true");
    const side = element("div", "qr-login__side");
    const say = element("p", "gw__text");
    const place = element("p", "qr-login__place", t("qrPayLogin.desktopPlace"));
    const placeCode = created.placeCode?.trim() || "";
    place.hidden = !placeCode;
    place.append(element("b", "", placeCode));
    const status = element("p", "gw__text qr-login__status", t("qrPayLogin.waiting"));
    status.setAttribute("role", "status");
    const error = element("p", "gw__note gw__note--error");
    error.hidden = true;
    side.append(say, place, status, error);
    main.append(code, side);
    const help = element("p", "gw__text");
    help.hidden = true;
    w.body.append(main, help);

    const helpBtn = element("button", "gw__btn", t("qrPayLogin.helpAria"));
    helpBtn.type = "button";
    helpBtn.addEventListener("click", () => showHelp(true));
    const copyBtn = element("button", "gw__btn", t("qrPayLogin.copyUrlAria"));
    copyBtn.type = "button";
    bindCopyToClipboardControl(copyBtn, () => buildQrSpaUrlPayload(spaBase), {
      onCopied: () => {
        copyBtn.textContent = t("qrPayLogin.copied");
        if (copyReset != null) window.clearTimeout(copyReset);
        copyReset = window.setTimeout(() => {
          copyBtn.textContent = t("qrPayLogin.copyUrlAria");
        }, 1600);
      },
    });
    w.foot.append(helpBtn, copyBtn);

    const showHelp = (on: boolean): void => {
      help.hidden = !on;
      main.hidden = tabs.hidden = helpBtn.hidden = on;
      w.head.back.hidden = !on;
      w.head.title.textContent = t(on ? "qrPayLogin.helpAria" : "qrPayLogin.title");
      w.pages.first();
    };
    const applyMode = (): void => {
      for (const { id, tab } of modeTabs) tab.setAttribute("aria-selected", String(id === mode));
      const pay = mode === "pay";
      say.textContent = t(pay ? "qrPayLogin.desktopSubtitlePay" : "qrPayLogin.desktopSubtitleWallet");
      help.textContent = t(pay ? "qrPayLogin.desktopHelpPay" : "qrPayLogin.desktopHelpWallet");
      void renderQr(code, buildQrLoginPayload(mode, spaBase));
    };
    applyMode();
    showHelp(false);
    w.root.hidden = false;

    const cleanup = (): void => {
      cancelled = true;
      if (pollTimer != null) window.clearTimeout(pollTimer);
      if (copyReset != null) window.clearTimeout(copyReset);
      w.root.hidden = true;
      w.pages.destroy();
      w.root.remove();
    };

    const fail = (err: unknown): void => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const succeed = (result: QrPayLoginDesktopResult): void => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const schedulePoll = (): void => {
      if (cancelled) return;
      pollTimer = window.setTimeout(() => {
        void doPoll();
      }, POLL_MS);
    };

    const doPoll = async (): Promise<void> => {
      if (cancelled || settled) return;
      try {
        const result = await pollQrPayLoginTicket(
          created.ticketId,
          created.claimSecret
        );
        if (result.status === "pending") {
          if (result.expiresAt <= Date.now()) {
            fail(new Error("qr_login_expired"));
            return;
          }
          error.hidden = true;
          schedulePoll();
          return;
        }
        if (result.status === "expired") {
          fail(new Error("qr_login_expired"));
          return;
        }
        succeed({
          token: result.token,
          address: result.address,
          nimiqPay: result.nimiqPay,
          usernamePrompt: result.usernamePrompt,
          needsTutorial: result.tutorial?.needsTutorial,
        });
      } catch (e) {
        const expired = e instanceof Error && e.message === "qr_login_expired";
        error.textContent = t(expired ? "qrPayLogin.expired" : "qrPayLogin.signFailed");
        error.hidden = false;
        schedulePoll();
      }
    };

    schedulePoll();
  });
}

function isLoopbackHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
}

/**
 * Prefer the page origin when it is already a LAN/public host. On localhost /
 * loopback in dev, use the server `spaUrl` origin (LAN IP + Vite port) so a
 * phone can open the QR. Matches Play Space share-link behavior.
 */
export function resolveQrSpaOrigin(created: {
  origin?: string;
  spaUrl?: string;
}): string {
  const pageOrigin = String(created.origin ?? "").trim().replace(/\/$/, "");
  let serverOrigin = "";
  const spa = String(created.spaUrl ?? "").trim();
  if (spa) {
    try {
      serverOrigin = new URL(spa).origin;
    } catch {
      /* ignore invalid spaUrl */
    }
  }

  if (pageOrigin && /^https?:\/\//i.test(pageOrigin)) {
    try {
      const host = new URL(pageOrigin).hostname;
      if (isLoopbackHostname(host) && serverOrigin) return serverOrigin;
      return pageOrigin;
    } catch {
      return pageOrigin;
    }
  }
  return serverOrigin || pageOrigin;
}

/**
 * Plain spa sign-in URL (no deeplink wrapper). Uses LAN IP in local dev when
 * the desktop page is opened via localhost.
 */
export function buildQrSpaUrlPayload(created: {
  ticketId?: string;
  origin?: string;
  spaUrl?: string;
  payDeepLink?: string;
}): string {
  const ticketId = String(created.ticketId ?? "").trim();
  const origin = resolveQrSpaOrigin(created);
  if (ticketId && origin && /^https?:\/\//i.test(origin)) {
    return `${origin}/auth/qr/${ticketId}`;
  }

  const spa = unwrapPlainSpaUrl(String(created.spaUrl ?? "").trim());
  if (spa) return spa;

  return unwrapPlainSpaUrl(String(created.payDeepLink ?? "").trim());
}

/**
 * QR text for the selected client mode.
 * Pay: unencoded `nimiqpay://miniapp?url=http(s)://…/auth/qr/…` (opens Nimiq Pay).
 * Wallet: plain spa URL (phone browser → Nimiq Hub / Wallet sign). There is no
 * official Wallet custom-scheme for remote login QR.
 */
export function buildQrLoginPayload(
  mode: QrLoginClientMode,
  created: {
    ticketId?: string;
    origin?: string;
    spaUrl?: string;
    payDeepLink?: string;
  }
): string {
  const spa = buildQrSpaUrlPayload(created);
  if (!spa) return "";
  if (mode === "pay") return `nimiqpay://miniapp?url=${spa}`;
  return spa;
}

/** Strip `nimiqpay://miniapp?url=` and decode any percent-encoding to a bare spa URL. */
export function unwrapPlainSpaUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  const m = /^nimiqpay:\/\/miniapp\?url=(.+)$/i.exec(s);
  const value = m?.[1] ?? s;
  try {
    const decoded = decodeURIComponent(value);
    const m2 = /^nimiqpay:\/\/miniapp\?url=(.+)$/i.exec(decoded);
    if (m2?.[1]) {
      try {
        return decodeURIComponent(m2[1]);
      } catch {
        return m2[1];
      }
    }
    return decoded;
  } catch {
    return value;
  }
}

async function renderQr(host: HTMLElement, url: string): Promise<void> {
  host.replaceChildren();
  if (!url) return;
  try {
    const { default: QrCreator } = await import("qr-creator");
    QrCreator.render(
      {
        text: url,
        radius: 0.35,
        ecLevel: "M",
        fill: "#111",
        background: "#fff",
        size: 320,
      },
      host
    );
  } catch {
    host.textContent = url;
  }
}

/** Exported for tests / typing of created ticket shape. */
export type { QrPayLoginCreated };
