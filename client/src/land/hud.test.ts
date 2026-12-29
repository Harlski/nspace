import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeWindows, topWindow } from "../ui/oneWindow.js";
import { LandHud, type LandHudActions, type LandHudView } from "./hud.js";

vi.mock("../game/identiconTexture.js", () => ({ identiconDataUrl: async () => "data:," }));

const nothing: LandHudView = {
  zone: null, ownsLand: true, selling: true, goldGifts: false, places: null, visitors: null, rooms: null, placing: null, buying: null, paying: null,
};
const places = [{ id: 7, parts: [{ minX: 0, minZ: 0, maxX: 9, maxZ: 9 }], given: "Garden", unnamed: "Zone 1", tiles: 100, here: false }];
const paying = { tiles: 100, price: "500 NIM", state: "ready" as const, test: false, away: false };

let hud: LandHud;
let act: Record<string, ReturnType<typeof vi.fn>>;

beforeEach(() => {
  setSharedTranslator(createTranslator("en"));
  document.body.innerHTML = '<div class="game-frame"><div class="hud"></div></div>';
  act = {};
  const actions = new Proxy({}, { get: (_t, name: string) => (act[name] ??= vi.fn(() => (name === "frameRect" ? new DOMRect() : undefined))) });
  hud = new LandHud(actions as LandHudActions);
  hud.mount(document.querySelector<HTMLElement>(".game-frame")!);
});
afterEach(() => {
  hud.unmount();
  closeWindows();
});

const win = (): HTMLElement => document.querySelector<HTMLElement>(".land-window")!;
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 80));

describe("land window", () => {
  it("goes back from the name of a zone to the list, and only then closes", async () => {
    hud.render({ ...nothing, places });
    expect(topWindow()).toBe("land");
    win().querySelector<HTMLButtonElement>(".land-icon")!.click();
    await settle();
    expect(win().querySelector("input"), "the name can be typed").not.toBeNull();
    win().querySelector<HTMLButtonElement>(".gw__back")!.click();
    expect(win().querySelector("input")).toBeNull();
    expect(act.closePlaces).not.toHaveBeenCalled();
    win().querySelector<HTMLButtonElement>(".gw__close")!.click();
    expect(act.closePlaces).toHaveBeenCalledOnce();
  });

  it("takes back an order that is not paid, and never one that is", () => {
    hud.render({ ...nothing, paying });
    win().querySelector<HTMLButtonElement>(".gw__close")!.click();
    expect(act.cancelOrder).toHaveBeenCalledOnce();
    hud.render({ ...nothing, paying: { ...paying, state: "confirming" } });
    win().querySelector<HTMLButtonElement>(".gw__close")!.click();
    expect(act.payLater).toHaveBeenCalledWith(true);
    expect(act.cancelOrder).toHaveBeenCalledOnce();
    hud.render({ ...nothing, paying: { ...paying, away: true } });
    expect(win().hidden).toBe(true);
    [...document.querySelectorAll<HTMLButtonElement>(".land-acts button")].find((b) => b.textContent!.includes("500 NIM"))!.click();
    expect(act.payLater).toHaveBeenLastCalledWith(false);
  });

  it("ends what goes on when another window opens", () => {
    hud.render({ ...nothing, places });
    closeWindows();
    expect(act.leave).toHaveBeenCalledOnce();
  });
});
