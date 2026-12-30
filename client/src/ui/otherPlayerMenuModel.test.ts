import { describe, it, expect } from "vitest";
import { buildOtherPlayerMenuModel } from "./otherPlayerMenuModel.js";

describe("buildOtherPlayerMenuModel", () => {
  it("root shows View {username} and Accept 1v1 only when Challenge is open", () => {
    const closed = buildOtherPlayerMenuModel({
      username: "Ada",
      challengeOpen: false,
      tagCallOpen: false,
      viewerIsGameAdmin: false,
      targetIsGameAdmin: false,
      targetFrozen: false,
    });
    expect(closed.panels.root!.rows.map((r) => r.id)).toEqual(["view"]);
    expect(closed.panels.root!.rows[0]!.label).toBe("View Ada");

    const open = buildOtherPlayerMenuModel({
      username: "Ada",
      challengeOpen: true,
      tagCallOpen: false,
      viewerIsGameAdmin: false,
      targetIsGameAdmin: false,
      targetFrozen: false,
    });
    expect(open.panels.root!.rows.map((r) => r.id)).toEqual([
      "view",
      "accept1v1",
    ]);
  });

  it("actions panel has View Profile and Whisper; never Copy Wallet; More only when children exist", () => {
    const nonAdmin = buildOtherPlayerMenuModel({
      username: "Ada",
      challengeOpen: false,
      tagCallOpen: false,
      viewerIsGameAdmin: false,
      targetIsGameAdmin: false,
      targetFrozen: false,
    });
    expect(nonAdmin.panels.actions?.rows.map((r) => r.id)).toEqual([
      "viewProfile",
      "whisper",
    ]);
    expect(nonAdmin.panels.more).toBeUndefined();
    expect(
      Object.values(nonAdmin.panels)
        .flatMap((p) => p?.rows ?? [])
        .some((r) => /copy wallet/i.test(r.label))
    ).toBe(false);
  });

  it.each([
    [{ friends: true, homes: true }, ["friends", "homes"]],
    [{ friends: false, homes: true }, ["homes"]],
    [{ friends: false, homes: false }, []],
  ])("offers friendship and home visits while they are open: %o", (social, extra) => {
    const view = buildOtherPlayerMenuModel({
      username: "Visitor",
      challengeOpen: false,
      tagCallOpen: false,
      viewerIsGameAdmin: false,
      targetIsGameAdmin: false,
      targetFrozen: false,
      social,
    });
    expect(view.panels.actions?.rows.map((r) => r.id)).toEqual([
      "viewProfile", "whisper", ...extra,
    ]);
  });

  it("admin viewer gets More → Administrative → Freeze/Unfreeze; admin targets disable Freeze", () => {
    const adminVsPlayer = buildOtherPlayerMenuModel({
      username: "Bob",
      challengeOpen: false,
      tagCallOpen: false,
      viewerIsGameAdmin: true,
      targetIsGameAdmin: false,
      targetFrozen: false,
    });
    expect(adminVsPlayer.panels.actions?.rows.map((r) => r.id)).toEqual([
      "viewProfile",
      "whisper",
      "more",
    ]);
    expect(adminVsPlayer.panels.more?.rows.map((r) => r.id)).toEqual([
      "administrative",
    ]);
    const freeze = adminVsPlayer.panels.administrative?.rows[0];
    expect(freeze).toMatchObject({
      id: "freeze",
      label: "Freeze Player",
      disabled: false,
    });

    const frozen = buildOtherPlayerMenuModel({
      username: "Bob",
      challengeOpen: false,
      tagCallOpen: false,
      viewerIsGameAdmin: true,
      targetIsGameAdmin: false,
      targetFrozen: true,
    });
    expect(frozen.panels.administrative?.rows[0]?.label).toBe(
      "Unfreeze Player"
    );

    const adminVsAdmin = buildOtherPlayerMenuModel({
      username: "Ops",
      challengeOpen: false,
      tagCallOpen: false,
      viewerIsGameAdmin: true,
      targetIsGameAdmin: true,
      targetFrozen: false,
    });
    expect(adminVsAdmin.panels.administrative?.rows[0]).toMatchObject({
      id: "freeze",
      disabled: true,
    });
  });

  it("puts waving right on the first page", () => {
    const view = buildOtherPlayerMenuModel({
      username: "Ada",
      challengeOpen: true,
      tagCallOpen: false,
      viewerIsGameAdmin: false,
      targetIsGameAdmin: false,
      targetFrozen: false,
      canWave: true,
    });
    expect(view.panels.root!.rows.map((r) => r.id)).toEqual(["view", "wave", "accept1v1"]);
  });

  it("root shows Join Mosquito Tag when the target has a Tag Call", () => {
    const open = buildOtherPlayerMenuModel({
      username: "Ada",
      challengeOpen: false,
      tagCallOpen: true,
      viewerIsGameAdmin: false,
      targetIsGameAdmin: false,
      targetFrozen: false,
    });
    expect(open.panels.root!.rows.map((r) => r.id)).toEqual([
      "view",
      "joinMosquitoTag",
    ]);
  });

  it("has no profile, whisper or game for somebody without an account", () => {
    const input = { username: "Swift Fox", challengeOpen: true, tagCallOpen: true, targetIsGameAdmin: false, targetFrozen: false, canWave: true, block: "can", brief: true, games: [{ id: "chess", icon: "", title: "Chess" }] } as const;
    const { panels } = buildOtherPlayerMenuModel({ ...input, viewerIsGameAdmin: false });
    expect([panels.root!.rows.map((r) => r.id), panels.actions, panels.play]).toEqual([["wave", "block"], undefined, undefined]);
    expect(buildOtherPlayerMenuModel({ ...input, viewerIsGameAdmin: true }).panels.administrative, "staff can still act").toBeDefined();
  });
});
