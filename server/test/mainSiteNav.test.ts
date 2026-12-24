import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import * as client from "../../client/src/ui/mainSiteNav.js";
import { analyticsTopbarHtml } from "../src/analyticsTopbar.js";
import * as server from "../src/mainSiteNav.js";

test("server and client admin bars list the same groups and links", () => {
  const strip = (groups: { id: string; label: string; items: { page: string; href: string; label: string; authKey?: string }[] }[]) =>
    groups.map((g) => [g.id, g.label, g.items.map((i) => [i.page, i.href, i.label, i.authKey])]);
  assert.deepEqual(strip(client.ADMIN_NAV_GROUPS), strip(server.ADMIN_NAV_GROUPS));
});

test("every admin link starts hidden and only its own group is marked current", () => {
  const html = server.adminNavBarHtml("moderation");
  for (const [link] of html.matchAll(/<a [^>]*>/g)) assert.match(link, /data-auth-nav="\w+" hidden/);
  assert.equal(html.match(/__trigger--current/g)?.length, 1);
  assert.match(html, /href="\/admin\/moderation" aria-current="page"/);
  assert.doesNotMatch(server.mainSiteNavDropdownHtml("moderation"), /href="\/admin/);
});

test("topbar scripts parse", () => {
  for (const [, code] of analyticsTopbarHtml("moderation").matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    assert.doesNotThrow(() => new vm.Script(code!));
  }
});
