/** The Membership window: what you have, what a level gives, and paying for it. */
import { getSharedTranslator, t } from "@nspace/i18n";
import { isNimiqPayMiniApp } from "../auth/nimiq.js";
import { memberBadgeElement } from "../game/memberBadge.js";
import { isCoarsePointerDevice } from "../ui/mobileBrowserPlay.js";
import { isPaymentIntentUserCancel } from "../pay/sendPaymentIntent.js";
import type { MembershipInfo, MembershipLevel, MembershipLevelInfo, MembershipOrder } from "./api.js";
import { PayStage } from "./payStage.js";
import { realPayments, type MembershipPayments } from "./payments.js";
import { amountSteps, levelFor, nearestStep, parseDollars } from "./rules.js";

const POLL_MS = 3_000;
/** On a small screen the window shrinks instead of scrolling, down to where the text is still readable. */
const MIN_ZOOM = 0.7;
/** The badge is built for at least this long, also when the payment is there at once. */
const BUILD_MS = 1_800;

/** `app`: on a phone, waiting for the payment made in Nimiq Pay. */
type Phase = "choose" | "wallet" | "qr" | "app" | "confirming" | "done" | "failed";

export type MembershipDialog = {
  /** Fresh numbers from the server. */
  update: (info: MembershipInfo) => void;
  /** The server says it is paid. False when this window was not waiting for that. */
  paid: () => boolean;
  close: () => void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

const dollars = (cents: number): string => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
const locale = (): string => getSharedTranslator().getLocale();
export const membershipDate = (at: number): string =>
  new Date(at).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });

/** About how much NIM: three significant figures are plenty, the payment itself shows the exact amount. */
const about = (nim: number): string =>
  new Intl.NumberFormat(locale(), { maximumSignificantDigits: 3 }).format(nim);

