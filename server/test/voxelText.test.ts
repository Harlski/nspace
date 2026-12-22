import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, it } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voxel-text-"));
const file = path.join(dir, "voxel-texts.json");
process.env.VOXEL_TEXT_STORE_FILE = file;

const store = await import("../src/voxelTexts.js");
const { deleteVoxelText, placeVoxelText, updateVoxelText } = await import(
  "../src/voxelTextActions.js"
);
const { sanitizeVoxelTextContent, VOXEL_TEXT_PLAYER_CAP_SHARED } = await import(
  "../src/voxelTextSpec.js"
);
const { isProfaneSignText } = await import("../src/profanityFilter.js");
type Actor = import("../src/voxelTextActions.js").VoxelTextActor;

function actor(over: Partial<Actor> = {}): Actor {
  return {
    roomId: "hub",
    address: "NQALICE",
    name: "alice",
    isAdmin: false,
    canBuild: true,
    managesRoom: false,
    muted: false,
    isSharedRoom: true,
    spotAllowed: (x, z) => Math.abs(x) <= 20 && Math.abs(z) <= 20,
    ...over,
  };
}
const fields = { text: "hello", x: 1.37, y: 0.4, z: -2.21, unit: 0.1 };

function load(content: unknown): void {
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f));
  fs.writeFileSync(file, JSON.stringify(content));
  store.loadVoxelTexts();
}

describe("voxel text store", () => {
  it("upgrades old files, keeps their look and backs them up", () => {
    const old = {
      id: "space-sign",
      text: "THE MAZE",
      roomId: "hub",
      x: -0.5,
      y: 2.55,
      z: -12,
      yawDeg: 45,
      unit: 0.07,
      letterSpacing: 1,
      color: 14873599,
      emissive: 3900150,
      emissiveIntensity: 2,
      zTween: true,
      zTweenAmp: 0.2,
      zTweenSpeed: 1.1,
    };
    const long = { ...old, id: "long", text: "A".repeat(80), zTween: false };
    load({ voxelTexts: [old, long, { id: "broken" }] });
    const [a, b] = store.getVoxelTextsForRoom("HUB");
    assert.deepEqual(
      [a!.text, a!.x, a!.y, a!.z, a!.yawDeg, a!.unit, a!.color, a!.emissive, a!.emissiveIntensity],
      ["THE MAZE", -0.5, 2.55, -12, 45, 0.07, 14873599, 3900150, 2]
    );
    assert.deepEqual([a!.motion, a!.motionAmp, a!.motionSpeed, a!.fill, a!.ownerAddress], [
      "sway",
      0.2,
      1.1,
      "solid",
      "",
    ]);
    assert.equal(b!.motion, "none");
    assert.equal(b!.text.length, 80);
    store.flushVoxelTextsSync();
    assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).version, 2);
    assert.equal(JSON.parse(fs.readFileSync(`${file}.v1.bak`, "utf8")).voxelTexts.length, 3);
    store.loadVoxelTexts();
    assert.deepEqual(store.getVoxelTextsForRoom("hub"), [a, b]);
  });

  it("keeps a copy of a file it cannot read", () => {
    load({});
    fs.writeFileSync(file, "{oops");
    const error = console.error;
    console.error = () => {};
    store.loadVoxelTexts();
    console.error = error;
    assert.ok(fs.readdirSync(dir).some((f) => f.includes(".unreadable-")));
  });
});

