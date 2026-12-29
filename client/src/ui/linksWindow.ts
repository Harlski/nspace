/** Behind the name at the top left: the community, a message to the team, and your own wallet. */
import { t } from "@nspace/i18n";
import telegramIconUrl from "../assets/social/telegram.svg?url";
import xIconUrl from "../assets/social/x.svg?url";
import { formatWalletAddressGap4 } from "../formatWalletAddress.js";
import { NIMIQ_WALLET_URL, TELEGRAM_URL, X_URL, nimiqWalletRecipientDeepLink } from "../socialLinks.js";
import { bindCopyToClipboardControl } from "../util/copyText.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

export type LinksWindow = {
  open(): void;
  close(): void;
  setUnread(unread: boolean): void;
};

export function createLinksWindow(o: {
  parent: HTMLElement;
  /** Your wallet, empty for a guest. */
  address: () => string;
  onMessage: () => void;
  /** Five presses on the title. */
  onSecret: () => void;
}): LinksWindow {
  let presses = 0;
  let qrOpen = false;
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  const w = gameWindow({
    parent: o.parent,
    id: "links",
    className: "links-window",
    onClose: close,
    onBack: () => {
      if (!qrOpen) return false;
      show(false);
      return true;
    },
  });
  w.head.title.innerHTML = '<span class="main-menu__title-nimiq">NIMIQ</span> <span class="main-menu__title-space">SPACE</span>';
  w.head.title.addEventListener("click", () => {
    presses += 1;
    if (presses < 5) return;
    presses = 0;
    o.onSecret();
  });

  const button = (cls: string, run?: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `gw__btn ${cls}`.trim();
    if (run) b.addEventListener("click", run);
    return b;
  };
  const link = (href: string, name = "", icon = ""): HTMLAnchorElement => {
    const a = document.createElement("a");
    a.className = "gw__btn";
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    if (icon) {
      const img = document.createElement("img");
      img.src = icon;
      img.alt = "";
      img.width = img.height = 24;
      a.append(img);
    }
    a.append(name);
    return a;
  };

  const community = document.createElement("div");
  community.className = "links-window__row";
  const message = button("", () => {
    close();
    o.onMessage();
  });
  community.append(link(TELEGRAM_URL, "Telegram", telegramIconUrl), link(X_URL, "X (Twitter)", xIconUrl), message);

  const wallet = document.createElement("div");
  wallet.className = "links-window__wallet";
  const face = document.createElement("img");
  face.alt = "";
  face.width = face.height = 48;
  const address = document.createElement("span");
  address.className = "links-window__address";
  wallet.append(face, address);
  const actions = document.createElement("div");
  actions.className = "links-window__row";
  const copy = button("");
  const qr = button("", () => show(true));
  const openWallet = link(NIMIQ_WALLET_URL);
  actions.append(copy, qr, openWallet);
  const code = document.createElement("div");
  code.className = "links-window__qr";
  w.body.append(community, wallet, actions, code);

  bindCopyToClipboardControl(copy, () => o.address().replace(/\s+/g, ""), {
    onCopied: () => {
      copy.textContent = t("links.copied");
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => (copy.textContent = t("links.copy")), 2200);
    },
  });

  function show(scan: boolean): void {
    qrOpen = scan;
    const own = o.address().trim();
    message.textContent = t("forum.private.open");
    copy.textContent = t("links.copy");
    qr.textContent = t("links.qr");
    openWallet.textContent = t("links.wallet");
    message.hidden = wallet.hidden = copy.hidden = qr.hidden = !own;
    community.hidden = actions.hidden = scan;
    if (scan) wallet.hidden = false;
    w.head.back.hidden = !scan;
    code.hidden = !scan;
    code.replaceChildren();
    address.textContent = own ? formatWalletAddressGap4(own) : "";
    w.pages.first();
    if (scan) void drawCode(own);
  }

  async function drawCode(own: string): Promise<void> {
    const { default: QrCreator } = await import("qr-creator");
    if (!qrOpen) return;
    QrCreator.render(
      { text: nimiqWalletRecipientDeepLink(own), radius: 0.45, ecLevel: "M", fill: "#11141c", background: "#fff", size: 176 },
      code
    );
  }

  async function drawFace(): Promise<void> {
    const own = o.address().trim();
    if (!own || face.dataset.address === own) return;
    face.dataset.address = own;
    try {
      const { identiconDataUrl } = await import("../game/identiconTexture.js");
      const url = await identiconDataUrl(own);
      if (face.dataset.address === own) face.src = url;
    } catch {
      delete face.dataset.address;
    }
  }

  function close(): void {
    if (w.root.hidden) return;
    windowClosed("links");
    w.root.hidden = true;
    presses = 0;
    clearTimeout(copiedTimer);
  }

  return {
    open() {
      if (!w.root.hidden) return close();
      windowOpened("links", close);
      show(false);
      void drawFace();
      w.root.hidden = false;
    },
    close,
    setUnread: (unread) => message.classList.toggle("links-window__unread", unread),
  };
}
