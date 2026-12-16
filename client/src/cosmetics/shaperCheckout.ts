/**
 * The Shaper checkout: the screen a player sees from "Buy" to "It's yours!".
 *
 * One controller runs the purchase (review → wallet → confirming → unlocked, or failed) and one
 * of five designs draws it. While we pick a design, dev builds show a design switcher and a
 * "Simulate" toggle that walks the screens without paying.
 *
 * 1 Card     vendor-menu card with a four-step progress track
 * 2 Receipt  Hexley's parchment receipt, stamped PAID
 * 3 Forge    a hexagon whose six edges light up as the payment goes through
 * 4 Chat     Hexley talks you through it, answers are chips
 * 5 Reveal   full-screen spotlight; the item is revealed in colour when unlocked
 */
import type { UnlockIntentWire } from "./api.js";
import {
  createCosmeticUnlockIntent,
  payCosmeticUnlockIntent,
  waitForCosmeticUnlock,
  type CosmeticUnlockFailure,
} from "./unlockCheckout.js";

export const CHECKOUT_DESIGNS = ["card", "receipt", "forge", "chat", "reveal"] as const;
export type CheckoutDesign = (typeof CHECKOUT_DESIGNS)[number];
const DESIGN_LABEL: Record<CheckoutDesign, string> = {
  card: "1 Card",
  receipt: "2 Receipt",
  forge: "3 Forge",
  chat: "4 Chat",
  reveal: "5 Reveal",
};

export type CheckoutPhase = "review" | "wallet" | "confirming" | "unlocked" | "failed";

export type CheckoutItem = {
  cosmeticSku: string;
  presetId: string;
  slot: string;
  slotLabel: string;
  displayName: string;
  rarity: string;
  priceLabel: string;
  /** Builds a fresh thumbnail element (image, swatch or emoji). */
  thumb: () => HTMLElement;
  /** False for usables (they live in Items, nothing to equip). */
  equippable: boolean;
};

export type CheckoutHost = {
  vendorName: string;
  vendorFaceUrl: string;
  /** Short payer label, e.g. "NQ07 …0001". */
  payerLabel?: string;
  equip: (item: CheckoutItem) => Promise<void>;
  onUnlocked: (item: CheckoutItem) => void;
  onClosed?: () => void;
};

type State = {
  phase: CheckoutPhase;
  item: CheckoutItem;
  intent: UnlockIntentWire | null;
  confirmStartedAt: number;
  failure: CosmeticUnlockFailure | null;
  equipped: boolean;
  equipping: boolean;
};

type Actions = {
  pay: () => void;
  close: () => void;
  checkAgain: () => void;
  equip: () => void;
};

const DESIGN_KEY = "nspace.shaperCheckoutDesign";
const SIMULATE_KEY = "nspace.shaperCheckoutSimulate";

function readDesign(): CheckoutDesign {
  try {
    const v = localStorage.getItem(DESIGN_KEY);
    if (v && (CHECKOUT_DESIGNS as readonly string[]).includes(v)) return v as CheckoutDesign;
  } catch {
    /* ignore */
  }
  return "card";
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function button(cls: string, text: string, onClick: () => void, disabled = false): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  b.disabled = disabled;
  b.addEventListener("click", onClick);
  return b;
}

/** Live "12s" counter while confirming (updated in place, not by re-render). */
function elapsed(state: State, prefix = ""): HTMLElement {
  const s = el("span", "shaper-co__elapsed");
  s.dataset.since = String(state.confirmStartedAt);
  s.dataset.prefix = prefix;
  s.textContent = `${prefix}0s`;
  return s;
}

function shortId(id: string | undefined | null): string {
  if (!id) return "";
  return id.length > 12 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
}

function primaryFor(s: State, a: Actions, cls: string): HTMLElement | null {
  switch (s.phase) {
    case "review":
      return button(cls, `Pay ${s.item.priceLabel} NIM`, a.pay);
    case "unlocked":
      if (!s.item.equippable) return button(cls, "Done", a.close);
      if (s.equipped) return button(cls, "Wearing it ✓", a.close);
      return button(cls, s.equipping ? "Putting it on…" : "Wear it now", a.equip, s.equipping);
    case "failed":
      if (s.failure?.reason === "timeout") return button(cls, "Check again", a.checkAgain);
      return button(cls, "Try again", a.pay);
    default:
      return null;
  }
}

