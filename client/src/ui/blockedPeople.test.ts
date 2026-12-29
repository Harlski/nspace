import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBlockedModal } from "./blockedModal.js";
import {
  blockedPeopleArrived, blockedPeopleUnknown, blockPerson, blockRefused, canBlock, hasBlocked, setBlockedHost, unblockPerson,
} from "./blockedPeople.js";
import { buildOtherPlayerMenuModel } from "./otherPlayerMenuModel.js";
import { createPlayerMenu } from "./playerMenu.js";

vi.mock("../game/identiconTexture.js", () => ({ identiconDataUrl: async (a: string) => `data:,${a}` }));

const ANN = `NQ07${"A".repeat(32)}`;
const ANN_SPACED = ANN.replace(/(.{4})(?=.)/g, "$1 ");
const BOB = `NQ07${"B".repeat(32)}`;
const BOSS = `NQ07${"C".repeat(32)}`;
const ann = { address: ANN, name: "Ann" };
const bob = { address: BOB, name: "Bob" };

let sent: [string, boolean][];
let said: string[];
let online: boolean;
let yes: boolean;
let guest: boolean;
let question: { title: string; message: string } | null;

beforeEach(() => {
  setSharedTranslator(createTranslator("en"));
  [sent, said, online, yes, guest, question] = [[], [], true, true, false, null];
  setBlockedHost({
    send: (address, on) => (online ? (sent.push([address, on]), true) : false),
    notice: (text) => void said.push(text),
    confirm: async (q) => ((question = q), yes),
    isAdmin: (address) => address === BOSS,
    selfIsGuest: () => guest,
  });
});
afterEach(() => {
  setBlockedHost(null);
  document.body.replaceChildren();
});

describe("blocking a person", () => {
  it("is not offered while the server has not sent a list", () => {
    expect([canBlock(ANN, "Ann"), hasBlocked(ANN)]).toEqual([false, false]);
    blockedPeopleArrived([]);
    expect(canBlock(ANN, "Ann")).toBe(true);
    blockedPeopleArrived(null);
    expect(canBlock(ANN, "Ann")).toBe(false);
  });

  it("is not offered for admins, System and characters of the world", () => {
    blockedPeopleArrived([]);
    expect(canBlock(ANN_SPACED, "Ann")).toBe(true);
    expect(canBlock("guest:ab12", "Guest")).toBe(true);
    for (const [address, name] of [[BOSS, "Boss"], ["SYSTEM", "System"], ["", ""], [ANN, "[NPC] Visitor"]] as const) {
      expect(canBlock(address, name)).toBe(false);
    }
  });

  it("asks first, and says it is done only when the server's list has them", async () => {
    blockedPeopleArrived([]);
    yes = false;
    await blockPerson(ANN_SPACED, "Ann");
    expect(question!.title).toBe("Block Ann?");
    expect(sent).toEqual([]);
    yes = true;
    await blockPerson(ANN_SPACED, "Ann");
    expect(sent).toEqual([[ANN_SPACED, true]]);
    expect([said, hasBlocked(ANN)]).toEqual([[], false]);
    blockedPeopleArrived([ann]);
    expect([said, hasBlocked(ANN_SPACED)]).toEqual([["Ann is blocked."], true]);
  });

  it("says that it ends with the visit, when one of the two is a guest", async () => {
    blockedPeopleArrived([]);
    await blockPerson(ANN, "Ann");
    expect(question!.message).not.toContain("visit");
    await blockPerson("guest:ab12", "Guest");
    expect(question!.message).toContain("visit");
    guest = true;
    await blockPerson(ANN, "Ann");
    expect(question!.message).toContain("visit");
  });

  it("two quick changes each get their own answer, also when one is refused", () => {
    blockedPeopleArrived([ann, bob]);
    unblockPerson(ANN, "Ann");
    unblockPerson(BOB, "Bob");
    blockedPeopleArrived([bob]);
    expect(said).toEqual(["Ann is no longer blocked."]);
    expect(blockRefused("block_failed")).toBe(true);
    expect(said.at(-1)).toBe("That did not work. Please try again.");
    blockedPeopleArrived([bob]);
    expect(said).toHaveLength(2);
    expect(blockRefused("whisper_offline")).toBe(false);
  });

  it("tells when it did not get there: no connection, or one that was lost on the way", async () => {
    blockedPeopleArrived([]);
    online = false;
    await blockPerson(ANN, "Ann");
    expect(said).toEqual(["That did not work. Please try again."]);
    online = true;
    await blockPerson(ANN, "Ann");
    blockedPeopleUnknown();
    expect(said).toHaveLength(1);
    blockedPeopleArrived([]);
    expect(said).toHaveLength(2);
    // This time only the answer was lost.
    await blockPerson(ANN, "Ann");
    blockedPeopleUnknown();
    blockedPeopleArrived([ann]);
    expect(said.at(-1)).toBe("Ann is blocked.");
  });

  it("gives the reason for a refusal", () => {
    blockRefused("block_admin");
    blockRefused("block_full");
    expect(said).toEqual(["Admins can't be blocked.", "You have blocked 200 players. Unblock somebody first."]);
  });
});

