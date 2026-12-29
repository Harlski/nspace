/** Messages to the team: write one, read the answers, and report what somebody said in the chat. */
import { t } from "@nspace/i18n";
import type { FeedbackHandlers, FeedbackKind, FeedbackTicketDetail, FeedbackTicketSummary } from "./hud.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

const MESSAGE_MAX = 700;
const REPORT_MAX = 400;
const KINDS: readonly FeedbackKind[] = ["suggestion", "bug", "feature"];

export type ChatReport = {
  reportedWallet: string;
  reportedDisplayName: string;
  reportedMessage: string;
  reportedAtMs?: number;
};

export type FeedbackWindow = {
  open(report?: ChatReport): void;
  close(): void;
  setHandlers(handlers: FeedbackHandlers): void;
  /** Asks the server whether there is an answer to read. */
  refreshUnread(): Promise<void>;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  if (e instanceof HTMLButtonElement) e.type = "button";
  return e;
}

const reward = (luna?: string): string => {
  const n = Number(luna);
  return luna && Number.isFinite(n) ? `+${(n / 100_000).toFixed(2)} NIM` : "";
};
const statusName = (status: string): string =>
  ["open", "answered", "integrated", "closed"].includes(status) ? t(`feedback.status.${status}` as never) : status;

export function createFeedbackWindow(o: {
  parent: HTMLElement;
  /** The room a reported message was said in. */
  roomId: () => string;
  onUnread: (unread: boolean) => void;
}): FeedbackWindow {
  let handlers: FeedbackHandlers | null = null;
  let view: "new" | "mine" | "thread" = "new";
  let report: ChatReport | null = null;
  let kind: FeedbackKind = "suggestion";
  let ticket: FeedbackTicketDetail | null = null;
  let sending = false;
  /** Bumped with every step, so that a slow answer cannot draw into a later one. */
  let step = 0;

  const w = gameWindow({
    parent: o.parent,
    id: "private-messages",
    className: "feedback-window",
    onClose: close,
    onBack: () => {
      if (view !== "thread") return false;
      show("mine");
      return true;
    },
  });

  const tabs = el("div", "gw__tabs");
  tabs.setAttribute("role", "tablist");
  const tab = (to: "new" | "mine"): HTMLButtonElement => {
    const b = el("button", "gw__tab");
    b.setAttribute("role", "tab");
    b.addEventListener("click", () => show(to));
    return b;
  };
  const tabNew = tab("new"), tabMine = tab("mine");
  tabs.append(tabNew, tabMine);
  w.head.root.after(tabs);

  const quote = el("blockquote", "feedback-window__quote");
  const kinds = el("div", "feedback-window__kinds");
  kinds.setAttribute("role", "radiogroup");
  const list = el("div", "feedback-window__list");
  const thread = el("div", "feedback-window__thread");
  const field = el("textarea", "gw__input feedback-window__field");
  const note = el("p", "gw__note");
  note.setAttribute("role", "status");
  w.body.append(quote, kinds, thread, list, field, note);

  const count = el("span", "sign-window__count");
  const send = el("button", "gw__btn gw__btn--primary");
  send.addEventListener("click", () => void submit());
  w.foot.append(count, send);

  function say(message = "", error = true): void {
    note.textContent = message;
    note.hidden = !message;
    note.classList.toggle("gw__note--error", error);
  }

  const max = (): number => (report ? REPORT_MAX : MESSAGE_MAX);
  function syncCount(): void {
    count.textContent = `${field.value.length} / ${max()}`;
    send.disabled = sending || !field.value.trim();
  }

  function renderKinds(): void {
    kinds.replaceChildren(
      ...KINDS.map((k) => {
        const b = el("button", "gw__tab", t(`feedback.kind.${k}`));
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(k === kind));
        b.addEventListener("click", () => {
          kind = k;
          renderKinds();
        });
        return b;
      })
    );
  }

  function row(x: FeedbackTicketSummary): HTMLElement {
    const b = el("button", "feedback-window__row");
    b.dataset.unread = String(Boolean(x.unread));
    const line = [t(`feedback.kind.${x.kind}`), x.unread ? t("feedback.newReply") : statusName(x.status), reward(x.rewardLuna)];
    b.append(el("b", "", x.preview), el("small", "", line.filter(Boolean).join(" · ")));
    b.addEventListener("click", () => void openTicket(x.id));
    return b;
  }

  function show(next: typeof view): void {
    const now = ++step;
    view = next;
    if (next !== "thread") ticket = null;
    const writes = next === "new";
    const reads = next === "thread";
    w.head.title.textContent = report ? t("feedback.report") : t(reads && ticket ? `feedback.kind.${ticket.kind}` : "forum.private.open");
    w.head.back.hidden = !reads;
    tabs.hidden = reads || !!report;
    for (const [b, on] of [[tabNew, writes], [tabMine, !writes]] as const) b.setAttribute("aria-selected", String(on));
    tabNew.textContent = t("feedback.new");
    tabMine.textContent = t("feedback.mine");
    quote.hidden = !writes || !report;
    kinds.hidden = !writes || !!report;
    list.hidden = next !== "mine";
    thread.hidden = !reads;
    const closed = reads && ticket?.status === "closed";
    field.hidden = count.hidden = send.hidden = next === "mine" || closed;
    field.maxLength = max();
    field.placeholder = t(report ? "feedback.report.why" : reads ? "feedback.reply.placeholder" : "feedback.placeholder");
    field.setAttribute("aria-label", field.placeholder);
    send.textContent = t(reads ? "feedback.reply" : "feedback.send");
    say(closed ? t("feedback.closed") : "", false);
    syncCount();
    w.pages.first();
    if (next === "mine") void loadList(now);
  }

  async function loadList(now: number): Promise<void> {
    list.replaceChildren(el("p", "gw__text", t("common.loading")));
    const out = await handlers?.listMine();
    if (now !== step) return;
    const mine = out?.tickets ?? [];
    if (out?.ok) unread(out);
    list.replaceChildren(
      ...(out?.ok && mine.length ? mine.map(row) : [el("p", "gw__text", t(out?.ok ? "feedback.none" : "common.error"))])
    );
    w.pages.first();
  }

  async function openTicket(id: string): Promise<void> {
    const now = ++step;
    const out = await handlers?.getTicket(id);
    if (now !== step) return;
    if (!out?.ok || !out.ticket) return say(out?.error ?? t("common.error"));
    ticket = out.ticket;
    field.value = "";
    thread.replaceChildren(
      el("p", "feedback-window__state", [statusName(ticket.status), reward(ticket.rewardLuna)].filter(Boolean).join(" · ")),
      ...[...ticket.messages]
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .map((m) => {
          const one = el("div", `feedback-window__msg${m.isAdmin ? " feedback-window__msg--team" : ""}`);
          one.append(el("small", "", t(m.isAdmin ? "feedback.team" : "feedback.you")), el("p", "", m.body));
          return one;
        })
    );
    show("thread");
    void refreshUnread();
  }

  async function submit(): Promise<void> {
    const text = field.value.trim();
    if (!text || sending || !handlers) return;
    sending = true;
    syncCount();
    say();
    const now = step;
    const answers = ticket?.id;
    const about = report;
    let out: { ok: boolean; error?: string };
    try {
      if (answers) out = await handlers.reply(answers, text);
      else if (about) {
        const roomId = o.roomId();
        out = await handlers.createTicket("bug", text, {
          source: "report",
          report: { ...about, ...(roomId ? { roomId } : {}) },
        });
      } else out = await handlers.createTicket(kind, text);
    } catch {
      out = { ok: false };
    }
    sending = false;
    syncCount();
    if (now !== step) return;
    if (!out.ok) return say(out.error ?? t("common.error"));
    field.value = "";
    if (answers) return void openTicket(answers);
    if (about) return close();
    show("mine");
  }

  function unread(out: { tickets?: FeedbackTicketSummary[]; unreadCount?: number }): void {
    o.onUnread((out.unreadCount ?? (out.tickets ?? []).filter((x) => x.unread).length) > 0);
  }

  async function refreshUnread(): Promise<void> {
    const out = await handlers?.listMine();
    if (out?.ok) unread(out);
  }

  function open(about?: ChatReport): void {
    windowOpened("private-messages", close);
    report = about ?? null;
    kind = "suggestion";
    field.value = "";
    renderKinds();
    if (about) {
      quote.replaceChildren(
        el("b", "", about.reportedDisplayName),
        el("p", "", about.reportedMessage)
      );
    }
    show("new");
    w.root.hidden = false;
  }

  function close(): void {
    if (w.root.hidden) return;
    windowClosed("private-messages");
    step += 1;
    w.root.hidden = true;
    report = null;
    ticket = null;
    field.value = "";
  }

  field.addEventListener("input", () => {
    say();
    syncCount();
  });
  field.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void submit();
    }
    e.stopPropagation();
  });

  return { open, close, setHandlers: (next) => void (handlers = next), refreshUnread };
}