function secondaryFor(s: State, a: Actions, cls: string): HTMLElement | null {
  if (s.phase === "review") return button(cls, "Not now", a.close);
  if (s.phase === "unlocked") return s.item.equippable ? button(cls, "Keep browsing", a.close) : null;
  if (s.phase === "failed") return button(cls, "Close", a.close);
  if (s.phase === "confirming") return button(cls, "Close (it'll still unlock)", a.close);
  return null;
}

const HEADLINE: Record<CheckoutPhase, string> = {
  review: "Ready to make it yours?",
  wallet: "Approve the payment in your wallet",
  confirming: "Confirming on the Nimiq network",
  unlocked: "Unlocked!",
  failed: "Something went wrong",
};

function failureHeadline(s: State): string {
  if (s.failure?.reason === "cancelled") return "Payment cancelled";
  if (s.failure?.reason === "timeout") return "Still confirming";
  return "Something went wrong";
}

// ---- Design 1: Card ------------------------------------------------------------------------

function renderCard(s: State, a: Actions, host: CheckoutHost): HTMLElement {
  const card = el("div", "shaper-co-card");
  const steps: Array<[CheckoutPhase, string]> = [
    ["review", "Review"],
    ["wallet", "Wallet"],
    ["confirming", "Confirm"],
    ["unlocked", "Unlocked"],
  ];
  const order = steps.map(([p]) => p);
  // A payment that is still confirming stays on the Confirm step.
  const at =
    s.phase === "failed" ? (s.failure?.reason === "timeout" ? 2 : -1) : order.indexOf(s.phase);
  const track = el("ol", "shaper-co-card__track");
  steps.forEach(([, label], i) => {
    const li = el("li", "shaper-co-card__step");
    if (at > i || s.phase === "unlocked") li.classList.add("is-done");
    if (at === i && s.phase !== "unlocked") li.classList.add("is-now");
    if (s.phase === "failed" && at < 0) li.classList.add("is-failed");
    li.append(el("span", "shaper-co-card__dot", at > i || s.phase === "unlocked" ? "✓" : String(i + 1)), el("span", "", label));
    track.append(li);
  });
  const item = el("div", "shaper-co-card__item");
  const th = el("div", "shaper-co-card__thumb");
  th.append(s.item.thumb());
  const info = el("div", "shaper-co-card__info");
  info.append(
    el("div", "shaper-co-card__name", s.item.displayName),
    el("div", `shaper-co-card__meta rarity--${s.item.rarity}`, `${s.item.rarity} · ${s.item.slotLabel}`)
  );
  const price = el("div", "shaper-co-card__price");
  price.append(el("strong", "", s.item.priceLabel), el("span", "", " NIM"));
  item.append(th, info, price);

  const status = el("div", "shaper-co-card__status");
  const h = el("h3", "", s.phase === "failed" ? failureHeadline(s) : HEADLINE[s.phase]);
  status.append(h);
  if (s.phase === "review") {
    status.append(el("p", "", `Paid in NIM from ${host.payerLabel ?? "your wallet"}. Unlocks for good, wear it any time.`));
  } else if (s.phase === "wallet") {
    status.append(el("div", "shaper-co__spinner"), el("p", "", "Nimiq Pay or Hub opened in a new window."));
  } else if (s.phase === "confirming") {
    const p = el("p", "");
    p.append("Waiting for the block to confirm · ", elapsed(s));
    status.append(el("div", "shaper-co__bar"), p);
    if (s.intent) status.append(el("p", "shaper-co__fine", `Payment ${shortId(s.intent.intentId)}`));
  } else if (s.phase === "unlocked") {
    status.classList.add("is-success");
    status.append(el("p", "", `${s.item.displayName} is in your Wardrobe.`));
  } else {
    status.classList.add("is-failed");
    status.append(el("p", "", s.failure?.message ?? ""));
  }
  const actions = el("div", "shaper-co-card__actions");
  const sec = secondaryFor(s, a, "shaper-co-card__btn");
  const pri = primaryFor(s, a, "shaper-co-card__btn shaper-co-card__btn--primary");
  if (sec) actions.append(sec);
  if (pri) actions.append(pri);
  card.append(el("div", "shaper-co-card__title", "Checkout"), track, item, status, actions);
  return card;
}

