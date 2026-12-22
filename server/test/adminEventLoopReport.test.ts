import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { adminSystemPageHtml } from "../src/adminSystemPage.js";
import { getAdminSystemSnapshot } from "../src/adminSystemMonitor.js";

test("system report exports performance events without service or unrelated log data", async () => {
  const snapshot = {
    ...getAdminSystemSnapshot(),
    cpuRecording: { endsAt: null as number | null, last: { t: Date.now(), stalls: 2 } },
    stallProfiles: [{ t: Date.now(), delayMs: 90, samples: 18, hotStacks: [{ stack: "minor@rooms.js:7", samples: 9 }] }, { t: Date.now(), delayMs: 310, samples: 62, hotStacks: [{ stack: "scan@eventLog.js:18", samples: 50 }] }],
    worldSaves: [{ t: Date.now(), ok: true, snapshotMs: 2, rooms: 1, reasons: { claim: 3 }, serializeMs: 12, diskMs: 1 }],
    logs: ["PRIVATE", "[slow-work] game tick 410 ms", "[event-loop] stall 390 ms"]
      .map(msg => ({ t: Date.now(), level: "warn", msg })),
    payoutService: { logsHint: "PRIVATE" },
  };
  const script = adminSystemPageHtml().split("<script>")
    .find(part => part.includes("sys-lag-download"))!.split("</script>")[0];
  const panel = { innerHTML: "" };
  let click!: () => void;
  let blob!: Blob;
  const button = { addEventListener: (_: string, fn: () => void) => { click = fn; } };
  let record!: () => Promise<void>;
  const recordButton = { disabled: false, addEventListener: (_: string, fn: () => Promise<void>) => { record = fn; } };
  const posts: string[] = [];
  vm.runInNewContext(script, {
    window: {},
    sessionStorage: { getItem: () => "PRIVATE" },
    document: {
      getElementById: (id: string) => id === "panel" ? panel : id === "sys-lag-download" ? button
        : id === "sys-record" ? recordButton : null,
      createElement: () => ({ click() {} }),
    },
    fetch: async (url: string, init: { method?: string }) => {
      if (init.method === "POST") {
        posts.push(url);
        snapshot.cpuRecording.endsAt = snapshot.now + 60_000;
      }
      return { ok: true, json: async () => snapshot };
    },
    setInterval() {},
    setTimeout() {},
    Blob,
    URL: { createObjectURL(value: Blob) { blob = value; return "blob:test"; } },
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(panel.innerHTML, /claim × 3.*game thread 2.0 ms.*serialization 12.0 ms.*disk 1.0 ms/);
  assert.match(panel.innerHTML, /2 stalls · worst 310 ms · scan@eventLog.js:18/);
  assert.match(panel.innerHTML, /id='sys-record'>Record stalls for 60 s</);
  click();
  const json = await blob.text();
  assert.ok(!json.includes("PRIVATE"));
  assert.deepEqual(JSON.parse(json).stallProfiles, snapshot.stallProfiles);
  assert.deepEqual(JSON.parse(json).worldSaves, snapshot.worldSaves);
  assert.deepEqual(JSON.parse(json).events, snapshot.logs.slice(1));

  await record();
  assert.deepEqual(posts, ["/api/admin/system/cpu-recording"]);
  assert.match(panel.innerHTML, /id='sys-record' disabled>Recording, 60 s left</);
});
