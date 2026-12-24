import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import vm from "node:vm";
import { readMainSiteAuthToken } from "../../client/src/ui/mainSiteAuthKeys.js";
import { mainSiteSessionBridgeSnippet } from "../src/mainSiteSessionBridgeSnippet.js";

const KEY = "nspace_analytics_auth_token";
const ADDR = "nspace_analytics_auth_addr";

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, String(v)); }
  removeItem(k: string) { this.data.delete(k); }
}

function jwt(sub: string, ttlSec: number): string {
  const body = Buffer.from(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString("base64url");
  return `h.${body}.s`;
}

const g = globalThis as unknown as { sessionStorage: MemoryStorage; localStorage: MemoryStorage };
beforeEach(() => {
  Object.defineProperty(g, "sessionStorage", { value: new MemoryStorage(), configurable: true });
  Object.defineProperty(g, "localStorage", { value: new MemoryStorage(), configurable: true });
});

function cache(...entries: [address: string, token: string][]): void {
  g.localStorage.setItem(
    "nspace_auth_accounts_v1",
    JSON.stringify(entries.map(([address, token], i) => ({ address, token, updatedAt: 1000 - i })))
  );
}

/** Both copies of the hydrate rule must behave the same. */
const readers: Record<string, () => string> = {
  server: () => {
    vm.runInNewContext(mainSiteSessionBridgeSnippet(), {
      window: {}, sessionStorage: g.sessionStorage, localStorage: g.localStorage, atob,
    });
    return g.sessionStorage.getItem(KEY) ?? "";
  },
  client: readMainSiteAuthToken,
};

for (const [name, read] of Object.entries(readers)) {
  test(`${name}: expired tab token is replaced by the same wallet's valid session`, () => {
    const fresh = jwt("A A", 3600);
    g.sessionStorage.setItem(KEY, jwt("A A", -60));
    g.sessionStorage.setItem(ADDR, "AA");
    cache(["B B", jwt("B B", 3600)], ["A A", fresh]);
    assert.equal(read(), fresh);
    assert.equal(g.sessionStorage.getItem(ADDR), "A A");
  });

  test(`${name}: valid tab token is kept`, () => {
    const mine = jwt("A A", 3600);
    g.sessionStorage.setItem(KEY, mine);
    cache(["B B", jwt("B B", 7200)]);
    assert.equal(read(), mine);
  });

  test(`${name}: expired tab token stays when nothing valid is cached`, () => {
    const old = jwt("A A", -60);
    g.sessionStorage.setItem(KEY, old);
    cache(["B B", jwt("B B", -30)]);
    assert.equal(read(), old);
  });
}