export function openMembershipDialog(
  parent: HTMLElement,
  start: MembershipInfo,
  opts: {
    note?: string;
    payments?: MembershipPayments;
    /** Opens with the thanks for a payment that came through while the window was closed. */
    thanksFor?: { before: MembershipLevel | null };
    onPaid: () => void;
    /** The badge bursts out. */
    onDone: () => void;
    onClose: () => void;
  }
): MembershipDialog {
  let info = start;
  const payments = opts.payments ?? realPayments;
  /** A phone cannot scan its own screen, so it opens the app instead. */
  const onPhone = isCoarsePointerDevice();
  let phase: Phase = "choose";
  let cents = info.levels.find((l) => l.id === info.level)?.fromCents ?? info.cents.preset;
  let custom: string | null = null;
  let months = info.months[0]!;
  let order: MembershipOrder | null = null;
  let qr: HTMLElement | null = null;
  let failure = "";
  let stage: PayStage | null = null;
  let builtSince = 0;
  let paidFor = false;
  /** `info` already includes what was paid. */
  let counted = !!opts.thanksFor;
  /** The level when paying began, to tell a new one from more time. */
  let before: MembershipLevel | null = info.level;
  /** Lines of the thanks that follow the server's numbers. */
  let doneNotes: HTMLElement | null = null;
  let closed = false;
  /** Goes up whenever an attempt is dropped, so what it was waiting for is ignored. */
  let attempt = 0;
  const back = document.activeElement as HTMLElement | null;

  const root = el("div", "external-visit-confirm membership");
  const backdrop = el("div", "external-visit-confirm__backdrop");
  const dialog = el("div", "external-visit-confirm__dialog membership__dialog");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", t("membership.title"));
  dialog.tabIndex = -1;
  root.append(backdrop, dialog);
  parent.append(root);

  // ---- parts -------------------------------------------------------------------------------

  function status(): HTMLElement | null {
    if (!info.level) return null;
    const box = el("div", `membership__status is-${info.level}`);
    box.append(
      el("b", "", t(`membership.level.${info.level}`)),
      el("span", "", t("membership.until", { date: membershipDate(info.levelEndsAt!) }))
    );
    if (info.endsAt! > info.levelEndsAt!) {
      box.append(el("span", "", t("membership.untilLower", { date: membershipDate(info.endsAt!) })));
    }
    if (info.freeItems) box.append(el("span", "", t("membership.freeItems", { count: info.freeItems })));
    return box;
  }

  /** Your own name with the badge the amount gives. */
  function preview(level: MembershipLevelInfo): HTMLElement {
    const box = el("div", "membership__preview");
    const plate = el("span", "membership__plate");
    plate.append(memberBadgeElement(level.id, 38, info.you.playerLevel));
    plate.append(el("span", "", info.you.name));
    box.append(plate);
    return box;
  }

  function tiles(level: MembershipLevelInfo): HTMLElement {
    const tile = (big: string, small: string, cls = ""): HTMLElement => {
      const n = el("li", cls);
      n.append(el("b", "", big), el("span", "", small));
      return n;
    };
    const withItem = info.levels.find((l) => l.itemsPerMonth > 0);
    const patron = info.levels.find((l) => l.id === "patron");
    const from = (l: MembershipLevelInfo): string => t("membership.from", { usd: dollars(l.fromCents) });
    const list = el("ul", "membership__tiles");
    list.append(
      tile(t("membership.tile.visits"), t("membership.tile.visitsNote")),
      tile(t("membership.tile.rooms", { count: level.rooms }), t("membership.tile.roomsNote")),
      tile(t("membership.tile.discount", { percent: level.discountPct }), t("membership.tile.discountNote"))
    );
    if (level.itemsPerMonth) {
      list.append(tile(t("membership.tile.items", { count: level.itemsPerMonth }), t("membership.tile.itemsNote")));
    } else if (withItem) {
      list.append(tile(from(withItem), t("membership.tile.itemsLater"), "is-later"));
    }
    if (patron) {
      const has = level.id === "patron";
      list.append(
        tile(has ? "✓" : from(patron), t("membership.tile.patron"), has ? "is-line" : "is-line is-later")
      );
    }
    return list;
  }

  /** The amount stays put while everything around it follows, so dragging and typing are not cut off. */
  function choose(): HTMLElement[] {
    const steps = amountSteps(info.cents);
    const top = el("div");
    const levelName = el("span", "membership__level");
    const rest = el("div", "membership__rest");

    const typed = el("input", "membership__typed");
    typed.type = "text";
    typed.inputMode = "decimal";
    typed.maxLength = 6;
    typed.setAttribute(
      "aria-label",
      t("membership.otherLabel", { min: dollars(info.cents.min), max: dollars(info.cents.max) })
    );
    typed.dataset.focus = "typed";
    const slider = el("input", "membership__slider");
    slider.type = "range";
    slider.min = "0";
    slider.max = String(steps.length - 1);
    slider.step = "1";
    slider.setAttribute("aria-label", t("membership.amount"));
    slider.dataset.focus = "slider";

    const showTyped = (): void => {
      typed.value = custom ?? dollars(cents).slice(1);
      typed.style.width = `${Math.max(1, typed.value.length) + 0.6}ch`;
    };
    const showSlider = (): void => {
      if (cents) slider.value = String(nearestStep(steps, cents));
      slider.setAttribute("aria-valuetext", dollars(cents));
    };
    // While an amount is half typed the last level stays, so the window does not jump.
    let shown = info.levels[0]!;
    const show = (): void => {
      const level = levelFor(info.levels, cents);
      shown = level ?? shown;
      top.replaceChildren(preview(shown));
      levelName.textContent = level ? t("membership.aMonth", { level: t(`membership.level.${level.id}`) }) : "";
      rest.replaceChildren(...summary(level, shown, show));
      if (rest.isConnected) fit(false);
    };
    typed.addEventListener("input", () => {
      custom = typed.value;
      cents = parseDollars(custom, info.cents) ?? 0;
      showTyped();
      showSlider();
      show();
    });
    slider.addEventListener("input", () => {
      custom = null;
      cents = steps[Number(slider.value)]!;
      showTyped();
      showSlider();
      show();
    });

    const row = el("div", "membership__amount");
    const money = el("label", "membership__money");
    money.append(el("span", "", "$"), typed);
    // Touch and keyboard open it with a press, a mouse by pointing (style.css).
    const tip = el("span", "membership__tip", t("membership.noRenewal"));
    tip.id = "membership-tip";
    const hint = button("membership__info", "!", () => {
      hint.setAttribute("aria-expanded", String(tip.classList.toggle("is-open")));
    });
    hint.setAttribute("aria-label", t("membership.goodToKnow"));
    hint.setAttribute("aria-describedby", tip.id);
    hint.setAttribute("aria-expanded", "false");
    hint.dataset.focus = "info";
    hint.addEventListener("blur", () => {
      tip.classList.remove("is-open");
      hint.setAttribute("aria-expanded", "false");
    });
    row.append(money, levelName, hint, tip);
    const ends = el("div", "membership__ends");
    ends.append(el("span", "", dollars(info.cents.min)), el("span", "", dollars(info.cents.max)));
    showTyped();
    showSlider();
    show();
    return [top, row, slider, ends, rest];
  }

  /** Everything below the slider. */
  function summary(
    level: MembershipLevelInfo | null,
    shown: MembershipLevelInfo,
    again: () => void
  ): HTMLElement[] {
    const lengths = el("div", "membership__months");
    lengths.setAttribute("role", "radiogroup");
    for (const m of info.months) {
      const b = button("membership__month", t("membership.months", { count: m }), () => {
        months = m;
        again();
        dialog.querySelector<HTMLElement>(`[data-focus="m${m}"]`)?.focus();
      });
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(m === months));
      b.dataset.focus = `m${m}`;
      lengths.append(b);
    }
    const list = tiles(shown);
    list.classList.toggle("is-off", !level);
    const out: HTMLElement[] = [list];
    const ready = level !== null && info.nimPerDollar !== null;
    out.push(
      lengths,
      el(
        "p",
        "membership__sum",
        !level
          ? t("membership.badAmount", { min: dollars(info.cents.min), max: dollars(info.cents.max) })
          : info.nimPerDollar === null
            ? t("membership.error.noRate")
            : t("membership.sum", {
                usd: dollars(cents * months),
                nim: about((cents * months * info.nimPerDollar) / 100),
                days: months * 30,
              })
      )
    );
    const pay = button("membership__pay", t(info.level ? "membership.extend" : "membership.pay"), () => void begin(false));
    pay.disabled = !ready;
    out.push(pay);
    if (!isNimiqPayMiniApp()) {
      const phone = button("membership__link", t(onPhone ? "membership.app" : "membership.phone"), () => void begin(true));
      phone.disabled = !ready;
      out.push(phone);
    }
    return out;
  }

  const boughtLevel = (): MembershipLevelInfo =>
    (opts.thanksFor && info.levels.find((l) => l.id === info.level)) || levelFor(info.levels, cents) || info.levels[0]!;

  function staged(mode: "ready" | "working" | "done"): HTMLElement {
    stage ??= new PayStage(boughtLevel().id, info.you.playerLevel);
    stage.show(mode);
    return stage.element;
  }

  function dropStage(): void {
    stage?.stop();
    stage = null;
  }

  function fillDoneNotes(): void {
    if (!doneNotes || !counted || !info.level) return;
    doneNotes.replaceChildren(el("p", "", t("membership.until", { date: membershipDate(info.levelEndsAt!) })));
    if (info.freeItems) doneNotes.append(el("p", "", t("membership.freeItems", { count: info.freeItems })));
    if (doneNotes.isConnected) fit(false);
  }

  function thanks(): HTMLElement[] {
    const level = boughtLevel();
    const rank = (id: MembershipLevel | null): number => info.levels.findIndex((l) => l.id === id);
    const title = rank(level.id) > rank(before) ? t(`membership.welcome.${level.id}`) : t("membership.moreTime");
    const perks = el("ul", "membership__perks");
    for (const text of [
      t("membership.perk.visits"),
      t("membership.tile.rooms", { count: level.rooms }),
      t("membership.tile.discount", { percent: level.discountPct }),
      ...(level.itemsPerMonth ? [t("membership.perk.items", { count: level.itemsPerMonth })] : []),
    ]) {
      perks.append(el("li", "", text));
    }
    doneNotes = el("div", "membership__notes");
    fillDoneNotes();
    const words = el("div", "membership__done");
    words.setAttribute("role", "status");
    words.append(el("h3", "", title), doneNotes, perks);
    return [staged("done"), words, button("membership__pay", t("membership.play"), close)];
  }

  function progress(): HTMLElement[] {
    const amount = order?.amountNimLabel ?? "";
    if (phase === "qr") {
      const card = el("div", "membership__qr");
      if (qr) card.append(qr);
      return [
        card,
        el("p", "membership__sum", order ? t("membership.scan", { nim: amount }) : t("membership.preparing")),
        el("p", "membership__small", t("membership.scanNote")),
        button("membership__link", t("common.cancel"), cancel),
      ];
    }
    if (phase === "app") {
      const parts: HTMLElement[] = [
        staged("ready"),
        el("p", "membership__sum", t(order ? "membership.openAppNote" : "membership.preparing", { nim: amount })),
      ];
      if (order?.payDeepLink) {
        // A real link: phones only open another app from a tap.
        const open = el("a", "membership__pay", t("membership.openApp"));
        open.href = order.payDeepLink;
        parts.push(open);
      }
      return [
        ...parts,
        el("p", "membership__small", t("membership.appCloseSafely")),
        button("membership__link", t("common.cancel"), cancel),
      ];
    }
    if (phase === "failed") {
      return [
        el("p", "membership__sum", failure),
        button("membership__pay", t("membership.retry"), reset),
      ];
    }
    if (phase === "done") return thanks();
    return [
      staged(phase === "wallet" ? "ready" : "working"),
      el("p", "membership__sum is-large", t(phase === "wallet" ? "membership.wallet" : "membership.confirming")),
      ...(phase === "confirming" ? [el("p", "membership__small", t("membership.closeSafely"))] : []),
    ];
  }

  /** `again` starts from full size; without it the window only gets smaller, so it does not jump while sliding. */
  function fit(again: boolean): void {
    if (again) dialog.style.zoom = "";
    let zoom = Number(dialog.style.zoom) || 1;
    // Text wraps differently at another size, so look again.
    for (let i = 0; i < 4 && zoom > MIN_ZOOM && dialog.scrollHeight > dialog.clientHeight; i++) {
      zoom = Math.max(MIN_ZOOM, zoom * Math.min(0.98, dialog.clientHeight / dialog.scrollHeight));
      dialog.style.zoom = String(zoom);
    }
  }

  function onResize(): void {
    fit(true);
  }

  function render(): void {
    if (closed) return;
    const active = document.activeElement as HTMLElement | null;
    const focus = active && dialog.contains(active) ? active.dataset.focus : undefined;
    const caret = active instanceof HTMLInputElement && active.type === "text" ? active.selectionStart : null;
    const head = el("div", "membership__head");
    const x = button("membership__close", "×", close);
    x.setAttribute("aria-label", t("common.close"));
    head.append(el("h2", "external-visit-confirm__title", t("membership.title")), x);
    const parts: HTMLElement[] = [head];
    if (opts.note && phase === "choose" && !info.level) parts.push(el("p", "membership__note", opts.note));
    if (payments.rehearsal) parts.push(el("p", "membership__note", "Rehearsal: nothing is paid."));
    const s = status();
    const building = phase === "wallet" || phase === "app" || phase === "confirming" || phase === "done";
    if (!building) dropStage();
    // On a low screen the two halves stand side by side (style.css).
    const left = el("div", "membership__half");
    const right = el("div", "membership__half");
    if (s && !building) left.append(s);
    if (phase !== "choose") right.append(...progress());
    else if (info.open) {
      const all = choose();
      right.append(all.pop()!);
      left.append(...all);
    } else if (!info.level) right.append(el("p", "membership__sum", t("membership.error.closed")));
    if (stage) left.append(stage.element);
    dialog.classList.toggle("has-halves", left.childElementCount > 0 && right.childElementCount > 0);
    parts.push(left, right);
    dialog.replaceChildren(...parts);
    fit(true);
    if (focus) {
      const again = dialog.querySelector<HTMLElement>(`[data-focus="${focus}"]`);
      again?.focus();
      if (again instanceof HTMLInputElement && again.type === "text" && caret !== null) again.setSelectionRange(caret, caret);
    } else dialog.focus({ preventScroll: true });
  }

  // ---- paying ------------------------------------------------------------------------------

  function reset(): void {
    attempt++;
    phase = "choose";
    order = null;
    qr = null;
    render();
  }

  function cancel(): void {
    payments.dropped?.();
    reset();
  }

  function fail(text: string): void {
    attempt++;
    failure = text;
    phase = "failed";
    render();
  }

  function finish(): void {
    if (closed || paidFor) return;
    attempt++;
    paidFor = true;
    opts.onPaid();
    if (phase !== "confirming") {
      phase = "confirming";
      builtSince = performance.now();
      render();
    }
    window.setTimeout(celebrate, Math.max(0, BUILD_MS - (performance.now() - builtSince)));
  }

  function celebrate(): void {
    if (closed) return;
    phase = "done";
    render();
    dialog.querySelector<HTMLElement>(".membership__pay")?.focus({ preventScroll: true });
    opts.onDone();
  }

  async function begin(byPhone: boolean): Promise<void> {
    const mine = ++attempt;
    before = info.level;
    const live = (): boolean => !closed && mine === attempt;
    phase = !byPhone ? "wallet" : onPhone ? "app" : "qr";
    render();
    try {
      const made = await payments.create(cents, months);
      if (!live()) return;
      order = made;
      if (made.test) await payments.payTest(made.intentId);
      else if (onPhone && byPhone) {
        if (!made.payDeepLink) throw new Error("no_link");
      } else if (byPhone) {
        const { default: QrCreator } = await import("qr-creator");
        const node = el("div");
        QrCreator.render(
          { text: made.requestLink!, radius: 0.35, ecLevel: "M", fill: "#111", background: "#fff", size: 220 },
          node
        );
        qr = node;
      } else {
        await payments.checkout(made);
      }
    } catch (e) {
      if (!live()) return;
      const code = String((e as Error)?.message ?? e);
      // Checked first: a wallet that says "closed" means cancelled, but this one does not.
      if (code !== "membership_closed" && isPaymentIntentUserCancel(e)) return reset();
      return fail(
        t(
          code === "membership_closed"
            ? "membership.error.closed"
            : code === "no_rate"
              ? "membership.error.noRate"
              : "membership.error.start"
        )
      );
    }
    if (!live()) return;
    if (!byPhone) {
      phase = "confirming";
      builtSince = performance.now();
    }
    render();
    while (live()) {
      try {
        if (await payments.done(order!.intentId)) {
          if (live()) finish();
          return;
        }
      } catch (e) {
        const code = String((e as Error)?.message ?? e);
        // Anything else is a hiccup: the server keeps watching the payment, so keep asking.
        if (/^payment_(expired|failed|mismatch)$|^unknown_intent$/.test(code)) {
          if (live()) fail(t(code === "payment_expired" ? "membership.error.expired" : "membership.error.payment"));
          return;
        }
      }
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  }

  // ---- window ------------------------------------------------------------------------------

  function onKey(e: KeyboardEvent): void {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      const stops = [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), input, a[href]")];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
    }
    // The game behind must not walk or open chat.
    e.stopPropagation();
  }

  function close(): void {
    if (closed) return;
    closed = true;
    dropStage();
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", onResize);
    root.remove();
    back?.focus({ preventScroll: true });
    opts.onClose();
  }

  backdrop.addEventListener("click", close);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", onResize);
  if (opts.thanksFor) {
    before = opts.thanksFor.before;
    paidFor = true;
    celebrate();
  } else render();

  return {
    update(next) {
      info = next;
      counted ||= paidFor;
      // Rendering again would start the thanks from the beginning.
      if (phase === "done") fillDoneNotes();
      else render();
    },
    paid: () => {
      if (phase === "choose" || phase === "failed") return false;
      finish();
      return true;
    },
    close,
  };
}
