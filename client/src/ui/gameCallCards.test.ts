// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../game/identiconTexture.js", () => ({
  identiconDataUrl: async () => "",
}));

import { GameCallCards, gameCallButtons, type GameCall } from "./gameCallCards.js";

function call(over: Partial<GameCall> = {}): GameCall {
  return {
    kind: "tag",
    address: "NQ01",
    isSelf: false,
    party: ["NQ01"],
    joined: false,
    x: 100,
    y: 80,
    ...over,
  };
}

const actions = (c: GameCall) =>
  gameCallButtons(c).map((b) => (b.disabled ? `${b.action}:off` : b.action));

describe("gameCallButtons", () => {
  it("lets the player who raised it cancel, in both games", () => {
    expect(actions(call({ kind: "soccer", isSelf: true, party: [] }))).toEqual(["cancel"]);
    expect(actions(call({ isSelf: true }))).toEqual(["start:off", "cancel"]);
    expect(actions(call({ isSelf: true, party: ["NQ01", "NQ02"] }))).toEqual([
      "start",
      "cancel",
    ]);
  });

  it("offers everyone else Accept or Join, and nothing once joined", () => {
    expect(actions(call({ kind: "soccer", party: [] }))).toEqual(["accept"]);
    expect(actions(call())).toEqual(["join"]);
    expect(actions(call({ joined: true, party: ["NQ01", "NQ02"] }))).toEqual([]);
  });
});

describe("GameCallCards", () => {
  let cards: GameCallCards;
  beforeEach(() => {
    cards = new GameCallCards();
  });

  it("reports the pressed action once with the address of the card", () => {
    const seen: string[] = [];
    cards.onAction((action, c) => seen.push(`${action} ${c.kind} ${c.address}`));
    cards.sync([call({ kind: "soccer", isSelf: true, party: [] })]);
    const btn = cards.root.querySelector("button")!;
    btn.dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true }));
    btn.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true }));
    expect(seen).toEqual(["cancel soccer NQ01"]);
  });

  it("moves a card without rebuilding it, and removes it when the call ends", () => {
    cards.sync([call()]);
    const btn = cards.root.querySelector("button");
    cards.sync([call({ x: 140 })]);
    expect(cards.root.querySelector("button")).toBe(btn);
    expect(cards.root.querySelector<HTMLElement>(".game-call")!.style.transform).toContain(
      "140.0px"
    );
    cards.sync([]);
    expect(cards.root.childElementCount).toBe(0);
  });
});