// ---- Design 2: Receipt ---------------------------------------------------------------------

function renderReceipt(s: State, a: Actions, host: CheckoutHost): HTMLElement {
  const paper = el("div", "shaper-co-receipt");
  const head = el("div", "shaper-co-receipt__head");
  const face = el("img", "shaper-co-receipt__face");
  face.src = host.vendorFaceUrl;
  face.alt = "";
  head.append(face, el("div", "shaper-co-receipt__shop", "✦ THE SHAPER ✦"), el("div", "shaper-co-receipt__sub", `Served by ${host.vendorName}`));
  const lines = el("div", "shaper-co-receipt__lines");
  const row = (l: string, r: string, cls = ""): HTMLElement => {
    const d = el("div", `shaper-co-receipt__row ${cls}`);
    d.append(el("span", "", l), el("span", "", r));
    return d;
  };
  const th = el("div", "shaper-co-receipt__thumb");
  th.append(s.item.thumb());
  lines.append(
    th,
    row(`1 × ${s.item.displayName}`, `${s.item.priceLabel}`),
    row(s.item.slotLabel, s.item.rarity, "is-dim"),
    el("hr"),
    row("TOTAL (NIM)", s.item.priceLabel, "is-total")
  );
  const foot = el("div", "shaper-co-receipt__foot");
  if (s.phase === "review") {
    foot.append(el("p", "", "Sign below with your wallet ✍"));
  } else if (s.phase === "wallet") {
    foot.append(el("p", "shaper-co-receipt__wait", "Awaiting your signature"));
  } else if (s.phase === "confirming") {
    const p = el("p", "shaper-co-receipt__wait");
    p.append("Posting to the ledger · ", elapsed(s));
    foot.append(p);
    if (s.intent) foot.append(el("p", "shaper-co-receipt__ref", `Ref ${shortId(s.intent.intentId)}`));
  } else if (s.phase === "unlocked") {
    foot.append(el("p", "", "Thank you, come again!"));
  } else {
    foot.append(el("p", "shaper-co-receipt__err", `${failureHeadline(s)}. ${s.failure?.message ?? ""}`));
  }
  if (s.phase === "unlocked") paper.append(el("div", "shaper-co-receipt__stamp", "PAID"));
  if (s.phase === "failed" && s.failure?.reason !== "timeout") {
    paper.append(el("div", "shaper-co-receipt__stamp is-void", "VOID"));
  }
  const actions = el("div", "shaper-co-receipt__actions");
  const sec = secondaryFor(s, a, "shaper-co-receipt__btn");
  const pri = primaryFor(s, a, "shaper-co-receipt__btn shaper-co-receipt__btn--primary");
  if (sec) actions.append(sec);
  if (pri) actions.append(pri);
  paper.append(head, lines, foot, actions);
  return paper;
}

// ---- Design 3: Forge -----------------------------------------------------------------------

