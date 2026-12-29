import { t } from "@nspace/i18n";
import telegramIconUrl from "../assets/social/telegram.svg?url";
import xIconUrl from "../assets/social/x.svg?url";
import {
  isNimiqPayMiniApp,
  signInWithWallet,
  type UsernamePromptStatus,
} from "../auth/nimiq.js";
import {
  completeAuthVerifyWithTermsPrivacyRetry,
  completeWalletPayloadAuthWithTermsPrivacyRetry,
} from "../auth/authTermsPrivacyVerify.js";
import { runQrPayLoginDesktop } from "../auth/qrPayLoginDesktop.js";
import { isTokenExpired } from "../auth/session.js";
import { hasTermsPrivacyAckCachedLocally } from "../auth/termsPrivacyAckLocal.js";
import { TERMS_PRIVACY_DOCS_VERSION } from "../termsPrivacyVersion.js";
import { formatWalletAddressGap4 } from "../formatWalletAddress.js";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { APP_DISPLAY_VERSION } from "../appVersion.js";
import { TELEGRAM_URL, X_URL } from "../socialLinks.js";
import { nimiqLogosHexOutlineMonoPlusMarkup } from "./nimiqIcons.js";
import { mountAmbientCast } from "../ambientCast/mountAmbientCast.js";
import { mountServerStatusDot } from "./serverStatusDot.js";

type CachedSessionMenuEntry = {
  address: string;
  token: string;
  updatedAt: number;
  expiresAtMs: number | null;
  isExpired: boolean;
  nimiqPay?: boolean;
};

