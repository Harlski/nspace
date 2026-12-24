import { t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { MOSQUITO_EMOJI, mosquitoAssetUrl, mosquitoNeedsTwemoji } from "./flags.js";

/** An open soccer Challenge or Mosquito Tag Call, anchored above the player who raised it. */
export type GameCall = {
  kind: "soccer" | "tag";
  /** Player who raised it. */
  address: string;
  isSelf: boolean;
  /** Tag Call only: Caller first, then everyone who Joined. */
  party: string[];
  /** This client already Joined the Tag Call. */
  joined: boolean;
  /** Canvas-local pixel the tail of the card points at. */
  x: number;
  y: number;
};

export type GameCallAction = "accept" | "join" | "start" | "cancel";

export type GameCallHandler = (
  action: GameCallAction,
  call: Pick<GameCall, "kind" | "address">
) => void;

export type GameCallButton = {
  action: GameCallAction;
  label: string;
  ariaLabel: string;
  tone: "go" | "quiet";
  disabled: boolean;
};

/** Buttons for one card. Start keeps its place while disabled so Cancel never moves. */
export function gameCallButtons(
  call: Pick<GameCall, "kind" | "isSelf" | "party" | "joined">
): GameCallButton[] {
  const soccer = call.kind === "soccer";
  if (call.isSelf) {
    const cancel: GameCallButton = {
      action: "cancel",
      label: t("gameCall.cancel"),
      ariaLabel: t(soccer ? "gameCall.ariaCancelSoccer" : "mosquitoTag.ariaCancel"),
      tone: "quiet",
      disabled: false,
    };
    if (soccer) return [cancel];
    return [
      {
        action: "start",
        label: t("mosquitoTag.start"),
        ariaLabel: t("mosquitoTag.ariaStart"),
        tone: "go",
        disabled: call.party.length < 2,
      },
      cancel,
    ];
  }
  if (soccer) {
    return [
      {
        action: "accept",
        label: t("gameCall.accept"),
        ariaLabel: t("gameCall.ariaAcceptSoccer"),
        tone: "go",
        disabled: false,
      },
    ];
  }
  if (call.joined) return [];
  return [
    {
      action: "join",
      label: t("gameCall.join"),
      ariaLabel: t("mosquitoTag.ariaJoin"),
      tone: "go",
      disabled: false,
    },
  ];
}

type Card = { el: HTMLDivElement; sig: string };

/** Cards above players with an open Challenge or Tag Call. Synced once per frame. */
export class GameCallCards {
  readonly root: HTMLDivElement;
  private readonly cards = new Map<string, Card>();
  private handler: GameCallHandler | null = null;

  constructor() {
    this.root = document.createElement("div");
    this.root.className = "game-calls";
  }

  onAction(fn: GameCallHandler | null): void {
    this.handler = fn;
  }

  sync(calls: readonly GameCall[]): void {
    if (calls.length === 0 && this.cards.size === 0) return;
    const live = new Set<string>();
    for (const call of calls) {
      const key = `${call.kind}:${call.address}`;
      live.add(key);
      let card = this.cards.get(key);
      if (!card) {
        const el = document.createElement("div");
        this.root.appendChild(el);
        card = { el, sig: "" };
        this.cards.set(key, card);
      }
      const sig = `${call.isSelf}|${call.joined}|${call.party.join(",")}`;
      if (card.sig !== sig) {
        card.sig = sig;
        this.fill(card.el, call);
      }
      card.el.style.transform = `translate(${call.x.toFixed(1)}px, ${call.y.toFixed(1)}px)`;
    }
    for (const [key, card] of this.cards) {
      if (live.has(key)) continue;
      card.el.remove();
      this.cards.delete(key);
    }
  }

  private fill(el: HTMLDivElement, call: GameCall): void {
    el.className = `game-call game-call--${call.kind}${call.isSelf ? " game-call--self" : ""}`;
    const body = document.createElement("div");
    body.className = "game-call__card";

    const head = document.createElement("div");
    head.className = "game-call__head";
    const icon = document.createElement("span");
    icon.className = "game-call__icon";
    icon.setAttribute("aria-hidden", "true");
    if (call.kind === "tag" && mosquitoNeedsTwemoji()) {
      const img = document.createElement("img");
      img.src = mosquitoAssetUrl();
      img.alt = "";
      icon.appendChild(img);
    } else {
      icon.textContent = call.kind === "tag" ? MOSQUITO_EMOJI : "⚽";
    }
    const title = document.createElement("span");
    title.className = "game-call__title";
    title.textContent = t(call.kind === "tag" ? "mosquitoTag.name" : "gameCall.soccer");
    head.append(icon, title);
    body.appendChild(head);

    if (call.kind === "tag") body.appendChild(this.partyRow(call.party));

    const buttons = gameCallButtons(call);
    if (buttons.length > 0) {
      const row = document.createElement("div");
      row.className = "game-call__actions";
      for (const b of buttons) row.appendChild(this.button(b, call));
      body.appendChild(row);
    }
    el.replaceChildren(body);
  }

  private partyRow(party: string[]): HTMLDivElement {
    const row = document.createElement("div");
    row.className = "game-call__party";
    for (const address of party) {
      const img = document.createElement("img");
      img.alt = "";
      void identiconDataUrl(address).then((url) => {
        if (url) img.src = url;
      });
      row.appendChild(img);
    }
    const count = document.createElement("span");
    count.textContent =
      party.length < 2 ? t("gameCall.waiting") : t("gameCall.playersIn", { count: party.length });
    row.appendChild(count);
    return row;
  }

  private button(b: GameCallButton, call: GameCall): HTMLButtonElement {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `game-call__btn game-call__btn--${b.tone}`;
    el.textContent = b.label;
    el.setAttribute("aria-label", b.ariaLabel);
    el.disabled = b.disabled;
    // Act on press: the card follows a walking player, so it can leave the pointer before release.
    el.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      if (e.button !== 0) return;
      e.preventDefault();
      if (!b.disabled) this.handler?.(b.action, call);
    });
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      // Keyboard activation has no pointer press before it.
      if (e.detail === 0 && !b.disabled) this.handler?.(b.action, call);
    });
    return el;
  }
}