function renderForge(s: State, a: Actions): HTMLElement {
  const wrap = el("div", "shaper-co-forge");
  const lit = s.phase === "review" ? 0 : s.phase === "wallet" ? 2 : s.phase === "confirming" ? 4 : s.phase === "unlocked" ? 6 : 0;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "-110 -110 220 220");
  svg.classList.add("shaper-co-forge__hex");
  const pts = Array.from({ length: 6 }, (_, i) => {
    const ang = (Math.PI / 3) * i - Math.PI / 2;
    return [Math.cos(ang) * 96, Math.sin(ang) * 96] as const;
  });
  const bg = document.createElementNS(ns, "polygon");
  bg.setAttribute("points", pts.map((p) => p.join(",")).join(" "));
  bg.setAttribute("class", "shaper-co-forge__bg");
  svg.append(bg);
  for (let i = 0; i < 6; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % 6]!;
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", String(x1));
    line.setAttribute("y1", String(y1));
    line.setAttribute("x2", String(x2));
    line.setAttribute("y2", String(y2));
    let cls = "shaper-co-forge__edge";
    if (i < lit) cls += " is-lit";
    if (s.phase === "confirming" && (i === 4 || i === 5)) cls += " is-charging";
    if (s.phase === "failed") cls += " is-failed";
    line.setAttribute("class", cls);
    line.style.setProperty("--i", String(i));
    svg.append(line);
  }
  const stage = el("div", `shaper-co-forge__stage is-${s.phase}`);
  const core = el("div", "shaper-co-forge__core");
  core.append(s.item.thumb());
  stage.append(svg, core);
  if (s.phase === "unlocked") stage.append(el("div", "shaper-co-forge__burst"));
  const label = el("div", "shaper-co-forge__label");
  label.append(el("div", "shaper-co-forge__name", s.item.displayName));
  const caption =
    s.phase === "review"
      ? `${s.item.priceLabel} NIM · ${s.item.slotLabel}`
      : s.phase === "wallet"
        ? "Sign in your wallet to begin forging"
        : s.phase === "confirming"
          ? "Forging on chain"
          : s.phase === "unlocked"
            ? "Forged. It's yours."
            : `${failureHeadline(s)}. ${s.failure?.message ?? ""}`;
  const cap = el("div", "shaper-co-forge__caption", caption);
  if (s.phase === "confirming") cap.append(" · ", elapsed(s));
  label.append(cap);
  const actions = el("div", "shaper-co-forge__actions");
  const sec = secondaryFor(s, a, "shaper-co-forge__btn");
  const pri = primaryFor(s, a, "shaper-co-forge__btn shaper-co-forge__btn--primary");
  if (sec) actions.append(sec);
  if (pri) actions.append(pri);
  wrap.append(stage, label, actions);
  return wrap;
}

// ---- Design 4: Chat ------------------------------------------------------------------------

function renderChat(s: State, a: Actions, host: CheckoutHost): HTMLElement {
  const box = el("div", "shaper-co-chat");
  const head = el("div", "shaper-co-chat__head");
  const face = el("img", "shaper-co-chat__face");
  face.src = host.vendorFaceUrl;
  face.alt = "";
  const who = el("div", "");
  who.append(el("div", "shaper-co-chat__who", host.vendorName), el("div", "shaper-co-chat__role", "● online"));
  head.append(face, who);
  const log = el("div", "shaper-co-chat__log");
  const say = (text: string | Node, me = false, extra?: HTMLElement): void => {
    const b = el("div", `shaper-co-chat__msg${me ? " is-me" : ""}`);
    b.append(text);
    if (extra) b.append(extra);
    log.append(b);
  };
  const th = el("div", "shaper-co-chat__thumb");
  th.append(s.item.thumb());
  say(`Excellent taste! ${s.item.displayName} is ${s.item.priceLabel} NIM.`, false, th);
  const reached = (p: CheckoutPhase): boolean => {
    const order: CheckoutPhase[] = ["review", "wallet", "confirming", "unlocked"];
    if (s.phase === "failed") return false;
    return order.indexOf(s.phase) >= order.indexOf(p);
  };
  if (reached("wallet") || (s.phase === "failed" && s.intent)) {
    say(`I'll take it!`, true);
    say("Splendid. Your wallet is open, just approve the payment there.");
  }
  if (reached("confirming") || (s.phase === "failed" && s.failure?.reason === "timeout")) {
    const t = el("span", "");
    t.append("Payment sent. I'm watching the network for it… ", elapsed(s, ""));
    say(t);
  }
  if (s.phase === "confirming" || s.phase === "wallet") {
    const typing = el("div", "shaper-co-chat__msg shaper-co-chat__typing");
    typing.append(el("i"), el("i"), el("i"));
    log.append(typing);
  }
  if (s.phase === "unlocked") {
    say(`It's confirmed. ${s.item.displayName} is yours, forever! ✦`);
  }
  if (s.phase === "failed") {
    say(
      s.failure?.reason === "cancelled"
        ? "No worries, nothing was charged. Want to try again?"
        : s.failure?.reason === "timeout"
          ? "The network's taking its time. It'll unlock the moment it confirms, even if you walk away."
          : `Hmm. ${s.failure?.message ?? "That didn't work."}`
    );
  }
  const chips = el("div", "shaper-co-chat__chips");
  const pri = primaryFor(s, a, "shaper-co-chat__chip shaper-co-chat__chip--primary");
  const sec = secondaryFor(s, a, "shaper-co-chat__chip");
  if (pri) chips.append(pri);
  if (sec) chips.append(sec);
  box.append(head, log, chips);
  return box;
}

