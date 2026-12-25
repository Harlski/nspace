import { describe, it, expect } from "vitest";
import {
  effectiveZoomMax,
  normalZoomMax,
  telescopeHoldTargetFrustum,
  telescopeHoldWouldWiden,
} from "./zoomLimits.js";
import {
  CHAMBER_MAX_ZOOM_FRUSTUM,
  CHAMBER_ROOM_ID,
  HUB_MAX_ZOOM_FRUSTUM,
  PUBLIC_DIRECTORY_ROOM_ID,
  HUB_ROOM_ID,
  PIXEL_ROOM_ID,
  HUB_TELESCOPE_ZOOM_FRUSTUM,
  HUB_TELESCOPE_ZOOM_FRUSTUM_PORTRAIT,
  PLAYER_ROOM_MAX_ZOOM_FRUSTUM,
  getRoomBaseBounds,
} from "./roomLayouts.js";
import { NON_ADMIN_MAX_ZOOM_FRUSTUM } from "./interestChunks.js";
import { LAND_MAX_ZOOM_FRUSTUM, LAND_ROOM_ID } from "../land/types.js";

const hubBounds = getRoomBaseBounds(HUB_ROOM_ID);
const chamberBounds = getRoomBaseBounds(CHAMBER_ROOM_ID);

describe("hub zoom limits", () => {
  const base = {
    zoomMax: 40,
    roomZoomMax: HUB_MAX_ZOOM_FRUSTUM,
    roomId: HUB_ROOM_ID,
    roomBounds: hubBounds,
    mapOverviewUnlocked: false,
    streamPresentationActive: false,
    mobilePortrait: false,
  };

  it("caps normal hub zoom at HUB_MAX_ZOOM_FRUSTUM even when localStorage zoomMax is higher", () => {
    expect(normalZoomMax({ ...base, telescopeHoldActive: false })).toBe(
      HUB_MAX_ZOOM_FRUSTUM
    );
  });

  it("lets admin map-overview unlock bypass the hub frustum cap", () => {
    expect(
      normalZoomMax({
        ...base,
        mapOverviewUnlocked: true,
        telescopeHoldActive: false,
      })
    ).toBe(40);
  });

  it("raises effective max to telescope frustum while held", () => {
    expect(
      effectiveZoomMax({ ...base, telescopeHoldActive: true })
    ).toBe(HUB_TELESCOPE_ZOOM_FRUSTUM);
  });

  it("raises effective max +100% in mobile portrait while held", () => {
    expect(
      effectiveZoomMax({
        ...base,
        mobilePortrait: true,
        telescopeHoldActive: true,
      })
    ).toBe(HUB_TELESCOPE_ZOOM_FRUSTUM_PORTRAIT);
  });

  it("raises effective max to telescope frustum while held in chamber", () => {
    expect(
      effectiveZoomMax({
        zoomMax: 24,
        roomZoomMax: CHAMBER_MAX_ZOOM_FRUSTUM,
        roomId: CHAMBER_ROOM_ID,
        roomBounds: chamberBounds,
        mapOverviewUnlocked: false,
        streamPresentationActive: false,
        mobilePortrait: false,
        telescopeHoldActive: true,
      })
    ).toBe(HUB_TELESCOPE_ZOOM_FRUSTUM);
  });

  it("detects when hold would widen from the normal cap", () => {
    expect(telescopeHoldWouldWiden(base, HUB_MAX_ZOOM_FRUSTUM)).toBe(true);
    expect(telescopeHoldWouldWiden(base, HUB_TELESCOPE_ZOOM_FRUSTUM)).toBe(
      false
    );
  });

  it("keeps Public Rooms on the Hub frustum when the hall is long", () => {
    expect(
      normalZoomMax({
        zoomMax: 80,
        roomZoomMax: 67.63,
        roomId: PUBLIC_DIRECTORY_ROOM_ID,
        roomBounds: { minX: -6, maxX: 6, minZ: -2, maxZ: 63 },
        mapOverviewUnlocked: false,
        streamPresentationActive: false,
        mobilePortrait: false,
        telescopeHoldActive: false,
      })
    ).toBe(HUB_MAX_ZOOM_FRUSTUM);
  });

  it("caps player rooms at 18.7 even when the floor is wide", () => {
    expect(
      normalZoomMax({
        zoomMax: 80,
        roomZoomMax: 67,
        roomId: "ab12cd",
        roomBounds: { minX: -33, maxX: 33, minZ: -33, maxZ: 33 },
        mapOverviewUnlocked: false,
        streamPresentationActive: false,
        mobilePortrait: false,
        telescopeHoldActive: false,
      })
    ).toBe(PLAYER_ROOM_MAX_ZOOM_FRUSTUM);
  });

  it.each([true, false])("keeps Telescope in Pixel at the Hub's step out (portrait: %s)", (mobilePortrait) => {
    const pixel = {
      ...base,
      roomId: PIXEL_ROOM_ID,
      roomBounds: getRoomBaseBounds(PIXEL_ROOM_ID),
      roomZoomMax: 497,
      mobilePortrait,
    };
    expect(telescopeHoldTargetFrustum(pixel)).toBeCloseTo(NON_ADMIN_MAX_ZOOM_FRUSTUM * 2, 5);
    expect(effectiveZoomMax({ ...pixel, telescopeHoldActive: true })).toBeCloseTo(
      NON_ADMIN_MAX_ZOOM_FRUSTUM * 2,
      5
    );
    // Admins may already be further out by hand: hold never pulls them in.
    const admin = { ...pixel, mapOverviewUnlocked: true };
    expect(telescopeHoldWouldWiden(admin, 22)).toBe(true);
    expect(telescopeHoldWouldWiden(admin, 200)).toBe(false);
  });
});

describe("land zoom limits", () => {
  const land = {
    zoomMax: 13.44,
    roomZoomMax: LAND_MAX_ZOOM_FRUSTUM,
    roomId: LAND_ROOM_ID,
    roomBounds: getRoomBaseBounds(LAND_ROOM_ID),
    mapOverviewUnlocked: false,
    streamPresentationActive: false,
    mobilePortrait: false,
  };

  it("opens wider than Commons and still widens while choosing land", () => {
    const max = normalZoomMax({ ...land, telescopeHoldActive: false });
    expect(max).toBe(LAND_MAX_ZOOM_FRUSTUM);
    expect(max).toBeGreaterThan(HUB_MAX_ZOOM_FRUSTUM);
    expect(telescopeHoldWouldWiden(land, max)).toBe(true);
  });
});
