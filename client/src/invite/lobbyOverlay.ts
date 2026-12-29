import { t } from "@nspace/i18n";
import xIconUrl from "../assets/social/x.svg?url";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { gameWindow } from "../ui/window.js";
import { copyTextToClipboard } from "../util/copyText.js";
import { buildPlaySpaceXShareUrl, resolvePlaySpaceShareUrl } from "./shareUrl.js";

export type DirectInviteLobbyState = {
  slug: string;
  phase: string;
  hostDisplayName: string;
  shareUrl: string;
  expiresAtMs: number;
  isHost: boolean;
  roster: { displayName: string }[];
  occupancy: number;
  capacity: number;
};

export type DirectInviteLobbyHandlers = {
  /** Leave the play space. */
  onCancel?: () => void;
  onCopyUrl?: (url: string) => void;
};

/** Extract the short room code from a share URL (the `/join/{slug}` tail), or fall back. */
function roomCodeFromShareUrl(shareUrl: string, slug: string): string {
  const m = shareUrl.match(/\/join\/([^/?#]+)/);
  return m?.[1] ?? slug;
}

/** How to bring others into a private play space: a code, a link and a QR code. */
export function createDirectInviteLobbyOverlay(
  parent: HTMLElement,
  handlers: DirectInviteLobbyHandlers
): {
  show: (state: DirectInviteLobbyState) => void;
  hide: () => void;
  isOpen: () => boolean;
} {
  const w = gameWindow({ parent, id: "play-space", className: "play-space-window", onClose: hide });
  w.head.title.textContent = "Private play space";
  w.body.innerHTML = `
    <div class="play-space-window__row" data-page-keep>
      <div class="play-space-window__qr" aria-hidden="true"></div>
      <div class="play-space-window__side">
        <span class="gw__text">Room code</span>
        <b class="play-space-window__code"></b>
        <p class="gw__text play-space-window__who"></p>
      </div>
    </div>
    <p class="gw__detail" hidden></p>`;
  const part = <T extends HTMLElement>(cls: string): T => w.body.querySelector<T>(cls)!;
  const qrHost = part(".play-space-window__qr");
  const codeEl = part(".play-space-window__code");
  const whoEl = part(".play-space-window__who");
  const linkEl = part(".gw__detail");

  const button = (cls: string, label: string, run: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `gw__btn ${cls}`.trim();
    b.textContent = label;
    b.addEventListener("click", run);
    w.foot.append(b);
    return b;
  };
  let shareUrl = "";
  let renderedQrUrl = "";

  button("gw__btn--danger play-space-window__leave", "Leave", () => handlers.onCancel?.());
  const shareX = button("play-space-window__x", "", () => {
    if (shareUrl) window.open(buildPlaySpaceXShareUrl(shareUrl), "_blank", "noopener,noreferrer");
  });
  shareX.innerHTML = `<img src="${xIconUrl}" alt="" width="16" height="16" />`;
  shareX.setAttribute("aria-label", "Share on X");
  shareX.title = "Share on X";
  const copy = button("gw__btn--primary", "Copy link", () => {
    void copyTextToClipboard(shareUrl).then((ok) => {
      // Without it, the link is there to copy by hand.
      linkEl.hidden = ok;
      copy.textContent = ok ? t("qrPayLogin.copied") : "Copy failed";
      setTimeout(() => (copy.textContent = "Copy link"), 1500);
      if (ok) handlers.onCopyUrl?.(shareUrl);
    });
  });

  async function renderQr(url: string): Promise<void> {
    qrHost.replaceChildren();
    if (!url) return;
    try {
      const { default: QrCreator } = await import("qr-creator");
      QrCreator.render({ text: url, radius: 0.4, ecLevel: "M", fill: "#111", background: "#fff", size: 288 }, qrHost);
    } catch {
      /* QR optional */
    }
  }

  function hide(): void {
    if (w.root.hidden) return;
    w.root.hidden = true;
    windowClosed("play-space");
  }

  return {
    show(state) {
      shareUrl = resolvePlaySpaceShareUrl(state.shareUrl, state.slug);
      codeEl.textContent = roomCodeFromShareUrl(shareUrl, state.slug);
      linkEl.textContent = shareUrl;
      const names = state.roster.map((p) => p.displayName).join(", ");
      whoEl.textContent = `${state.occupancy} of ${state.capacity} here${names ? `: ${names}` : ""}`;
      if (shareUrl !== renderedQrUrl) {
        renderedQrUrl = shareUrl;
        void renderQr(shareUrl);
      }
      if (!w.root.hidden) return;
      linkEl.hidden = true;
      windowOpened("play-space", hide);
      w.root.hidden = false;
      w.pages.first();
    },
    hide,
    isOpen: () => !w.root.hidden,
  };
}