// ---- Design 5: Reveal ----------------------------------------------------------------------

function renderReveal(s: State, a: Actions): HTMLElement {
  const stage = el("div", `shaper-co-reveal is-${s.phase}`);
  stage.append(el("div", "shaper-co-reveal__rays"), el("div", "shaper-co-reveal__spot"));
  const item = el("div", "shaper-co-reveal__item");
  item.append(s.item.thumb());
  const banner = el(
    "div",
    "shaper-co-reveal__banner",
    s.phase === "unlocked" ? "UNLOCKED" : s.phase === "failed" ? failureHeadline(s).toUpperCase() : s.item.rarity.toUpperCase()
  );
  const name = el("div", "shaper-co-reveal__name", s.item.displayName);
  const sub = el(
    "div",
    "shaper-co-reveal__sub",
    s.phase === "review"
      ? `${s.item.slotLabel} · ${s.item.priceLabel} NIM`
      : s.phase === "wallet"
        ? "Approve the payment in your wallet"
        : s.phase === "confirming"
          ? "Revealing once the network confirms"
          : s.phase === "unlocked"
            ? "Added to your Wardrobe"
            : s.failure?.message ?? ""
  );
  if (s.phase === "confirming") sub.append(" · ", elapsed(s));
  const progress = el("div", "shaper-co-reveal__progress");
  const fill = el("div", "shaper-co-reveal__fill");
  fill.style.width =
    s.phase === "review" ? "0%" : s.phase === "wallet" ? "30%" : s.phase === "confirming" ? "70%" : s.phase === "unlocked" ? "100%" : "0%";
  progress.append(fill);
  const actions = el("div", "shaper-co-reveal__actions");
  const sec = secondaryFor(s, a, "shaper-co-reveal__btn");
  const pri = primaryFor(s, a, "shaper-co-reveal__btn shaper-co-reveal__btn--primary");
  if (sec) actions.append(sec);
  if (pri) actions.append(pri);
  stage.append(banner, item, name, sub, progress, actions);
  return stage;
}

// ---- Controller ----------------------------------------------------------------------------

export type ShaperCheckout = {
  /** Dev / screenshots: jump straight to a phase with fake data. */
  showPhase: (phase: CheckoutPhase, failure?: CosmeticUnlockFailure["reason"]) => void;
  close: () => void;
  isOpenFor: (cosmeticSku: string) => boolean;
};

let current: { sku: string; close: () => void } | null = null;

export function isShaperCheckoutOpenFor(cosmeticSku: string): boolean {
  return current?.sku.toLowerCase() === cosmeticSku.toLowerCase();
}

