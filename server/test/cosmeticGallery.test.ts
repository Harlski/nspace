import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import {
  buildCosmeticGalleryPayload,
  COSMETIC_GALLERY_JOIN_CODE,
  COSMETIC_GALLERY_ROOM_ID,
  cosmeticGalleryWelcomeExtras,
  galleryFakeAddress,
  isCosmeticGalleryEnabled,
  isCosmeticGalleryRoom,
  canEnterShaper,
  isShaperReachable,
  resolveCosmeticGalleryJoinCode,
  shaperMode,
} from "../src/cosmeticGallery.js";
import { ADMIN_ADDRESSES } from "../src/config.js";
import { isShopPubliclyOpen } from "../src/shopAccess.js";
import { patchAdminRuntimeSettings } from "../src/adminRuntimeSettingsStore.js";
import { listCosmeticPresets } from "../src/cosmeticPresets.js";
import { getDoorsForRoom } from "../src/roomLayouts.js";

const adminDir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-gallery-shop-"));
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(adminDir, "settings.json");

describe("cosmeticGallery", () => {
  const prevShaperEnabled = process.env.SHAPER_ENABLED;
  const prevShopEnabled = process.env.SHOP_ENABLED;
  const prevNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(adminDir, "settings.json");
    delete process.env.SHAPER_ENABLED;
    process.env.SHOP_ENABLED = "1";
    patchAdminRuntimeSettings({ shopEnabled: true, shaperMode: null });
  });

  afterEach(() => {
    if (prevShaperEnabled === undefined) delete process.env.SHAPER_ENABLED;
    else process.env.SHAPER_ENABLED = prevShaperEnabled;
    if (prevShopEnabled === undefined) delete process.env.SHOP_ENABLED;
    else process.env.SHOP_ENABLED = prevShopEnabled;
    process.env.NODE_ENV = prevNodeEnv;
  });

  after(() => {
    fs.rmSync(adminDir, { recursive: true, force: true });
  });

  it("is off by default until SHAPER_ENABLED=1", () => {
    assert.equal(isCosmeticGalleryEnabled(), false);
    process.env.NODE_ENV = "production";
    assert.equal(isCosmeticGalleryEnabled(), false);
    assert.equal(resolveCosmeticGalleryJoinCode(COSMETIC_GALLERY_JOIN_CODE), null);
    assert.equal(isShaperReachable(), false);
  });

  it("becomes reachable when operators opt in and Shop is open", () => {
    process.env.SHAPER_ENABLED = "1";
    assert.equal(isCosmeticGalleryEnabled(), true);
    assert.equal(
      resolveCosmeticGalleryJoinCode(COSMETIC_GALLERY_JOIN_CODE),
      COSMETIC_GALLERY_ROOM_ID
    );
    assert.equal(isShaperReachable(), true);
    assert.equal(isShopPubliclyOpen(), true);
  });

  it("blocks SPACER joins while the shop is closed even when Shaper is opted in", () => {
    process.env.SHAPER_ENABLED = "1";
    process.env.SHOP_ENABLED = "0";
    assert.equal(resolveCosmeticGalleryJoinCode(COSMETIC_GALLERY_JOIN_CODE), null);
    assert.equal(isShaperReachable(), false);
  });

  it("maps SPACER to cosmetic-gallery when opted in", () => {
    process.env.SHAPER_ENABLED = "1";
    assert.equal(resolveCosmeticGalleryJoinCode("spacer"), COSMETIC_GALLERY_ROOM_ID);
    assert.equal(resolveCosmeticGalleryJoinCode("SPACER"), COSMETIC_GALLERY_ROOM_ID);
    assert.equal(resolveCosmeticGalleryJoinCode("hub"), null);
  });

  const ADMIN = [...ADMIN_ADDRESSES][0]!;
  const PLAYER = "NQ00 TEST TEST TEST TEST TEST TEST TEST TEST";

  it("SHAPER_ENABLED=admin lets admins in (even with the Shop closed) and keeps players out", () => {
    process.env.SHAPER_ENABLED = "admin";
    assert.equal(shaperMode(), "admin");
    assert.equal(isCosmeticGalleryRoom(COSMETIC_GALLERY_ROOM_ID), true);
    assert.equal(isShaperReachable(), false);
    assert.deepEqual(
      getDoorsForRoom("chamber").filter((d) => d.targetRoomId === COSMETIC_GALLERY_ROOM_ID),
      []
    );
    assert.equal(canEnterShaper(ADMIN), true);
    assert.equal(canEnterShaper(PLAYER), false);
    assert.equal(canEnterShaper(null), false);
    assert.equal(resolveCosmeticGalleryJoinCode("SPACER", ADMIN), COSMETIC_GALLERY_ROOM_ID);
    assert.equal(resolveCosmeticGalleryJoinCode("SPACER", PLAYER), null);
    patchAdminRuntimeSettings({ shopEnabled: false });
    assert.equal(canEnterShaper(ADMIN), true);
    assert.equal(canEnterShaper(PLAYER), false);
  });

  it("the /admin/settings mode overrides SHAPER_ENABLED and applies at once", () => {
    process.env.SHAPER_ENABLED = "1";
    patchAdminRuntimeSettings({ shaperMode: "admin" });
    assert.equal(shaperMode(), "admin");
    assert.equal(canEnterShaper(PLAYER), false);
    assert.equal(canEnterShaper(ADMIN), true);
    patchAdminRuntimeSettings({ shaperMode: "off" });
    assert.equal(shaperMode(), "off");
    assert.equal(canEnterShaper(ADMIN), false);
    assert.equal(isCosmeticGalleryRoom(COSMETIC_GALLERY_ROOM_ID), false);
    delete process.env.SHAPER_ENABLED;
    patchAdminRuntimeSettings({ shaperMode: "on" });
    assert.equal(shaperMode(), "public");
    assert.equal(canEnterShaper(PLAYER), true);
    patchAdminRuntimeSettings({ shaperMode: null });
    assert.equal(shaperMode(), "off");
  });

  it("sends the Atelier (mannequins + Hexley) in welcome only when The Shaper is on", () => {
    assert.deepEqual(cosmeticGalleryWelcomeExtras(COSMETIC_GALLERY_ROOM_ID), {});
    assert.deepEqual(cosmeticGalleryWelcomeExtras("hub"), {});
    process.env.SHAPER_ENABLED = "1";
    const extras = cosmeticGalleryWelcomeExtras(COSMETIC_GALLERY_ROOM_ID);
    assert.ok(extras.cosmeticGallery?.showcases.length);
    assert.equal(extras.cosmeticGallery?.atelier?.npc.name, "Hexley");
    assert.deepEqual(cosmeticGalleryWelcomeExtras("hub"), {});
  });

  it("keeps buildCosmeticGalleryPayload for offline layout reference only", () => {
    const { showcases } = buildCosmeticGalleryPayload();
    assert.equal(showcases.length, listCosmeticPresets().length);
  });

  it("adds a Hub door to The Shaper (and an Atelier door back) only while reachable", () => {
    const toShaper = () =>
      getDoorsForRoom("chamber").filter((d) => d.targetRoomId === COSMETIC_GALLERY_ROOM_ID);
    assert.equal(toShaper().length, 0);
    process.env.SHAPER_ENABLED = "1";
    assert.equal(toShaper().length, 1);
    const back = getDoorsForRoom(COSMETIC_GALLERY_ROOM_ID);
    assert.equal(back.length, 1);
    assert.equal(back[0]!.targetRoomId, "chamber");
    process.env.SHOP_ENABLED = "0";
    assert.equal(toShaper().length, 0);
  });

  it("recognizes gallery room id only when opted in", () => {
    assert.equal(isCosmeticGalleryRoom(COSMETIC_GALLERY_ROOM_ID), false);
    process.env.SHAPER_ENABLED = "1";
    assert.equal(isCosmeticGalleryRoom(COSMETIC_GALLERY_ROOM_ID), true);
    assert.equal(isCosmeticGalleryRoom("hub"), false);
  });

  it("uses deterministic fake addresses per preset", () => {
    const a = galleryFakeAddress("test-trail", 0);
    const b = galleryFakeAddress("test-trail", 0);
    const c = galleryFakeAddress("test-aura", 1);
    assert.equal(a, b);
    assert.notEqual(a, c);
  });
});
