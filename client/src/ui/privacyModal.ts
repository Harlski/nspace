/**
 * Player menu > Privacy: whether an AI service may get this player's name and messages (yes until
 * switched off) and whether videos may show them (no until switched on). Kept on the server.
 */
import { getSharedTranslator, t } from "@nspace/i18n";
import { resolveApiBaseUrl } from "../net/apiBase.js";
import { windowClosed, windowOpened } from "./oneWindow.js";

export type PrivacyModal = { root: HTMLElement; open: () => void; close: () => void; isOpen: () => boolean };

/** As the server keeps them. */
type Choices = { noAi: boolean; inVideos: boolean };

let tokenOf: (() => string) | null = null;
/** Set once the game runs: the choices belong to the wallet that is signed in. */
export function setPrivacyToken(token: (() => string) | null): void {
  tokenOf = token;
}

async function request(change?: Partial<Choices>): Promise<Choices> {
  const res = await fetch(`${resolveApiBaseUrl() || ""}/api/player/choices`, {
    method: change ? "PUT" : "GET",
    headers: { authorization: `Bearer ${tokenOf?.() ?? ""}`, "content-type": "application/json" },
    ...(change ? { body: JSON.stringify(change) } : {}),
  });
  if (!res.ok) throw new Error(`choices_${res.status}`);
  return (await res.json()) as Choices;
}

/** Both switches say what is allowed; "no AI" is kept the other way round. */
const SWITCHES = [
  { key: "ai", allowed: (c: Choices) => !c.noAi, change: (on: boolean): Partial<Choices> => ({ noAi: !on }) },
  { key: "videos", allowed: (c: Choices) => c.inVideos, change: (on: boolean): Partial<Choices> => ({ inVideos: on }) },
] as const;

export function createPrivacyModal(parent: HTMLElement): PrivacyModal {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] => {
    const el = document.createElement(tag);
    el.className = className;
    return el;
  };
  const root = make("div", "external-visit-confirm sound-modal privacy-modal");
  root.hidden = true;
  const backdrop = make("div", "external-visit-confirm__backdrop");
  backdrop.setAttribute("aria-hidden", "true");
  const dialog = make("div", "external-visit-confirm__dialog");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "privacy-modal-title");
  const title = make("h2", "external-visit-confirm__title");
  title.id = "privacy-modal-title";
  dialog.append(title);

  /** What the server has. Null while we do not know: a switch must never show a guess. */
  let choices: Choices | null = null;
  let busy = false;
  let failed = false;
  let visit = 0;

  const rows = SWITCHES.map(({ key, allowed, change }) => {
    const row = make("div", "sound-modal__row");
    const label = make("label", "sound-modal__label");
    const on = make("input", "sound-modal__switch");
    on.type = "checkbox";
    on.setAttribute("role", "switch");
    const name = make("span", "");
    const help = make("p", "privacy-modal__help");
    help.id = `privacy-modal-${key}`;
    on.setAttribute("aria-describedby", help.id);
    label.append(on, name);
    row.append(label, help);
    dialog.append(row);
    on.addEventListener("change", () => {
      const wanted = change(on.checked);
      void run(() => request(wanted));
    });
    return () => {
      name.textContent = t(`privacy.${key}`);
      help.textContent = t(`privacy.${key}.help`);
      // While it is being saved the switch stays where the player put it.
      if (!busy || !choices) on.checked = choices !== null && allowed(choices);
      on.disabled = choices === null || busy;
    };
  });

  const status = make("p", "privacy-modal__status");
  status.setAttribute("role", "status");
  const policy = make("a", "privacy-modal__policy");
  policy.href = "/privacy";
  policy.target = "_blank";
  policy.rel = "noopener noreferrer";
  const actions = make("div", "external-visit-confirm__actions");
  const closeBtn = make("button", "external-visit-confirm__btn external-visit-confirm__btn--cancel");
  closeBtn.type = "button";
  actions.append(closeBtn);
  dialog.append(status, policy, actions);
  root.append(backdrop, dialog);
  parent.append(root);

  function sync(): void {
    title.textContent = t("privacy.title");
    for (const row of rows) row();
    status.textContent = failed ? t("privacy.failed") : choices ? "" : t("common.loading");
    status.hidden = !status.textContent;
    policy.textContent = t("privacy.policy");
    closeBtn.textContent = t("common.close");
  }
  /** Shows what the server answered. After a failure the switches go back to what it had. */
  async function run(ask: () => Promise<Choices>): Promise<void> {
    const now = visit;
    busy = true;
    failed = false;
    sync();
    let answer: Choices | null = null;
    try {
      answer = await ask();
    } catch {
      /* said below */
    }
    if (now !== visit) return;
    busy = false;
    failed = !answer;
    choices = answer ?? choices;
    sync();
  }
  function onKeydown(e: KeyboardEvent): void {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    close();
  }
  function close(): void {
    visit++;
    root.hidden = true;
    windowClosed("privacy");
    window.removeEventListener("keydown", onKeydown, true);
  }
  function open(): void {
    windowOpened("privacy", close);
    choices = null;
    root.hidden = false;
    window.addEventListener("keydown", onKeydown, true);
    void run(() => request());
    closeBtn.focus();
  }
  backdrop.addEventListener("click", close);
  closeBtn.addEventListener("click", close);
  getSharedTranslator().subscribe(() => {
    if (!root.hidden) sync();
  });
  return { root, open, close, isOpen: () => !root.hidden };
}
