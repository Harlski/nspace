import { readFileSync } from "node:fs";
import path from "node:path";
import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The first script of `play.html`, which decides before anything is drawn. */
const page = readFileSync(path.resolve(__dirname, "../../play.html"), "utf8");
const decide = /<script>\s*\/\/ On a phone X([\s\S]*?)<\/script>/.exec(page)![1]!.replace(/^.*\n/, "");

const android = (more: string): string => `Mozilla/5.0 (Linux; Android 15; SM-S928B${more}) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36`;
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";

function covered(o: { ua: string; brands?: string[]; touch?: boolean; framed?: boolean }): boolean {
  const classes = new Set<string>();
  const self = {};
  new Function("window", "navigator", "matchMedia", "document", decide)(
    Object.assign(self, { top: o.framed ? {} : self }),
    { userAgent: o.ua, ...(o.brands && { userAgentData: { brands: o.brands.map((brand) => ({ brand })) } }) },
    () => ({ matches: o.touch ?? true }),
    { documentElement: { classList: classes } },
  );
  return classes.has("is-covered");
}

describe("whether the app of X lies over the page", () => {
  it.each([
    ["Android, as a web view", { ua: android("; wv"), brands: ["Android WebView", "Chromium"] }],
    ["Android, with the name of the app", { ua: `${android("")} TwitterAndroid` }],
    ["iPhone", { ua: `${IPHONE} Mobile/15E148 Twitter for iPhone/11.30` }],
    ["an app that does not say who it is", { ua: `${IPHONE} Mobile/15E148` }],
  ])("%s", (_name, o) => expect(covered(o)).toBe(true));

  it.each([
    ["Chrome on Android", { ua: android(""), brands: ["Google Chrome", "Chromium"] }],
    ["Firefox on Android", { ua: "Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0" }],
    ["Samsung's browser", { ua: `${android("")} SamsungBrowser/29.0` }],
    ["Safari on an iPhone", { ua: `${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1` }],
    ["Chrome on an iPhone", { ua: `${IPHONE} CriOS/143.0 Mobile/15E148 Safari/604.1` }],
    ["another app", { ua: `${android("; wv")} Telegram-Android/12.1`, brands: ["Android WebView"] }],
    ["a computer", { ua: "Mozilla/5.0 (X11; Linux x86_64) Chrome/143.0.0.0 Safari/537.36", touch: false }],
    ["inside a post", { ua: android("; wv"), framed: true }],
  ])("not %s", (_name, o) => expect(covered(o)).toBe(false));
});

/** What stands around the game is out of reach for the scripts of X. */
const inside = (): ShadowRoot => [...document.body.children].map((e) => e.shadowRoot).find((r) => !!r)!;

it("has nothing that X would move", () => {
  const css = readFileSync(path.resolve(__dirname, "around.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  expect(css).not.toMatch(/position:\s*(fixed|sticky)/);
});

describe("when the post is pulled down", () => {
  it("is bigger from the first press below where the post was", async () => {
    setSharedTranslator(createTranslator("en"));
    const { around } = await import("./around.js");
    around();
    const root = document.documentElement;
    expect(root.classList.contains("is-pulled")).toBe(false);
    inside().querySelector<HTMLElement>(".around-bigger")!.click();
    expect(root.classList.contains("is-pulled")).toBe(true);
    expect(inside().querySelector(".around-bigger")).toBeNull();
    root.classList.remove("is-pulled");
    document.body.innerHTML = "";
  });
});

describe("the way to the full site", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setSharedTranslator(createTranslator("en"));
    history.replaceState(null, "", "/play.html?slide");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    history.replaceState(null, "", "/");
    document.body.innerHTML = "";
  });

  it("has the address of the site while they read how to open it", async () => {
    const asked = vi.spyOn(HTMLIFrameElement.prototype, "src", "set").mockImplementation(() => {});
    const { around } = await import("./around.js");
    const { OUT } = await import("./inPost.js");
    around();
    const how = inside().querySelector<HTMLElement>(".around-how")!;
    const site = inside().querySelector<HTMLElement>(".around-site")!;
    const at = (): string => location.pathname + location.search;
    expect(how.hidden).toBe(true);
    site.click();
    expect([how.hidden, at()]).toEqual([false, "/"]);
    expect(asked).toHaveBeenCalledWith(expect.stringMatching(/^intent:\/\/localhost.*scheme=https/));
    how.click();
    expect([how.hidden, at()]).toEqual([true, "/play.html?slide"]);
    // From a link in the game, and from nobody else.
    window.dispatchEvent(new MessageEvent("message", { origin: "https://x.com", data: OUT }));
    expect(how.hidden).toBe(true);
    window.dispatchEvent(new MessageEvent("message", { origin: location.origin, data: OUT }));
    expect(how.hidden).toBe(false);
  });
});
