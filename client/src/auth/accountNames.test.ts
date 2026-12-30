import { beforeEach, expect, it } from "vitest";
import { walletDisplayName } from "../walletDisplayName.js";
import { accountName, rememberAccountName } from "./accountNames.js";

const A = "NQ07 TEST 0000 0000 0000 0000 0000 0000 0001";
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
  });
});

it("knows what an account is called, however its address is written, until it is forgotten", () => {
  expect(accountName(A)).toBe(walletDisplayName(A));
  rememberAccountName(A, " Swift Fox ");
  expect(accountName(A.replace(/ /g, "").toLowerCase())).toBe("Swift Fox");
  rememberAccountName(A, null);
  expect(accountName(A)).toBe(walletDisplayName(A));
  expect([...store.values()].join()).not.toContain("Swift Fox");
});

it("keeps only some names, and lives with a broken list", () => {
  for (let i = 0; i < 20; i++) rememberAccountName(`NQ07 TEST ${i}`, `N${i}`);
  expect(accountName("NQ07 TEST 19")).toBe("N19");
  expect(accountName("NQ07 TEST 0")).not.toBe("N0");
  store.forEach((_, k) => store.set(k, "{"));
  expect(accountName(A)).toBe(walletDisplayName(A));
});