describe("where it is shown", () => {
  const rows = (block?: "blocked" | "can") => {
    const { panels } = buildOtherPlayerMenuModel({
      username: "Ann", challengeOpen: true, tagCallOpen: false, viewerIsGameAdmin: false, targetIsGameAdmin: false, targetFrozen: false,
      block, games: [{ id: "ttt", icon: "x", title: "Game" }],
    });
    return [panels.root!.rows.map((r) => r.id), panels.actions!.rows.map((r) => r.id)];
  };

  it("the menu on a player: as before when off, with Block, and with Unblock but nothing to do together", () => {
    expect(rows()).toEqual([["view", "accept1v1", "play"], ["viewProfile", "whisper"]]);
    expect(rows("can")).toEqual([["view", "accept1v1", "play"], ["viewProfile", "whisper", "block"]]);
    expect(rows("blocked")).toEqual([["view"], ["viewProfile", "unblock"]]);
  });

  it("the Player Menu has the list only while somebody is blocked", () => {
    const menu = createPlayerMenu(document.body);
    const listed = () => !!menu.root.querySelector('[data-player-menu-item="blocked"]');
    menu.open();
    expect(listed()).toBe(false);
    blockedPeopleArrived([]);
    expect(listed()).toBe(false);
    blockedPeopleArrived([ann]);
    expect(listed()).toBe(true);
    menu.setGuestMode(true);
    expect(listed()).toBe(true);
    blockedPeopleArrived(null);
    expect(listed()).toBe(false);
  });

  it("the window: unblock waits for the answer, and a lost connection keeps the rows without their button", () => {
    blockedPeopleArrived([bob, ann]);
    const modal = createBlockedModal(document.body);
    modal.open();
    const buttons = () => [...modal.root.querySelectorAll<HTMLButtonElement>(".blocked-window__row button")];
    const names = () => [...modal.root.querySelectorAll(".blocked-window__name")].map((e) => e.textContent);
    expect(names()).toEqual(["Bob", "Ann"]);
    buttons()[0]!.click();
    expect(sent).toEqual([[BOB, false]]);
    expect(buttons().map((b) => b.disabled)).toEqual([true, false]);
    blockedPeopleUnknown();
    expect([names().length, buttons().every((b) => b.disabled)]).toEqual([2, true]);
    blockedPeopleArrived([ann]);
    expect([names(), buttons()[0]!.disabled]).toEqual([["Ann"], false]);
    buttons()[0]!.focus();
    blockedPeopleArrived([]);
    expect(modal.root.textContent).toContain("Nobody is blocked.");
    expect(document.activeElement?.className).toBe("gw__close");
    modal.close();
    expect(modal.isOpen()).toBe(false);
  });
});