export function openShaperCheckout(item: CheckoutItem, host: CheckoutHost): ShaperCheckout {
  current?.close();
  let design = readDesign();
  let simulate = false;
  try {
    simulate = import.meta.env.DEV && localStorage.getItem(SIMULATE_KEY) === "1";
  } catch {
    /* ignore */
  }
  const state: State = {
    phase: "review",
    item,
    intent: null,
    confirmStartedAt: Date.now(),
    failure: null,
    equipped: false,
    equipping: false,
  };
  let abort: AbortController | null = null;
  let closed = false;

  const overlay = el("div", "shaper-co");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", `Checkout: ${item.displayName}`);
  const body = el("div", "shaper-co__body");
  overlay.append(body);
  overlay.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target === overlay && state.phase !== "wallet") close();
  });
  overlay.addEventListener("keydown", (e) => e.stopPropagation());

  let devBar: HTMLElement | null = null;
  if (import.meta.env.DEV) {
    devBar = el("div", "shaper-co__dev");
    overlay.append(devBar);
  }

  const tick = window.setInterval(() => {
    for (const n of overlay.querySelectorAll<HTMLElement>(".shaper-co__elapsed")) {
      const since = Number(n.dataset.since ?? Date.now());
      n.textContent = `${n.dataset.prefix ?? ""}${Math.max(0, Math.round((Date.now() - since) / 1000))}s`;
    }
  }, 1000);

  const actions: Actions = {
    pay: () => void pay(),
    close: () => close(),
    checkAgain: () => void confirm(),
    equip: () => void equip(),
  };

  function renderDev(): void {
    if (!devBar) return;
    devBar.replaceChildren(el("span", "", "Design"));
    for (const d of CHECKOUT_DESIGNS) {
      const b = button(`shaper-co__devbtn${d === design ? " is-on" : ""}`, DESIGN_LABEL[d], () => {
        design = d;
        try {
          localStorage.setItem(DESIGN_KEY, d);
        } catch {
          /* ignore */
        }
        render();
      });
      devBar.append(b);
    }
    const sim = button(`shaper-co__devbtn${simulate ? " is-on" : ""}`, simulate ? "Simulate ✓" : "Simulate", () => {
      simulate = !simulate;
      try {
        localStorage.setItem(SIMULATE_KEY, simulate ? "1" : "0");
      } catch {
        /* ignore */
      }
      render();
    });
    sim.title = "Walk through the screens without paying";
    devBar.append(sim);
  }

  function render(): void {
    if (closed) return;
    overlay.className = `shaper-co shaper-co--${design} is-${state.phase}`;
    const view =
      design === "receipt"
        ? renderReceipt(state, actions, host)
        : design === "forge"
          ? renderForge(state, actions)
          : design === "chat"
            ? renderChat(state, actions, host)
            : design === "reveal"
              ? renderReveal(state, actions)
              : renderCard(state, actions, host);
    body.replaceChildren(view);
    renderDev();
  }

  function set(patch: Partial<State>): void {
    Object.assign(state, patch);
    render();
  }

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function pay(): Promise<void> {
    set({ phase: "wallet", failure: null, intent: null });
    if (simulate) {
      await wait(1800);
      if (closed) return;
      set({ intent: { intentId: "pi_simulated_0001", amountLuna: "100", amountNimLabel: item.priceLabel, recipient: "", memo: "" } });
      return void confirm();
    }
    const created = await createCosmeticUnlockIntent(item.cosmeticSku);
    if (closed) return;
    if (!created.ok) return set({ phase: "failed", failure: created });
    set({ intent: created.intent });
    const paid = await payCosmeticUnlockIntent(created.intent);
    if (closed) return;
    if (!paid.ok) return set({ phase: "failed", failure: paid });
    void confirm();
  }

  async function confirm(): Promise<void> {
    const intent = state.intent;
    if (!intent) return;
    set({ phase: "confirming", failure: null, confirmStartedAt: Date.now() });
    abort?.abort();
    abort = new AbortController();
    if (simulate) {
      await wait(4500);
      if (closed) return;
      set({ phase: "unlocked" });
      return;
    }
    const r = await waitForCosmeticUnlock(intent.intentId, item.cosmeticSku, { signal: abort.signal });
    if (closed) return;
    if (r.ok) {
      set({ phase: "unlocked" });
      host.onUnlocked(item);
    } else if (r.reason !== "cancelled") {
      set({ phase: "failed", failure: r });
    }
  }

  async function equip(): Promise<void> {
    set({ equipping: true });
    try {
      if (!simulate) await host.equip(item);
      set({ equipping: false, equipped: true });
    } catch {
      set({ equipping: false });
    }
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key === "Escape" && state.phase !== "wallet") {
      e.stopPropagation();
      close();
    }
  }

  function close(): void {
    if (closed) return;
    closed = true;
    // Closing while confirming does not cancel anything: the server keeps watching the
    // payment and main.ts shows the unlock when it lands.
    abort?.abort();
    window.clearInterval(tick);
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    if (current?.close === close) current = null;
    host.onClosed?.();
  }

  document.addEventListener("keydown", onKey, true);
  document.body.append(overlay);
  current = { sku: item.cosmeticSku, close };
  render();

  return {
    showPhase: (phase, failure) => {
      set({
        phase,
        intent:
          phase === "review"
            ? null
            : { intentId: "pi_8f3a2c91d0e4", amountLuna: "100", amountNimLabel: item.priceLabel, recipient: "", memo: "" },
        confirmStartedAt: Date.now() - 7000,
        failure:
          phase === "failed"
            ? {
                ok: false,
                reason: failure ?? "timeout",
                message:
                  failure === "cancelled"
                    ? "Payment cancelled."
                    : "It will unlock as soon as the network confirms it.",
              }
            : null,
      });
    },
    close,
    isOpenFor: (sku) => !closed && sku.toLowerCase() === item.cosmeticSku.toLowerCase(),
  };
}
