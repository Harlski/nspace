import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const DESIGNS_FILE = fileURLToPath(new URL("../data/designs.json", import.meta.url));

describe("design catalog manage", () => {
  let tmpDir: string;

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-designs-"));
    process.chdir(tmpDir);
    fs.mkdirSync(path.join(tmpDir, "server", "data"), { recursive: true });
  });

  after(() => {
    process.chdir(path.join(tmpDir, "..", ".."));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("delete and update visibility are creator-only", async () => {
    const {
      loadDesigns,
      publishDesign,
      deleteDesign,
      updateDesignVisibility,
      getDesignById,
      listPlaceableDesigns,
    } = await import("../src/designs.js");

    loadDesigns();

    const placed = new Map<string, { x: number; z: number; y: number; style: object }>();
    placed.set("0,0,0", { x: 0, z: 0, y: 0, style: { colorRgb: 0xff0000 } });

    const tooLong = publishDesign({
      kind: "object",
      creatorWallet: "NQ1CREATOR",
      sourceRoomId: "hub",
      minX: 0,
      maxX: 0,
      minZ: 0,
      maxZ: 0,
      name: "abcdefghijklm",
      visibility: "private",
      placed,
    });
    assert.equal(tooLong.ok, false);
    if (tooLong.ok) return;
    assert.equal(tooLong.code, "name_too_long");

    const pub = publishDesign({
      kind: "object",
      creatorWallet: "NQ1CREATOR",
      sourceRoomId: "hub",
      minX: 0,
      maxX: 0,
      minZ: 0,
      maxZ: 0,
      name: "Test",
      visibility: "private",
      placed,
    });
    assert.equal(pub.ok, true);
    if (!pub.ok) return;
    const id = pub.design.id;

    const denied = deleteDesign("NQ1OTHER", id);
    assert.equal(denied.ok, false);
    if (denied.ok) return;
    assert.equal(denied.code, "forbidden");

    const vis = updateDesignVisibility("NQ1CREATOR", id, "public");
    assert.equal(vis.ok, true);
    if (!vis.ok) return;
    assert.equal(vis.design.visibility, "public");

    const row = getDesignById(id);
    assert.equal(row?.visibility, "public");
    assert.ok(listPlaceableDesigns("NQ1OTHER", { kind: "object" }).some((d) => d.id === id));

    const del = deleteDesign("NQ1CREATOR", id);
    assert.equal(del.ok, true);
    assert.equal(getDesignById(id), undefined);
  });

  it("a save replaces the file whole, so a reader never sees half of one", async () => {
    const { loadDesigns, publishDesign, deleteDesign, getSnapshot } = await import(
      "../src/designs.js"
    );
    const placed = new Map([["0,0,0", { passable: true, colorRgb: 0x00ff00 }]]);
    const publish = (name: string): string => {
      const res = publishDesign({
        kind: "object",
        creatorWallet: "NQ1CREATOR",
        sourceRoomId: "hub",
        minX: 0,
        maxX: 0,
        minZ: 0,
        maxZ: 0,
        name,
        placed,
      } as unknown as Parameters<typeof publishDesign>[0]);
      assert.equal(res.ok, true);
      return res.ok ? res.design.id : "";
    };

    const first = publish("First");
    const before = fs.readFileSync(DESIGNS_FILE, "utf-8");
    const fd = fs.openSync(DESIGNS_FILE, "r");
    let second = "";
    try {
      second = publish("Second");
      // The file opened before the save is the old one, untouched.
      assert.equal(fs.readFileSync(fd, "utf-8"), before);
    } finally {
      fs.closeSync(fd);
    }

    const payload = JSON.parse(JSON.stringify(getSnapshot(second, 1)?.payload));
    loadDesigns();
    assert.equal(payload.obstacles[0].props.colorRgb, 0x00ff00);
    assert.deepEqual(getSnapshot(second, 1)?.payload, payload);
    assert.ok(getSnapshot(first, 1));
    deleteDesign("NQ1CREATOR", first);
    deleteDesign("NQ1CREATOR", second);
  });

  it("an unreadable file is never written over, and works again once repaired", async () => {
    const d = await import("../src/designs.js");
    const { planDesignStampInRoom } = await import("../src/designPlacement.js");
    fs.rmSync(DESIGNS_FILE, { force: true });
    d.loadDesigns();
    assert.equal(d.designsAvailable(), true);
    const publish = () =>
      d.publishDesign({
        kind: "object",
        creatorWallet: "NQ1CREATOR",
        sourceRoomId: "hub",
        minX: 0,
        maxX: 0,
        minZ: 0,
        maxZ: 0,
        name: "Kept",
        placed: new Map([["0,0,0", { passable: true, colorRgb: 0x00ff00 }]]),
      } as unknown as Parameters<typeof d.publishDesign>[0]);
    // A missing file is a first start.
    const pub = publish();
    assert.equal(pub.ok, true);
    if (!pub.ok) return;
    const id = pub.design.id;
    const grant = { wallet: "NQ1BUYER", designId: id, versionMax: 1, hubStampAllowed: false };
    assert.equal(d.grantEntitlement(grant), true);
    const whole = fs.readFileSync(DESIGNS_FILE, "utf-8");
    const { entitlements: _gone, ...noEntitlements } = JSON.parse(whole);

    const damaged = [
      "",
      whole.slice(0, whole.length >> 1),
      "null",
      "[]",
      JSON.stringify(noEntitlements),
      whole.replace('"entitlements":[', '"entitlements":[null,'),
    ];
    const error = console.error;
    for (const text of damaged) {
      fs.writeFileSync(DESIGNS_FILE, text);
      const logged: unknown[] = [];
      console.error = (...args: unknown[]) => void logged.push(args[0]);
      try {
        d.loadDesigns();
      } finally {
        console.error = error;
      }
      assert.match(String(logged[0]), /CANNOT READ/);
      assert.equal(d.designsAvailable(), false);
      const refused = { ok: false, code: "designs_unavailable" };
      assert.deepEqual(publish(), refused);
      assert.deepEqual(d.deleteDesign("NQ1CREATOR", id), refused);
      assert.deepEqual(d.updateDesignVisibility("NQ1CREATOR", id, "public"), refused);
      assert.equal(d.grantEntitlement(grant), false);
      const stamp = { designId: id } as Parameters<typeof planDesignStampInRoom>[0];
      assert.deepEqual(planDesignStampInRoom(stamp), refused);
      d.flushDesignsSync();
      assert.equal(fs.readFileSync(DESIGNS_FILE, "utf-8"), text);
    }

    fs.writeFileSync(DESIGNS_FILE, whole);
    d.loadDesigns();
    assert.equal(d.designsAvailable(), true);
    assert.equal(d.hasEntitlement("NQ1BUYER", id), true);
    assert.equal(d.deleteDesign("NQ1CREATOR", id).ok, true);
  });
});
