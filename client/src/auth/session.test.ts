import { beforeEach, expect, it, vi } from "vitest";

const FAR = Date.now() + 86_400_000;
/** Unsigned, but with an end that `isTokenExpired` can read. */
const tokenOf = (name: string): string =>
  `h.${btoa(JSON.stringify({ sub: name, exp: Math.floor(FAR / 1000) }))}.s`;
const ONE = { token: tokenOf("one"), address: "NQ01 ONE" };
const TWO = { token: tokenOf("two"), address: "NQ02 TWO" };

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

/** Every tab loads the file for itself; the saved logins are the same for all. */
async function openTab(): Promise<typeof import("./session.js")> {
  vi.resetModules();
  return import("./session.js");
}

it("answers with the login saved last until the game starts", async () => {
  const tab = await openTab();
  expect(tab.loadCachedSession()).toBeNull();
  tab.saveCachedSession(ONE.token, ONE.address);
  tab.saveCachedSession(TWO.token, TWO.address);
  expect(tab.loadCachedSession()).toEqual(TWO);
});

it("each tab answers with the account it plays with", async () => {
  const first = await openTab();
  first.saveCachedSession(ONE.token, ONE.address);
  first.useSessionInThisTab(ONE);
  const second = await openTab();
  second.saveCachedSession(TWO.token, TWO.address);
  second.useSessionInThisTab(TWO);
  expect(first.loadCachedSession()).toEqual(ONE);
  expect(second.loadCachedSession()).toEqual(TWO);
  // Leaving in one tab does not change who plays in the other.
  second.clearCachedSession();
  expect(first.loadCachedSession()).toEqual(ONE);
});

it("follows the account when the same tab starts again with another one", async () => {
  const tab = await openTab();
  tab.useSessionInThisTab(ONE);
  tab.useSessionInThisTab(TWO);
  expect(tab.loadCachedSession()).toEqual(TWO);
});

it("a guest has no login, whatever is saved", async () => {
  const tab = await openTab();
  tab.saveCachedSession(ONE.token, ONE.address);
  tab.useSessionInThisTab({ token: tokenOf("guest"), address: "guest:tester" });
  expect(tab.loadCachedSession()).toBeNull();
  // The menu still offers the saved accounts.
  expect(tab.listCachedSessions().map((s) => s.address)).toEqual([ONE.address]);
});
