import { t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { isValidUsernameCandidate, USERNAME_MAX_LEN } from "../auth/usernameConstants.js";
import { ask, gameWindow } from "./window.js";
import "./login-windows.css";

export type UsernamePromptModalOptions = {
  /** Signed-in wallet - shows Nimiq identicon when set. */
  walletAddress?: string;
  deferralsRemaining: number;
  mustSetUsername: boolean;
  onSave: (username: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDefer?: () => Promise<{ ok: true } | { ok: false; error: string }>;
};

const ERROR_LABEL: Record<string, string> = {
  username_taken: "That username is already taken - try another.",
  invalid_username: "Use letters and numbers only (1–12 characters).",
  username_profanity: "That username is not allowed.",
  username_restricted: "That username is reserved.",
  username_set_banned: "You cannot set a username right now.",
  username_self_service_disabled: "Username changes are disabled.",
  username_cooldown: "Wait 24 hours before changing again.",
  username_prompt_required: "Choose a username to continue.",
  network: "Network error - try again.",
};

function errorLabel(code: string): string {
  return ERROR_LABEL[code] ?? "Could not save username.";
}

/** Shown when username prompt status cannot be loaded (cached re-entry must not skip the gate). */
export function showUsernamePromptStatusErrorModal(): Promise<"retry" | "cancel"> {
  return new Promise((resolve) => {
    ask({
      parent: document.body,
      id: "name-status-error",
      className: "gw--page",
      title: "Something went wrong",
      text: "We couldn't finish signing you in. Please try again in a moment.",
      yes: "Retry",
      onYes: () => resolve("retry"),
      onNo: () => resolve("cancel"),
    });
  });
}

/**
 * Asks for a username after signing in. While skipping is allowed there are "Not now" and ‹, which
 * goes back to the menu; a tap beside it does nothing, as that also puts the keyboard away.
 */
export function showUsernamePromptModal(
  opts: UsernamePromptModalOptions
): Promise<"saved" | "deferred" | "cancelled"> {
  return new Promise((resolve) => {
    let busy = false;
    const done = (result: "saved" | "deferred" | "cancelled"): void => {
      w.root.hidden = true;
      w.pages.destroy();
      w.root.remove();
      resolve(result);
    };
    const back = (): boolean => {
      if (!opts.mustSetUsername) done("cancelled");
      return true;
    };
    const w = gameWindow({
      parent: document.body,
      id: "name-prompt",
      className: "gw--ask gw--page",
      onClose: () => {},
      onBack: back,
    });
    w.head.title.textContent = "Pick a username";
    w.head.back.hidden = opts.mustSetUsername;

    const row = document.createElement("div");
    row.className = "name-prompt__row";
    row.dataset.pageKeep = "";
    const wallet = opts.walletAddress?.replace(/\s+/g, "").trim() ?? "";
    if (wallet) {
      const face = document.createElement("img");
      face.className = "name-prompt__face";
      face.alt = "";
      void identiconDataUrl(wallet).then(
        (url) => (face.src = url),
        () => face.remove()
      );
      row.append(face);
    }
    const input = document.createElement("input");
    input.type = "text";
    input.className = "gw__input";
    input.maxLength = USERNAME_MAX_LEN;
    input.autocomplete = "username";
    input.spellcheck = false;
    input.setAttribute("aria-label", "Username");
    input.setAttribute("aria-describedby", "name-prompt-rule");
    row.append(input);

    const rule = document.createElement("p");
    rule.id = "name-prompt-rule";
    rule.className = "gw__text name-prompt__skips";
    rule.textContent = t("username.rule");

    const error = document.createElement("p");
    error.className = "gw__note gw__note--error";
    error.setAttribute("role", "status");
    error.hidden = true;
    const showError = (code: string): void => {
      error.textContent = code ? errorLabel(code) : "";
      error.hidden = !code;
      // This error says the rule itself.
      rule.hidden = code === "invalid_username";
    };
    w.body.append(row, rule, error);

    const buttons: HTMLButtonElement[] = [];
    const button = (cls: string, label: string, run: () => void): HTMLButtonElement => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `gw__btn ${cls}`.trim();
      b.textContent = label;
      b.addEventListener("click", run);
      w.foot.append(b);
      buttons.push(b);
      return b;
    };
    /** One request at a time; when it fails the window stays. */
    const send = (
      request: () => Promise<{ ok: true } | { ok: false; error: string }>,
      result: "saved" | "deferred"
    ): void => {
      if (busy) return;
      busy = true;
      for (const b of buttons) b.disabled = true;
      showError("");
      void request()
        .catch(() => ({ ok: false as const, error: "network" }))
        .then((r) => {
          if (!w.root.isConnected) return;
          if (r.ok) return done(result);
          busy = false;
          for (const b of buttons) b.disabled = false;
          showError(r.error);
        });
    };
    if (!opts.mustSetUsername && opts.onDefer) {
      const defer = opts.onDefer;
      const skips = document.createElement("p");
      skips.className = "gw__text name-prompt__skips";
      const n = opts.deferralsRemaining;
      skips.textContent = n === 1 ? "You can skip this one more time." : `You can skip this ${n} more times.`;
      w.body.append(skips);
      button("", "Not now", () => send(defer, "deferred"));
    }
    const save = button("gw__btn--primary", t("common.save"), () => {
      const name = input.value.trim();
      if (isValidUsernameCandidate(name)) send(() => opts.onSave(name), "saved");
      else showError("invalid_username");
    });
    input.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      save.click();
    });
    w.root.hidden = false;
    input.focus();
  });
}
