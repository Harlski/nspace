import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { adminSystemPageHtml } from "../src/adminSystemPage.js";
import { getAdminSystemSnapshot } from "../src/adminSystemMonitor.js";

test("system report exports performance events without service or unrelated log data", async () => {
  const snapshot = {
    ...getAdminSystemSnapshot(),
    logs: ["PRIVATE", "[slow-work] game tick 410 ms", "[event-loop] stall 390 ms"]
      .map(msg => ({ t: Date.now(), level: "warn", msg })),
    payoutService: { logsHint: "PRIVATE" },
  };
  const script = adminSystemPageHtml().split("<script>")
    .find(part => part.includes("sys-lag-download"))!.split("</script>")[0];
  let click!: () => void;
  let blob!: Blob;
  const button = { addEventListener: (_: string, fn: () => void) => { click = fn; } };
  vm.runInNewContext(script, {
    window: {},
    sessionStorage: { getItem: () => "PRIVATE" },
    document: {
      getElementById: (id: string) => id === "panel" ? {} : id === "sys-lag-download" ? button : null,
      createElement: () => ({ click() {} }),
    },
    fetch: async () => ({ ok: true, json: async () => snapshot }),
    setInterval() {},
    setTimeout() {},
    Blob,
    URL: { createObjectURL(value: Blob) { blob = value; return "blob:test"; } },
  });
  await new Promise(resolve => setImmediate(resolve));
  click();
  const json = await blob.text();
  assert.ok(!json.includes("PRIVATE"));
  assert.deepEqual(JSON.parse(json).events, snapshot.logs.slice(1));
});
