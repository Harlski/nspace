// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../game/identiconTexture.js", () => ({
  identiconDataUrl: async () => "",
}));

import { GameCallCards, cardShift, gameCallButtons, type GameCall } from "./gameCallCards.js";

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

  it("lets the owner of an invite in a lobby start it, and only once there are enough", () => {
    const hall = { id: 5, title: "With others", count: "1/8", ready: false, full: false };
    const lobby = (over: Partial<GameCall>, more: Partial<typeof hall> = {}) => actions(call({ kind: "hall", ...over, hall: { ...hall, ...more } }));
    expect(lobby({ isSelf: true, joined: true })).toEqual(["start:off"]);
    expect(lobby({ isSelf: true, joined: true }, { ready: true })).toEqual(["start"]);
    expect(lobby({}, { ready: true })).toEqual(["join"]);
    expect(lobby({}, { ready: true, full: true })).toEqual(["join:off"]);
    expect(lobby({ joined: true }, { ready: true })).toEqual([]);
  });

  it("answers a wave with one tap", () => {
    const [back, away] = gameCallButtons(call({ kind: "wave", party: [], waving: "Ada" }));
    expect(back).toMatchObject({ action: "accept", label: "Wave back", tone: "go", disabled: false });
    expect(away).toMatchObject({ action: "decline", tone: "quiet" });
    expect(away!.ariaLabel).toContain("Ada");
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

  it("shows who is in, and says so when somebody comes", () => {
    const hall = { id: 5, title: "With others", count: "7/8", ready: true, full: false };
    const party = Array.from({ length: 7 }, (_, i) => `NQ0${i}`);
    cards.sync([call({ kind: "hall", party, hall })]);
    const of = (s: string) => cards.root.querySelectorAll(s);
    expect([of("img").length, cards.root.textContent]).toEqual([5, expect.stringContaining("7/8")]);
    cards.sync([call({ kind: "hall", party: [...party, "NQ08"], hall: { ...hall, count: "8/8", full: true } })]);
    expect([cards.root.textContent, of("button:disabled").length]).toEqual([expect.stringContaining("8/8"), 1]);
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

describe("cardShift", () => {
  const room = { width: 390, top: 44, bottom: 690, corner: { left: 334, top: 636 } };
  const card = { half: 60, height: 90 };

  it("leaves a card alone where all of it can be reached", () => {
    expect(cardShift(room, card, 200, 300)).toEqual({ x: 0, y: 0 });
  });

  it("keeps it below the top bar, above the bottom bar and off the sides", () => {
    expect(cardShift(room, card, 10, 60)).toEqual({ x: 56, y: 44 + 6 + 90 - 48 });
    expect(cardShift(room, card, 200, 740)).toEqual({ x: 0, y: 684 - 728 });
    expect(cardShift(room, card, 380, 300).x).toBe(390 - 66 - 380);
  });

  it("stays beside the round buttons in the corner", () => {
    expect(cardShift(room, card, 380, 690).x).toBe(334 - 66 - 380);
  });

  it("moves one that hangs below a player up", () => {
    expect(cardShift(room, { half: 40, height: 40 }, 200, 660, true).y).toBe(684 - 728);
  });
});
