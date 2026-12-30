import { t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { MOSQUITO_EMOJI, mosquitoAssetUrl, mosquitoNeedsTwemoji } from "./flags.js";

/** An open soccer Challenge, Mosquito Tag Call, community game, invite in a lobby of the Experience Hall or wave, anchored at the player who raised it. */
export type GameCall = {
  kind: "soccer" | "tag" | "community" | "hall" | "wave";
  /** Player who raised it. */
  address: string;
  isSelf: boolean;
  /** Tag Call and lobby only: Caller first, then everyone who Joined. */
  party: string[];
  /** This client already Joined. */
  joined: boolean;
  /** Canvas-local pixel the tail of the card points at. */
  x: number;
  y: number;
  community?: {
    /**
     * `asked`: a personal invitation to this player. `watch`: a running game, shown below the player.
     * `place`: the world of a game that somebody of this room is in. `gameId` is the addon then.
     */
    mode: "open" | "asked" | "watch" | "place";
    gameId: string;
    icon: string;
    title: string;
    /** Line under the title, with the picture of a player. */
    note: string;
    noteAddress: string;
  };
  /** `ready`: there are enough to start. */
  hall?: { id: number; title: string; count: string; ready: boolean; full: boolean };
  /** Name of the player who waves at this one. */
  waving?: string;
};

export type GameCallAction = "accept" | "decline" | "join" | "start" | "cancel" | "watch" | "enter";

export type GameCallHandler = (
  action: GameCallAction,
  call: Pick<GameCall, "kind" | "address" | "community" | "hall">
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
  call: Pick<GameCall, "kind" | "isSelf" | "party" | "joined" | "community" | "hall" | "waving">
): GameCallButton[] {
  if (call.kind === "wave") {
    const name = call.waving ?? "";
    return [
      { action: "accept", label: t("wave.back"), ariaLabel: t("wave.ariaBack", { name }), tone: "go", disabled: false },
      { action: "decline", label: "✕", ariaLabel: t("wave.ariaNoMore", { name }), tone: "quiet", disabled: false },
    ];
  }
  if (call.community) {
    const { mode, title } = call.community;
    const make = (action: GameCallAction, key: string, tone: "go" | "quiet"): GameCallButton => ({
      action,
      label: t(key),
      ariaLabel: `${title}: ${t(key)}`,
      tone,
      disabled: false,
    });
    if (mode === "place") return [make("enter", "gameCall.join", "go")];
    if (mode === "watch") return [make("watch", "games.watch", "quiet")];
    if (call.isSelf) return [make("cancel", "gameCall.cancel", "quiet")];
    const accept = make("accept", "gameCall.accept", "go");
    return mode === "asked" ? [accept, make("decline", "games.decline", "quiet")] : [accept];
  }
  if (call.hall) {
    const { title, ready, full } = call.hall;
    const make = (action: GameCallAction, key: string, disabled: boolean): GameCallButton => ({ action, label: t(key), ariaLabel: `${title}: ${t(key)}`, tone: "go", disabled });
    if (call.isSelf) return [make("start", "hall.invite.start", !ready)];
    return call.joined ? [] : [make("join", "hall.invite.join", full)];
  }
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

/** Below the player instead of over their head. */
const hangs = (call: GameCall): boolean => call.community?.mode === "watch" || call.community?.mode === "place";

type Card = { el: HTMLDivElement; sig: string; half: number; height: number };

export const WAVE_EMOJI = "👋";
/** A card is no wider than for this many of them. */
const PARTY_FACES = 5;

/** Space between a card and the side of the screen, or the bars and buttons there. */
const EDGE = 6;
/** Space between a card and what its tail points at, and for one that hangs below the player. */
const TAIL = 12;
const BELOW = 28;
/** The bars rarely change: how often to look where they are, while there are cards. */
const LOOK_MS = 500;

/** Where a card may be: between the bars, and clear of the round buttons in the corner. */
export type CardRoom = { width: number; top: number; bottom: number; corner: { left: number; top: number } | null };

/** How far to move a card with its tail at `x`, `y` so that all of it, its buttons too, can be reached. */
export function cardShift(room: CardRoom, card: { half: number; height: number }, x: number, y: number, below = false): { x: number; y: number } {
  const min = EDGE + card.half;
  if (room.width <= 2 * min) return { x: 0, y: 0 };
  const usual = below ? y + BELOW + card.height : y - TAIL;
  const foot = Math.max(room.top + EDGE + card.height, Math.min(room.bottom - EDGE, usual));
  const beside = room.corner && foot > room.corner.top - EDGE ? room.corner.left : room.width;
  const at = Math.max(min, Math.min(beside - min, x));
  return { x: at - x, y: foot - usual };
}

/** Cards above players with an open Challenge or Tag Call. Synced once per frame. */
export class GameCallCards {
  readonly root: HTMLDivElement;
  private readonly cards = new Map<string, Card>();
  private handler: GameCallHandler | null = null;
  private room: CardRoom = { width: 0, top: 0, bottom: 0, corner: null };
  private lookedAt = -Infinity;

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
    this.look();
    for (const call of calls) {
      const key = `${call.kind}:${call.community?.gameId ?? call.address}`;
      live.add(key);
      let card = this.cards.get(key);
      if (!card) {
        const el = document.createElement("div");
        this.root.appendChild(el);
        card = { el, sig: "", half: 0, height: 0 };
        this.cards.set(key, card);
      }
      const sig = `${call.isSelf}|${call.joined}|${call.party.join(",")}|${call.community?.mode}|${call.community?.note}|${call.hall?.count}`;
      if (card.sig !== sig) {
        card.sig = sig;
        this.fill(card.el, call);
        const body = card.el.firstElementChild as HTMLElement;
        card.half = body.offsetWidth / 2;
        card.height = body.offsetHeight;
      }
      // The card stays on the screen; its tail keeps pointing at the player.
      const shift = cardShift(this.room, card, call.x, call.y, hangs(call));
      card.el.style.setProperty("--shift", `${shift.x.toFixed(1)}px`);
      card.el.style.setProperty("--shift-y", `${shift.y.toFixed(1)}px`);
      card.el.style.transform = `translate(${call.x.toFixed(1)}px, ${call.y.toFixed(1)}px)`;
    }
    for (const [key, card] of this.cards) {
      if (live.has(key)) continue;
      card.el.remove();
      this.cards.delete(key);
    }
  }

  private look(): void {
    const now = performance.now();
    if (now - this.lookedAt < LOOK_MS) return;
    this.lookedAt = now;
    const hud = this.root.parentElement;
    const own = this.root.getBoundingClientRect();
    const seen = (query: string): DOMRect | null => {
      const el = hud?.querySelector(query);
      const r = el?.getBoundingClientRect();
      // In a lobby of the Experience Hall the bars are still there, but not on screen.
      return el && r && r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" ? r : null;
    };
    const tools = seen(".player-menu__tools");
    this.room = {
      width: own.width,
      top: ((seen(".hud-top-wrap") ?? seen(".cwx-task"))?.bottom ?? own.top) - own.top,
      bottom: (seen(".hud-bar")?.top ?? own.bottom) - own.top,
      corner: tools && { left: tools.left - own.left, top: tools.top - own.top },
    };
  }

  private fill(el: HTMLDivElement, call: GameCall): void {
    el.className = `game-call game-call--${call.kind}${call.isSelf ? " game-call--self" : ""}${call.community ? ` game-call--${hangs(call) ? "watch" : call.community.mode}` : ""}`;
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
      icon.textContent = call.community?.icon ?? { tag: MOSQUITO_EMOJI, wave: WAVE_EMOJI, soccer: "⚽", community: "", hall: "" }[call.kind];
    }
    const title = document.createElement("span");
    title.className = "game-call__title";
    title.textContent = call.waving ?? call.community?.title ?? t(call.kind === "tag" ? "mosquitoTag.name" : "gameCall.soccer");
    head.append(icon, title);
    // In a lobby everybody knows what it is for.
    if (!call.hall) body.appendChild(head);

    if (call.kind === "tag") body.appendChild(this.partyRow(call.party));
    if (call.hall) body.appendChild(this.partyRow(call.party.slice(0, PARTY_FACES), call.hall.count));
    if (call.community?.note) body.appendChild(this.partyRow([call.community.noteAddress].filter(Boolean), call.community.note));

    const buttons = gameCallButtons(call);
    if (buttons.length > 0) {
      const row = document.createElement("div");
      row.className = "game-call__actions";
      for (const b of buttons) row.appendChild(this.button(b, call));
      body.appendChild(row);
    }
    el.replaceChildren(body);
  }

  private partyRow(party: string[], text?: string): HTMLDivElement {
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
      text ?? (party.length < 2 ? t("gameCall.waiting") : t("gameCall.playersIn", { count: party.length }));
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