function formatRelativeExpiry(expiresAtMs: number | null): string {
  if (!expiresAtMs) return "No expiry";
  const deltaMs = expiresAtMs - Date.now();
  if (deltaMs <= 0) return "Expired";
  const min = Math.round(deltaMs / 60000);
  if (min < 1) return "Expires in <1m";
  if (min < 60) return `Expires in ${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `Expires in ${hr}h ${min % 60}m`;
  const d = Math.floor(hr / 24);
  return `Expires in ${d}d ${hr % 24}h`;
}

export type MainMenuOptions = {
  app: HTMLElement;
  cachedSessions: CachedSessionMenuEntry[];
  devBypass: boolean;
  /** Why the player is back here, when it was not their own doing. */
  notice?: string;
  /** An account with a live session was picked. */
  onPicked: (token: string) => void;
  onReconnect: (address: string) => void | Promise<void>;
  onLoggedIn: (
    token: string,
    address: string,
    nimiqPay?: boolean,
    usernamePrompt?: UsernamePromptStatus,
    needsTutorial?: boolean
  ) => void | Promise<void>;
  onLogout: (address?: string) => void;
};

/**
 * Full-screen lobby: title, floating hexes, identicon continue / Nimiq wallet entry, social tiles (Telegram / X).
 */
export function mountMainMenu(opts: MainMenuOptions): () => void {
  const {
    app,
    cachedSessions,
    devBypass,
    onPicked,
    onReconnect,
    onLoggedIn,
    onLogout,
  } = opts;
  app.innerHTML = "";


  const root = document.createElement("div");
  root.className = "main-menu";
  root.innerHTML = `
    <div class="main-menu__scene-host" aria-hidden="true"></div>
    <div class="main-menu__backdrop" aria-hidden="true"></div>
    <div class="main-menu__ambient-host" aria-hidden="true"></div>
    <div class="main-menu__content">
      <div class="main-menu__card" role="presentation">
        <div class="main-menu__card-rim" aria-hidden="true"></div>
        <div class="main-menu__card-inner">
          <header class="main-menu__header">
            <h1 class="main-menu__title">
              <span class="main-menu__title-nimiq">NIMIQ</span>
              <span class="main-menu__title-space">SPACE</span>
            </h1>
            <p class="main-menu__welcome" id="main-menu-welcome" hidden>Welcome back!</p>
          </header>
          <div class="main-menu__cached" id="main-menu-cached" hidden>
            <div class="main-menu__cached-list" id="main-menu-cached-list"></div>
          </div>
          <p class="main-menu__notice" id="main-menu-notice" role="status" hidden></p>
          <div class="main-menu__err" id="main-menu-err" hidden></div>
          <div class="main-menu__actions" id="main-menu-actions">
            <div class="main-menu__actions-swap">
            <div class="main-menu__actions-default" id="main-menu-actions-default">
              <button type="button" class="nq-button light-blue main-menu__nq-btn main-menu__nq-btn--pill main-menu__wallet-signin" id="main-menu-wallet-signin">${nimiqLogosHexOutlineMonoPlusMarkup()}<span></span></button>
              <button type="button" class="nq-button-s light-blue main-menu__nq-btn main-menu__nq-btn--pill main-menu__qr-pay-login" id="main-menu-qr-pay-login" hidden></button>
              <div class="main-menu__terms-privacy-host" id="main-menu-terms-privacy-host-default"></div>
              ${
                devBypass
                  ? `<button type="button" class="nq-button light-blue main-menu__nq-btn main-menu__nq-btn--pill" id="btn-dev-login">Dev login</button>`
                  : ""
              }
            </div>
            <div class="main-menu__actions-account main-menu__actions-pane--hidden" id="main-menu-actions-account">
              <p class="main-menu__actions-account__addr" id="main-menu-actions-account-addr"></p>
              <p class="main-menu__actions-account__expiry" id="main-menu-actions-account-expiry"></p>
              <div class="main-menu__terms-privacy-host main-menu__terms-privacy-host--account" id="main-menu-terms-privacy-host-account"></div>
              <div class="main-menu__actions-account__row">
                <button type="button" class="main-menu__actions-account__pill main-menu__actions-account__pill--forget" id="main-menu-actions-forget">Forget</button>
                <div class="main-menu__actions-account__cluster">
                  <a class="main-menu__actions-account__pill main-menu__actions-account__pill--payouts" id="main-menu-actions-payouts" href="/stats" target="_blank" rel="noopener noreferrer">My Stats</a>
                  <button type="button" class="main-menu__actions-account__pill main-menu__actions-account__pill--enter" id="main-menu-actions-enter">Enter</button>
                </div>
              </div>
            </div>
            </div>
          </div>
          <footer class="main-menu__footer">
            <p class="main-menu__footer-social-lead">Community</p>
            <div class="main-menu__social">
              <a class="main-menu__social-tile" href="${TELEGRAM_URL}" target="_blank" rel="noopener noreferrer">
                <img class="main-menu__social-icon" src="${telegramIconUrl}" alt="" width="22" height="22" aria-hidden="true" />
                <span class="main-menu__social-label">Telegram</span>
              </a>
              <a class="main-menu__social-tile" href="${X_URL}" target="_blank" rel="noopener noreferrer">
                <img class="main-menu__social-icon" src="${xIconUrl}" alt="" width="22" height="22" aria-hidden="true" />
                <span class="main-menu__social-label">X</span>
              </a>
            </div>
            <div class="main-menu__legal-version-row">
              <a class="main-menu__legal-foot-link" href="/tacs">Terms</a>
              <a class="main-menu__version" href="/patchnotes">${APP_DISPLAY_VERSION}</a>
              <a class="main-menu__legal-foot-link" href="/privacy">Privacy</a>
            </div>
          </footer>
        </div>
      </div>
      <div class="main-menu__server-status-host" id="main-menu-server-status-host"></div>
    </div>
  `;
  app.appendChild(root);

  const termsPrivacyRow = document.createElement("div");
  const ambientHost = root.querySelector(
    ".main-menu__ambient-host"
  ) as HTMLElement;
  const loginCard = root.querySelector(".main-menu__card") as HTMLElement;
  const disposeAmbientCast = mountAmbientCast({
    host: ambientHost,
    around: loginCard,
  });

  termsPrivacyRow.className = "main-menu__terms-privacy";
  termsPrivacyRow.id = "main-menu-terms-privacy-row";
  termsPrivacyRow.hidden = true;
  termsPrivacyRow.innerHTML = `
    <label class="main-menu__terms-privacy-label"><input type="checkbox" id="main-menu-terms-privacy-cb" autocomplete="off" /><span id="main-menu-terms-privacy-text">I have read and agree to the <a href="/tacs" target="_blank" rel="noopener noreferrer">Terms</a> and <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.</span><span class="main-menu__terms-privacy-required" aria-hidden="true">*</span></label>
  `;
  const defaultTermsHost = root.querySelector(
    "#main-menu-terms-privacy-host-default"
  ) as HTMLElement;
  defaultTermsHost.appendChild(termsPrivacyRow);

  /** Logged-out-only control; omit entirely when the account picker row is shown. */
  if (cachedSessions.length > 0) {
    root.querySelector("#main-menu-wallet-signin")?.remove();
  }

  const errEl = root.querySelector("#main-menu-err") as HTMLElement;
  const noticeEl = root.querySelector("#main-menu-notice") as HTMLElement;
  noticeEl.textContent = opts.notice ?? "";
  noticeEl.hidden = !opts.notice;
  const showErr = (s: string): void => {
    if (!s) {
      errEl.hidden = true;
      errEl.textContent = "";
      return;
    }
    errEl.hidden = false;
    errEl.textContent = s;
  };

  const welcomeEl = root.querySelector("#main-menu-welcome") as HTMLElement;
  const cachedWrap = root.querySelector("#main-menu-cached") as HTMLElement;
  const cachedList = root.querySelector("#main-menu-cached-list") as HTMLElement;
  const walletSigninBtn = root.querySelector(
    "#main-menu-wallet-signin"
  ) as HTMLButtonElement | null;
  if (walletSigninBtn) {
    walletSigninBtn.querySelector("span")!.textContent = t("mainMenu.signInWallet");
  }
  const qrPayLoginBtn = root.querySelector(
    "#main-menu-qr-pay-login"
  ) as HTMLButtonElement | null;
  if (qrPayLoginBtn) {
    qrPayLoginBtn.textContent = t("qrPayLogin.menuButton");
    qrPayLoginBtn.setAttribute("aria-label", t("qrPayLogin.menuButton"));
    /** Desktop cafe flow only - inside Pay use the normal wallet sign-in. */
    qrPayLoginBtn.hidden = isNimiqPayMiniApp();
  }

  const accountTermsHost = root.querySelector(
    "#main-menu-terms-privacy-host-account"
  ) as HTMLElement;

  const termsPrivacyCb = root.querySelector("#main-menu-terms-privacy-cb") as HTMLInputElement;

  /** Without a prior wallet (+) interaction, the terms row stays hidden (unless local ack defers it). */
  let termsCheckboxRowDisclosed = false;

  const indicateTermsRequired = (): void => {
    termsPrivacyRow.classList.add("main-menu__terms-privacy--needs-ack");
    termsPrivacyCb.focus();
  };

  const clearTermsRequiredIndication = (): void => {
    termsPrivacyRow.classList.remove("main-menu__terms-privacy--needs-ack");
  };

  const requireTermsChecked = (): boolean => {
    if (termsPrivacyCb.checked) return true;
    indicateTermsRequired();
    return false;
  };

  const hideTermsPrivacyRowImmediate = (): void => {
    termsPrivacyRow.classList.remove("main-menu__terms-privacy--disclosed");
    clearTermsRequiredIndication();
    termsPrivacyRow.hidden = true;
  };

  const showTermsPrivacyRowAnimated = (): void => {
    termsPrivacyRow.classList.remove("main-menu__terms-privacy--disclosed");
    termsPrivacyRow.hidden = false;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    if (reduced) {
      termsPrivacyRow.classList.add("main-menu__terms-privacy--disclosed");
      return;
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        termsPrivacyRow.classList.add("main-menu__terms-privacy--disclosed");
      });
    });
  };

  const syncTermsPrivacyRowAfterAckState = (): void => {
    termsPrivacyCb.checked = false;
    if (hasTermsPrivacyAckCachedLocally()) {
      if (shouldShowExpiredAccountTerms() && accountTermsHost.contains(termsPrivacyRow)) {
        termsPrivacyRow.hidden = false;
        termsPrivacyRow.classList.add("main-menu__terms-privacy--disclosed");
        return;
      }
      termsCheckboxRowDisclosed = false;
      hideTermsPrivacyRowImmediate();
      return;
    }
    if (
      selectedCachedSession?.isExpired &&
      accountTermsHost.contains(termsPrivacyRow)
    ) {
      termsPrivacyRow.hidden = false;
      termsPrivacyRow.classList.add("main-menu__terms-privacy--disclosed");
      return;
    }
    if (!termsCheckboxRowDisclosed) {
      hideTermsPrivacyRowImmediate();
    } else {
      termsPrivacyRow.hidden = false;
      termsPrivacyRow.classList.add("main-menu__terms-privacy--disclosed");
    }
  };

  const mountTermsPrivacyRowIn = (host: HTMLElement): void => {
    if (termsPrivacyRow.parentElement !== host) {
      host.appendChild(termsPrivacyRow);
    }
  };

  const discloseTermsCheckboxRow = (): void => {
    if (hasTermsPrivacyAckCachedLocally()) return;
    termsCheckboxRowDisclosed = true;
    showTermsPrivacyRowAnimated();
  };

  termsPrivacyCb.addEventListener("change", () => {
    if (termsPrivacyCb.checked) clearTermsRequiredIndication();
  });

  welcomeEl.hidden = cachedSessions.length === 0;
  cachedWrap.hidden = cachedSessions.length === 0;

  /** Present when cached sessions exist - Nimiq-sign-in (+ hex) beside identicons only. */
  let cachedAddWalletBtn: HTMLButtonElement | null = null;

  const perAccountButtons = new Set<HTMLButtonElement>();
  const registerAccountButton = (el: Element | null): void => {
    if (el instanceof HTMLButtonElement) perAccountButtons.add(el);
  };

  const actionsDefaultEl = root.querySelector("#main-menu-actions-default") as HTMLElement;
  const actionsAccountEl = root.querySelector("#main-menu-actions-account") as HTMLElement;
  const actionsAccountAddrEl = root.querySelector(
    "#main-menu-actions-account-addr"
  ) as HTMLElement;
  const actionsAccountExpiryEl = root.querySelector(
    "#main-menu-actions-account-expiry"
  ) as HTMLElement;
  const actionsEnterBtn = root.querySelector("#main-menu-actions-enter") as HTMLButtonElement;
  const actionsForgetBtn = root.querySelector("#main-menu-actions-forget") as HTMLButtonElement;

  let selectedCachedSession: CachedSessionMenuEntry | null = null;
  /** User clicked Re-login on an expired cached session - swap expiry copy for terms. */
  let expiredReloginTermsPrompt = false;

  const shouldShowExpiredAccountTerms = (): boolean =>
    selectedCachedSession?.isExpired === true &&
    (expiredReloginTermsPrompt || !hasTermsPrivacyAckCachedLocally());

  /** Expired cached session: terms replace expiry copy; keep account actions visible. */
  const syncExpiredAccountTermsUi = (): boolean => {
    const showInAccount = shouldShowExpiredAccountTerms();
    if (showInAccount) {
      mountTermsPrivacyRowIn(accountTermsHost);
      actionsAccountExpiryEl.hidden = true;
      termsCheckboxRowDisclosed = true;
      termsPrivacyRow.hidden = false;
      termsPrivacyRow.classList.add("main-menu__terms-privacy--disclosed");
      return true;
    }
    mountTermsPrivacyRowIn(defaultTermsHost);
    actionsAccountExpiryEl.hidden = false;
    if (!termsCheckboxRowDisclosed) {
      hideTermsPrivacyRowImmediate();
    }
    return false;
  };

  const discloseExpiredReloginTerms = (): void => {
    if (!selectedCachedSession?.isExpired) return;
    expiredReloginTermsPrompt = true;
    termsCheckboxRowDisclosed = true;
    syncCachedSelectionUi();
  };

  const clearCachedAccountSelection = (): void => {
    selectedCachedSession = null;
    expiredReloginTermsPrompt = false;
    syncCachedSelectionUi();
  };

  const syncCachedSelectionUi = (): void => {
    if (!root.isConnected) return;
    // The card can stay open for hours: a login that was good when it opened may have run out.
    if (selectedCachedSession && isTokenExpired(selectedCachedSession.token)) {
      selectedCachedSession.isExpired = true;
    }
    for (const el of cachedList.querySelectorAll(
      ".main-menu__cached-item:not(.main-menu__cached-item--add)"
    )) {
      const item = el as HTMLElement;
      const addr = item.dataset.address ?? "";
      const open =
        selectedCachedSession !== null && addr === selectedCachedSession.address;
      const btn = item.querySelector(".main-menu__cached-avatar") as HTMLButtonElement | null;
      btn?.setAttribute("aria-expanded", open ? "true" : "false");
    }
    const hasCache = cachedSessions.length > 0;
    /* No stacked panes needed - account markup must not reserve row height. */
    actionsAccountEl.hidden = !hasCache;
    if (!hasCache) {
      actionsDefaultEl.classList.remove("main-menu__actions-pane--hidden");
      actionsAccountEl.classList.add("main-menu__actions-pane--hidden");
      actionsDefaultEl.setAttribute("aria-hidden", "false");
      actionsAccountEl.setAttribute("aria-hidden", "true");
      return;
    }

    const showAccountPanel = selectedCachedSession !== null;
    actionsDefaultEl.classList.toggle(
      "main-menu__actions-pane--hidden",
      showAccountPanel
    );
    actionsAccountEl.classList.toggle(
      "main-menu__actions-pane--hidden",
      !showAccountPanel
    );
    actionsDefaultEl.setAttribute(
      "aria-hidden",
      showAccountPanel ? "true" : "false"
    );
    actionsAccountEl.setAttribute(
      "aria-hidden",
      showAccountPanel ? "false" : "true"
    );
    if (showAccountPanel && selectedCachedSession) {
      actionsAccountAddrEl.textContent = formatWalletAddressGap4(
        selectedCachedSession.address
      );
      if (!syncExpiredAccountTermsUi()) {
        actionsAccountExpiryEl.textContent = formatRelativeExpiry(
          selectedCachedSession.expiresAtMs
        );
        actionsAccountExpiryEl.classList.toggle(
          "main-menu__actions-account__expiry--expired",
          selectedCachedSession.isExpired
        );
      }
      actionsEnterBtn.textContent = selectedCachedSession.isExpired
        ? "Re-login"
        : "Enter";
    } else {
      syncExpiredAccountTermsUi();
    }
  };

  /**
   * Local ack hides the terms row; hex / dev still need an explicit tick - show the row again for this mount.
   */
  const revealTermsRowIfWalletConsentSuppressedByAck = (): boolean => {
    if (!termsPrivacyRow.hidden || !hasTermsPrivacyAckCachedLocally()) return false;
    termsCheckboxRowDisclosed = true;
    termsPrivacyCb.checked = false;
    showTermsPrivacyRowAnimated();
    syncCachedSelectionUi();
    requestAnimationFrame(() => {
      termsPrivacyRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return true;
  };

  const primeTermsConsentUiForWalletAttempt = (): void => {
    revealTermsRowIfWalletConsentSuppressedByAck();
    if (selectedCachedSession?.isExpired) {
      discloseExpiredReloginTerms();
      return;
    }
    discloseTermsCheckboxRow();
  };

  const renderCachedAccounts = (): void => {
    cachedList.replaceChildren();
    cachedAddWalletBtn = null;
    if (cachedSessions.length === 0) return;
    for (const entry of cachedSessions) {
      const item = document.createElement("div");
      item.className = "main-menu__cached-item";
      item.dataset.address = entry.address;

      const avatarBtn = document.createElement("button");
      avatarBtn.type = "button";
      avatarBtn.className = "main-menu__cached-avatar";
      avatarBtn.setAttribute("aria-expanded", "false");
      avatarBtn.setAttribute("aria-haspopup", "dialog");
      avatarBtn.setAttribute("aria-controls", "main-menu-actions-account");
      avatarBtn.setAttribute(
        "aria-label",
        `Account ${formatWalletAddressGap4(entry.address)} - show account actions`
      );
      avatarBtn.title = entry.address;

      const icon = document.createElement("img");
      icon.className = "main-menu__cached-identicon";
      icon.alt = "";
      icon.width = 48;
      icon.height = 48;
      avatarBtn.appendChild(icon);
      void identiconDataUrl(entry.address)
        .then((url) => {
          icon.src = url;
        })
        .catch(() => {
          icon.hidden = true;
        });

      avatarBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (selectedCachedSession?.address === entry.address) {
          clearCachedAccountSelection();
          return;
        }
        expiredReloginTermsPrompt = false;
        selectedCachedSession = entry;
        syncCachedSelectionUi();
        if (!entry.isExpired) onPicked(entry.token);
      });

      item.appendChild(avatarBtn);
      cachedList.appendChild(item);
    }

    const addItem = document.createElement("div");
    addItem.className = "main-menu__cached-item main-menu__cached-item--add";
    addItem.setAttribute("role", "presentation");
    const addWrap = document.createElement("div");
    addWrap.className =
      "main-menu__wallet-signin-hex-wrap main-menu__wallet-signin-hex-wrap--cached-add";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.id = "main-menu-cached-add-wallet";
    addBtn.className = "main-menu__cached-add-hex";
    addBtn.setAttribute(
      "aria-label",
      "Add another Nimiq wallet account - sign in to link it"
    );
    addBtn.innerHTML = nimiqLogosHexOutlineMonoPlusMarkup();
    addWrap.appendChild(addBtn);
    addItem.appendChild(addWrap);
    cachedList.appendChild(addItem);
    cachedAddWalletBtn = addBtn;
  };
  renderCachedAccounts();
  if (cachedAddWalletBtn) registerAccountButton(cachedAddWalletBtn);
  syncTermsPrivacyRowAfterAckState();
  syncCachedSelectionUi();

  registerAccountButton(actionsForgetBtn);
  registerAccountButton(actionsEnterBtn);

  actionsForgetBtn.addEventListener("click", () => {
    if (!selectedCachedSession) return;
    showErr("");
    const addr = selectedCachedSession.address;
    onLogout(addr);
    clearCachedAccountSelection();
  });

  actionsEnterBtn.addEventListener("click", async () => {
    if (!selectedCachedSession) return;
    showErr("");
    syncCachedSelectionUi();
    if (!selectedCachedSession.isExpired) {
      setBusy(true);
      try {
        await onReconnect(selectedCachedSession.address);
      } catch (e) {
        showErr(e instanceof Error ? e.message : "enter_failed");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!shouldShowExpiredAccountTerms()) {
      discloseExpiredReloginTerms();
    }
    if (!requireTermsChecked()) return;
    setBusy(true);
    try {
      await runNimiqWalletSignIn();
    } catch (e) {
      showErr(e instanceof Error ? e.message : "login_failed");
      setBusy(false);
    }
  });

  const disposeCachedMenuListeners: Array<() => void> = [];
  disposeCachedMenuListeners.push(
    mountServerStatusDot(root.querySelector("#main-menu-server-status-host") as HTMLElement)
  );
  if (cachedSessions.length > 0) {
    const onDocKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") {
        clearTermsRequiredIndication();
        clearCachedAccountSelection();
      }
    };
    document.addEventListener("keydown", onDocKeyDown, true);
    disposeCachedMenuListeners.push(() =>
      document.removeEventListener("keydown", onDocKeyDown, true)
    );
  }

  const runNimiqWalletSignIn = async (): Promise<void> => {
    if (!requireTermsChecked()) {
      setBusy(false);
      return;
    }
    try {
      const verified = await completeWalletPayloadAuthWithTermsPrivacyRetry(
        (nonce) => signInWithWallet(nonce),
        {
          initialAcceptedTermsPrivacy: termsPrivacyCb.checked
            ? TERMS_PRIVACY_DOCS_VERSION
            : undefined,
        }
      );
      syncTermsPrivacyRowAfterAckState();
      await onLoggedIn(
        verified.token,
        verified.address,
        verified.nimiqPay,
        verified.usernamePrompt,
        verified.tutorial?.needsTutorial
      );
    } finally {
      if (root.isConnected) setBusy(false);
    }
  };

  const setBusy = (busy: boolean): void => {
    if (walletSigninBtn) walletSigninBtn.disabled = busy;
    if (qrPayLoginBtn) qrPayLoginBtn.disabled = busy;
    perAccountButtons.forEach((b) => {
      b.disabled = busy;
    });
    const devBtn = root.querySelector("#btn-dev-login") as
      | HTMLButtonElement
      | undefined;
    if (devBtn) devBtn.disabled = busy;
    actionsForgetBtn.disabled = busy;
    actionsEnterBtn.disabled = busy;
  };

  const runQrPayLogin = async (): Promise<void> => {
    if (!requireTermsChecked()) {
      setBusy(false);
      return;
    }
    try {
      const verified = await runQrPayLoginDesktop();
      syncTermsPrivacyRowAfterAckState();
      await onLoggedIn(
        verified.token,
        verified.address,
        verified.nimiqPay,
        verified.usernamePrompt,
        verified.needsTutorial
      );
    } finally {
      if (root.isConnected) setBusy(false);
    }
  };

  const invokePrimaryWalletLogin = async (): Promise<void> => {
    showErr("");
    setBusy(true);
    try {
      await runNimiqWalletSignIn();
    } catch (e) {
      showErr(e instanceof Error ? e.message : "login_failed");
      setBusy(false);
    }
  };

  if (walletSigninBtn) {
    walletSigninBtn.addEventListener("click", () => {
      primeTermsConsentUiForWalletAttempt();
      if (!requireTermsChecked()) return;
      void invokePrimaryWalletLogin();
    });
  }

  qrPayLoginBtn?.addEventListener("click", () => {
    primeTermsConsentUiForWalletAttempt();
    if (!requireTermsChecked()) return;
    showErr("");
    setBusy(true);
    void (async () => {
      try {
        await runQrPayLogin();
      } catch (e) {
        const code = e instanceof Error ? e.message : "login_failed";
        if (code !== "qr_login_cancelled") {
          showErr(
            code === "qr_login_expired" ? t("qrPayLogin.expired") : t("qrPayLogin.signFailed")
          );
        }
        setBusy(false);
      }
    })();
  });

  root.querySelector("#main-menu-cached-add-wallet")?.addEventListener("click", () => {
    primeTermsConsentUiForWalletAttempt();
    if (
      cachedSessions.length > 0 &&
      actionsDefaultEl.classList.contains("main-menu__actions-pane--hidden")
    ) {
      clearCachedAccountSelection();
    }
    if (!requireTermsChecked()) return;
    void invokePrimaryWalletLogin();
  });

  root.querySelector("#btn-dev-login")?.addEventListener("click", async () => {
    showErr("");
    setBusy(true);
    try {
      primeTermsConsentUiForWalletAttempt();
      if (!requireTermsChecked()) {
        setBusy(false);
        return;
      }
      const z32 = new Uint8Array(32);
      const z64 = new Uint8Array(64);
      const b64 = (u: Uint8Array): string => {
        let s = "";
        for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]!);
        return btoa(s);
      };
      const verified = await completeAuthVerifyWithTermsPrivacyRetry(
        async (nonce) => ({
          nonce,
          message: `Login:v1:${nonce}`,
          signer: "NQ07 DEV0000000000000000000000000000000000",
          signerPublicKey: b64(z32),
          signature: b64(z64),
        }),
        {
          initialAcceptedTermsPrivacy: termsPrivacyCb.checked
            ? TERMS_PRIVACY_DOCS_VERSION
            : undefined,
        }
      );
      syncTermsPrivacyRowAfterAckState();
      await onLoggedIn(
        verified.token,
        verified.address,
        verified.nimiqPay,
        verified.usernamePrompt,
        verified.tutorial?.needsTutorial
      );
    } catch (e) {
      showErr(e instanceof Error ? e.message : "dev_login_failed");
    } finally {
      if (root.isConnected) setBusy(false);
    }
  });

  return () => {
    disposeAmbientCast();
    clearTermsRequiredIndication();
    clearCachedAccountSelection();
    for (const d of disposeCachedMenuListeners) d();
    // Not the whole app: on the way into the game this comes after the game has started.
    root.remove();
  };
}