describe("voxel text rules", () => {
  beforeEach(() => load({ version: 2, voxelTexts: [] }));

  it("places text anywhere on the floor, not on tile centers", () => {
    const r = placeVoxelText(actor(), fields);
    assert.ok(r.ok);
    assert.deepEqual([r.spec.x, r.spec.z, r.spec.text], [1.37, -2.21, "HELLO"]);
    assert.deepEqual([r.spec.ownerAddress, r.spec.ownerName], ["NQALICE", "alice"]);
  });

  it("ignores server-owned fields from the client", () => {
    const r = placeVoxelText(actor(), {
      ...fields,
      id: "mine",
      roomId: "chamber",
      ownerAddress: "NQBOB",
    });
    assert.ok(r.ok);
    assert.equal(r.spec.roomId, "hub");
    assert.equal(r.spec.ownerAddress, "NQALICE");
    assert.notEqual(r.spec.id, "mine");
  });

  it("only lets the author, room manager or admin change it", () => {
    const r = placeVoxelText(actor(), fields);
    assert.ok(r.ok);
    const bob = actor({ address: "NQBOB" });
    const code = (x: ReturnType<typeof updateVoxelText>): unknown => (x.ok ? "ok" : x.code);
    assert.equal(code(updateVoxelText(bob, r.spec.id, { x: 3 })), "not_allowed");
    assert.equal(code(deleteVoxelText(bob, r.spec.id)), "not_allowed");
    assert.equal(code(updateVoxelText(actor(), r.spec.id, { x: 3 })), "ok");
    assert.equal(code(updateVoxelText({ ...bob, managesRoom: true }, r.spec.id, { x: 4 })), "ok");
    assert.equal(store.getVoxelText("hub", r.spec.id)!.ownerAddress, "NQALICE");
    assert.equal(code(deleteVoxelText({ ...bob, isAdmin: true }, r.spec.id)), "ok");
    assert.equal(code(deleteVoxelText(actor(), r.spec.id)), "not_found");
  });

  it("does not let players take over text without an author", () => {
    load({ voxelTexts: [{ id: "old", text: "GOLD", roomId: "hub", x: 0, y: 1, z: 0, unit: 0.1 }] });
    const r = updateVoxelText(actor({ address: "" }), "old", { x: 1 });
    assert.equal(r.ok, false);
  });

  it("rejects profanity on place and on edit, but not on moves", () => {
    const bad = placeVoxelText(actor(), { ...fields, text: "sh1t" });
    assert.equal(!bad.ok && bad.code, "profanity");
    const r = placeVoxelText(actor(), fields);
    assert.ok(r.ok);
    const edit = updateVoxelText(actor(), r.spec.id, { text: "f u c k" });
    assert.equal(!edit.ok && edit.code, "profanity");
    assert.equal(store.getVoxelText("hub", r.spec.id)!.text, "HELLO");
  });

  it("limits texts per player in shared rooms only", () => {
    for (let i = 0; i < VOXEL_TEXT_PLAYER_CAP_SHARED; i++) {
      assert.ok(placeVoxelText(actor(), fields).ok);
    }
    const over = placeVoxelText(actor(), fields);
    assert.equal(!over.ok && over.code, "player_limit");
    assert.ok(placeVoxelText(actor({ address: "NQBOB" }), fields).ok);
    assert.ok(placeVoxelText(actor({ isAdmin: true }), fields).ok);
    assert.ok(placeVoxelText(actor({ isSharedRoom: false }), fields).ok);
  });

  it("checks size and every tile under the text", () => {
    const code = (over: object, a = actor()): unknown => {
      const r = placeVoxelText(a, { ...fields, ...over });
      return r.ok ? "ok" : r.code;
    };
    assert.equal(code({ text: "A".repeat(24), unit: 0.25 }), "too_large");
    assert.equal(code({ x: 40 }), "bad_spot");
    // Center is inside, the end is not; turned a quarter it fits again.
    assert.equal(code({ x: 19, unit: 0.25 }), "bad_spot");
    assert.equal(code({ x: 19, unit: 0.25, yawDeg: 90 }), "ok");
    assert.equal(code({}, actor({ canBuild: false })), "not_allowed");
    assert.equal(code({}, actor({ muted: true })), "muted");
    assert.equal(code({ text: " 漢字 " }), "empty");
    assert.equal(code({ x: "nope" }), "invalid");
  });

  it("checks the depth of text lying flat on the floor", () => {
    const strip = actor({ spotAllowed: (_x, z) => z === 0 });
    const spec = { ...fields, x: 0, z: 0, yawDeg: 0, unit: 0.25 };
    const upright = placeVoxelText(strip, spec);
    assert.equal(upright.ok ? "placed" : upright.code, "placed");
    const flat = placeVoxelText(strip, { ...spec, facing: "flat" });
    assert.equal(flat.ok ? "placed" : flat.code, "bad_spot");
  });

  it("lets owners move an oversized older text without shrinking it", () => {
    load({
      voxelTexts: [{ id: "big", text: "A".repeat(30), roomId: "hub", x: 0, y: 1, z: 0, unit: 0.3, yawDeg: 0 }],
    });
    const a = actor({ managesRoom: true, spotAllowed: () => true });
    assert.ok(updateVoxelText(a, "big", { x: 2, text: "A".repeat(30) }).ok);
    assert.equal(store.getVoxelText("hub", "big")!.text.length, 30);
    const grow = updateVoxelText(a, "big", { unit: 0.4 });
    assert.equal(!grow.ok && grow.code, "too_large");
  });
});

describe("voxel text content", () => {
  it("keeps what the font can draw and applies the limits", () => {
    assert.equal(sanitizeVoxelTextContent("  café  olé!\n\n“hi” ❤️ 🚀"), 'CAFE OLE!\n"HI" ♥');
    assert.equal(sanitizeVoxelTextContent("a\nb\nc\nd"), "A\nB\nC");
    assert.equal(sanitizeVoxelTextContent("x".repeat(99)).length, 24);
  });

  it("sees through common ways of hiding a word", () => {
    for (const t of ["SHIT", "SH1T", "F U C K", "F.U.C.K", "FU\nCK", "FUUUUCK YOU", "$HIT", "go F U C K it"]) {
      assert.equal(isProfaneSignText(t), true, t);
    }
    for (const t of [
      "WELCOME TO MY ROOM",
      "ASSASSIN CLASS",
      "COOK BOOK",
      "GOLD SHOP 455",
      "A B C 1 2 3",
      "MIKES",
      "THE MAZE",
      "GOOOOAL!",
      "NOOB AARON",
      "PASS IT ON",
      "SCUNTHORPE",
      "MISS HITS",
      "LEVEL 1 -> 2",
    ]) {
      assert.equal(isProfaneSignText(t), false, t);
    }
  });
});
