// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../game/identiconTexture.js", () => ({
  identiconDataUrl: async () => "",
}));

import { createHud } from "./hud.js";

/** Setters the game loop calls every frame, or for every movement update. */
describe("HUD writes from the game loop", () => {
  let hud: ReturnType<typeof createHud>;
  let writes: MutationObserver;
  const el = (selector: string): HTMLElement => {
    const found = document.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`missing ${selector}`);
    return found;
  };
  const enter = (): HTMLElement => el(".hud-portal-enter");
  const set = (): HTMLElement => el(".hud-teleporter-set");
  const count = (): HTMLElement => el(".hud-player-count");

  beforeEach(() => {
    vi.stubGlobal("fetch", async () => new Response("{}"));
    document.body.innerHTML = `<div id="app"></div>`;
    hud = createHud(el("#app"));
    writes = new MutationObserver(() => {});
    for (const node of [enter(), set(), count()]) {
      writes.observe(node, {
        attributes: true,
        characterData: true,
        childList: true,
        subtree: true,
      });
    }
  });

  it("leaves the page alone when nothing changed", () => {
    const frame = (): void => {
      hud.setPortalEnterLabel("Watch");
      hud.setTeleporterSetVisible(true);
      hud.setPlayerCount(12, 5);
    };
    frame();
    expect(writes.takeRecords().length).toBeGreaterThan(0);
    frame();
    frame();
    expect(writes.takeRecords()).toEqual([]);
  });

  it("shows every change of the Enter label, hidden or not", () => {
    for (const visible of [false, true, false]) {
      hud.setPortalEnterVisible(visible);
      for (const label of ["Enter", "Go to Hub", "Enter", "Buy"]) {
        hud.setPortalEnterLabel(label);
        expect(enter().textContent).toBe(label);
      }
    }
  });

  it("follows the player while shown, and appears at the latest place", () => {
    const at = (): string[] => [enter().style.left, enter().style.top];
    hud.setPortalEnterVisible(false);
    writes.takeRecords();
    hud.setPortalEnterScreenPosition(10, 20);
    hud.setPortalEnterScreenPosition(30, 40);
    expect(writes.takeRecords()).toEqual([]);
    hud.setPortalEnterVisible(true);
    expect(at()).toEqual(["30px", "40px"]);
    hud.setPortalEnterScreenPosition(50, 60);
    expect(at()).toEqual(["50px", "60px"]);
    hud.setPortalEnterVisible(false);
    hud.setPortalEnterScreenPosition(70, 80);
    hud.setPortalEnterVisible(true);
    expect(at()).toEqual(["70px", "80px"]);
  });

  it("puts the label back after other code changed it", () => {
    hud.setPortalEnterLabel("Watch");
    enter().textContent = "Regarder";
    hud.setPortalEnterLabel("Watch");
    expect(enter().textContent).toBe("Watch");
  });

  it("shows and hides the teleporter Set button, also after other code changed it", () => {
    for (const visible of [false, true, true, false, false, true]) {
      hud.setTeleporterSetVisible(visible);
      expect(set().hidden).toBe(!visible);
    }
    set().hidden = true;
    hud.setTeleporterSetVisible(true);
    expect(set().hidden).toBe(false);
  });

  it("updates the player count when either number changes", () => {
    const shown = (total: number, room?: number): (string | null)[] => {
      hud.setPlayerCount(total, room);
      return [
        el(".hud-player-count__number").textContent,
        count().getAttribute("aria-label"),
      ];
    };
    expect(shown(0)).toEqual(["0", "0 players online"]);
    expect(shown(12, 5)).toEqual(["5/12", "5 in this room, 12 players online total"]);
    expect(shown(13, 5)).toEqual(["5/13", "5 in this room, 13 players online total"]);
    expect(shown(13, 6)).toEqual(["6/13", "6 in this room, 13 players online total"]);
    expect(shown(13, 13)).toEqual(["13", "13 players online"]);
    expect(shown(13, 6)).toEqual(["6/13", "6 in this room, 13 players online total"]);
  });

  it("starts from the page of a rebuilt HUD, not from the old one", () => {
    hud.setPortalEnterLabel("Watch");
    hud.setPlayerCount(12, 5);
    document.body.innerHTML = `<div id="app"></div>`;
    hud = createHud(el("#app"));
    hud.setPortalEnterLabel("Watch");
    hud.setPlayerCount(12, 5);
    expect(enter().textContent).toBe("Watch");
    expect(el(".hud-player-count__number").textContent).toBe("5/12");
  });
});
