import { t } from "@nspace/i18n";
import { gameWindow } from "./window.js";
import "./login-windows.css";

/**
 * Asks to read and accept the terms before signing in. Resolves once the player agrees; rejects with
 * "terms_privacy_ack_cancelled" when they cancel, go back or tap beside it.
 */
export function showTermsPrivacyAckModal(): Promise<void> {
  return new Promise((resolve, reject) => {
    const gone = (): void => {
      w.root.hidden = true;
      w.pages.destroy();
      w.root.remove();
    };
    const cancel = (): void => {
      gone();
      reject(new Error("terms_privacy_ack_cancelled"));
    };
    const w = gameWindow({ parent: document.body, id: "terms-ack", className: "gw--ask gw--page", onClose: cancel });
    w.head.title.textContent = "Terms & privacy";
    w.body.innerHTML = `
      <p class="gw__text">Please read the <a href="/tacs" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</a>
        and the <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.</p>
      <label class="terms-ack__row"><input type="checkbox" /><span>I have read both and agree.</span></label>`;
    const box = w.body.querySelector("input")!;
    const button = (cls: string, label: string, run: () => void): HTMLButtonElement => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `gw__btn ${cls}`.trim();
      b.textContent = label;
      b.addEventListener("click", run);
      w.foot.append(b);
      return b;
    };
    button("", t("common.cancel"), cancel);
    const go = button("gw__btn--primary", "Continue to wallet", () => {
      if (!box.checked) return;
      gone();
      resolve();
    });
    go.disabled = true;
    box.addEventListener("change", () => {
      go.disabled = !box.checked;
    });
    w.root.hidden = false;
    box.focus();
  });
}
