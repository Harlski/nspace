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
import { accountName } from "../auth/accountNames.js";
import { sentence } from "../guest/front.js";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { APP_DISPLAY_VERSION } from "../appVersion.js";
import { TELEGRAM_URL, X_URL } from "../socialLinks.js";
import { nimiqLogosHexOutlineMonoPlusMarkup } from "./nimiqIcons.js";
import { mountServerStatusDot } from "./serverStatusDot.js";
import type { StartPlace } from "../startPlace.js";
import "./front.css";

type CachedSessionMenuEntry = {
  address: string;
  token: string;
  updatedAt: number;
  expiresAtMs: number | null;
  isExpired: boolean;
  nimiqPay?: boolean;
};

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
  /** Gets what puts "Play without an account" on the card, once it is known that this is open. */
  canOfferGuest?: (show: (play: () => void) => void) => void;
  /** Gets what puts the choice between the Hub and the Arcade on the card, once it is known that both are open. */
  canOfferStart?: (show: (from: StartPlace) => void) => void;
  onStart?: (place: StartPlace) => void;
};

/**
 * The front page for whoever has an account, or wants one: the Hub as it is right now, and a card like that of guests
 * (`guest/front.ts`, `front.css`). Whoever has been here before sees who they are, and goes in with one press.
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
  root.className = "main-menu front front--login";
  root.innerHTML = `
    <div class="main-menu__scene-host" aria-hidden="true"></div>
    <div class="main-menu__backdrop" aria-hidden="true"></div>
    <div class="main-menu__content front__content">
      <h1 class="main-menu__title front__title"><span class="main-menu__title-nimiq">NIMIQ</span><span class="main-menu__title-space">SPACE</span></h1>
      <div class="front__side">
        <div class="front__card">
          <p class="main-menu__notice" id="main-menu-notice" role="status" hidden></p>
          <div class="main-menu__err" id="main-menu-err" role="alert" hidden></div>
          <div class="front__accounts" id="main-menu-cached-list" hidden></div>
          <div class="front__pane" id="main-menu-actions-account" hidden>
            <p class="front__terms" id="main-menu-actions-account-expiry" hidden></p>
            <button type="button" class="front__play" id="main-menu-actions-enter"></button>
            <div class="front__start" id="main-menu-start" role="radiogroup" hidden><button type="button" role="radio" data-place="hub"></button><button type="button" role="radio" data-place="arcade"></button></div>
            <div id="main-menu-terms-privacy-host-account"></div>
            <div class="front__links">
              <a class="front__link" id="main-menu-actions-payouts" href="/stats" target="_blank" rel="noopener noreferrer"></a>
              <button type="button" class="front__link" id="main-menu-actions-forget"></button>
            </div>
          </div>
          <div class="front__pane" id="main-menu-actions-default">
            <button type="button" class="front__play" id="main-menu-wallet-signin">${nimiqLogosHexOutlineMonoPlusMarkup()}<span></span></button>
            <button type="button" class="front__second" id="main-menu-qr-pay-login" hidden></button>
            ${devBypass ? `<button type="button" class="front__second" id="btn-dev-login">Dev login</button>` : ""}
            <div id="main-menu-terms-privacy-host-default"></div>
          </div>
          <button type="button" class="front__link" id="main-menu-guest" hidden></button>
        </div>
        <footer class="front__foot">
          <a class="front__icon" href="${TELEGRAM_URL}" target="_blank" rel="noopener noreferrer" aria-label="Telegram"><img src="${telegramIconUrl}" alt="" width="22" height="22" /></a>
          <a class="front__icon" href="${X_URL}" target="_blank" rel="noopener noreferrer" aria-label="X"><img src="${xIconUrl}" alt="" width="22" height="22" /></a>
          <a href="/tacs"></a>
          <a href="/privacy"></a>
          <a href="/patchnotes">${APP_DISPLAY_VERSION}</a>
          <span id="main-menu-server-status-host"></span>
        </footer>
      </div>
    </div>
  `;
  root.querySelector(".front__foot [href='/tacs']")!.textContent = t("guest.terms.terms");
  root.querySelector(".front__foot [href='/privacy']")!.textContent = t("guest.terms.privacy");
  app.appendChild(root);

  const termsPrivacyRow = document.createElement("div");
  termsPrivacyRow.className = "main-menu__terms-privacy";
  termsPrivacyRow.id = "main-menu-terms-privacy-row";
  termsPrivacyRow.hidden = true;
  termsPrivacyRow.innerHTML = `
    <label class="main-menu__terms-privacy-label"><input type="checkbox" id="main-menu-terms-privacy-cb" autocomplete="off" /><span id="main-menu-terms-privacy-text"></span><span class="main-menu__terms-privacy-required" aria-hidden="true">*</span></label>
  `;
  termsPrivacyRow.querySelector("#main-menu-terms-privacy-text")!.append(...sentence(t("mainMenu.agree"), {
    terms: ["/tacs", t("guest.terms.terms")],
    privacy: ["/privacy", t("guest.terms.privacy")],
  }));
  const defaultTermsHost = root.querySelector(
    "#main-menu-terms-privacy-host-default"
  ) as HTMLElement;
  defaultTermsHost.appendChild(termsPrivacyRow);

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

  const cachedList = root.querySelector("#main-menu-cached-list") as HTMLElement;
  const walletSigninBtn = root.querySelector("#main-menu-wallet-signin") as HTMLButtonElement;
  walletSigninBtn.querySelector("span")!.textContent = t("mainMenu.signInWallet");
  const qrPayLoginBtn = root.querySelector(
    "#main-menu-qr-pay-login"
  ) as HTMLButtonElement | null;
  if (qrPayLoginBtn) {
    qrPayLoginBtn.textContent = t("qrPayLogin.menuButton");
    qrPayLoginBtn.setAttribute("aria-label", t("qrPayLogin.menuButton"));
    /** Desktop cafe flow only - inside Pay use the normal wallet sign-in. */
    qrPayLoginBtn.hidden = isNimiqPayMiniApp();
  }

  const guestBtn = root.querySelector("#main-menu-guest") as HTMLButtonElement;
  opts.canOfferGuest?.((play) => {
    guestBtn.textContent = t("mainMenu.playAsGuest");
    guestBtn.onclick = play;
    guestBtn.hidden = false;
  });

  const startRow = root.querySelector("#main-menu-start") as HTMLElement;
  const startButtons = [...startRow.querySelectorAll<HTMLButtonElement>("button")];
  startRow.setAttribute("aria-label", t("mainMenu.start"));
  const showStart = (place: StartPlace): void => {
    startRow.dataset.place = place;
    for (const b of startButtons) {
      const on = b.dataset.place === place;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    }
  };
  const chooseStart = (place: StartPlace): void => {
    if (startRow.dataset.place === place) return;
    showStart(place);
    opts.onStart?.(place);
  };
  for (const b of startButtons) {
    b.textContent = t(b.dataset.place === "arcade" ? "mainMenu.start.arcade" : "mainMenu.start.hub");
    b.addEventListener("click", () => chooseStart(b.dataset.place as StartPlace));
  }
  startRow.addEventListener("keydown", (e) => {
    if (!/^Arrow/.test(e.key)) return;
    e.preventDefault();
    const other = startButtons.find((b) => b.dataset.place !== startRow.dataset.place)!;
    chooseStart(other.dataset.place as StartPlace);
    other.focus();
  });
  opts.canOfferStart?.((from) => {
    showStart(from);
    startRow.hidden = false;
  });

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

  cachedList.hidden = cachedSessions.length === 0;

  const perAccountButtons = new Set<HTMLButtonElement>();
  const registerAccountButton = (el: Element | null): void => {
    if (el instanceof HTMLButtonElement) perAccountButtons.add(el);
  };

  const actionsDefaultEl = root.querySelector("#main-menu-actions-default") as HTMLElement;
  const actionsAccountEl = root.querySelector("#main-menu-actions-account") as HTMLElement;
  const actionsAccountExpiryEl = root.querySelector(
    "#main-menu-actions-account-expiry"
  ) as HTMLElement;
  const actionsEnterBtn = root.querySelector("#main-menu-actions-enter") as HTMLButtonElement;
  const actionsForgetBtn = root.querySelector("#main-menu-actions-forget") as HTMLButtonElement;

  root.querySelector("#main-menu-actions-payouts")!.textContent = t("mainMenu.stats");
  actionsForgetBtn.textContent = t("mainMenu.forget");
  actionsAccountExpiryEl.textContent = t("mainMenu.signInAgain.why");
  /** Who they were last time. Null while they sign in with another account. */
  let selectedCachedSession: CachedSessionMenuEntry | null = cachedSessions[0] ?? null;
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
      termsCheckboxRowDisclosed = true;
      termsPrivacyRow.hidden = false;
      termsPrivacyRow.classList.add("main-menu__terms-privacy--disclosed");
      return true;
    }
    mountTermsPrivacyRowIn(defaultTermsHost);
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
    for (const item of cachedList.querySelectorAll<HTMLElement>(".front__account")) {
      const open = selectedCachedSession !== null && item.dataset.address === selectedCachedSession.address;
      item.classList.toggle("is-you", open);
      item.setAttribute("aria-pressed", String(open));
    }
    const account = selectedCachedSession !== null;
    actionsDefaultEl.hidden = account;
    actionsAccountEl.hidden = !account;
    const terms = syncExpiredAccountTermsUi();
    actionsAccountExpiryEl.hidden = !selectedCachedSession?.isExpired || terms;
    actionsEnterBtn.textContent = t(selectedCachedSession?.isExpired ? "mainMenu.signInAgain" : "guest.play");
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

  for (const entry of cachedSessions) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "front__account";
    b.dataset.address = entry.address;
    b.title = entry.address;
    b.innerHTML = `<img class="front__face" alt="" width="64" height="64" /><span class="front__who"><span class="front__lead"></span><strong class="front__name"></strong></span>`;
    const face = b.querySelector("img")!;
    void identiconDataUrl(entry.address).then((url) => (face.src = url), () => (face.hidden = true));
    b.querySelector(".front__lead")!.textContent = t("mainMenu.welcomeBack");
    b.querySelector(".front__name")!.textContent = accountName(entry.address);
    b.addEventListener("click", () => {
      expiredReloginTermsPrompt = false;
      selectedCachedSession = entry;
      syncCachedSelectionUi();
      if (!entry.isExpired) onPicked(entry.token);
    });
    registerAccountButton(b);
    cachedList.append(b);
  }
  if (cachedSessions.length > 0) {
    const add = document.createElement("button");
    add.type = "button";
    add.id = "main-menu-cached-add-wallet";
    add.className = "front__add";
    add.setAttribute("aria-label", t("mainMenu.addAccount"));
    add.title = t("mainMenu.addAccount");
    add.innerHTML = nimiqLogosHexOutlineMonoPlusMarkup();
    add.addEventListener("click", clearCachedAccountSelection);
    registerAccountButton(add);
    cachedList.append(add);
  }
  syncTermsPrivacyRowAfterAckState();
  syncCachedSelectionUi();

  // On the way to the button: what Enter needs from the server is then already here.
  actionsEnterBtn.addEventListener("pointerenter", () => {
    if (selectedCachedSession && !selectedCachedSession.isExpired && !actionsEnterBtn.disabled) onPicked(selectedCachedSession.token);
  });
  // Only for whoever plays with a keyboard: on a phone nothing should look pressed.
  if (selectedCachedSession && matchMedia("(pointer: fine)").matches) actionsEnterBtn.focus({ preventScroll: true });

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
    walletSigninBtn.disabled = busy;
    if (qrPayLoginBtn) qrPayLoginBtn.disabled = busy;
    perAccountButtons.forEach((b) => {
      b.disabled = busy;
    });
    const devBtn = root.querySelector("#btn-dev-login") as
      | HTMLButtonElement
      | undefined;
    if (devBtn) devBtn.disabled = busy;
    actionsForgetBtn.disabled = busy;
    guestBtn.disabled = busy;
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

  walletSigninBtn.addEventListener("click", () => {
    primeTermsConsentUiForWalletAttempt();
    if (!requireTermsChecked()) return;
    void invokePrimaryWalletLogin();
  });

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
    clearTermsRequiredIndication();
    clearCachedAccountSelection();
    for (const d of disposeCachedMenuListeners) d();
    // Not the whole app: on the way into the game this comes after the game has started.
    root.remove();
  };
}
