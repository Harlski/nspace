import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { SUPPORTED_LOCALES } from "../../../packages/i18n/src/types.js";
import en from "../../../packages/i18n/src/locales/en.json";
import { ARCADE_ROOM_IDS } from "../../../server/src/guests/arcadeRoom.js";
import { arcadeGuestId } from "../../../server/src/guests/ids.js";
import { TERMS_PRIVACY_DOCS_VERSION as SERVER_TERMS } from "../../../server/src/termsPrivacyVersion.js";
import { TERMS_PRIVACY_DOCS_VERSION } from "../termsPrivacyVersion.js";
import { guestBests, keepGuestBest } from "./bests.js";
import { getSoundSettings } from "../sound/settings.js";
import { mountVisitorHud } from "./hud.js";
import { mountGuestFront, sentence } from "./front.js";
import { askGuestStatus, forgetGuest, isArcadeGuest, isArcadeRoom, knowsTerms, savedGuest, startGuest, type Guest } from "./session.js";

vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: async () => "data:," }));

const you: Guest = { token: "ticket", address: `guest:${arcadeGuestId("a".repeat(24), false)}`, name: "Swift Fox" };
const answer = (status: number, body: object): Response => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  localStorage.clear();
  forgetGuest();
  setSharedTranslator(createTranslator("en"));
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("what both sides have to agree on", () => {
  it("is the same", () => {
    expect(ARCADE_ROOM_IDS.every(isArcadeRoom)).toBe(true);
    expect(["chamber", "arcades", "xp-1"].some(isArcadeRoom)).toBe(false);
    expect(isArcadeGuest(you.address)).toBe(true);
    expect(isArcadeGuest("guest:feedbeef")).toBe(false);
    expect(TERMS_PRIVACY_DOCS_VERSION).toBe(SERVER_TERMS);
  });
});

describe("a guest's session", () => {
  it("keeps nothing before Play, and then who they are and what they agreed to", async () => {
    const fetched = vi.fn(async (url: string, _init?: RequestInit) => (url.includes("status") ? answer(200, { open: true, full: false, you }) : answer(200, { ...you, token: "session" })));
    vi.stubGlobal("fetch", fetched);
    const status = await askGuestStatus();
    expect([status.open, status.you?.name, savedGuest(), localStorage.length]).toEqual([true, "Swift Fox", null, 0]);
    await startGuest(status.you!);
    expect(JSON.parse(String(fetched.mock.calls[1]![1]!.body))).toEqual({ terms: TERMS_PRIVACY_DOCS_VERSION, before: "ticket" });
    expect(savedGuest()).toMatchObject({ token: "session", terms: TERMS_PRIVACY_DOCS_VERSION });
    expect(knowsTerms(savedGuest())).toBe(true);
    await askGuestStatus();
    expect(fetched.mock.calls[2]![0], "whoever has been here is not offered somebody new").not.toContain("new=1");
    // Other terms: they see the card again.
    expect(knowsTerms({ ...you, terms: "older" })).toBe(false);
  });

  it("is closed when the server does not answer, or does not know guests", async () => {
    vi.stubGlobal("fetch", async () => answer(404, {}));
    expect((await askGuestStatus()).open).toBe(false);
    vi.stubGlobal("fetch", async () => Promise.reject(new Error("offline")));
    expect((await askGuestStatus()).open).toBe(false);
    await expect(startGuest(you)).rejects.toMatchObject({ why: "offline" });
  });

  it("says why it does not start", async () => {
    for (const [status, why] of [[403, "closed"], [503, "full"], [428, "terms"], [500, "offline"]] as const) {
      vi.stubGlobal("fetch", async () => answer(status, {}));
      await expect(startGuest(null)).rejects.toMatchObject({ why });
    }
    expect(savedGuest()).toBeNull();
  });
});

describe("what is on the screen of a guest", () => {
  it("says how many are online only when that says something, and has a switch for the sound", () => {
    const hud = document.createElement("div");
    const v = mountVisitorHud({ hud, say: () => {}, signIn: () => {} });
    const online = hud.querySelector<HTMLElement>(".visitor__online")!;
    const at = (n: number): string | null => (v.online(n), online.hidden ? null : online.textContent);
    expect([online.hidden, at(1), at(2), at(3), at(2), at(1), at(2), at(1200)]).toEqual([true, null, null, "3 online", "2 online", null, null, `${(1200).toLocaleString()} online`]);
    const sound = hud.querySelector<HTMLButtonElement>(".visitor__sound")!;
    expect(sound.getAttribute("aria-label")).toBe("Turn the sound off");
    sound.click();
    expect([getSoundSettings().music.on, getSoundSettings().effects.on, sound.getAttribute("aria-label")]).toEqual([false, false, "Turn the sound on"]);
    sound.click();
    expect([getSoundSettings().music.on, getSoundSettings().effects.on]).toEqual([true, true]);
    v.dispose();
    expect(hud.childElementCount).toBe(0);
  });
});

describe("a guest's best results", () => {
  it("are kept here, and only better ones", () => {
    expect([keepGuestBest("slide", 40), keepGuestBest("slide", 30), keepGuestBest("vault", 0)]).toEqual([true, false, false]);
    expect(guestBests()).toEqual({ slide: 40 });
    localStorage.setItem("nspace_guest_bests_v1", '{"slide":"many","vault":-3,"crossfire":7}');
    expect(guestBests()).toEqual({ crossfire: 7 });
    localStorage.setItem("nspace_guest_bests_v1", "broken");
    expect(guestBests()).toEqual({});
  });
});

describe("the front page for guests", () => {
  const mount = (onPlay = vi.fn(async () => {}), onSignIn = vi.fn()) => {
    mountGuestFront({ app: document.body, you, onPlay, onSignIn });
    const q = <T extends HTMLElement>(s: string): T => document.querySelector<T>(s)!;
    return { onPlay, onSignIn, q };
  };

  it("shows who they are, and says what they agree to before they press", () => {
    const { q, onSignIn } = mount();
    expect(q(".front__name").textContent).toBe("Swift Fox");
    expect(q(".front__terms").textContent).toBe("By playing you say that you are 16 or older and agree to the Terms and the Privacy Policy. How you play is recorded.");
    expect([...document.querySelectorAll("a")].map((a) => [a.getAttribute("href"), a.target])).toEqual([["/tacs", "_blank"], ["/privacy", "_blank"]]);
    q(".front__link").click();
    expect(onSignIn).toHaveBeenCalledOnce();
  });

  it("takes one press at a time, and says what went wrong", async () => {
    let fail = (_: Error): void => {};
    const { q, onPlay } = mount(vi.fn(() => new Promise<void>((_, no) => (fail = no))));
    const play = q<HTMLButtonElement>(".front__play");
    play.click();
    play.click();
    expect([onPlay.mock.calls.length, play.disabled]).toEqual([1, true]);
    fail(new Error("Full."));
    await vi.waitFor(() => expect(play.disabled).toBe(false));
    expect(q(".main-menu__notice").textContent).toBe("Full.");
  });

  it("has both links in every language", async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const words = (await import(`../../../packages/i18n/src/locales/${locale}.json`)).default as Record<string, string>;
      const links = sentence(words["guest.terms"]!, { terms: ["/tacs", "T"], privacy: ["/privacy", "P"] }).filter((n) => n instanceof HTMLAnchorElement);
      expect(links.length, locale).toBe(2);
      for (const key of Object.keys(en).filter((k) => /^guest\.|^hall\.guests/.test(k))) expect(words[key], `${locale} ${key}`).toBeTruthy();
    }
  });
});
